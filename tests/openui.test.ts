import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import InterfaceOpenUI from '../src/components/InterfaceOpenUI';
import {
    descreverInterfacesAnteriores, instrucoesOpenUIParaPedido, repeteInterfaceAnterior, erroInterfaceOpenUI,
} from '../shared/openui';
import { exemplosOpenUI } from '../scripts/fixtures/interfacesOpenUI';

describe('OpenUI', () => {
    test('rejeita fotos inventadas quando o turno já possui imagens verificadas nas fontes', () => {
        const fontes = new Set(['https://example.org/hotel.jpg']);
        const programa = '```openui\nroot = Stack([Card([Image("Hotel", "https://example.org/hotel.jpg")])])\n```';
        expect(erroInterfaceOpenUI(programa, fontes)).toBeNull();
        expect(erroInterfaceOpenUI(programa.replace('hotel.jpg', 'placeholder.jpg'), fontes)).not.toBeNull();
    });
    test('valida os exemplos completos e rejeita componentes, argumentos e referências inválidos', () => {
        for (const codigo of Object.values(exemplosOpenUI)) {
            expect(erroInterfaceOpenUI('```openui\n' + codigo + '\n```')).toBeNull();
        }
        for (const codigo of [
            'root = Stack([Inventado("teste")])',
            'root = Stack([])\nroot = Stack([])',
            'root = Stack([ausente])',
            'root = Stack([CardHeader(title: "teste")])',
        ]) {
            expect(erroInterfaceOpenUI('```openui\n' + codigo + '\n```')).not.toBeNull();
        }
    });

    test('seleciona controles oficiais em pedidos naturais sem mencionar OpenUI', () => {
        expect(instrucoesOpenUIParaPedido('I need a hotel with a modern design in Paris'))
            .toContain('VisualCardBlock(');
        expect(instrucoesOpenUIParaPedido('Make a finance dashboard for the Q4 budget')).toContain('BarChart(');
        expect(instrucoesOpenUIParaPedido('Help me plan my next vacation')).toContain('Form(');
        expect(instrucoesOpenUIParaPedido('me mostra uma linha do tempo do rpg do cellbit')).toContain('StepsItem(');
        expect(erroInterfaceOpenUI('```openui\nroot = Painel([])\n```')).not.toBeNull();
    });

    test('usa os valores enviados pelo formulário sem abrir outro formulário de preferências', () => {
        const instrucao = instrucoesOpenUIParaPedido('Planejar viagem\nMonte um roteiro.\n' +
            'Valores do formulário: {"destino":"Lisboa","adultos":2}');
        expect(instrucao).toContain('VisualCardBlock(');
        expect(instrucao).not.toContain('Form(name:');
        expect(instrucao).toContain('Não reapresente o formulário');
    });
    test('mantém os valores e a pergunta do histórico sem código nem execução', () => {
        const codigo =
            'Antes\n```openui\nroot = Painel([grafico, pergunta])\n' +
            'grafico = Grafico("Resultados", ["A", "B"], [10, 20])\n' +
            'pergunta = Pergunta("Qual prefere?")\n```\nDepois';
        const descricao = descreverInterfacesAnteriores(codigo);
        expect(descricao).toContain('Gráfico Resultados: A: 10, B: 20.');
        expect(descricao).toContain('Pergunta feita: Qual prefere?');
        expect(descricao).toContain('Antes');
        expect(descricao).toContain('Depois');
        expect(descricao).not.toContain('```');
        expect(descricao).not.toContain('root =');
    });
    test('não envia exemplos de interfaces em respostas a formulários ou pedidos para parar', () => {
        for (const pedido of [
            'PARA',
            'Que isso para de repetir',
            'Qual prefere?\nB',
            'Teste',
            'Não quero interfaces. Quanto é 3 + 3?',
            'Sem gráficos, responda em texto.',
        ]) {
            expect(instrucoesOpenUIParaPedido(pedido)).not.toContain('root = Stack');
        }
        expect(instrucoesOpenUIParaPedido('Mostre um gráfico')).toContain('root = Stack');
        expect(instrucoesOpenUIParaPedido('Quero testar a opneui')).toContain('root = Stack');
    });

    test('mantém o formato em pedidos de continuidade sem ativar interfaces em outros assuntos', () => {
        const anteriores = ['Quero testar a OpenUI', 'Era para mostrar aqui no chat', 'Você tem sim acesso'];
        expect(instrucoesOpenUIParaPedido('Ent usa', anteriores)).toContain('root = Stack');
        expect(instrucoesOpenUIParaPedido('Então mostra', anteriores)).toContain('root = Stack');
        for (const pedido of [
            'Quanto é 3 + 3?', 'PARA', 'Sem interfaces, use texto', 'Qual prefere?\nB', 'Faz uma conta', 'Use Bun',
        ]) {
            expect(instrucoesOpenUIParaPedido(pedido, anteriores)).not.toContain('root = Stack');
        }
        expect(instrucoesOpenUIParaPedido('Use Bun', ['Quanto é 3 + 3?'])).not.toContain('root = Stack');
        expect(instrucoesOpenUIParaPedido('Ent usa', ['Não quero OpenUI'])).not.toContain('root = Stack');
        expect(instrucoesOpenUIParaPedido('Ent usa', ['OpenUI', 'Oi', 'Olá', 'Quanto é 2 + 2?']))
            .not.toContain('root = Stack');
    });

    test('retoma exemplos pela última interface e mantém o catálogo disponível em todos os turnos', () => {
        const anterior = '```openui\nroot = Painel([total])\ntotal = Indicador("Pedidos", "42")\n```';
        for (const pedido of ['me da mais exemplos', 'Mais exemplos', 'mostre outros exemplos']) {
            expect(instrucoesOpenUIParaPedido(pedido, ['Ent usa'], anterior)).toContain('root = Stack');
            expect(instrucoesOpenUIParaPedido(pedido, ['Quero OpenUI'])).toContain('root = Stack');
            expect(instrucoesOpenUIParaPedido(pedido)).not.toContain('root = Stack');
        }
        for (const pedido of ['PARA', 'Quanto é 2 + 2?', 'Sem interfaces, use texto', 'Qual prefere?\nB']) {
            const instrucao = instrucoesOpenUIParaPedido(pedido, [], anterior);
            expect(instrucao).not.toContain('root = Stack');
            expect(instrucao).toContain('interfaces');
        }
    });

    test('identifica cópias entre turnos preservando pedidos explícitos de repetição e novos dados', () => {
        const anterior = '```openui\nroot = Painel([total])\ntotal = Indicador("Pedidos", "42")\n```';
        expect(repeteInterfaceAnterior(anterior, anterior, 'PARA')).toBe(true);
        expect(repeteInterfaceAnterior(anterior, anterior, 'Repita a interface')).toBe(false);
        expect(repeteInterfaceAnterior(anterior.replace('42', '43'), anterior, 'Atualize os pedidos')).toBe(false);
        expect(repeteInterfaceAnterior('Certo, parei.', anterior, 'PARA')).toBe(false);
    });
    test('renderiza componentes definidos pela Selene', () => {
        const codigo =
            'root = Painel([titulo, grafico, pergunta])\n' +
            'titulo = Texto("Comparação")\n' +
            'grafico = Grafico("Resultados", ["A", "B"], [10, 20])\n' +
            'pergunta = Pergunta("Qual opção prefere?")';
        const html = renderToString(createElement(InterfaceOpenUI, { codigo, gerando: false }));
        expect(html).toContain('Comparação');
        expect(html).toContain('Resultados');
        expect(html).toContain('Qual opção prefere?');
    });
});
