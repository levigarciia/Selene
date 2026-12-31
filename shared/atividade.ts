import { z } from 'zod';
import type { Acao, Mensagem } from './contratos';

export const esquemaPlano = z.object({
    etapas: z
        .array(
            z.object({
                descricao: z.string().min(1).max(30000),
                estado: z.enum(['pendente', 'em andamento', 'concluida']),
            }),
        )
        .min(1)
        .max(20),
});

type BlocoAtividade =
    | { tipo: 'texto'; texto: string }
    | { tipo: 'raciocinio'; texto: string; inicio: number; ultimo: boolean }
    | { tipo: 'acao'; acao: Acao };
type BlocoApresentacao = BlocoAtividade | { tipo: 'grupo'; acoes: Acao[] };

/** Use para separar a atividade encerrada da resposta final sem alterar o histórico. */
export function obterResumoTrabalho(mensagem: Mensagem) {
    if (mensagem.papel !== 'assistant' || mensagem.estado === 'gerando' || !mensagem.concluidoEm) return null;
    if (!mensagem.acoes.length && !mensagem.raciocinio) return null;
    const ultimaPosicao = Math.max(0, ...mensagem.acoes.map((acao) => acao.posicaoTexto ?? 0));
    const corte = Math.min(mensagem.texto.length, Math.max(mensagem.inicioTextoFinal ?? ultimaPosicao, ultimaPosicao));
    const tempo = Date.parse(mensagem.concluidoEm) - Date.parse(mensagem.criadoEm);
    const segundos = Number.isFinite(tempo) ? Math.max(0, Math.round(tempo / 1000)) : 0;
    const minutos = Math.floor(segundos / 60);
    return {
        atividade: agruparAtividade(mensagem, corte),
        textoFinal: mensagem.texto.slice(corte),
        duracao: minutos ? `${minutos} min ${segundos % 60} s` : `${segundos} s`,
    };
}

/** Cada sequência ocupa uma linha. Aprovações e falhas ficam acessíveis fora do grupo. */
export function agruparAtividade(mensagem: Mensagem, limite = mensagem.texto.length): BlocoApresentacao[] {
    const blocos = montarAtividade(mensagem, limite);
    const resultado: BlocoApresentacao[] = [];
    let indice = 0;
    while (indice < blocos.length) {
        const bloco = blocos[indice]!;
        if (bloco.tipo !== 'acao') {
            resultado.push(bloco);
            indice += 1;
            continue;
        }
        const agrupavel = (acao: Acao) => ['concluida', 'preparando', 'executando'].includes(acao.estado);
        if (!agrupavel(bloco.acao)) {
            resultado.push(bloco);
            indice++;
            continue;
        }
        const inicio = indice;
        const acoes: Acao[] = [];
        while (indice < blocos.length) {
            const atual = blocos[indice]!;
            if (atual.tipo === 'raciocinio' || (atual.tipo === 'texto' && atual.texto.trim())) break;
            if (atual.tipo === 'acao') {
                if (!agrupavel(atual.acao)) break;
                acoes.push(atual.acao);
            }
            indice += 1;
        }
        if (acoes.length > 1) resultado.push({ tipo: 'grupo', acoes });
        else resultado.push(...blocos.slice(inicio, indice));
    }
    return resultado;
}

/** Resume operações concluídas para a linha expansível da conversa. */
export function resumirAcoes(acoes: Acao[]): string {
    if (!acoes.length) throw new Error('O resumo exige pelo menos uma ação.');
    const comandos = acoes.filter((acao) => acao.nome === 'executar_terminal').length;
    const escritas = acoes.filter((acao) => ['escrever_arquivo', 'editar_arquivo'].includes(acao.nome));
    const arquivos = new Set(escritas.map((acao) => acao.argumentos.caminho ?? acao.id)).size;
    const leituras = acoes.filter((acao) => ['ler_arquivo', 'listar_arquivos'].includes(acao.nome)).length;
    const pesquisas = acoes.filter((acao) => acao.nome === 'pesquisar_web').length;
    const paginas = acoes.filter((acao) => acao.nome === 'ler_pagina_web').length;
    const outras = acoes.length - comandos - escritas.length - pesquisas - paginas - leituras;
    const partes: string[] = [];
    if (comandos) partes.push(`Executou ${comandos} ${comandos === 1 ? 'comando' : 'comandos'}`);
    if (arquivos) partes.push(`alterou ${arquivos} ${arquivos === 1 ? 'arquivo' : 'arquivos'}`);
    if (leituras) partes.push(`fez ${leituras} ${leituras === 1 ? 'leitura' : 'leituras'}`);
    if (pesquisas) partes.push(`fez ${pesquisas} ${pesquisas === 1 ? 'pesquisa' : 'pesquisas'}`);
    if (paginas) partes.push(`leu ${paginas} ${paginas === 1 ? 'página' : 'páginas'}`);
    if (outras) partes.push(`realizou ${outras} ${outras === 1 ? 'outra ação' : 'outras ações'}`);
    const ultima = partes.pop()!;
    const resumo = partes.length ? `${partes.join(', ')} e ${ultima}` : ultima;
    return resumo.charAt(0).toUpperCase() + resumo.slice(1);
}

