import { expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { agruparAtividade, resumirAcoes } from '../shared/atividade';
import type { Acao, Mensagem } from '../shared/contratos';

function acao(nome = 'pesquisar_web', estado: Acao['estado'] = 'concluida', posicaoTexto = 6): Acao {
    return { id: randomUUID(), nome, estado, posicaoTexto, argumentos: {}, resultado: '' };
}

function mensagem(acoes: Acao[], texto = 'Antes.Depois.'): Mensagem {
    return {
        id: randomUUID(),
        papel: 'assistant',
        estado: 'gerando',
        texto,
        acoes,
        criadoEm: new Date().toISOString(),
    };
}

test('recolhe cada sequência mesmo antes do texto posterior durante a geração', () => {
    const acoes = [acao(), acao(), acao('ler_pagina_web', 'concluida', 13)];
    const blocos = agruparAtividade(mensagem(acoes));
    expect(blocos.map((bloco) => bloco.tipo)).toEqual(['texto', 'grupo', 'texto', 'acao']);
    expect(blocos[1]).toMatchObject({ tipo: 'grupo', acoes: acoes.slice(0, 2) });
    expect(agruparAtividade(mensagem(acoes.slice(0, 2), 'Antes.')).map((bloco) => bloco.tipo)).toEqual([
        'texto',
        'grupo',
    ]);
});

test('não esconde aprovação, falha ou ação isolada', () => {
    for (const estado of ['aguardando', 'erro', 'interrompida', 'recusada'] as const) {
        expect(
            agruparAtividade(mensagem([acao(), acao('escrever_arquivo', estado)])).some(
                (bloco) => bloco.tipo === 'grupo',
            ),
        ).toBe(false);
    }
    expect(agruparAtividade(mensagem([acao()])).map((bloco) => bloco.tipo)).toEqual(['texto', 'acao', 'texto']);
});

test('mantém grupos separados por texto e recolhe também a sequência final', () => {
    const acoes = [acao(), acao(), acao('ler_pagina_web', 'concluida', 13), acao('ler_pagina_web', 'concluida', 13)];
    expect(agruparAtividade(mensagem(acoes, 'Antes.Depois.Final.')).map((bloco) => bloco.tipo)).toEqual([
        'texto',
        'grupo',
        'texto',
        'grupo',
        'texto',
    ]);
    expect(agruparAtividade(mensagem([acao(), acao()], 'Antes.\n\n')).map((bloco) => bloco.tipo)).toEqual([
        'texto',
        'grupo',
    ]);
});

test('mantém uma linha durante a execução e separa aprovações', () => {
    const pendente = acao('executar_terminal', 'aguardando');
    const grupo = [acao(), acao('executar_terminal', 'executando')];
    expect(agruparAtividade(mensagem([...grupo, pendente, ...grupo], 'Antes.')).map((b) => b.tipo))
        .toEqual(['texto', 'grupo', 'acao', 'grupo']);
});

test('resume quantidades e conta arquivos distintos em vez de operações de escrita', () => {
    const escrever = { ...acao('escrever_arquivo'), argumentos: { caminho: 'a.txt' } };
    const editar = { ...acao('editar_arquivo'), argumentos: { caminho: 'a.txt' } };
    expect(resumirAcoes([acao('executar_terminal'), escrever, editar, acao('ler_arquivo')])).toBe(
        'Executou 1 comando, alterou 1 arquivo e fez 1 leitura',
    );
    expect(resumirAcoes([acao(), acao(), acao(), acao('ler_pagina_web')])).toBe('Fez 3 pesquisas e leu 1 página');
});

test('raciocínio entre chamadas fica no grupo até o comentário, sem ocultar erros ou aprovações', () => {
    for (const estado of ['erro', 'aguardando'] as const) {
        const atual = mensagem([acao('executar_terminal'), acao('editar_arquivo'), acao('ler_arquivo', estado, 13)]);
        atual.raciocinio = 'Primeiro.Segundo.';
        atual.trechosRaciocinio = [
            { inicio: 0, aposAcoes: 0, posicaoTexto: 6 },
            { inicio: 9, aposAcoes: 1, posicaoTexto: 6 },
        ];
        const blocos = agruparAtividade(atual);
        expect(blocos.map((b) => b.tipo)).toEqual(['texto', 'grupo', 'texto', 'acao']);
        const grupo = blocos[1];
        expect(grupo.tipo === 'grupo' && grupo.itens.map((b) => b.tipo))
            .toEqual(['raciocinio', 'acao', 'raciocinio', 'acao']);
    }
});
