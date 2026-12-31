import { expect, test } from 'bun:test';
import { separarBlocosOpenUI } from '../shared/blocosOpenUI';
import { erroInterfaceOpenUI } from '../shared/openui';
import { normalizarRespostaOpenUI } from '../shared/normalizarOpenUI';

const codigo = 'root = Stack([Card([CardHeader("Hotéis modernos")])])';

test('reconhece interfaces em blocos abertos sem depender da etiqueta exata', () => {
    for (const linguagem of ['openui', 'OpenUI', 'openui-lang', '', 'text', 'javascript']) {
        const texto = 'Seleção de hotéis:\n\n```' + linguagem + '\n' + codigo;
        const partes = separarBlocosOpenUI(texto);
        expect(partes.at(-1)).toEqual({ tipo: 'interface', conteudo: codigo, aberto: true });
        expect(normalizarRespostaOpenUI(texto)).toContain('```openui\n' + codigo);
        expect(erroInterfaceOpenUI(texto)).toBeNull();
    }
});

test('preserva Markdown e código comum, inclusive exemplos em outras linguagens', () => {
    for (const texto of ['Texto simples.', '```js\nconsole.log("root = Stack([])");\n```',
        '```python\nroot = Stack([])\n```']) {
        expect(separarBlocosOpenUI(texto).every((parte) => parte.tipo === 'texto')).toBe(true);
        expect(normalizarRespostaOpenUI(texto)).toBe(texto);
    }
});

test('reconhece programa sem cerca e diferencia um bloco fechado durante a geração', () => {
    expect(separarBlocosOpenUI('Aqui está:\n' + codigo).at(-1)?.tipo).toBe('interface');
    expect(separarBlocosOpenUI('```openui\n' + codigo + '\n```').at(-1)?.aberto).toBe(false);
    expect(erroInterfaceOpenUI('```\nroot = Stack([Inventado()])\n```')).not.toBeNull();
});
