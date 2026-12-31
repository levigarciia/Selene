import { z } from 'zod';
/** Profundidade máxima de delegação: um subagente pode delegar, mas a cadeia não cresce sem limite. */
export const profundidadeMaximaSubagentes = 3;
export const papeisSubagente = ['implementacao', 'pesquisa', 'revisao', 'design', 'teste', 'geral'] as const;

/** Vínculo persistido de uma conversa filha com a conversa que a delegou. */
export const esquemaVinculoSubagente = z.object({
    paiId: z.string().uuid(),
    tarefaId: z.string().uuid(),
    papel: z.enum(papeisSubagente),
    profundidade: z.number().int().min(1).max(profundidadeMaximaSubagentes),
});
export type VinculoSubagente = z.infer<typeof esquemaVinculoSubagente>;
