import { expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { Agente } from '../electron/services/agente';
import { esquemaConfiguracao, esquemaConversa } from '../shared/contratos';
import { exemplosOpenUI } from '../scripts/fixtures/interfacesOpenUI';

test('Qwen visual usa orçamento e geração determinística, e refaz texto sem interface', async () => {
    const conversa = esquemaConversa.parse({ id: randomUUID(), titulo: 'Teste Qwen', modo: 'chat',
        atualizadoEm: new Date().toISOString(), mensagens: [] });
    const modelo = { id: randomUUID(), nome: 'Qwen3.5 9B', caminho: 'qwen.gguf', tamanho: 1,
        catalogoId: 'qwen3.5-9b-q4' };
    let chamadas = 0;
    const agente = new Agente({ salvar: async () => {}, publicar: () => {}, completar: async (corpo) => {
        chamadas++;
        const envio = corpo as { temperature: number; max_tokens: number; messages: { role: string }[] };
        expect(envio.temperature).toBe(0);
        expect(envio.max_tokens).toBe(3072);
        expect(envio.messages.filter((mensagem) => mensagem.role === 'system')).toHaveLength(1);
        const texto = chamadas === 1 ? 'Aqui está uma lista em Markdown.'
            : '```openui\n' + exemplosOpenUI.dashboard + '\n```';
        return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: texto },
            finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n');
    } });
    await agente.executar(conversa, 'Mostre um dashboard', esquemaConfiguracao.parse({ contexto: 120320 }), [], modelo);
    expect(chamadas).toBe(2);
    expect(conversa.mensagens.at(-1)?.estado).toBe('concluida');
    expect(conversa.mensagens.at(-1)?.texto).not.toContain('lista em Markdown');
});

test('corrige uma interface inválida e limita a recuperação sem persistir o bloco rejeitado', async () => {
    for (const corrigir of [true, false]) {
        const conversa = esquemaConversa.parse({ id: randomUUID(), titulo: 'Teste visual', modo: 'chat',
            atualizadoEm: new Date().toISOString(), mensagens: [] });
        let chamadas = 0;
        const agente = new Agente({ salvar: async () => {}, publicar: () => {}, completar: async () => {
            chamadas++;
            const texto = chamadas === 2 && corrigir ? exemplosOpenUI.dashboard
                : 'root = Stack([Inventado("teste")])';
            return new Response('data: ' + JSON.stringify({ choices: [{ delta: {
                content: '```openui\n' + texto + '\n```',
            }, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n');
        } });
        await agente.executar(conversa, 'Mostre um dashboard de demonstração',
            esquemaConfiguracao.parse({ contexto: 32768, limitesAutomaticos: false }));
        expect(chamadas).toBe(2);
        expect(conversa.mensagens.at(-1)?.estado).toBe(corrigir ? 'concluida' : 'erro');
        expect(conversa.mensagens.at(-1)?.texto).not.toContain('Inventado(');
    }
});
