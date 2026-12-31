import { expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { esquemaDados } from '../shared/contratos';
import { removerModelosRemotosOrfaos } from '../electron/services/persistencia';

const dadosBase = (modelos: unknown[], conversas: unknown[] = []) =>
    esquemaDados.parse({ versao: 1, configuracao: {}, modelos, conversas });

test('migração preserva arquivos, favoritos locais e conversas sem reatribuir o modelo', () => {
    const id = randomUUID();
    const arquivo = { id: randomUUID(), nome: 'Local', caminho: '/modelo.gguf', tamanho: 123 };
    const dados = dadosBase(
        [arquivo, { id, nome: 'Antigo', caminho: 'conta:modelo', tamanho: 0 }],
        [{ id: randomUUID(), titulo: 'Teste', modeloId: id, modo: 'chat', atualizadoEm: new Date().toISOString() }],
    );
    dados.favoritosCatalogo = ['openrouter:antigo', 'qwen3.5-4b-q4'];
    expect(removerModelosRemotosOrfaos(dados)).toBe(true);
    expect(dados.modelos).toEqual([arquivo]);
    expect(dados.conversas[0].modeloId).toBeNull();
    expect(dados.favoritosCatalogo).toEqual(['qwen3.5-4b-q4']);
    expect(removerModelosRemotosOrfaos(dados)).toBe(false);
});

test('mantém o texto antigo e exclui medições externas mesmo se o modelo tiver sido removido', () => {
    const medida = { tokensGerados: 10, tempoGeracaoMs: 1000, tokensPorSegundo: 10 };
    const mensagem = {
        id: randomUUID(),
        papel: 'assistant',
        texto: 'Histórico',
        criadoEm: new Date().toISOString(),
        estado: 'concluida',
        desempenho: medida,
        custoUsd: 0.02,
    };
    const conversa = {
        id: randomUUID(),
        titulo: 'Teste',
        modo: 'chat',
        atualizadoEm: mensagem.criadoEm,
        mensagens: [mensagem, { ...mensagem, id: randomUUID(), custoUsd: undefined }],
    };
    const dados = dadosBase([], [conversa]);
    expect(removerModelosRemotosOrfaos(dados, { conversas: [conversa] })).toBe(true);
    expect(dados.conversas[0].mensagens[0].texto).toBe('Histórico');
    expect(dados.conversas[0].mensagens[0].desempenho).toBeUndefined();
    expect(dados.conversas[0].mensagens[1].desempenho).toEqual(medida);
});
