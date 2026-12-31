import { z } from 'zod';
import { ErroRepeticaoGeracao, temParagrafosRepetidos, temRepeticaoDegenerada } from './repeticaoGeracao';
import type { Desempenho } from '../../shared/contratos';

const esquemaTempos = z.object({
    predicted_n: z.number().int().nonnegative(),
    predicted_ms: z.number().nonnegative(),
    predicted_per_second: z.number().nonnegative(),
    prompt_n: z.number().int().nonnegative().optional(),
    cache_n: z.number().int().nonnegative().optional(),
});
const esquemaUso = z.object({
    completion_tokens: z.number().int().nonnegative().optional(),
    prompt_tokens: z.number().int().nonnegative(),
    prompt_tokens_details: z.object({ cached_tokens: z.number().int().nonnegative() }).nullish(),
});

const esquemaTrecho = z.object({
    choices: z.array(
        z.object({
            delta: z.object({
                content: z.string().nullable().optional(),
                reasoning_content: z.string().nullable().optional(),
                reasoning: z.string().nullable().optional(),
                tool_calls: z
                    .array(
                        z.object({
                            index: z.number().int().nonnegative(),
                            id: z.string().optional(),
                            function: z
                                .object({ name: z.string().optional(), arguments: z.string().optional() })
                                .optional(),
                        }),
                    )
                    .optional(),
            }),
            finish_reason: z.string().nullable().optional(),
        }),
    ),
});
export type Chamada = { id: string; nome: string; argumentos: string };

/** Permite recuperar uma geração rejeitada antes de executar suas ferramentas. */
export class ErroArgumentosModelo extends Error {
    constructor() {
        super('O modelo gerou uma chamada de ferramenta com JSON inválido ou incompleto.');
    }
}

function erroDoModelo(mensagem: string): Error {
    return mensagem.includes('Failed to parse tool call arguments as JSON')
        ? new ErroArgumentosModelo()
        : new Error(mensagem);
}

/** Lê SSE mesmo quando bytes UTF 8 e linhas chegam separados entre vários pacotes. */
export async function lerEventos(
    resposta: Response,
    receber: (dados: string) => void,
    sinal: AbortSignal,
): Promise<void> {
    if (!resposta.ok)
        throw erroDoModelo(`Falha no modelo: HTTP ${resposta.status}. ${(await resposta.text()).slice(0, 2000)}`);
    if (!resposta.body) throw new Error('O modelo retornou uma resposta vazia.');
    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let pendente = '';
    let evento: string[] = [];
    let terminou = false;
    const processarLinha = (linha: string) => {
        if (linha === '') {
            const dados = evento.join('\n');
            evento = [];
            if (dados === '[DONE]') terminou = true;
            else if (dados) receber(dados);
            return;
        }
        if (linha.startsWith('data:')) evento.push(linha.slice(5).trimStart());
    };
    try {
        while (!terminou) {
            sinal.throwIfAborted();
            const { value, done } = await leitor.read();
            pendente += done ? decodificador.decode() : decodificador.decode(value, { stream: true });
            const linhas = pendente.split('\n');
            pendente = linhas.pop() ?? '';
            for (const linha of linhas) processarLinha(linha.replace(/\r$/, ''));
            if (done) {
                if (pendente) processarLinha(pendente.replace(/\r$/, ''));
                processarLinha('');
                break;
            }
        }
    } finally {
        await leitor.cancel().catch(() => {});
        leitor.releaseLock();
    }
}

