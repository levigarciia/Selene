import { z } from 'zod';
import type { EstadoAtualizacao } from './atualizacoes';
import { esquemaIconeProjeto, type IconeDeProjeto } from './iconesProjetos';
import { esquemaProjetoChat, type ProjetoChat, type EdicaoProjetoChat } from './projetosChat';
import { esquemaNovoModeloAssinatura } from './assinaturas';
import { esquemaModeloAssinatura, esquemaProvedorAssinatura, esquemaEsforcoAssinatura } from './assinaturas';
import { esquemaMemoria } from './memoria';
import { esquemaScriptProjeto, type EventoTerminal } from './repositorio';
import type * as Repositorio from './repositorio';
import { esquemaPullRequest, type PullRequest } from './pullRequests';
import type { ArquivoPullRequest, DetalhesPullRequest, MetodoMesclagem } from './detalhesPullRequest';
import { esquemaItemGitHubNoChat } from './abrirItemGitHub';
import { esquemaEconomiaTokens, esquemaEnvioEconomia } from './economiaTokens';
import { esquemaAlteracoesTurno } from './alteracoesTurno';
import { esquemaVinculoSubagente } from './subagentes';
import { esquemaVinculoChatGpt } from './chatgptWeb';

/** Esforços aceitos pelo OpenRouter, do mais leve ao mais intenso. */
export const esforcosOpenRouter = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type EsforcoOpenRouter = (typeof esforcosOpenRouter)[number];
/** Níveis que a Selene guarda por conversa. Os locais usam os quatro primeiros. */
export const niveisRaciocinioTodos = [
    'desativado', 'baixo', 'medio', 'alto', 'xhigh', 'max', 'minimo', 'ultra',
] as const;

export const esquemaBackend = z.enum(['auto', 'cpu', 'vulkan', 'rocm']);
export type BackendMotor = z.infer<typeof esquemaBackend>;
export type BackendRuntime = Exclude<BackendMotor, 'auto'>;
export const esquemaConfiguracao = z.object({
    backend: esquemaBackend.default('auto'),
    limitesAutomaticos: z.boolean().default(true),
    contexto: z.number().int().min(2048).max(16777216).default(8192),
    camadasGpu: z.number().int().min(0).max(999).default(99),
    temperatura: z.number().min(0).max(2).default(0.7),
    maxTokens: z.number().int().min(64).max(32768).default(2048),
    instrucao: z.string().max(20000).default('Responda em português brasileiro. Seja claro e preciso.'),
    memoria: z.boolean().default(true),
    extracaoMemoria: z.boolean().default(true),
});
export const esquemaPerfilModelo = esquemaConfiguracao
    .pick({
        backend: true,
        limitesAutomaticos: true,
        contexto: true,
        camadasGpu: true,
    })
    .strict();
