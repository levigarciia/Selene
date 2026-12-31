export interface BlocoRespostaVisual {
    tipo: 'texto' | 'interface';
    conteudo: string;
    aberto: boolean;
}

const raizVisual = /^\s*root\s*=\s*(?:Stack|Painel)\s*\(/m;

/** Reconhece a saída visual em blocos identificados, blocos genéricos e programas sem cerca. */
export function separarBlocosOpenUI(texto: string): BlocoRespostaVisual[] {
    const blocos: BlocoRespostaVisual[] = [];
    let inicio = 0;
    for (const parte of texto.matchAll(/(```|~~~)([^\n`]*)\r?\n([\s\S]*?)(?:\1|$)/g)) {
        const linguagem = parte[2].trim().toLowerCase();
        const visual = /^openui(?:-lang)?$/.test(linguagem) ||
            /^(?:|text|plaintext|javascript|js|typescript|ts)$/.test(linguagem) && raizVisual.test(parte[3]);
        if (!visual) continue;
        if (parte.index! > inicio) blocos.push({ tipo: 'texto', conteudo: texto.slice(inicio, parte.index), aberto: false });
        blocos.push({ tipo: 'interface', conteudo: parte[3], aberto: !parte[0].endsWith(parte[1]) });
        inicio = parte.index! + parte[0].length;
    }
    const restante = texto.slice(inicio);
    const raiz = /^\s*root\s*=\s*(?:Stack|Painel)\s*\(/m.exec(restante);
    if (raiz && !restante.slice(0, raiz.index).includes('```') && !restante.slice(0, raiz.index).includes('~~~')) {
        if (raiz.index) blocos.push({ tipo: 'texto', conteudo: restante.slice(0, raiz.index), aberto: false });
        blocos.push({ tipo: 'interface', conteudo: restante.slice(raiz.index), aberto: true });
    } else if (restante) blocos.push({ tipo: 'texto', conteudo: restante, aberto: false });
    return blocos;
}
