import { describe, expect, test } from 'bun:test';
import { resumirResultadoAntigo } from '../electron/services/agente';

import { randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Agente } from '../electron/services/agente';
import type { MensagemModelo } from '../electron/services/contexto';
import { esquemaConfiguracao, esquemaConversa } from '../shared/contratos';

describe('resumirResultadoAntigo', () => {
    test('mantém resultados curtos intactos', () => {
        expect(resumirResultadoAntigo('ok')).toBe('ok');
    });

    test('preserva início e fim de resultados longos', () => {
        const resultado = `INICIO${'x'.repeat(50000)}FIM`;
        const resumido = resumirResultadoAntigo(resultado);
        expect(resumido.length).toBeLessThan(2300);
        expect(resumido.startsWith('INICIO')).toBe(true);
        expect(resumido.endsWith('FIM')).toBe(true);
        expect(resumido).not.toContain('Repita a ação');
    });
});

for (const id of ['', 'repetido']) {
    test(`preserva escritas no contexto atual e seguinte com id ${id || 'ausente'}`, async () => {
        const pasta = await mkdtemp(join(tmpdir(), 'selene-acoes-'));
        try {
            const conversa = esquemaConversa.parse({
                id: randomUUID(),
                titulo: 'Teste',
                modo: 'code',
                pastaTrabalho: pasta,
                acessoCompleto: true,
                atualizadoEm: new Date().toISOString(),
            });
            const pedidos: MensagemModelo[][] = [];
            const agente = new Agente({
                salvar: async () => {},
                publicar: () => {},
                completar: async (corpo) => {
                    pedidos.push(structuredClone((corpo as { messages: MensagemModelo[] }).messages));
                    const n = pedidos.length;
                    const delta =
                        n > 2
                            ? { content: 'Pronto' }
                            : {
                                  tool_calls: [
                                      {
                                          index: 0,
                                          id,
                                          type: 'function',
                                          function: {
                                              name: 'escrever_arquivo',
                                              arguments: JSON.stringify({ caminho: n + '.txt', conteudo: 'teste' }),
                                          },
                                      },
                                  ],
                              };
                    const escolha = { delta, finish_reason: n > 2 ? 'stop' : 'tool_calls' };
                    return new Response('data: ' + JSON.stringify({ choices: [escolha] }) + '\n\ndata: [DONE]\n\n');
                },
            });
            const config = esquemaConfiguracao.parse({});
            await agente.executar(conversa, 'Crie dois arquivos', config);
            await agente.executar(conversa, 'Quais foram criados?', config);
            expect(pedidos).toHaveLength(4);
            for (const mensagens of pedidos.slice(2)) {
                const chamadas = mensagens.flatMap((m) => m.tool_calls ?? []);
                const resultados = mensagens.filter((m) => m.role === 'tool');
                expect(new Set(chamadas.map((c) => c.id)).size).toBe(2);
                expect(resultados.map((m) => m.tool_call_id)).toEqual(chamadas.map((c) => c.id));
                for (const [i, chamada] of chamadas.entries()) {
                    const caminho = i + 1 + '.txt';
                    expect(JSON.parse(chamada.function.arguments).caminho).toBe(caminho);
                    expect(resultados[i].content).toContain('Arquivo salvo: ' + (await realpath(join(pasta, caminho))));
                }
            }
        } finally {
            await rm(pasta, { recursive: true, force: true });
        }
    });
}