export type PerfilModelo = z.infer<typeof esquemaPerfilModelo>;
export type ArquivoProjetor = { arquivo: string; tamanho: number; sha256: string };
export const esquemaModelo = z.object({
    id: z.string().min(1),
    nome: z.string().min(1),
    caminho: z.string().min(1),
    openrouter: z
        .object({
            id: z.string().min(1).max(200),
            contexto: z.number().int().positive(),
            maxTokens: z.number().int().positive().optional(),
            imagens: z.boolean(),
            audio: z.boolean().optional(),
            ferramentas: z.boolean(),
            raciocinio: z.boolean(),
            esforcos: z.array(z.enum(esforcosOpenRouter)).optional(),
        })
        .optional(),
    tamanho: z.number().nonnegative(),
    catalogoId: z.string().max(120).optional(),
    chatgptWeb: z.literal(true).optional(),
    projetorVisual: z.any().optional(),
    perfil: esquemaPerfilModelo.optional(),
    assinatura: z
        .object({
            provedor: esquemaProvedorAssinatura,
            id: esquemaModeloAssinatura,
            esforcos: z.array(esquemaEsforcoAssinatura).optional(),
        })
        .optional(),
});
export const esquemaAcao = z.object({
    id: z.string(),
    nome: z.string(),
    argumentos: z.record(z.string(), z.unknown()),
    estado: z.enum(['preparando', 'aguardando', 'executando', 'concluida', 'recusada', 'erro', 'interrompida']),
    resultado: z.string().default(''),
    previa: z.string().optional(),
    chamadaId: z.string().optional(),
    posicaoTexto: z.number().int().nonnegative().optional(),
});
export const esquemaDesempenho = z.object({
    tokensGerados: z.number().int().nonnegative(),
    tokensEntrada: z.number().int().nonnegative().optional(),
    tokensEntradaCache: z.number().int().nonnegative().optional(),
    tempoGeracaoMs: z.number().nonnegative(),
    tokensPorSegundo: z.number().nonnegative(),
});
export type Desempenho = z.infer<typeof esquemaDesempenho>;
export const esquemaMedicaoModelo = esquemaDesempenho.extend({
    criadoEm: z.string().datetime(),
    modeloId: z.string().uuid().nullable(),
    finalidade: z.enum(['resposta', 'compactacao']),
    contextoEstimado: z.number().int().nonnegative(),
    limiteContexto: z.number().int().positive(),
});
export type MedicaoModelo = z.infer<typeof esquemaMedicaoModelo>;
export const esquemaRegistroUso = esquemaDesempenho.extend({
    medicoesModelo: z.array(esquemaMedicaoModelo).optional(),
    custoUsd: z.number().nonnegative().optional(),
    provedor: z.literal('openrouter').optional(),
    mensagemId: z.string().uuid(),
    conversaId: z.string().uuid(),
    modo: z.enum(['chat', 'code']),
    modeloId: z.string().uuid().nullable(),
    criadoEm: z.string().datetime(),
});
export type RegistroUso = z.infer<typeof esquemaRegistroUso>;
export const esquemaImagem = z.object({
    id: z.string().uuid(),
    nome: z.string().min(1).max(200),
    mime: z.enum(['image/jpeg', 'audio/wav']),
    tamanho: z
        .number()
        .int()
        .positive()
        .max(4 * 1024 ** 2),
    largura: z.number().int().positive().max(1536).optional(),
    altura: z.number().int().positive().max(1536).optional(),
}).refine((anexo) => anexo.mime === 'audio/wav' || (!!anexo.largura && !!anexo.altura),
    'Imagens devem informar largura e altura.');