/** Acumula texto e chamadas de ferramentas sem executar instruções contidas no texto gerado. */
export async function receberResposta(
    resposta: Response,
    sinal: AbortSignal,
    adicionarTexto: (texto: string) => void,
    adicionarChamada?: (chamada: Chamada, indice: number) => void,
    adicionarRaciocinio?: (texto: string) => void,
): Promise<{ texto: string; chamadas: Chamada[]; motivo: string | null; desempenho?: Desempenho }> {
    let texto = '';
    let raciocinioAcumulado = '';
    let motivo: string | null = null;
    const chamadas = new Map<number, Chamada>();
    let desempenho: Desempenho | undefined;
    const inicio = performance.now();
    let tokensSaida: number | undefined;
    let tokensEntrada: number | undefined;
    let tokensCacheUso: number | undefined;
    await lerEventos(
        resposta,
        (dados) => {
            const bruto = JSON.parse(dados);
            if (bruto.error) throw erroDoModelo(bruto.error.message ?? 'O modelo retornou um erro.');
            const evento = esquemaTrecho.parse(bruto);
            const uso = esquemaUso.safeParse(bruto.usage);
            if (uso.success) {
                tokensEntrada = uso.data.prompt_tokens;
                tokensSaida = uso.data.completion_tokens;
                tokensCacheUso = uso.data.prompt_tokens_details?.cached_tokens;
            }
            const tempos = esquemaTempos.safeParse(bruto.timings);
            if (tempos.success) {
                desempenho = {
                    tokensGerados: tempos.data.predicted_n,
                    tempoGeracaoMs: tempos.data.predicted_ms,
                    tokensPorSegundo: tempos.data.predicted_per_second,
                    ...(tempos.data.prompt_n !== undefined
                        ? { tokensEntrada: tempos.data.prompt_n + (tempos.data.cache_n ?? 0) }
                        : {}),
                    ...(tempos.data.cache_n !== undefined ? { tokensEntradaCache: tempos.data.cache_n } : {}),
                };
            }
            const escolha = evento.choices[0];
            if (!escolha) return;
            if (escolha.finish_reason) motivo = escolha.finish_reason;
            const raciocinio = escolha.delta.reasoning_content ?? escolha.delta.reasoning;
            if (raciocinio) {
                raciocinioAcumulado += raciocinio;
                if (temRepeticaoDegenerada(raciocinioAcumulado) || temParagrafosRepetidos(raciocinioAcumulado)) {
                    throw new ErroRepeticaoGeracao();
                }
                adicionarRaciocinio?.(raciocinio);
            }
            if (escolha.delta.content) {
                texto += escolha.delta.content;
                if (temRepeticaoDegenerada(texto) || temParagrafosRepetidos(texto)) throw new ErroRepeticaoGeracao();
                adicionarTexto(escolha.delta.content);
            }
            for (const parte of escolha.delta.tool_calls ?? []) {
                const chamada = chamadas.get(parte.index) ?? { id: '', nome: '', argumentos: '' };
                chamada.id += parte.id ?? '';
                chamada.nome += parte.function?.name ?? '';
                chamada.argumentos += parte.function?.arguments ?? '';
                if (temRepeticaoDegenerada(chamada.argumentos)) throw new ErroRepeticaoGeracao();
                chamadas.set(parte.index, chamada);
                if (adicionarChamada) {
                    adicionarChamada({
                        id: chamada.id,
                        nome: chamada.nome,
                        argumentos: chamada.argumentos,
                    }, parte.index);
                }
            }
        },
        sinal,
    );
    if (!motivo) throw new Error('O fluxo do modelo encerrou antes de confirmar a conclusão da resposta.');
    if (!desempenho && tokensSaida !== undefined) {
        const tempo = performance.now() - inicio;
        desempenho = {
            tokensGerados: tokensSaida,
            tempoGeracaoMs: tempo,
            tokensPorSegundo: tempo > 0 ? tokensSaida / (tempo / 1000) : 0,
        };
    }
    if (desempenho && tokensEntrada !== undefined) desempenho.tokensEntrada = tokensEntrada;
    if (desempenho && tokensCacheUso !== undefined) desempenho.tokensEntradaCache = tokensCacheUso;
    if (
        desempenho?.tokensEntradaCache !== undefined &&
        (desempenho.tokensEntrada === undefined || desempenho.tokensEntradaCache > desempenho.tokensEntrada)
    ) {
        delete desempenho.tokensEntradaCache;
    }
    return { texto, chamadas: [...chamadas.values()], motivo, desempenho };
}
