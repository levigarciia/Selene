import { randomUUID } from 'node:crypto';
import type { Conversa, Dados } from '../../shared/contratos';
import {
    encontrarDuplicada,
    esquemaEsquecer,
    esquemaLembrar,
    esquemaMemoria,
    limiteFixadasAutomaticas,
    selecionarMemorias,
    type Memoria,
} from '../../shared/memoria';
import type { FerramentaPreparada } from './ferramentas';

type Dependencias = {
    dados: () => Dados;
    salvar: () => Promise<void>;
};

const maximoMemorias = 2000;

/**
 * Guarda o que a Selene aprende sobre o usuário. O modelo principal registra fatos com as ferramentas `lembrar`
 * e `esquecer`.
 */
export class Memorias {

    constructor(private readonly dependencias: Dependencias) {}

    get ativa(): boolean {
        return this.dependencias.dados().configuracao.memoria;
    }

    /** Memórias relevantes para a mensagem atual, ou nenhuma quando o recurso está desligado. */
    selecionar(consulta: string): Memoria[] {
        return this.ativa ? selecionarMemorias(consulta, this.dependencias.dados().memorias) : [];
    }

    /** Valida a chamada de ferramenta antes de qualquer efeito, seguindo o contrato das demais ferramentas. */
    preparar(nome: string, entrada: unknown, conversa: Conversa): FerramentaPreparada {
        if (nome === 'lembrar') {
            const argumentos = esquemaLembrar.parse(entrada);
            return {
                argumentos,
                aprovacao: false,
                previa: argumentos.texto,
                executar: async () => {
                    const salva = await this.registrar([argumentos], 'ferramenta', conversa.id);
                    return salva.length ? 'Memória salva.' : 'Esta informação já estava salva.';
                },
            };
        }
        const { id } = esquemaEsquecer.parse(entrada);
        return {
            argumentos: { id },
            aprovacao: false,
            previa: id,
            executar: async () => {
                await this.remover(id);
                return 'Memória apagada.';
            },
        };
    }

    async fixar(id: string, fixada: boolean): Promise<void> {
        const memoria = this.obter(id);
        const anterior = memoria.fixada;
        memoria.fixada = fixada;
        try {
            await this.dependencias.salvar();
        } catch (erro) {
            memoria.fixada = anterior;
            throw erro;
        }
    }

    async remover(id: string): Promise<void> {
        this.obter(id);
        const dados = this.dependencias.dados();
        const anteriores = dados.memorias;
        dados.memorias = anteriores.filter((memoria) => memoria.id !== id);
        try {
            await this.dependencias.salvar();
        } catch (erro) {
            dados.memorias = anteriores;
            throw erro;
        }
    }

    private obter(id: string): Memoria {
        const memoria = this.dependencias.dados().memorias.find((item) => item.id === id);
        if (!memoria) throw new Error('Memória não encontrada.');
        return memoria;
    }

    private async registrar(
        fatos: { texto: string; categoria: Memoria['categoria'] }[],
        origem: Memoria['origem'],
        conversaId: string,
    ): Promise<Memoria[]> {
        const dados = this.dependencias.dados();
        if (!dados.configuracao.memoria) throw new Error('A memória está desativada nas configurações.');
        const anteriores = dados.memorias;
        const novas: Memoria[] = [];
        let fixadas = anteriores.filter((memoria) => memoria.fixada).length;
        for (const fato of fatos) {
            if (encontrarDuplicada(fato.texto, [...anteriores, ...novas])) continue;
            const automatica = ['identidade', 'contato'].includes(fato.categoria) && fixadas < limiteFixadasAutomaticas;
            if (automatica) fixadas++;
            novas.push(
                esquemaMemoria.parse({
                    id: randomUUID(),
                    ...fato,
                    fixada: automatica,
                    origem,
                    conversaId,
                    criadoEm: new Date().toISOString(),
                }),
            );
        }
        if (!novas.length) return [];
        dados.memorias = [...anteriores, ...novas].slice(-maximoMemorias);
        try {
            await this.dependencias.salvar();
        } catch (erro) {
            dados.memorias = anteriores;
            throw erro;
        }
        return novas;
    }
}