export const esquemaEntradaImagem = z.object({
    nome: z.string().min(1).max(200),
    dados: z
        .string()
        .max(14 * 1024 ** 2)
        .regex(/^data:(image\/(png|jpeg|webp)|audio\/wav);base64,[A-Za-z0-9+/]+={0,2}$/),
});
export type ImagemAnexada = z.infer<typeof esquemaImagem>;
export type EntradaImagem = z.infer<typeof esquemaEntradaImagem>;
export type ImagemRascunho = ImagemAnexada & { previa: string };
export const esquemaCompactacao = z.object({
    criadoEm: z.string(),
    tokensAntes: z.number().int().nonnegative(),
    tokensDepois: z.number().int().nonnegative(),
});
export const esquemaMensagem = z.object({
    id: z.string().uuid(),
    papel: z.enum(['user', 'assistant']),
    texto: z.string(),
    raciocinio: z.string().optional(),
    trechosRaciocinio: z.array(z.object({
        inicio: z.number().int().nonnegative(),
        posicaoTexto: z.number().int().nonnegative(),
        aposAcoes: z.number().int().nonnegative(),
    })).optional(),
    faseGeracao: z.enum(['ligandoModelo', 'raciocinando', 'respondendo']).optional(),
    estado: z.enum(['concluida', 'gerando', 'erro', 'interrompida']),
    acoes: z.array(esquemaAcao).default([]),
    criadoEm: z.string(),
    inicioTextoFinal: z.number().int().nonnegative().optional(),
    concluidoEm: z.string().optional(),
    desempenho: esquemaDesempenho.optional(),
    medicoesModelo: z.array(esquemaMedicaoModelo).optional(),
    custoUsd: z.number().nonnegative().optional(),
    provedor: z.literal('openrouter').optional(),
    modeloUsoId: z.string().uuid().optional(),
    imagens: z.array(esquemaImagem).optional(),
    blocoEconomia: z.string().max(4000).optional(),
    alteracoes: esquemaAlteracoesTurno.optional(),
    checkpoint: z.boolean().optional(),
    checkpointRestaurado: z.boolean().optional(),
    avisoCheckpoint: z.string().optional(),
    faseContexto: z.literal('compactando').optional(),
    compactacoes: z.array(esquemaCompactacao).optional(),
    usoContexto: z.object({ tokens: z.number().int().nonnegative(), limite: z.number().int().positive() }).optional(),
});
export const esquemaConversa = z.object({
    id: z.string().uuid(),
    titulo: z.string().min(1).max(120),
    modo: z.enum(['chat', 'code']),
    projeto: z.string().nullable().default(null),
    projetoId: z.string().uuid().nullable().optional(),
    projetoChatId: z.string().uuid().nullable().optional(),
    chatgptWeb: esquemaVinculoChatGpt.optional(),
    rascunho: z.string().max(30000).optional(),
    anexosRascunho: z.number().int().min(0).optional(),
    pastaTrabalho: z.string().min(1).optional(),
    pastaRepositorio: z.string().min(1).optional(),
    acessoCompleto: z.boolean().default(false),
    modeloId: z.string().uuid().nullable().default(null),
    nivelRaciocinio: z.enum(niveisRaciocinioTodos).optional(),
    economiaTokens: esquemaEconomiaTokens.optional(),
    envioEconomia: esquemaEnvioEconomia.optional(),
    subagente: esquemaVinculoSubagente.optional(),
    mensagens: z.array(esquemaMensagem).default([]),
    pullRequests: z.array(esquemaPullRequest).optional(),
    enviosPendentes: z
        .array(
            z.object({
                id: z.string().uuid(),
                texto: z.string().trim().min(1).max(30000),
                tipo: z.enum(['fila', 'direcao']),
            }),
        )
        .max(20)
        .optional(),
    atualizadoEm: z.string(),
    concluida: z.boolean().optional(),
    encerradaEm: z.string().datetime().optional(),
    contextoCompactado: z
        .object({
            resumo: z.string().min(1).max(20000),
            ateMensagemId: z.string().uuid(),
            criadoEm: z.string(),
        })
        .optional(),
    sessaoAssinatura: z.object({
        id: z.string().min(1).max(200),
        chave: z.string().min(1).max(100),
        ateMensagemId: z.string().uuid().optional(),
    }).optional(),
});
export const esquemaProjeto = z.object({
    id: z.string().uuid(),
    nome: z.string().trim().min(1).max(100),
    caminho: z.string().min(1),
    origem: z.enum(['pasta', 'criado', 'clonado']).default('pasta'),
    oculto: z.boolean().optional(),
    icone: esquemaIconeProjeto.nullable().optional(),
    criadoEm: z.string().datetime(),
    aviso: z.string().optional(),
    scripts: z.array(esquemaScriptProjeto).max(20).optional(),
});
export type Projeto =z.infer<typeof esquemaProjeto>;
export const esquemaNovoProjeto = z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('pasta') }),
    z.object({ tipo: z.literal('criar'), nome: esquemaProjeto.shape.nome }),
    z.object({ tipo: z.literal('clonar'), url: z.string().trim().min(1).max(2000) }),
]);
export type NovoProjeto = z.infer<typeof esquemaNovoProjeto>;
export const esquemaRascunho = esquemaConversa.pick({
    id: true,
    titulo: true,
    modo: true,
    projeto: true,
    projetoId: true,
    projetoChatId: true,
    modeloId: true,
    nivelRaciocinio: true,
    economiaTokens: true,
    acessoCompleto: true,
    rascunho: true,
});
export const esquemaDados = z.object({
    versao: z.literal(1),
    perfilMotor: z.literal(1).default(1),
    configuracao: esquemaConfiguracao,
    modelos: z.array(esquemaModelo),
    conversas: z.array(esquemaConversa),
    projetos: z.array(esquemaProjeto).default([]),
    projetosChat: z.array(esquemaProjetoChat).default([]),
    favoritosCatalogo: z.array(z.string().min(1).max(240)).default([]),
    registrosUso: z.array(esquemaRegistroUso).default([]),
    entradasUsoDescartadas: z.array(z.string().uuid()).default([]),
    memorias: z.array(esquemaMemoria).max(2000).default([]),
});
export type Modelo = z.infer<typeof esquemaModelo>;
export type Configuracao = z.infer<typeof esquemaConfiguracao>;
export type Acao = z.infer<typeof esquemaAcao>;
export type Mensagem = z.infer<typeof esquemaMensagem>;
export type Conversa = z.infer<typeof esquemaConversa>;
export type Dados = z.infer<typeof esquemaDados>;
export type EstadoMotor = {
    fase: 'desligado' | 'instalando' | 'carregando' | 'pronto' | 'erro';
    detalhe: string;
    progresso?: number;
    modeloId?: string;
    instalado: Record<BackendRuntime, boolean>;
    backendAtivo?: BackendRuntime;
    dispositivo?: string;
    recarregamentoPendente?: boolean;
    suportaImagens?: boolean;
    suportaAudio?: boolean;
    suportaFala?: boolean;
    contextoDisponivel?: number;
};
export type DownloadModelo = {
    catalogoId: string;
    fase: 'baixando' | 'verificando' | 'concluido' | 'cancelado' | 'erro';
    recebido: number;
    total: number;
    erro?: string;
};
export type Estado = Dados & {
    openrouterConfigurado?: boolean;
    atualizacao?: EstadoAtualizacao;
    motor: EstadoMotor;
    conversaEmExecucao: string | null;
    rtkDisponivel?: boolean;
    subagentesEmExecucao?: string[];
    downloads: DownloadModelo[];
};
export type Evento =
    | { tipo: 'navegador'; previa: import('./web').PreviaNavegador }
    | { tipo: 'computador'; previa: import('./computador').PreviaComputador }
    | { tipo: 'estado'; estado: Estado }
    | { tipo: 'erro'; erro: string }
    | EventoTerminal
    | {
          tipo: 'mensagem';
          conversaId: string;
          mensagem: Mensagem;
      };
