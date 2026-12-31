import { expect, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { MensagemConversa } from '../src/components/MensagemConversa';
import { Agente } from '../electron/services/agente';
import { esquemaConfiguracao, esquemaConversa, type Mensagem } from '../shared/contratos';
import type { PreviaNavegador } from '../shared/web';
import { obterResumoTrabalho } from '../shared/atividade';

const mensagem: Mensagem = {
    id: randomUUID(),
    papel: 'assistant',
    texto: '',
    estado: 'gerando',
    criadoEm: new Date().toISOString(),
    acoes: [{ id: 'acao', nome: 'ler_arquivo', argumentos: {}, estado: 'executando', resultado: '' }],
};
const executar = async () => undefined;

test('recolhe comentários, raciocínio e ferramentas preservando a resposta final e a duração', () => {
    const atual: Mensagem = {
        ...mensagem,
        estado: 'concluida',
        texto: 'Investigando.\n\nResultado final.',
        raciocinio: 'Analisando',
        inicioTextoFinal: 15,
        criadoEm: '2026-10-10T10:00:00Z',
        concluidoEm: '2026-10-10T10:04:37Z',
        acoes: [{ ...mensagem.acoes[0]!, estado: 'concluida', posicaoTexto: 13 }],
    };
    const resumo = obterResumoTrabalho(atual)!;
    expect(resumo.duracao).toBe('4 min 37 s');
    expect(resumo.textoFinal).toBe('Resultado final.');
    const html = renderToStaticMarkup(createElement(MensagemConversa, { mensagem: atual, modo: 'code', executar }));
    expect(html).toContain('Trabalhou por 4 min 37 s');
    expect(html.indexOf('Resultado final.')).toBeGreaterThan(html.indexOf('</details>'));
    expect(obterResumoTrabalho({ ...atual, estado: 'gerando' })).toBeNull();
});

test('atualização de plano sem argumentos não oferece detalhes vazios e plano pronto usa texto legível', () => {
    const atual = { ...mensagem, acoes: [{ ...mensagem.acoes[0]!, nome: 'atualizar_plano' }] };
    expect(apresentar(atual, true)).not.toContain('<details');
    const pronto = {
        ...atual,
        acoes: [
            { ...atual.acoes[0]!, argumentos: { etapas: [{ descricao: 'Corrigir interface', estado: 'pendente' }] } },
        ],
    };
    expect(apresentar(pronto, true)).toContain('pendente: Corrigir interface');
    expect(apresentar(pronto, true)).not.toContain('&quot;etapas&quot;');
});

test('prévia aparece somente no navegador de uma tarefa ativa e some ao encerrar', () => {
    const previa: PreviaNavegador = {
        conversaId: randomUUID(),
        origem: 'navegador',
        aberto: true,
        carregando: false,
        url: 'https://example.org/',
        titulo: 'Página',
        largura: 1100,
        altura: 800,
    };
    const atual: Mensagem = {
        ...mensagem,
        acoes: [{ ...mensagem.acoes[0]!, nome: 'controlar_navegador' }],
    };
    const renderizar = (atual: Mensagem, emExecucao = true, previaNavegador = previa) =>
        renderToStaticMarkup(
            createElement(MensagemConversa, {
                mensagem: atual,
                emExecucao,
                previaNavegador,
                executar,
            }),
        );
    expect(renderizar(atual)).toContain('navegador-inline');
    expect(renderizar(atual, false)).not.toContain('navegador-inline');
    for (const estado of ['concluida', 'interrompida', 'erro'] as const) {
        expect(renderizar({ ...atual, estado })).not.toContain('navegador-inline');
    }
    for (const origem of ['pesquisa', 'leitura'] as const) {
        expect(renderizar(atual, true, { ...previa, origem })).not.toContain('navegador-inline');
    }
    for (const nome of ['pesquisar_web', 'ler_pagina_web']) {
        expect(renderizar({ ...atual, acoes: [{ ...atual.acoes[0]!, nome }] })).not.toContain('navegador-inline');
    }
});

function apresentar(atual: Mensagem, emExecucao: boolean): string {
    return renderToStaticMarkup(createElement(MensagemConversa, { mensagem: atual, emExecucao, executar }));
}

test('brilho acompanha somente ações da mensagem em execução e cessa ao encerrar', () => {
    expect(apresentar(mensagem, true)).toContain('texto-em-andamento');
    expect(apresentar(mensagem, false)).not.toContain('texto-em-andamento');
    expect(apresentar({ ...mensagem, estado: 'concluida' }, true)).not.toContain('texto-em-andamento');
    expect(apresentar({ ...mensagem, concluidoEm: new Date().toISOString() }, true)).not.toContain(
        'texto-em-andamento',
    );
});

test('resposta em streaming não repete Trabalhando e raciocínio perde o brilho após encerrar', () => {
    expect(apresentar({ ...mensagem, acoes: [], texto: 'Respondendo' }, true)).not.toContain('Trabalhando');
    const raciocinando = { ...mensagem, acoes: [], raciocinio: 'Analisando', faseGeracao: 'raciocinando' as const };
    expect(apresentar(raciocinando, true)).toContain('texto-em-andamento');
    expect(apresentar(raciocinando, false)).not.toContain('texto-em-andamento');
    expect(apresentar({ ...raciocinando, faseGeracao: 'respondendo' }, true)).not.toContain('texto-em-andamento');
});

for (const cancelar of [false, true]) {
    test(`encerra ações fragmentadas ao ${cancelar ? 'cancelar' : 'falhar'} durante o streaming`, async () => {
        const conversa = esquemaConversa.parse({
            id: randomUUID(),
            titulo: 'Teste',
            modo: 'code',
            atualizadoEm: new Date().toISOString(),
        });
        const agente = new Agente({
            salvar: async () => {},
            publicar: (atual) => {
                if (cancelar && atual.acoes.length) agente.cancelar();
            },
            completar: async () =>
                new Response(
                    [
                        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"acao","function":{"name":"ler_arquivo","arguments":"{"}}]}}]}',
                        'data: {"error":{"message":"Falha de teste"}}',
                    ].join('\n\n') + '\n\n',
                ),
        });
        await agente.executar(conversa, 'Leia o arquivo', esquemaConfiguracao.parse({}));
        const final = conversa.mensagens.at(-1)!;
        expect(final.estado).toBe(cancelar ? 'interrompida' : 'erro');
        expect(final.acoes[0].estado).toBe(cancelar ? 'interrompida' : 'erro');
        expect(final.faseGeracao).toBeUndefined();
        expect(agente.conversaId).toBeNull();
    });
}

