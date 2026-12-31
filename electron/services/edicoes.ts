import { z } from 'zod';

const texto = z.string().min(1).max(30000);
const par = z.object({ anterior: texto, novo: z.string().max(200000) }).strict();
export const esquemaEditar = z.union([
    par.extend({ caminho: texto }),
    z.object({ caminho: texto, edicoes: z.array(par).min(1).max(50) }).strict(),
]);
type Edicao = z.infer<typeof par>;

function sugestao(original: string, anterior: string, novo: string) {
    if (novo.trim() && original.includes(novo)) return 'O novo trecho já existe. Confira se a edição foi aplicada.';
    const palavras = new Set(anterior.slice(0, 500).match(/[\p{L}\d_]+/gu));
    let melhor = 0;
    let dica = '';
    for (const [i, linha] of original.split('\n').entries()) {
        const termos = new Set(linha.slice(0, 300).match(/[\p{L}\d_]+/gu));
        let pontos = 0;
        for (const termo of termos) if (palavras.has(termo)) pontos++;
        const peso = pontos / (termos.size + palavras.size || 1);
        if (peso > melhor) {
            melhor = peso;
            dica = `Possível trecho na linha ${i + 1}: ${linha.slice(0, 300)}`;
        }
    }
    return dica || 'Leia o trecho antes de tentar novamente.';
}

function localizar(original: string, { anterior, novo }: Edicao) {
    const erro = 'O trecho anterior deve existir exatamente uma vez no arquivo.';
    const exato = original.indexOf(anterior);
    if (exato >= 0) {
        if (original.indexOf(anterior, exato + 1) >= 0) throw new Error(erro + ' Inclua mais contexto.');
        return { inicio: exato, fim: exato + anterior.length, novo };
    }
    // Só flexibiliza espaços finais em linhas inteiras. Nunca adivinha a indentação.
    const linhas = original.split('\n');
    const busca = anterior.split('\n');
    const numeradas = busca.length > 1 && busca.every((l, i) => /^\d+: /.test(l) &&
        Number(l.split(':', 1)[0]) === Number(busca[0].split(':', 1)[0]) + i);
    if (numeradas && /^\d+: /m.test(novo)) throw new Error('Remova a numeração de leitura dos dois trechos.');
    const alvo = busca.map(l => (numeradas ? l.replace(/^\d+: /, '') : l).trimEnd());
    let posicao = 0;
    let encontrado;
    if (alvo.some(Boolean)) {
        for (let i = 0; i <= linhas.length - alvo.length; i++) {
            if (alvo.every((l, j) => linhas[i + j].trimEnd() === l)) {
                if (encontrado) throw new Error(erro + ' Inclua mais contexto.');
                const fim = posicao + linhas.slice(i, i + alvo.length).join('\n').length;
                encontrado = { inicio: posicao, fim, novo };
            }
            posicao += linhas[i].length + 1;
        }
    }
    if (!encontrado) throw new Error(erro + ' ' + sugestao(original, anterior, novo));
    return encontrado;
}

export function editarTexto(original: string, edicoes: Edicao[]) {
    // Mantém offsets no arquivo original, inclusive se houver mistura de LF e CRLF.
    const lf = original.replace(/\r\n/g, '\n');
    const quebras = [...lf.matchAll(/\n/g)].map(m => m.index);
    const offsets = [0];
    for (const m of original.matchAll(/\r?\n/g)) offsets.push(m.index + m[0].length);
    function converter(pos: number) {
        let linha = 0;
        while (linha < quebras.length && quebras[linha] < pos) linha++;
        return offsets[linha] + pos - (linha ? quebras[linha - 1] + 1 : 0);
    }
    const partes = edicoes.map(({ anterior, novo }) => {
        const trecho = localizar(lf, { anterior: anterior.replace(/\r\n/g, '\n'), novo });
        const inicio = converter(trecho.inicio);
        const fim = converter(trecho.fim);
        const quebra = original.slice(inicio).match(/\r?\n/)?.[0] ?? original.match(/\r?\n/)?.[0] ?? '\n';
        return { inicio, fim, novo: novo.replace(/\r?\n/g, quebra) };
    }).sort((a, b) => a.inicio - b.inicio);
    let cursor = 0;
    let conteudo = '';
    for (const parte of partes) {
        if (parte.inicio < cursor) throw new Error('Edições sobrepostas. Combine os trechos em uma edição.');
        conteudo += original.slice(cursor, parte.inicio) + parte.novo;
        cursor = parte.fim;
    }
    conteudo += original.slice(cursor);
    if (conteudo === original) throw new Error('A edição não altera o arquivo.');
    return conteudo;
}

export function avisoReescrita(original: string, novo: string) {
    if (original.length < 4000) return '';
    const antes = original.split('\n');
    const depois = novo.split('\n');
    const contagem = new Map<string, number>();
    for (const l of antes) contagem.set(l, (contagem.get(l) ?? 0) + 1);
    let iguais = 0;
    for (const l of depois) {
        const n = contagem.get(l) ?? 0;
        if (n) { iguais++; contagem.set(l, n - 1); }
    }
    const proporcao = iguais / Math.max(antes.length, depois.length);
    return proporcao >= 0.8 ? ` ${Math.round(proporcao * 100)}% de linhas em comum. Prefira editar_arquivo.` : '';
}

/** Compara argumentos serializados, usando a mesma aproximação de bytes do orçamento de contexto. */
export function economiaEdicao(ferramenta: string, argumentos: object, arquivos: { caminho: string; conteudo: string }[]) {
    const bytes = (valor: object) => Buffer.byteLength(JSON.stringify(valor));
    const diferenca = arquivos.reduce((total, arquivo) => total + bytes(arquivo), 0) - bytes(argumentos);
    return diferenca > 1 ? ` ${ferramenta}: ~${Math.round(diferenca / 2)} tokens poupados na saída (estimativa).` : '';
}
