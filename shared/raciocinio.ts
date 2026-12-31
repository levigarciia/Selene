import { catalogoModelos, encontrarModeloLocal } from './catalogo';
import type { Conversa, Modelo } from './contratos';
import { exigeRuntimeLfm3 } from './runtimeModelo';

export type NivelRaciocinio = NonNullable<Conversa['nivelRaciocinio']>;

export const nomesRaciocinio: Record<NivelRaciocinio, string> = {
    desativado: 'Desativado',
    minimo: 'Mínimo',
    ultra: 'Ultra',
    baixo: 'Baixo',
    medio: 'Médio',
    alto: 'Alto',
    xhigh: 'Extra alto',
    max: 'Máximo',
};

/** Níveis locais do llama.cpp, expostos somente para famílias com template de raciocínio conhecido. */
const niveisLocais: NivelRaciocinio[] = ['desativado', 'baixo', 'medio', 'alto'];

export function niveisRaciocinio(modelo?: Modelo): NivelRaciocinio[] {
    if (!modelo) return [];
    if (exigeRuntimeLfm3(modelo)) return [];
    const item = catalogoModelos.find((entrada) => encontrarModeloLocal(entrada, [modelo]));
    if (item) {
        if (!item.capacidades.includes('raciocinio')) return [];
        return item.familia === 'deepseek' ? ['baixo', 'medio', 'alto'] : niveisLocais;
    }
    const nome = `${modelo.nome} ${modelo.caminho}`.toLowerCase();
    if (/qwen3(?:[.\s_-]|$)/.test(nome)) return niveisLocais;
    if (/deepseek[\s_-]*r1/.test(nome)) return ['baixo', 'medio', 'alto'];
    return [];
}

/** Resolve escolhas antigas ou incompatíveis ao trocar o modelo da conversa. */
export function resolverNivelRaciocinio(modelo?: Modelo, nivel?: NivelRaciocinio): NivelRaciocinio {
    const niveis = niveisRaciocinio(modelo);
    if (nivel && niveis.includes(nivel)) return nivel;
    if (niveis.includes('desativado') || !niveis.length) return 'desativado';
    return niveis.includes('medio') ? 'medio' : niveis[0];
}

/** Reserva tokens para a resposta final e aplica o orçamento ao raciocínio do servidor local. */
export function parametrosRaciocinio(
    modelo: Modelo | undefined,
    nivel: NivelRaciocinio | undefined,
    maxTokens: number,
) {
    const resolvido = resolverNivelRaciocinio(modelo, nivel);
    if (modelo && exigeRuntimeLfm3(modelo)) {
        return {
            chat_template_kwargs: { enable_thinking: false },
            reasoning_format: 'deepseek',
        };
    }
    const proporcao = {
        desativado: 0,
        baixo: 0.25,
        medio: 0.5,
        alto: 0.75,
        xhigh: 0.75,
        max: 0.75,
        minimo: 0.1,
        ultra: 0.75,
    }[resolvido];
    return {
        chat_template_kwargs: { enable_thinking: resolvido !== 'desativado' },
        reasoning_budget_tokens: Math.floor(maxTokens * proporcao),
        reasoning_format: 'deepseek',
    };
}
