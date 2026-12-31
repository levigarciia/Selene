import { lstat, mkdir, readFile, readdir, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import { executarProcesso } from './processos';
import type { Conversa } from '../../shared/contratos';
import { esquemaPlano } from '../../shared/atividade';
import { avisoReescrita, economiaEdicao, editarTexto, esquemaEditar } from './edicoes';
import { prepararPatch } from './patch';
import { gravarAtomico } from './arquivosSeguros';
import { esquemaComputador, ferramentaComputador, type ServicoComputador } from '../../shared/computador';
import {
    esquemaPesquisaWeb,
    esquemaLeituraWeb,
    esquemaNavegador,
    ferramentasPesquisa,
    ferramentaNavegador,
    type ServicoWeb,
} from '../../shared/web';
import { ferramentasMemoria, nomesFerramentasMemoria } from '../../shared/memoria';
import type { Memorias } from './memorias';
import { buscarConversas, esquemaBuscaConversas, ferramentaBuscaConversas } from '../../shared/buscaConversas';
import { esquemaUrlPullRequest, vincularPullRequest, desvincularPullRequest } from '../../shared/pullRequests';
import { lerPullRequest } from './repositorio';

const texto = z.string().min(1).max(30000);
const esquemaLer = z.object({ caminho: texto, inicio: z.number().int().min(1).default(1) });
const esquemaListar = z.object({ caminho: texto.default('.') });
const esquemaEscrever = z.object({
    caminho: texto, conteudo: z.string().max(200000), substituirTudo: z.boolean().optional(),
});
const esquemaTerminal = z.object({ comando: texto, pasta: texto.default('.') });
const esquemaPatch = z.object({ patch: z.string().min(1).max(200000) });

function definir(nome: string, descricao: string, properties: object, required: string[]) {
    return {
        type: 'function',
        function: {
            name: nome,
            description: descricao,
            parameters: { type: 'object', properties, required, additionalProperties: false },
        },
    };
}

export const ferramentas = [
    definir(
        'vincular_pull_request',
        'Registra um PR na conversa atual. Chame imediatamente após criar um PR ou começar a trabalhar em um ' +
            'PR existente, mesmo se ele foi criado pelo terminal. Verifica o PR no GitHub e evita vínculos duplicados.',
        { url: { type: 'string' } },
        ['url'],
    ),
    definir('listar_pull_requests', 'Lista os PRs vinculados à conversa atual, incluindo URL e último estado consultado.',
        {}, []),
    definir('desvincular_pull_request', 'Remove o vínculo de um PR com esta conversa. O PR continua existindo no GitHub.',
        { url: { type: 'string' } }, ['url']),
    definir(
        'apply_patch',
        'Edite arquivos com patch contextual. Fora do acesso completo, requer aprovação individual. ' +
            'Envie patch entre *** Begin Patch e *** End Patch. ' +
            'Use *** Add File: caminho com linhas +, *** Delete File: caminho, ou *** Update File: caminho. ' +
            'Em Update, use @@ antes de cada trecho, espaço para contexto, menos para remover e + para adicionar. ' +
            'Aceita @@ contexto, *** End of File e *** Move to: destino antes dos trechos. ' +
            'Envie contexto exato e único, sem números de linha. Cada caminho pode aparecer uma vez. ' +
            'Exemplo: *** Begin Patch\n*** Update File: arquivo.txt\n@@\n-antigo\n+novo\n*** End Patch',
        { patch: { type: 'string' } },
        ['patch'],
    ),
    definir(
        'listar_arquivos',
        'Lista a pasta indicada ou a pasta de trabalho.',
        { caminho: { type: 'string' } },
        [],
    ),
    definir(
        'ler_arquivo',
        'Lê até 400 linhas numeradas.',
        {
            caminho: { type: 'string' },
            inicio: { type: 'integer', minimum: 1 },
        },
        ['caminho'],
    ),
    definir(
        'escrever_arquivo',
        'Cria arquivos. Para sobrescrever ≥4000 caracteres, exija substituirTudo=true. Prefira editar_arquivo.',
        {
            caminho: { type: 'string' },
            substituirTudo: { type: 'boolean' },
            conteudo: { type: 'string' },
        },
        ['caminho', 'conteudo'],
    ),
    definir(
        'editar_arquivo',
        'Use anterior/novo ou edicoes com pares únicos no original, sem números de linha.',
        {
            caminho: { type: 'string' },
            anterior: { type: 'string' },
            novo: { type: 'string' },
            edicoes: { type: 'array', minItems: 1, maxItems: 50, items: {
                type: 'object', properties: { anterior: { type: 'string' }, novo: { type: 'string' } },
                required: ['anterior', 'novo'], additionalProperties: false,
            } },
        },
        ['caminho'],
    ),
    definir(
        'executar_terminal',
        'Executa PowerShell no Windows. Limite de 60 segundos. Fora do acesso completo, requer aprovação individual. ' +
            'A pasta aceita caminho absoluto quando o acesso completo está ativado.',
        {
            comando: { type: 'string' },
            pasta: { type: 'string' },
        },
        ['comando'],
    ),
    definir(
        'atualizar_plano',
        'Registra os objetivos do trabalho e atualiza seu progresso. Envie o plano completo a cada atualização. ' +
            'Use resultados a alcançar, sem listar cada comando, leitura ou caminho de arquivo. ' +
            'Mantenha no máximo um objetivo em andamento e conclua apenas objetivos realizados.',
        {
            etapas: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        descricao: { type: 'string' },
                        estado: { type: 'string', enum: ['pendente', 'em andamento', 'concluida'] },
                    },
                    required: ['descricao', 'estado'],
                },
            },
        },
        ['etapas'],
    ),
];

