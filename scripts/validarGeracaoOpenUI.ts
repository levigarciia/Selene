import { writeFile, mkdir } from 'node:fs/promises';
import { instrucoesOpenUIParaPedido, erroInterfaceOpenUI } from '../shared/openui';
import { normalizarRespostaOpenUI } from '../shared/normalizarOpenUI';

const comando = process.env.SELENE_TESTE_PROCESSO ?? '';
const porta = /--port (\d+)/.exec(comando)?.[1];
const chave = /--api-key (\S+)/.exec(comando)?.[1];
if (!porta || !chave) throw new Error('Carregue o modelo local antes desta validação.');
await mkdir('artifacts/openui', { recursive: true });
for (const [nome, pedido] of [
    ['hoteis', 'I need a hotel with a modern design in Paris'],
    ['dashboard', 'Make a finance dashboard for the Q4 budget, using clearly labeled fictional data.'],
    ['viagem', 'Help me plan my next vacation. Ask my preferences with an interactive form.'],
]) {
    if (process.env.SELENE_TESTE_CATEGORIA && process.env.SELENE_TESTE_CATEGORIA !== nome) continue;
    const mensagens = [
        { role: 'system', content: instrucoesOpenUIParaPedido(pedido) },
        { role: 'user', content: pedido },
    ];
    let valido = false;
    for (let tentativa = 0; tentativa < 2; tentativa++) {
        const resposta = await fetch(`http://127.0.0.1:${porta}/v1/chat/completions`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
            body: JSON.stringify({ messages: mensagens, temperature: 0, max_tokens: 1400,
                chat_template_kwargs: { enable_thinking: false } }), signal: AbortSignal.timeout(180000),
        });
        if (!resposta.ok) throw new Error(`Motor retornou ${resposta.status}`);
        const dados = await resposta.json();
        const texto = normalizarRespostaOpenUI(dados.choices[0].message.content);
        const erro = erroInterfaceOpenUI(texto);
        await writeFile(`artifacts/openui/geracao-${nome}-${tentativa}.txt`, texto);
        console.log(JSON.stringify({ nome, tentativa, erro, termino: dados.choices[0].finish_reason,
            caracteres: texto.length }));
        valido = !erro && texto.includes('```openui') && dados.choices[0].finish_reason === 'stop';
        if (valido) break;
        mensagens.push({ role: 'assistant', content: texto });
        mensagens.push({ role: 'user', content: (erro ?? 'Produza um bloco openui completo.') +
            ' Refaça a resposta conforme o catálogo fornecido.' });
    }
    if (!valido) throw new Error(`O modelo não produziu uma interface válida para ${nome}.`);
}
