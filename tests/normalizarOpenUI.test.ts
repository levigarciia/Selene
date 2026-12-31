import { expect, test } from 'bun:test';
import { normalizarCodigoOpenUI, normalizarRespostaOpenUI } from '../shared/normalizarOpenUI';

test('converte nomes conhecidos em posições sem alterar objetos de ação nem textos', () => {
    const codigo = 'root = Stack([CardHeader(subtitle="B", title="A"), ' +
        'Button(label: "Enviar", action: {type:"continue_conversation",context:"CardHeader(title: texto)"})])';
    const normalizado = normalizarCodigoOpenUI(codigo);
    expect(normalizado).toContain('CardHeader("A", "B")');
    expect(normalizado).toContain('Button("Enviar", {type:"continue_conversation",context:"CardHeader(title: texto)"})');
    expect(normalizarRespostaOpenUI('Antes\n```openui\n' + codigo + '\n```\nDepois'))
        .toBe('Antes\n```openui\n' + normalizado + '\n```\nDepois');
});

test('preserva argumentos desconhecidos, duplicados e chamadas incompletas para a validação rejeitar', () => {
    for (const codigo of ['CardHeader(naoExiste: "A")', 'CardHeader(title: "A", title: "B")',
        'CardHeader(title: "A"', 'TextContent("a, b (c)")']) {
        expect(normalizarCodigoOpenUI(codigo)).toBe(codigo);
    }
});

test('aplica o valor padrão do schema ao primeiro argumento omitido de textos', () => {
    expect(normalizarCodigoOpenUI('BoldText("Hotel", "Centro")'))
        .toBe('BoldText("text", "Hotel", "Centro")');
    expect(normalizarCodigoOpenUI('BoldText(variant: "errado", value: "Hotel")'))
        .toBe('BoldText("errado", "Hotel")');
    expect(normalizarCodigoOpenUI('Button("Enviar", variant: "secondary")'))
        .toBe('Button("Enviar", null, "secondary")');
    expect(normalizarCodigoOpenUI('BoldText("Hotel", "Centro", "Design moderno")'))
        .toBe('BoldText("text", "Hotel", "Centro\\nDesign moderno")');
    expect(normalizarCodigoOpenUI('TextContent("Spa", "Piscina", "Restaurante")'))
        .toBe('TextContent("Spa\\nPiscina\\nRestaurante")');
});

test('converte tabelas por linhas sem perder dados nem aceitar quantidades incompatíveis', () => {
    expect(normalizarCodigoOpenUI('Table(columns: [Col("Área", "string"), Col("Valor", "number")], ' +
        'rows: [["Vendas", 42], ["Produto", 70]])'))
        .toBe('Table([Col("Área", ["Vendas","Produto"], "string"), Col("Valor", [42,70], "number")])');
    const invalida = 'Table(columns: [Col("Área", "string")], rows: [["Vendas", 42]])';
    expect(normalizarCodigoOpenUI(invalida)).toBe(invalida);
});

test('preserva o conteúdo e a direção de uma chamada encadeada de Stack', () => {
    expect(normalizarCodigoOpenUI('Stack(null, "row")([TextContent("A"), TextContent("B")])'))
        .toBe('Stack([TextContent("A"), TextContent("B")], "row")');
});