/** Use para apresentar o histórico na ordem registrada, sem inferir cortes em mensagens antigas. */
export function montarAtividade(mensagem: Mensagem, limite = mensagem.texto.length): BlocoAtividade[] {
    const blocos: BlocoAtividade[] = [];
    let posicao = 0;
    const inserirTexto = (ate: number) => {
        const fim = Math.max(posicao, Math.min(ate, limite));
        if (fim > posicao) blocos.push({ tipo: 'texto', texto: mensagem.texto.slice(posicao, fim) });
        posicao = fim;
    };
    const raciocinio = mensagem.raciocinio ?? '';
    const trechos = mensagem.trechosRaciocinio?.length ? mensagem.trechosRaciocinio
        : raciocinio ? [{ inicio: 0, posicaoTexto: 0, aposAcoes: 0 }] : [];
    let indice = 0;
    for (let i = 0; i <= mensagem.acoes.length; i++) {
        while (indice < trechos.length && trechos[indice].aposAcoes <= i) {
            const trecho = trechos[indice++];
            inserirTexto(trecho.posicaoTexto);
            const texto = raciocinio.slice(trecho.inicio, trechos[indice]?.inicio);
            if (texto) blocos.push({ tipo: 'raciocinio', texto, inicio: trecho.inicio, ultimo: indice === trechos.length });
        }
        const acao = mensagem.acoes[i];
        if (acao) {
            inserirTexto(acao.posicaoTexto ?? limite);
            blocos.push({ tipo: 'acao', acao });
        }
    }
    if (posicao < limite) blocos.push({ tipo: 'texto', texto: mensagem.texto.slice(posicao, limite) });
    return blocos;
}

/** Obtém somente o último plano validado e executado para acompanhar uma tarefa. */
export function obterPlano(mensagem?: Mensagem) {
    for (const acao of mensagem?.acoes.slice().reverse() ?? []) {
        if (acao.nome !== 'atualizar_plano' || acao.estado !== 'concluida') continue;
        const resultado = esquemaPlano.safeParse(acao.argumentos);
        if (resultado.success) return resultado.data.etapas;
    }
    return [];
}

/** Divide apenas a apresentação do turno. O último trecho mantém o id e os controles da resposta. */
export function intercalarDirecoes(mensagens: Mensagem[]): Mensagem[] {
    const resultado: Mensagem[] = [];
    for (let i = 0; i < mensagens.length; i++) {
        const primeira = mensagens[i];
        const id = primeira.direcaoEm?.respostaId;
        let fim = i;
        while (id && mensagens[fim]?.direcaoEm?.respostaId === id) fim++;
        const resposta = mensagens[fim];
        if (!id || resposta?.id !== id || resposta.papel !== 'assistant') {
            resultado.push(primeira);
            continue;
        }
        let inicio = { texto: 0, raciocinio: 0, acoes: 0 };
        for (let j = i; j <= fim; j++) {
            const item = mensagens[j];
            const corte = item.direcaoEm;
            const texto = resposta.texto.slice(inicio.texto, corte?.texto);
            const raciocinio = resposta.raciocinio?.slice(inicio.raciocinio, corte?.raciocinio);
            const acoes = resposta.acoes.slice(inicio.acoes, corte?.acoes).map((acao) =>
                acao.posicaoTexto === undefined ? acao :
                    { ...acao, posicaoTexto: Math.max(0, acao.posicaoTexto - inicio.texto) });
            const trechosRaciocinio = resposta.trechosRaciocinio?.filter((t) =>
                t.inicio >= inicio.raciocinio && (!corte || t.inicio < corte.raciocinio)
            ).map((t) => ({
                inicio: t.inicio - inicio.raciocinio,
                posicaoTexto: Math.max(0, t.posicaoTexto - inicio.texto),
                aposAcoes: Math.max(0, t.aposAcoes - inicio.acoes),
            }));
            const trecho = { texto, raciocinio, acoes, trechosRaciocinio };
            if (corte) {
                if (texto.trim() || raciocinio || acoes.length) resultado.push({
                    ...trecho, id: 'antes-' + item.id, papel: 'assistant',
                    estado: 'concluida', criadoEm: resposta.criadoEm,
                });
                resultado.push(item);
                inicio = corte;
            } else {
                resultado.push({ ...resposta, ...trecho, inicioTextoFinal: resposta.inicioTextoFinal === undefined
                    ? undefined : Math.max(0, resposta.inicioTextoFinal - inicio.texto) });
            }
        }
        i = fim;
    }
    return resultado;
}
