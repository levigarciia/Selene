import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editarTexto, esquemaEditar } from '../electron/services/edicoes';
import { prepararFerramenta } from '../electron/services/ferramentas';
import { esquemaConversa } from '../shared/contratos';

test('lote usa offsets originais e preserva finais de linha e cifrões', () => {
    expect(editarTexto('a\r\nb\r\nc\nd', [
        { anterior: 'd', novo: '$&' }, { anterior: 'a\nb', novo: 'd\nx' },
    ])).toBe('d\r\nx\r\nc\n$&');
    expect(editarTexto('  a  \nb', [{ anterior: '10:   a\n11: b', novo: 'ok' }])).toBe('ok');
});

test('rejeita pares mistos, ambíguos ou sobrepostos e sugere sem aplicar aproximações', () => {
    const par = { anterior: 'ab', novo: 'c' };
    expect(esquemaEditar.safeParse({ caminho: 'x', ...par, edicoes: [par] }).success).toBe(false);
    expect(() => editarTexto('abab', [par])).toThrow('contexto');
    expect(() => editarTexto('abc', [par, { anterior: 'bc', novo: 'x' }])).toThrow('sobrepostas');
    expect(() => editarTexto('const tempo = 30;', [{ anterior: 'const tempo = 20;', novo: '40' }])).toThrow('linha 1');
});

test('protege arquivo grande, informa economia e revalida o lote antes de gravar', async () => {
    const projeto = await mkdtemp(join(tmpdir(), 'selene-lote-'));
    try {
        const conversa = esquemaConversa.parse({ id: crypto.randomUUID(), titulo: 'Teste', modo: 'code',
            projeto, atualizadoEm: new Date().toISOString() });
        const caminho = 'teste.txt';
        const arquivo = join(projeto, caminho);
        const conteudo = 'inicio\n' + 'linha\n'.repeat(800) + 'fim';
        await writeFile(arquivo, conteudo);
        await expect(prepararFerramenta('escrever_arquivo', { caminho, conteudo }, conversa)).rejects.toThrow('substituirTudo');
        const lote = () => prepararFerramenta('editar_arquivo', { caminho, edicoes: [
            { anterior: 'inicio', novo: 'A' }, { anterior: 'fim', novo: 'B' },
        ] }, conversa);
        const sinal = new AbortController().signal;
        const antiga = await lote();
        expect(await (await lote()).executar(sinal)).toContain('tokens poupados');
        await expect(antiga.executar(sinal)).rejects.toThrow('mudou');
        expect(await readFile(arquivo, 'utf8')).toBe('A\n' + 'linha\n'.repeat(800) + 'B');
        const total = await prepararFerramenta('escrever_arquivo', { caminho, conteudo, substituirTudo: true }, conversa);
        expect(await total.executar(sinal)).toContain('linhas em comum');
    } finally {
        await rm(projeto, { recursive: true, force: true });
    }
});
