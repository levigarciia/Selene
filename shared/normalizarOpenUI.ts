import especificacao from './openui.spec.json';
import { separarBlocosOpenUI } from './blocosOpenUI';

function separarArgumentos(texto: string): string[] {
    const partes: string[] = [];
    let inicio = 0;
    let profundidade = 0;
    let aspas = '';
    for (let indice = 0; indice < texto.length; indice++) {
        const caractere = texto[indice];
        if (aspas) {
            if (caractere === '\\') indice++;
            else if (caractere === aspas) aspas = '';
            continue;
        }
        if (caractere === '"' || caractere === "'") aspas = caractere;
        else if ('([{'.includes(caractere)) profundidade++;
        else if (')]}'.includes(caractere)) profundidade--;
        else if (caractere === ',' && profundidade === 0) {
            partes.push(texto.slice(inicio, indice).trim());
            inicio = indice + 1;
        }
    }
    const ultima = texto.slice(inicio).trim();
    if (ultima) partes.push(ultima);
    return partes;
}

/** Converte argumentos nomeados conhecidos para posições, preservando valores e recusando nomes desconhecidos. */
export function normalizarCodigoOpenUI(codigo: string, nivel = 0): string {
    if (codigo.length > 100000 || nivel > 64) return codigo;
    const definicoes = especificacao.schema.$defs as Record<string, { properties?: Record<string, unknown> }>;
    let resultado = '';
    for (let indice = 0; indice < codigo.length;) {
        if (codigo[indice] === '"' || codigo[indice] === "'") {
            const inicio = indice++;
            const aspas = codigo[inicio];
            while (indice < codigo.length) {
                if (codigo[indice] === '\\') indice += 2;
                else if (codigo[indice++] === aspas) break;
            }
            resultado += codigo.slice(inicio, indice);
            continue;
        }
        const chamada = /^([A-Z]\w*)\s*\(/.exec(codigo.slice(indice));
        if (!chamada) { resultado += codigo[indice++]; continue; }
        const inicio = indice + chamada[0].length;
        let fim = inicio;
        let profundidade = 1;
        let aspas = '';
        for (; fim < codigo.length; fim++) {
            const caractere = codigo[fim];
            if (aspas) {
                if (caractere === '\\') fim++;
                else if (caractere === aspas) aspas = '';
            } else if (caractere === '"' || caractere === "'") aspas = caractere;
            else if (caractere === '(') profundidade++;
            else if (caractere === ')' && --profundidade === 0) break;
        }
        if (profundidade !== 0) return resultado + codigo.slice(indice);
        const argumentos = separarArgumentos(normalizarCodigoOpenUI(codigo.slice(inicio, fim), nivel + 1));
        const continuacao = /^\s*\(\s*\[/.exec(codigo.slice(fim + 1));
        if (chamada[1] === 'Stack' && argumentos[0] === 'null' && continuacao) {
            const abertura = fim + 1 + codigo.slice(fim + 1).indexOf('(');
            const fechamento = fecharChamada(codigo, abertura + 1);
            if (fechamento !== null) {
                argumentos[0] = normalizarCodigoOpenUI(codigo.slice(abertura + 1, fechamento).trim(), nivel + 1);
                fim = fechamento;
            }
        }
        const tabela = chamada[1] === 'Table' ? normalizarTabela(argumentos) : null;
        if (tabela) {
            resultado += 'Table(' + tabela + ')';
            indice = fim + 1;
            continue;
        }
        const nomeados = argumentos.map((argumento) => /^(\w+)\s*[:=]\s*([\s\S]+)$/.exec(argumento));
        const nomes = Object.keys(definicoes[chamada[1]]?.properties ?? {});
        const preenchidos = new Map<string, string>();
        let proximaPosicao = 0;
        let valido = nomes.length > 0;
        for (const [posicao, argumento] of argumentos.entries()) {
            const parte = nomeados[posicao];
            const nome = parte ? parte[1] : nomes[proximaPosicao++];
            if (!nomes.includes(nome) || preenchidos.has(nome)) { valido = false; break; }
            preenchidos.set(nome, parte ? parte[2] : argumento);
        }
        if (argumentos.length && nomeados.some(Boolean) && valido) {
            const ultimo = Math.max(...[...preenchidos.keys()].map((nome) => nomes.indexOf(nome)));
            const posicionais = nomes.slice(0, ultimo + 1).map((nome) =>
                preenchidos.get(nome) ?? 'null');
            resultado += chamada[1] + '(' + posicionais.join(', ') + ')';
        } else {
            const primeira = definicoes[chamada[1]]?.properties?.[nomes[0]] as
                { default?: unknown; enum?: unknown[] } | undefined;
            if (!nomeados.some(Boolean) && primeira?.default !== undefined && primeira.enum) {
                try {
                    const valor = JSON.parse(argumentos[0]);
                    if (typeof valor === 'string' && !primeira.enum.includes(valor)) {
                        argumentos.unshift(JSON.stringify(primeira.default));
                    }
                } catch {}
            }
            if (!nomeados.some(Boolean)) normalizarTextos(chamada[1], argumentos);
            if (chamada[1] === 'IconText' && argumentos[0]?.startsWith('"')) {
                argumentos[0] = 'Icon(' + argumentos[0] + ')';
            }
            resultado += chamada[1] + '(' + argumentos.join(', ') + ')';
        }
        indice = fim + 1;
    }
    return resultado;
}

function fecharChamada(codigo: string, inicio: number): number | null {
    let profundidade = 1;
    let aspas = '';
    for (let indice = inicio; indice < codigo.length; indice++) {
        const caractere = codigo[indice];
        if (aspas) {
            if (caractere === '\\') indice++;
            else if (caractere === aspas) aspas = '';
        } else if (caractere === '"' || caractere === "'") aspas = caractere;
        else if (caractere === '(') profundidade++;
        else if (caractere === ')' && --profundidade === 0) return indice;
    }
    return null;
}

function normalizarTabela(argumentos: string[]): string | null {
    if (argumentos.length !== 2) return null;
    const colunas = argumentos.find((argumento) => /^columns\s*[:=]/.test(argumento))
        ?.replace(/^columns\s*[:=]\s*/, '');
    const linhas = argumentos.find((argumento) => /^(?:children|rows)\s*[:=]/.test(argumento))
        ?.replace(/^(?:children|rows)\s*[:=]\s*/, '');
    if (!colunas?.startsWith('[') || !linhas) return null;
    try {
        const dados: unknown = JSON.parse(linhas);
        const definicoes = separarArgumentos(colunas.slice(1, -1));
        if (!Array.isArray(dados) || !dados.every((linha) => Array.isArray(linha) &&
            linha.length === definicoes.length)) return null;
        const transformadas = definicoes.map((definicao, indice) => {
            const chamada = /^Col\(([\s\S]*)\)$/.exec(definicao);
            if (!chamada) throw new Error('Coluna inválida.');
            const [titulo] = separarArgumentos(chamada[1]);
            if (typeof JSON.parse(titulo) !== 'string') throw new Error('Título inválido.');
            const valores = dados.map((linha) => linha[indice]);
            const tipo = valores.every((valor) => typeof valor === 'number') ? 'number' : 'string';
            return 'Col(' + titulo + ', ' + JSON.stringify(valores) + ', "' + tipo + '")';
        });
        return '[' + transformadas.join(', ') + ']';
    } catch { return null; }
}

function normalizarTextos(nome: string, argumentos: string[]): void {
    if (!['TextContent', 'BoldText', 'Text'].includes(nome)) return;
    try {
        const valores = argumentos.map((argumento) => JSON.parse(argumento) as unknown);
        if (!valores.every((valor) => typeof valor === 'string')) return;
        if (nome === 'TextContent' && valores.length > 1 &&
            !['small', 'default', 'large', 'small-heavy', 'large-heavy'].includes(valores[1] as string)) {
            argumentos.splice(0, argumentos.length, JSON.stringify(valores.join('\n')));
        }
        if ((nome === 'Text' || nome === 'BoldText') && valores.length === 4 &&
            !['text', 'number', 'metric'].includes(valores[3] as string)) {
            argumentos.splice(2, 2, JSON.stringify([valores[2], valores[3]].join('\n')));
        }
    } catch {}
}

/** Normaliza somente os blocos visuais, mantendo o restante da resposta intacto. */
export function normalizarRespostaOpenUI(texto: string): string {
    return separarBlocosOpenUI(texto).map((bloco) => bloco.tipo === 'interface'
        ? '```openui\n' + normalizarCodigoOpenUI(bloco.conteudo).trimEnd() + '\n```'
        : bloco.conteudo).join('');
}
