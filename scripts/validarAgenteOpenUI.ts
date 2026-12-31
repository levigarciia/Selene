import { app } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { Agente } from '../electron/services/agente';
import { Navegador } from '../electron/services/navegador';
import { Memorias } from '../electron/services/memorias';
import { MotorLocal } from '../electron/services/motor';
import { esquemaConversa, esquemaDados } from '../shared/contratos';
import { erroInterfaceOpenUI } from '../shared/openui';

async function validar(): Promise<void> {
    const comando = process.env.SELENE_TESTE_PROCESSO ?? '';
    const porta = /--port (\d+)/.exec(comando)?.[1];
    const chave = /--api-key (\S+)/.exec(comando)?.[1];
    const raiz = join(process.cwd(), 'artifacts', process.env.SELENE_TESTE_RESULTADOS ?? 'openui-agente');
    app.setPath('userData', join(raiz, 'electron'));
    app.on('window-all-closed', () => {});
    await app.whenReady();
    const navegador = new Navegador();
    let motor: MotorLocal | undefined;
    try {
        await mkdir(raiz, { recursive: true });
        const pessoal = esquemaDados.parse(JSON.parse(await readFile(join(process.env.APPDATA!, 'Selene', 'selene.json'),
            'utf8')));
        const modelo = pessoal.modelos.find((item) => item.catalogoId === 'qwen3.5-9b-q4');
        if (!modelo) throw new Error('Qwen 3.5 9B não encontrado no cadastro.');
        const dados = esquemaDados.parse({ versao: 1, configuracao: pessoal.configuracao, modelos: [modelo], conversas: [] });
        if (!porta || !chave) {
            motor = new MotorLocal(join(process.env.APPDATA!, 'Selene', 'runtime'), () => {});
            console.log('Carregando o Qwen 3.5 9B com o motor da Selene.');
            await motor.carregar(modelo, dados.configuracao);
        }
        const propriedades = motor ? { default_generation_settings: { n_ctx: motor.estado.contextoDisponivel } }
            : await (await fetch(`http://127.0.0.1:${porta}/props`, {
            headers: { Authorization: `Bearer ${chave}` },
        })).json();
        const contexto = propriedades.default_generation_settings?.n_ctx;
        if (!Number.isSafeInteger(contexto)) throw new Error('Contexto efetivo do motor indisponível.');
        const modelosAtivos = motor ? { data: [{ id: modelo.caminho }] }
            : await (await fetch(`http://127.0.0.1:${porta}/v1/models`, {
            headers: { Authorization: `Bearer ${chave}` },
        })).json();
        if (!modelosAtivos.data?.some((item: { id: string }) => /qwen3\.5-9b/i.test(item.id))) {
            throw new Error('O motor em execução não está usando o Qwen 3.5 9B.');
        }
        dados.configuracao.contexto = contexto;
        console.log(JSON.stringify({ modelo: modelo.nome, contexto, temperatura: dados.configuracao.temperatura }));
        if (process.env.SELENE_TESTE_CATEGORIA === 'imagens') {
            const resultado = await navegador.pesquisarImagens('La Maison Champs Elysees Paris hotel interior',
                AbortSignal.timeout(30000));
            await writeFile(join(raiz, 'imagens.json'), resultado);
            console.log(JSON.stringify({ imagens: JSON.parse(resultado).imagens.length }));
            return;
        }
        const memorias = new Memorias({ dados: () => dados, salvar: async () => {} });
        const cenarios = [
            ['hoteis', 'I need a hotel with a modern design in Paris'],
            ['dashboard', 'Make a finance dashboard for the Q4 budget, using clearly labeled fictional data.'],
            ['viagem', 'Help me plan my next vacation'],
            ['cronologia', 'me mostra uma linha do tempo do rpg do cellbit'],
            ['continuidade', 'me da mais exemplos'],
        ];
        if (process.env.SELENE_TESTE_CATEGORIA?.split(',').includes('retorno-formulario')) {
            cenarios.push(['retorno-formulario', '']);
        }
        let falhas = 0;
        for (const [nome, pedidoInicial] of cenarios) {
            if (process.env.SELENE_TESTE_CATEGORIA &&
                !process.env.SELENE_TESTE_CATEGORIA.split(',').includes(nome)) continue;
            let pedido = pedidoInicial;
            let conversa = esquemaConversa.parse({ id: randomUUID(), titulo: nome, modo: 'chat', modeloId: modelo.id,
                nivelRaciocinio: 'desativado', atualizadoEm: new Date().toISOString(), mensagens: [] });
            if (nome === 'retorno-formulario') {
                conversa = esquemaConversa.parse(JSON.parse(await readFile(
                    'artifacts/openui-qwen-formulario-final/viagem-conversa.json', 'utf8')));
                conversa.id = randomUUID();
                pedido = await readFile('artifacts/openui/envio-formulario-qwen.txt', 'utf8');
            }
            if (nome === 'continuidade') conversa.mensagens.push({ id: randomUUID(), papel: 'user',
                texto: 'Quero testar a OpenUI', acoes: [], estado: 'concluida', criadoEm: new Date().toISOString() },
            { id: randomUUID(), papel: 'assistant', texto: '```openui\nroot = Painel([valor])\n' +
                'valor = Indicador("Pedidos", "42")\n```', acoes: [], estado: 'concluida',
            criadoEm: new Date().toISOString() });
            dados.conversas.push(conversa);
            let chamadas = 0;
            const capturas: Promise<void>[] = [];
            let caracteres = 0;
            const agente = new Agente({ memorias, web: navegador, conversas: () => dados.conversas,
                salvar: async () => {}, publicar: (mensagem) => {
                    if (mensagem.texto.length - caracteres < 1000) return;
                    caracteres = mensagem.texto.length;
                    console.log(JSON.stringify({ cenario: nome, caracteres, acoes: mensagem.acoes.length }));
                }, completar: async (corpo, sinal) => {
                    const numero = ++chamadas;
                    const parametros = corpo as { max_tokens?: number; temperature?: number };
                    console.log(JSON.stringify({ cenario: nome, chamada: numero, maxTokens: parametros.max_tokens,
                        temperatura: parametros.temperature }));
                    await writeFile(join(raiz, `${nome}-pedido-${numero}.json`), JSON.stringify(corpo, null, 2));
                    const resposta = motor ? await motor.completar(corpo, sinal)
                        : await fetch(`http://127.0.0.1:${porta}/v1/chat/completions`, {
                        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
                        body: JSON.stringify(corpo), signal: sinal,
                    });
                    capturas.push(resposta.clone().text().then((sse) =>
                        writeFile(join(raiz, `${nome}-resposta-${numero}.sse`), sse)));
                    return resposta;
                } });
            const limite = setTimeout(() => agente.cancelar(), 360000);
            try {
                await agente.executar(conversa, pedido, dados.configuracao, [], modelo);
            } finally { clearTimeout(limite); await Promise.allSettled(capturas); }
            const resposta = conversa.mensagens.at(-1)!;
            const resumo = { cenario: nome, estado: resposta.estado, chamadas, caracteres: resposta.texto.length,
                visual: resposta.texto.includes('root ='), erroVisual: erroInterfaceOpenUI(resposta.texto),
                componentes: [...new Set([...resposta.texto.matchAll(/\b([A-Z]\w*)\(/g)].map((parte) => parte[1]))],
                criadoEm: new Date().toISOString(),
                acoes: resposta.acoes.map((acao) => ({ nome: acao.nome, estado: acao.estado })) };
            await writeFile(join(raiz, `${nome}-conversa.json`), JSON.stringify(conversa, null, 2));
            await writeFile(join(raiz, `${nome}-resumo.json`), JSON.stringify(resumo, null, 2));
            console.log(JSON.stringify(resumo));
            const estruturaCorreta = nome === 'viagem' ? /\bForm\(/.test(resposta.texto)
                : nome === 'cronologia' ? /\bSteps\(/.test(resposta.texto)
                    : nome === 'dashboard' ? /\b(?:BarChart|LineChart|AreaChart)\(/.test(resposta.texto) &&
                        /\bTable\(/.test(resposta.texto)
                        : nome === 'hoteis' ? /\bVisualCardBlock\(/.test(resposta.texto)
                            : nome === 'retorno-formulario' ? resposta.texto.includes('Lisboa') &&
                                !/\bForm\(/.test(resposta.texto) : !/\bPainel\(/.test(resposta.texto);
            if (resposta.estado !== 'concluida' || !resumo.visual || resumo.erroVisual || !estruturaCorreta) falhas++;
        }
        if (falhas) throw new Error(`${falhas} cenário(s) não produziram uma interface válida.`);
    } catch (erro) {
        console.error(erro instanceof Error ? erro.message : 'Falha na validação.');
        process.exitCode = 1;
    } finally {
        navegador.encerrar();
        motor?.parar();
        app.exit(typeof process.exitCode === 'number' ? process.exitCode : 0);
    }
}

void validar();