/**
 * Oferece pesquisa nos dois modos; memória e busca em conversas somente no Chat; arquivos, terminal, navegador e
 * computador somente no Code.
 */
export function obterFerramentas(
    modo: Conversa['modo'],
    webDisponivel: boolean,
    computadorDisponivel = false,
    memoriaDisponivel = false,
    conversasDisponiveis = false,
) {
    const pesquisa = webDisponivel ? ferramentasPesquisa : [];
    return modo === 'code' ? [...ferramentas, ...pesquisa, ...(webDisponivel ? [ferramentaNavegador] : []),
        ...(computadorDisponivel ? [ferramentaComputador] : [])] :
        [
            ...pesquisa,
            ...(memoriaDisponivel ? ferramentasMemoria : []),
            ...(conversasDisponiveis ? [ferramentaBuscaConversas] : []),
        ];
}

async function resolverExistente(caminho: string): Promise<string> {
    try {
        return await realpath(caminho);
    } catch (erro) {
        if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
        const pai = dirname(caminho);
        if (pai === caminho) throw erro;
        return join(await resolverExistente(pai), relative(pai, caminho));
    }
}

/** Resolve o caminho real aplicando o limite da pasta de trabalho somente sem acesso completo. */
export async function resolverCaminho(caminho: string, projeto: string, acessoCompleto: boolean): Promise<string> {
    const raiz = await realpath(projeto);
    const absoluto = resolve(raiz, caminho);
    const existente = await lstat(absoluto).catch((erro: NodeJS.ErrnoException) => {
        if (erro.code !== 'ENOENT') throw erro;
        return null;
    });
    if (existente?.isSymbolicLink()) await realpath(absoluto);
    if (!acessoCompleto && existente?.isFile() && existente.nlink > 1) {
        throw new Error('Arquivo com vínculos físicos não pode ser acessado no modo restrito.');
    }
    const destino = await resolverExistente(absoluto);
    const caminhoRelativo = relative(raiz, destino);
    if (
        !acessoCompleto &&
        (isAbsolute(caminhoRelativo) || caminhoRelativo === '..' || caminhoRelativo.startsWith(`..${sep}`))
    ) {
        throw new Error(
            'O caminho está fora da pasta de trabalho. Peça ao usuário para ativar acesso completo nesta conversa.',
        );
    }
    return destino;
}

