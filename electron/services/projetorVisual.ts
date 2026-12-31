import { catalogoModelos, encontrarModeloLocal, type ModeloCatalogo } from '../../shared/catalogo';
import type { Modelo } from '../../shared/contratos';
import { baixarGguf } from './downloadModelos';

/** Prepara os complementos de modelos reconhecidos no catálogo, preservando projetores importados pelo usuário. */
export async function prepararComplemento(
    tipo: 'adaptador' | 'projetorVisual',
    raiz: string,
    modelo: Modelo,
    sinal: AbortSignal,
    progresso: (fase: 'baixando' | 'verificando', recebido: number, total: number) => void,
    transferir: (url: string, opcoes: { signal: AbortSignal }) => Promise<Response> = fetch,
    itens: ModeloCatalogo[] = catalogoModelos,
): Promise<string | undefined> {
    sinal.throwIfAborted();
    if (tipo === 'projetorVisual' && modelo.projetorVisual) return modelo.projetorVisual;
    const item = itens.find((item) => encontrarModeloLocal(item, [modelo]));
    if (!item?.[tipo]) return undefined;
    const sufixo = tipo === 'adaptador' ? 'lora' : 'mmproj';
    const arquivo = item[tipo];
    const chave = item.adaptador ? arquivo.sha256 : item.id;
    const complemento = { ...item, ...arquivo, id: `${chave}.${sufixo}` };
    return baixarGguf(
        raiz,
        complemento,
        sinal,
        (fase, recebido) => progresso(fase, recebido, complemento.tamanho),
        transferir,
    );
}

export const prepararProjetorVisual = prepararComplemento.bind(null, 'projetorVisual');
export const prepararAdaptador = prepararComplemento.bind(null, 'adaptador');