export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string };
export const esquemaAlteracao = z
    .object({
        titulo: esquemaConversa.shape.titulo,
        modo: esquemaConversa.shape.modo,
        acessoCompleto: z.boolean(),
        modeloId: esquemaModelo.shape.id.nullable(),
        nivelRaciocinio: esquemaConversa.shape.nivelRaciocinio,
        economiaTokens: esquemaEconomiaTokens,
        concluida: z.boolean(),
    })
    .partial();

export interface PonteSelene {
    cadastrarChatGptWeb(): Promise<Resultado<Modelo>>;
    abrirChatGptWeb(conversaId?: string): Promise<Resultado<void>>;
    confirmarRevisaoChatGpt(conversaId: string): Promise<Resultado<void>>;
    acessoWeb(): Promise<Resultado<import('./acessoWeb').EstadoAcessoWeb>>;
    configurarAcessoWeb(
        configuracao: import('./acessoWeb').EntradaConfiguracaoWeb,
    ): Promise<Resultado<import('./acessoWeb').EstadoAcessoWeb>>;
    renovarChaveWeb(): Promise<Resultado<import('./acessoWeb').EstadoAcessoWeb>>;
    configurarOpenRouter(chave: string): Promise<Resultado<void>>;
    adicionarModeloAssinatura(entrada: z.infer<typeof esquemaNovoModeloAssinatura>): Promise<Resultado<Modelo>>;
    verificarAssinaturas(): Promise<Resultado<Record<import('./assinaturas').ProvedorAssinatura, import('./assinaturas').EstadoAssinatura>>>;
    modelosAssinatura(): Promise<Resultado<import('./assinaturas').ModelosAssinatura>>;
    limitesAssinaturas(): Promise<
        Resultado<Record<import('./assinaturas').ProvedorAssinatura, import('./limites').LimitesAssinatura>>
    >;
    catalogoOpenRouter(
        atualizar?: boolean,
        ordenacao?: import('./openrouter').OrdenacaoOpenRouter,
    ): Promise<Resultado<import('./openrouter').ModeloOpenRouter[]>>;
    saldoOpenRouter(): Promise<Resultado<import('./openrouter').SaldoOpenRouter>>;
    cadastrarModeloOpenRouter(id: string): Promise<Resultado<Modelo>>;
    previasNavegador(): Promise<Resultado<import('./web').PreviaNavegador[]>>;
    previasComputador(): Promise<Resultado<import('./computador').PreviaComputador[]>>;
    pararComputador(conversaId: string): Promise<Resultado<void>>;
    atualizarNavegador(conversaId: string): Promise<Resultado<import('./web').PreviaNavegador>>;
    consultarHardware(): Promise<Resultado<import('./compatibilidadeModelo').HardwareLocal>>;
    configurarModelo(id: string, perfil: PerfilModelo | null): Promise<Resultado<void>>;
    criarProjetoChat(nome: string): Promise<Resultado<ProjetoChat>>;
    editarProjetoChat(id: string, edicao: EdicaoProjetoChat): Promise<Resultado<void>>;
    removerProjetoChat(id: string): Promise<Resultado<void>>;
    importarArquivosProjetoChat(id: string): Promise<Resultado<void>>;
    removerArquivoProjetoChat(id: string, arquivoId: string): Promise<Resultado<void>>;
    moverConversaProjetoChat(id: string, projetoId: string | null): Promise<Resultado<void>>;
    salvarIconeProjeto(id: string, icone: IconeDeProjeto | null): Promise<Resultado<void>>;
    importarIconeProjeto(id: string): Promise<Resultado<boolean>>;
    adicionarProjeto(entrada: NovoProjeto): Promise<Resultado<Projeto | null>>;
    alterarProjeto(id: string, nome: string): Promise<Resultado<void>>;
    removerProjeto(id: string): Promise<Resultado<void>>;
    promoverRascunho(entrada: z.infer<typeof esquemaRascunho>): Promise<Resultado<Conversa>>;
    verificarAtualizacao(): Promise<Resultado<void>>;
    reiniciarAtualizacao(): Promise<Resultado<void>>;
    abrirRelease(versao?: string): Promise<Resultado<void>>;
    estado(): Promise<Resultado<Estado>>;
    novaConversa(modo: 'chat' | 'code', origemId?: string): Promise<Resultado<Conversa>>;
    alterarConversa(id: string, alteracao: z.infer<typeof esquemaAlteracao>): Promise<Resultado<void>>;
    excluirConversa(id: string): Promise<Resultado<void>>;
    excluirConcluidas(modo?: 'chat' | 'code'): Promise<Resultado<string[]>>;
    escolherProjeto(id: string, caminho?: string | null): Promise<Resultado<boolean>>;
    importarModelo(): Promise<Resultado<void>>;
    importarProjetor(id: string): Promise<Resultado<void>>;
    anexarImagens(imagens: EntradaImagem[]): Promise<Resultado<ImagemRascunho[]>>;
    lerImagem(id: string): Promise<Resultado<string>>;
    sintetizarFala(texto: string): Promise<Resultado<string>>;
    descartarImagens(ids: string[]): Promise<Resultado<void>>;
    baixarModelo(catalogoId: string): Promise<Resultado<void>>;
    cancelarDownload(catalogoId: string): Promise<Resultado<void>>;
    favoritarModelo(catalogoId: string, favorito: boolean): Promise<Resultado<void>>;
    removerModelo(id: string): Promise<Resultado<void>>;
    instalarMotor(backend: BackendMotor): Promise<Resultado<void>>;
    carregarModelo(id: string): Promise<Resultado<void>>;
    pararMotor(): Promise<Resultado<void>>;
    configurar(configuracao: Configuracao): Promise<Resultado<void>>;
    enviar(id: string, texto: string, imagens?: string[]): Promise<Resultado<void>>;
    acompanharCode(id: string, texto: string, tipo: 'fila' | 'direcao', respostaId: string): Promise<Resultado<void>>;
    gerenciarEnvioCode(id: string, envioId: string, acao: 'remover' | 'direcao' | 'executar'): Promise<Resultado<void>>;
    editarEReenviar(id: string, mensagemId: string, texto: string): Promise<Resultado<void>>;
    regerar(id: string, mensagemId: string): Promise<Resultado<void>>;
    cancelar(): Promise<Resultado<void>>;
    aprovar(acaoId: string, aprovada: boolean): Promise<Resultado<void>>;
    exportarConversa(id: string): Promise<Resultado<void>>;
    fixarMemoria(id: string, fixada: boolean): Promise<Resultado<void>>;
    removerMemoria(id: string): Promise<Resultado<void>>;
    statusRepositorio(projetoId: string, conversaId?: string): Promise<Resultado<Repositorio.StatusRepositorio>>;
    trocarBranch(projetoId: string, branch: string, criar?: boolean, conversaId?: string): Promise<Resultado<void>>;
    acaoGit(
        projetoId: string, acao: Repositorio.AcaoGit, mensagem: string, conversaId?: string,
    ): Promise<Resultado<string | null>>;
    vincularPullRequest(conversaId: string, url: string): Promise<Resultado<void>>;
    desvincularPullRequest(conversaId: string, url: string): Promise<Resultado<void>>;
    lerPatchTurno(conversaId: string, mensagemId: string, caminho: string): Promise<Resultado<string | null>>;
    prepararRestauracao(conversaId: string, mensagemId: string): Promise<Resultado<{
        arquivos: string[]; token: string; interrompido: boolean;
    }>>;
    restaurarTurno(conversaId: string, mensagemId: string, token: string): Promise<Resultado<void>>;
    isolarConversa(conversaId: string): Promise<Resultado<void>>;
    abrirItemGitHubNoChat(entrada: z.infer<typeof esquemaItemGitHubNoChat>): Promise<Resultado<Conversa>>;
    atualizarPullRequests(conversaId: string): Promise<Resultado<PullRequest[]>>;
    detalhesPullRequest(conversaId: string, url: string): Promise<Resultado<DetalhesPullRequest>>;
    arquivosPullRequest(conversaId: string, url: string): Promise<Resultado<ArquivoPullRequest[]>>;
    mesclarPullRequest(
        conversaId: string, url: string, sha: string, metodo: MetodoMesclagem,
    ): Promise<Resultado<DetalhesPullRequest>>;
    editoresDisponiveis(): Promise<Resultado<Repositorio.Editor[]>>;
    abrirNoEditor(projetoId: string, editor: Repositorio.Editor): Promise<Resultado<void>>;
    salvarScriptsProjeto(projetoId: string, scripts: Repositorio.ScriptProjeto[]): Promise<Resultado<void>>;
    listarGitHub(
        projetoId: string,
        consulta: Repositorio.ConsultaGitHub,
    ): Promise<Resultado<Repositorio.ListaGitHub>>;
    abrirGitHub(url: string): Promise<Resultado<void>>;
    abrirTerminal(
        projetoId: string,
        dimensoes: Repositorio.DimensoesTerminal,
        comando?: string,
    ): Promise<Resultado<string>>;
    historicoTerminal(id: string): Promise<Resultado<string>>;
    escreverTerminal(id: string, dados: string): Promise<Resultado<void>>;
    redimensionarTerminal(id: string, dimensoes: Repositorio.DimensoesTerminal): Promise<Resultado<void>>;
    fecharTerminal(id: string): Promise<Resultado<void>>;
    janela(acao: 'minimizar' | 'maximizar' | 'fechar'): void;
    aoEvento(callback: (evento: Evento) => void): () => void;
}