async function lerTexto(caminho: string): Promise<string> {
    const metadados = await stat(caminho);
    if (!metadados.isFile() || metadados.size > 2000000) throw new Error('Selecione um arquivo de texto de até 2 MB.');
    const conteudo = await readFile(caminho, 'utf8');
    if (conteudo.includes('\0')) throw new Error('O arquivo contém dados binários.');
    return conteudo;
}

export type FerramentaPreparada = {
    argumentos: Record<string, unknown>;
    aprovacao: boolean;
    previa: string;
    executar: (sinal: AbortSignal) => Promise<string>;
    /** Conteúdo antes e depois de cada arquivo que a ação escreve, para o card de alterações do turno. */
    alteracoes?: { caminho: string; antes: string | null; depois: string | null }[];
};

/** Prepara uma ação validada e sua prévia antes de qualquer efeito no computador. */
export async function prepararFerramenta(
    nome: string,
    entrada: unknown,
    conversa: Conversa,
    web?: ServicoWeb,
    computador?: ServicoComputador,
    memorias?: Memorias,
    conversas?: () => readonly Conversa[],
): Promise<FerramentaPreparada> {
    if (nome === 'listar_pull_requests' || nome === 'desvincular_pull_request') {
        if (conversa.modo !== 'code') throw new Error('Pull requests pertencem às conversas Code.');
        const argumentos = nome === 'listar_pull_requests' ? z.object({}).strict().parse(entrada)
            : z.object({ url: esquemaUrlPullRequest }).parse(entrada);
        return {
            argumentos, aprovacao: false, previa: nome === 'listar_pull_requests' ? 'PRs da conversa' : 'Remover vínculo',
            executar: async () => {
                if ('url' in argumentos) desvincularPullRequest(conversa, argumentos.url as string);
                return JSON.stringify({ pullRequests: conversa.pullRequests ?? [] });
            },
        };
    }
    if (nome === 'vincular_pull_request') {
        if (conversa.modo !== 'code') throw new Error('Pull requests pertencem às conversas Code.');
        const argumentos = z.object({ url: esquemaUrlPullRequest }).parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: argumentos.url,
            executar: async () => {
                const pr = await lerPullRequest(
                    conversa.pastaRepositorio ?? conversa.projeto ?? conversa.pastaTrabalho ?? '.', argumentos.url);
                conversa.pullRequests = conversa.pullRequests?.map((item) =>
                    item.url.toLowerCase() === argumentos.url.toLowerCase() ? pr : item);
                const novo = vincularPullRequest(conversa, pr.url);
                conversa.pullRequests = conversa.pullRequests!.map((item) =>
                    item.url.toLowerCase() === pr.url.toLowerCase() ? pr : item);
                return JSON.stringify({
                    url: pr.url, numero: pr.numero, repositorio: pr.repositorio,
                    estado: pr.estado, jaVinculado: !novo,
                });
            },
        };
    }
    if (nome === 'buscar_conversas') {
        if (conversa.modo !== 'chat') throw new Error('A busca em conversas está disponível somente no modo Chat.');
        if (!conversas) throw new Error('Busca em conversas indisponível.');
        const argumentos = esquemaBuscaConversas.parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: argumentos.consulta,
            executar: async () => buscarConversas(argumentos.consulta, conversas(), conversa.id),
        };
    }
    if (nomesFerramentasMemoria.has(nome)) {
        if (conversa.modo !== 'chat') throw new Error('A memória está disponível somente no modo Chat.');
        if (!memorias?.ativa) throw new Error('A memória está desativada nas configurações.');
        return memorias.preparar(nome, entrada, conversa);
    }
    if (nome === 'pesquisar_web' || nome === 'ler_pagina_web' || nome === 'pesquisar_imagens') {
        if (!web) throw new Error('Pesquisa na web indisponível.');
        if (nome === 'pesquisar_imagens') {
            const argumentos = esquemaPesquisaWeb.parse(entrada);
            if (!web.pesquisarImagens) throw new Error('Pesquisa de imagens indisponível neste ambiente.');
            return { argumentos, aprovacao: false, previa: argumentos.consulta,
                executar: (sinal) => web.pesquisarImagens!(argumentos.consulta, sinal) };
        }
        if (nome === 'pesquisar_web') {
            const argumentos = esquemaPesquisaWeb.parse(entrada);
            return {
                argumentos,
                aprovacao: false,
                previa: argumentos.consulta,
                executar: (sinal) => web.pesquisar(argumentos.consulta, sinal, conversa.id),
            };
        }
        const argumentos = esquemaLeituraWeb.parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: argumentos.url,
            executar: (sinal) => web.ler(argumentos.url, sinal, conversa.id),
        };
    }
    if (conversa.modo !== 'code') throw new Error('Esta ferramenta está disponível somente no modo Code.');
    if (nome === 'controlar_computador') {
        if (!computador) throw new Error('Controle do computador indisponível.');
        const argumentos = esquemaComputador.parse(entrada);
        return { argumentos, aprovacao: argumentos.acao !== 'fechar', ...computador.preparar(conversa.id, argumentos) };
    }
    if (nome === 'controlar_navegador') {
        if (!web) throw new Error('Navegador indisponível.');
        const argumentos = esquemaNavegador.parse(entrada);
        return {
            argumentos,
            aprovacao: argumentos.acao !== 'observar',
            ...web.preparar(conversa.id, argumentos),
        };
    }
    if (nome === 'atualizar_plano') {
        const argumentos = esquemaPlano.parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: '',
            executar: async () => argumentos.etapas.map((etapa) => `${etapa.estado}: ${etapa.descricao}`).join('\n'),
        };
    }
    const pasta = conversa.pastaRepositorio ?? conversa.projeto ?? conversa.pastaTrabalho;
    if (!pasta) throw new Error('A pasta de trabalho da conversa ainda não foi preparada.');
    const caminhoValidado = (caminho: string) => resolverCaminho(caminho, pasta, conversa.acessoCompleto);
    if (nome === 'apply_patch') {
        const argumentos = esquemaPatch.parse(entrada);
        return {
            argumentos,
            aprovacao: true,
            ...(await prepararPatch(argumentos.patch, caminhoValidado)),
        };
    }
    if (nome === 'listar_arquivos') {
        const argumentos = esquemaListar.parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: '',
            executar: async (sinal) => {
                sinal.throwIfAborted();
                const entradas = await readdir(await caminhoValidado(argumentos.caminho), { withFileTypes: true });
                return (
                    entradas
                        .slice(0, 500)
                        .map((entrada) => `${entrada.isDirectory() ? 'pasta' : 'arquivo'}: ${entrada.name}`)
                        .join('\n') || 'Pasta vazia.'
                );
            },
        };
    }
    if (nome === 'ler_arquivo') {
        const argumentos = esquemaLer.parse(entrada);
        return {
            argumentos,
            aprovacao: false,
            previa: '',
            executar: async (sinal) => {
                sinal.throwIfAborted();
                const conteudo = await lerTexto(await caminhoValidado(argumentos.caminho));
                return conteudo
                    .split('\n')
                    .slice(argumentos.inicio - 1, argumentos.inicio + 399)
                    .map((linha, indice) => `${argumentos.inicio + indice}: ${linha}`)
                    .join('\n')
                    .slice(0, 30000);
            },
        };
    }
    if (nome === 'executar_terminal') {
        const argumentos = esquemaTerminal.parse(entrada);
        await caminhoValidado(argumentos.pasta);
        return {
            argumentos,
            aprovacao: true,
            previa: 'Este comando será executado com os seus privilégios e poderá acessar arquivos fora do projeto.\n\n'
                + argumentos.comando,
            executar: async (sinal) => {
                const pasta = await caminhoValidado(argumentos.pasta);
                const executavel = process.platform === 'win32' ? 'powershell.exe' : '/bin/sh';
                const parametros =
                    process.platform === 'win32'
                        ? ['-NoProfile', '-NonInteractive', '-Command', argumentos.comando]
                        : ['-c', argumentos.comando];
                const resultado = await executarProcesso(executavel, parametros, pasta, sinal);
                return `Código de saída: ${resultado.codigo}\n${resultado.saida}`;
            },
        };
    }
    if (nome !== 'escrever_arquivo' && nome !== 'editar_arquivo') throw new Error(`Ferramenta desconhecida: ${nome}.`);
    const argumentos = nome === 'escrever_arquivo' ? esquemaEscrever.parse(entrada) : esquemaEditar.parse(entrada);
    const caminho = await caminhoValidado(argumentos.caminho);
    const original = await lerTexto(caminho).catch((erro: NodeJS.ErrnoException) => {
        if (erro.code === 'ENOENT' && nome === 'escrever_arquivo') return null;
        throw erro;
    });
    let conteudo: string;
    let previa: string;
    let aviso = '';
    if ('conteudo' in argumentos) {
        if (original !== null && original.length >= 4000 && !argumentos.substituirTudo)
            throw new Error('Arquivo existente grande. Use editar_arquivo ou apply_patch. Só para substituição integral intencional, informe substituirTudo=true.');
        conteudo = argumentos.conteudo;
        if (original !== null) aviso = avisoReescrita(original, conteudo);
        previa = `Arquivo: ${caminho}\n\n${original === null ? 'Novo arquivo' : 'Substituição integral'}:\n${conteudo}`;
    } else {
        if (original === null) throw new Error('Arquivo inexistente.');
        const pares = 'edicoes' in argumentos ? argumentos.edicoes : [argumentos];
        conteudo = editarTexto(original, pares);
        previa = `Arquivo: ${caminho}\n\n` + pares.map(({ anterior, novo }) =>
            `Trecho atual:\n${anterior}\n\nNovo trecho:\n${novo}`).join('\n\n');
        aviso = economiaEdicao(nome, argumentos, [{ caminho: argumentos.caminho, conteudo }]);
    }
    return {
        argumentos,
        aprovacao: true,
        previa,
        alteracoes: [{ caminho, antes: original, depois: conteudo }],
        executar: async (sinal) => {
            sinal.throwIfAborted();
            const destino = await caminhoValidado(argumentos.caminho);
            if (destino !== caminho) throw new Error('O destino mudou após a aprovação. Solicite uma nova ação.');
            const atual = await lerTexto(destino).catch((erro: NodeJS.ErrnoException) => {
                if (erro.code === 'ENOENT') return null;
                throw erro;
            });
            if (atual !== original) throw new Error('O arquivo mudou após a aprovação. Leia o conteúdo novamente.');
            await mkdir(dirname(destino), { recursive: true });
            sinal.throwIfAborted();
            await gravarAtomico(destino, conteudo);
            return `Arquivo salvo: ${destino}${aviso}`;
        },
    };
}

/** Carrega as instruções da raiz do projeto como contexto, sem alterar permissões da conversa. */
export async function lerInstrucoes(projeto: string): Promise<string> {
    const partes: string[] = [];
    for (const arquivo of ['AGENTS.md', 'docs/AGENTS.md']) {
        try {
            const caminho = await resolverCaminho(arquivo, projeto, false);
            const texto = await lerTexto(caminho);
            partes.push(`${arquivo}:\n${texto.slice(0, 12000)}`);
        } catch (erro) {
            if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') throw erro;
        }
    }
    return partes.join('\n\n');
}