test('intercala raciocínio e grupos de 3 e 2 ferramentas no fluxo e no resumo salvo', async () => {
    const conversa = esquemaConversa.parse({
        id: randomUUID(), titulo: 'Teste', modo: 'code', atualizadoEm: new Date().toISOString(),
    });
    let rodada = 0;
    let durante = '';
    const agente = new Agente({
        salvar: async () => {},
        publicar: (m) => {
            if (m.faseGeracao === 'raciocinando' && m.acoes.length === 3) durante = apresentar(m, true);
        },
        completar: async () => {
            const turno = rodada++;
            const deltas = turno >= 2 ? [{ content: 'Fim do teste.' }] : [
                { reasoning_content: turno === 0 ? 'Primeira análise' : 'Segunda análise' },
                { reasoning_content: '.' },
                { tool_calls: Array.from({ length: turno === 0 ? 3 : 2 }, (_, index) => ({
                    index, id: `acao-${turno}-${index}`,
                    function: { name: 'atualizar_plano', arguments: JSON.stringify({
                        etapas: [{ descricao: 'Etapa de teste', estado: 'pendente' }],
                    }) },
                })) },
            ];
            return new Response(deltas.map((delta, i) => 'data: ' + JSON.stringify({
                choices: [{ delta, finish_reason: i === deltas.length - 1 ? turno >= 2 ? 'stop' : 'tool_calls' : null }],
            }) + '\n\n').join('') + 'data: [DONE]\n\n');
        },
    });
    await agente.executar(conversa, 'Leia o arquivo', esquemaConfiguracao.parse({ contexto: 32768 }));
    const final = esquemaConversa.parse(JSON.parse(JSON.stringify(conversa))).mensagens.at(-1)!;
    expect(final.estado).toBe('concluida');
    expect(final.trechosRaciocinio?.map((t) => t.aposAcoes)).toEqual([0, 3]);
    expect(durante).toContain('Raciocinando');
    expect(durante.indexOf('grupo-acoes')).toBeLessThan(durante.indexOf('Primeira análise'));
    expect(durante.indexOf('Segunda análise')).toBeGreaterThan(durante.indexOf('grupo-acoes'));
    const resumo = obterResumoTrabalho(final)!;
    expect(resumo.atividade.map((b) => b.tipo === 'grupo' ? b.acoes.length : b.tipo))
        .toEqual([5]);
    expect(resumo.textoFinal).toBe('Fim do teste.');
    const html = renderToStaticMarkup(createElement(MensagemConversa, { mensagem: final, modo: 'code', executar }));
    expect(html.match(/raciocinio-mensagem"/g)).toHaveLength(2);
    expect(html.match(/data-ui="grupo-acoes"/g)).toHaveLength(1);
    expect(html.indexOf('Segunda análise.')).toBeGreaterThan(html.indexOf('grupo-acoes'));
    expect(html.indexOf('Fim do teste.')).toBeGreaterThan(html.lastIndexOf('</details>'));
});

test('raciocínio e ações começam fechados e o aviso de checkpoint não aparece na conversa', () => {
    for (const estado of ['preparando', 'aguardando', 'executando', 'concluida'] as const) {
        const html = apresentar({
            ...mensagem,
            avisoCheckpoint: 'Checkpoint exige um repositório Git acessível.',
            raciocinio: 'Análise sintética',
            faseGeracao: 'raciocinando',
            acoes: [{ ...mensagem.acoes[0]!, nome: 'escrever_arquivo', estado,
                argumentos: { caminho: 'exemplo.txt', conteudo: 'Teste' } }],
        }, true);
        expect(html.match(/<details\b/g)).toHaveLength(estado === 'aguardando' ? 2 : 3);
        expect(html).not.toMatch(/<details[^>]*\sopen=/);
        expect(html).not.toContain('Checkpoint exige');
        if (estado === 'aguardando') expect(html).toContain('data-ui="aprovacao"');
    }
});

test('Code em andamento reúne o raciocínio no grupo de ações e mantém ações acessíveis', () => {
    const html = renderToStaticMarkup(createElement(MensagemConversa, {
        modo: 'code', emExecucao: true, executar,
        mensagem: { ...mensagem, raciocinio: 'Análise inicial. Outra etapa.',
            trechosRaciocinio: [{ inicio: 0, posicaoTexto: 0, aposAcoes: 0 },
                { inicio: 16, posicaoTexto: 0, aposAcoes: 1 }] },
    }));
    expect(html).toContain('Trabalhando há');
    expect(html.match(/raciocinio-mensagem"/g)).toHaveLength(2);
    expect(html.match(/data-ui="grupo-acoes"/g)).toHaveLength(1);
    expect(html).toContain('Outra etapa.');
    expect(html).toContain('Lendo');
    expect(html).not.toContain('data-ui="autor"');
});
