import { CaretRightIcon } from '@phosphor-icons/react';
import type { Acao, PonteSelene } from '../../shared/contratos';
import { resumirAcoes } from '../../shared/atividade';
import { AcaoConversa } from './AcaoConversa';
import type { Executar } from './Configuracoes';
import { escolherIconeAcao, IconeAcao } from './IconeAcao';
import { TextoAtividade } from './TextoAtividade';

export function GrupoAcoesConversa({
    acoes, ponte, executar, emExecucao,
}: {
    acoes: Acao[];
    ponte?: PonteSelene;
    executar: Executar;
    emExecucao: boolean;
}) {
    const ativo = emExecucao && acoes.some((a) => a.estado === 'preparando' || a.estado === 'executando');
    const comandos = acoes.every((a) => a.nome === 'executar_terminal');
    const primeiro = escolherIconeAcao(acoes[0]!);
    const icone = comandos ? 'terminal' : acoes.every((a) => escolherIconeAcao(a) === primeiro) ? primeiro : 'ferramenta';
    const titulo = ativo ? `Executando ${acoes.length} ${comandos ? 'comandos' : 'ações'}` : resumirAcoes(acoes);
    return (
        <details data-ui="grupo-acoes" className="my-1 min-w-0 text-secundario text-sm group/acoes">
            <summary title={titulo} className="flex min-h-6 items-center gap-1.5 cursor-pointer list-none
                [&::-webkit-details-marker]:hidden hover:text-principal transition-colors select-none">
                <span className="grid size-6 shrink-0 place-items-center opacity-75">
                    <IconeAcao nome={icone} className="size-4" />
                </span>
                <span className="truncate"><TextoAtividade ativo={ativo}>{titulo}</TextoAtividade></span>
                <CaretRightIcon size={12} className="shrink-0 transition-transform group-open/acoes:rotate-90" />
            </summary>
            <div className="pl-4">
                {acoes.map((acao) => (
                    <AcaoConversa key={acao.id} acao={acao} emExecucao={emExecucao} ponte={ponte} executar={executar} />
                ))}
            </div>
        </details>
    );
}
