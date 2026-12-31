import { mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { esquemaDados, type Dados } from '../../shared/contratos';
import { reunirRegistrosUso } from '../../shared/estatisticas';
import { migrarProjetos } from './projetos';
import { recuperarPullRequests } from '../../shared/pullRequests';
import { gravarAtomico } from './arquivosSeguros';
import { comBloqueioDados } from './bloqueioDados';

// O schema atual descarta campos antigos. Leia apenas as marcas de origem antes de salvar a migração.
type UsoLegado = { provedor?: string; custoUsd?: number };
type PerfilLegado = {
    modelos?: { openrouter?: unknown; assinatura?: unknown; chatgptWeb?: unknown }[];
    conversas?: { mensagens?: UsoLegado[] }[];
    registrosUso?: UsoLegado[];
};
function usoExterno(uso?: UsoLegado) {
    return !!uso?.provedor || uso?.custoUsd !== undefined;
}

export function removerModelosRemotosOrfaos(dados: Dados, original: PerfilLegado = {}): boolean {
    const orfaos = dados.modelos.filter((modelo, indice) => {
        const antigo = original.modelos?.[indice];
        return (
            antigo?.openrouter ||
            antigo?.assinatura ||
            antigo?.chatgptWeb ||
            (!modelo.catalogoId && modelo.tamanho === 0 && !/\.gguf$/i.test(modelo.caminho))
        );
    });
    const favoritos = dados.favoritosCatalogo;
    dados.favoritosCatalogo = favoritos.filter((id) => !id.startsWith('openrouter:'));
    const removidos = new Set(orfaos.map((orfao) => orfao.id));
    const externas = new Set<string>();
    dados.registrosUso.forEach((registro, indice) => {
        if (usoExterno(original.registrosUso?.[indice]) || (registro.modeloId && removidos.has(registro.modeloId)))
            externas.add(registro.mensagemId);
    });
    dados.conversas.forEach((conversa, indice) => {
        if (conversa.modeloId && removidos.has(conversa.modeloId)) conversa.modeloId = null;
        conversa.mensagens.forEach((mensagem, posicao) => {
            if (
                usoExterno(original.conversas?.[indice]?.mensagens?.[posicao]) ||
                (mensagem.modeloUsoId && removidos.has(mensagem.modeloUsoId))
            )
                externas.add(mensagem.id);
            if (!externas.has(mensagem.id)) return;
            delete mensagem.desempenho;
            delete mensagem.medicoesModelo;
            delete mensagem.modeloUsoId;
        });
    });
    dados.registrosUso = dados.registrosUso.filter((registro) => !externas.has(registro.mensagemId));
    dados.modelos = dados.modelos.filter((modelo) => !removidos.has(modelo.id));
    return removidos.size > 0 || externas.size > 0 || favoritos.length !== dados.favoritosCatalogo.length;
}

/** Mantém os dados pessoais em arquivo validado, com gravações atômicas e sequenciais. */
export class Persistencia {
    dados: Dados = esquemaDados.parse({ versao: 1, configuracao: {}, modelos: [], conversas: [] });
    private fila: Promise<void> = Promise.resolve();
    private versaoDisco: string | null = null;
    avisoRecuperacao?: string;

    constructor(private readonly pasta: string) {}

    async abrir(): Promise<void> {
        await mkdir(this.pasta, { recursive: true });
        await rm(join(this.pasta, 'openrouter.key'), { force: true });
        try {
            const texto = await this.lerDados();
            this.versaoDisco = texto;
            const bruto = JSON.parse(texto);
            if (bruto.perfilMotor === undefined && bruto.configuracao?.backend === 'vulkan') {
                bruto.configuracao.backend = 'auto';
            }
            this.dados = esquemaDados.parse(bruto);
            for (const modelo of this.dados.modelos) {
                if (modelo.catalogoId === 'ajax-9b-q4') modelo.nome = 'Ajax';
                if (modelo.catalogoId === 'ajax-9b-q8') modelo.nome = 'Ajax (Q8)';
            }
            const projetosMigrados = migrarProjetos(this.dados);
            const modelosMigrados = removerModelosRemotosOrfaos(this.dados, bruto);
            const prsMigrados = this.dados.conversas.map(recuperarPullRequests).some(Boolean);
            if (bruto.projetos === undefined || projetosMigrados || modelosMigrados || prsMigrados) {
                await this.salvar();
            }
            for (const conversa of this.dados.conversas) {
                for (const envio of conversa.enviosPendentes ?? []) envio.tipo = 'fila';
                if (conversa.modo === 'chat') conversa.acessoCompleto = false;
                for (const mensagem of conversa.mensagens) {
                    delete mensagem.faseContexto;
                    delete mensagem.faseGeracao;
                    if (mensagem.estado === 'gerando') mensagem.estado = 'interrompida';
                    for (const acao of mensagem.acoes) {
                        if (['preparando', 'aguardando', 'executando'].includes(acao.estado)) {
                            acao.estado = 'interrompida';
                        }
                    }
                }
            }
            const corrigidos = reunirRegistrosUso(this.dados);
            const anteriores = new Map(this.dados.registrosUso.map((registro) => [registro.mensagemId, registro]));
            const corrigiuModelo = corrigidos.some((registro) => {
                const anterior = anteriores.get(registro.mensagemId);
                return anterior && anterior.modeloId !== registro.modeloId;
            });
            this.dados.registrosUso = corrigidos;
            if (corrigiuModelo) {
                const instante = new Date().toISOString().replace(/[:.]/g, '');
                await writeFile(join(this.pasta, `selene.antesCorrecaoUso.${instante}.json`), texto, { flag: 'wx' });
                await this.salvar();
            }
        } catch (erro) {
            if ((erro as NodeJS.ErrnoException).code !== 'ENOENT') {
                throw new Error('Não foi possível ler os dados locais. O arquivo original foi preservado.', {
                    cause: erro,
                });
            }
        }
    }

    private async lerDados(): Promise<string> {
        const destino = join(this.pasta, 'selene.json');
        let original: string | null = null;
        let falha: unknown;
        try {
            original = await readFile(destino, 'utf8');
            esquemaDados.parse(JSON.parse(original));
            return original;
        } catch (erro) {
            falha = erro;
        }
        for (let indice = 1; indice <= 3; indice++) {
            let copia: string;
            try {
                copia = await readFile(join(this.pasta, `selene.backup.${indice}.json`), 'utf8');
                esquemaDados.parse(JSON.parse(copia));
            } catch {
                continue;
            }
            await comBloqueioDados(join(this.pasta, 'selene.lock'), async () => {
                const atual = await this.lerAtual();
                if (atual !== original) throw new Error('Os dados mudaram durante a recuperação.');
                if (original !== null) {
                    const instante = new Date().toISOString().replace(/[:.]/g, '');
                    await writeFile(join(this.pasta, `selene.corrompido.${instante}.json`), original, { flag: 'wx' });
                }
                await gravarAtomico(destino, copia);
            });
            this.avisoRecuperacao = 'Histórico recuperado de uma cópia local. O arquivo danificado foi preservado.';
            return copia;
        }
        throw falha;
    }

    private async lerAtual(): Promise<string | null> {
        try {
            return await readFile(join(this.pasta, 'selene.json'), 'utf8');
        } catch (erro) {
            if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null;
            throw erro;
        }
    }

    salvar(): Promise<void> {
        this.dados.registrosUso = reunirRegistrosUso(this.dados);
        const texto = JSON.stringify(esquemaDados.parse(this.dados), null, 4);
        const gravar = () =>
            comBloqueioDados(join(this.pasta, 'selene.lock'), async () => {
                const atual = await this.lerAtual();
                if (atual !== this.versaoDisco) {
                    throw new Error('Outra instância alterou o histórico. Reabra a Selene antes de salvar.');
                }
                if (atual !== null) {
                    esquemaDados.parse(JSON.parse(atual));
                    for (let indice = 2; indice >= 1; indice--) {
                        const anterior = await readFile(join(this.pasta, `selene.backup.${indice}.json`), 'utf8').catch(
                            (erro: NodeJS.ErrnoException) => {
                                if (erro.code !== 'ENOENT') throw erro;
                                return null;
                            },
                        );
                        if (anterior !== null) {
                            await gravarAtomico(join(this.pasta, `selene.backup.${indice + 1}.json`), anterior);
                        }
                    }
                    await gravarAtomico(join(this.pasta, 'selene.backup.1.json'), atual);
                }
                await gravarAtomico(join(this.pasta, 'selene.json'), texto);
                this.versaoDisco = texto;
            });
        const proxima = this.fila.then(gravar, gravar);
        this.fila = proxima;
        return proxima;
    }
}
