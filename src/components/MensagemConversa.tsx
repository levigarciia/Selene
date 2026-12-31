import { TextoAtividade } from './TextoAtividade';
import {
    ArrowsClockwiseIcon,
    CaretRightIcon,
    InfoIcon,
    PencilSimpleIcon,
    SpeakerHighIcon,
    StopIcon,
} from '@phosphor-icons/react';
import { lazy, memo, Suspense, useEffect, useState } from 'react';
import type { Mensagem, PonteSelene } from '../../shared/contratos';
import { type BlocoApresentacao, agruparAtividade, obterResumoTrabalho } from '../../shared/atividade';
import { GrupoAcoesConversa } from './GrupoAcoesConversa';
import type { Executar } from './Configuracoes';
import { AcaoConversa } from './AcaoConversa';
import { ImagemConversa } from './ImagemConversa';
import { NavegadorConversa } from './NavegadorConversa';
import type { PreviaNavegador } from '../../shared/web';
import { AlteracoesTurno } from './AlteracoesTurno';
import { RestaurarTurno } from './RestaurarTurno';
import { separarBlocosOpenUI } from '../../shared/blocosOpenUI';

const InterfaceOpenUI = lazy(() => import('./InterfaceOpenUI'));

const TextoMarkdown = lazy(() => import('./TextoMarkdown'));

function Texto({ texto, openui = false, gerando = false, enviar }: {
    texto: string; openui?: boolean; gerando?: boolean; enviar?: (texto: string) => void;
}) {
    const partes = openui ? separarBlocosOpenUI(texto) : [];
    if (partes.some((parte) => parte.tipo === 'interface')) {
        return <>{partes.map((parte, indice) => parte.tipo === 'interface'
            ? <Suspense key={indice} fallback={<p role="status">Preparando interface…</p>}>
                <InterfaceOpenUI codigo={parte.conteudo} gerando={gerando && parte.aberto} enviar={enviar} />
            </Suspense>
            : <Texto key={indice} texto={parte.conteudo} />)}</>;
    }
    if (!texto.trim()) return null;
    return (
        <div
            data-ui="markdown"
            className={[
                '[[data-ui~=mensagem-usuario]_&]:bg-selecionado',
                '[[data-ui~=mensagem-usuario]_&]:rounded-[12px] [[data-ui~=mensagem-usuario]_&]:px-[18px]',
                '[[data-ui~=mensagem-usuario]_&]:py-[14px] wrap-anywhere [&_p]:mt-0 [&_p]:mb-[14px]',
                '[&_p]:mx-0 [&_p:last-child]:mb-0 [&_ul]:pl-[24px] [&_ul]:list-disc [&_ul]:mx-0',
                '[&_ul]:my-[10px] [&_ol]:pl-[24px] [&_ol]:list-decimal [&_ol]:mx-0 [&_ol]:my-[10px]',
                '[&_pre]:bg-[#090a0c] [&_pre]:rounded-[9px] [&_pre]:overflow-auto [&_pre]:text-[12px]',
                '[&_pre]:p-[16px] [&_pre]:mx-0 [&_pre]:my-[14px] [&_pre]:border [&_pre]:border-solid',
                '[&_pre]:border-[#2a2d33] [&_code]:font-mono',
                '[&_code]:text-[#ddd5e6] [&_:not(pre)_>_code]:bg-[#25282e] [&_:not(pre)_>_code]:rounded-[4px]',
                '[&_:not(pre)_>_code]:px-[5px] [&_:not(pre)_>_code]:py-[2px] [&_h1]:text-[18px]',
                '[&_h1]:font-semibold [&_h1]:mt-[20px] [&_h1]:mb-[10px] [&_h1]:mx-0 [&_h2]:text-[18px]',
                '[&_h2]:font-semibold [&_h2]:mt-[20px] [&_h2]:mb-[10px] [&_h2]:mx-0 [&_h3]:text-[18px]',
                '[&_h3]:font-semibold [&_h3]:mt-[20px] [&_h3]:mb-[10px] [&_h3]:mx-0',
                '[&_blockquote]:border-l-[2px] [&_blockquote]:border-solid',
                '[&_blockquote]:border-l-[#6a557f] [&_blockquote]:pl-[16px] [&_blockquote]:text-[#b0b7c0]',
                '[&_blockquote]:mx-0 [&_blockquote]:my-[15px] [&_table]:border-collapse',
                '[&_table]:text-[12px] [&_table]:w-full [&_th]:text-left [&_th]:p-[7px] [&_th]:border',
                '[&_th]:border-solid [&_th]:border-[#35383f] [&_td]:text-left [&_td]:p-[7px]',
                '[&_td]:border [&_td]:border-solid [&_td]:border-[#35383f]',
                '[[data-ui~=atividade-tarefa]_>_&]:mx-0 [[data-ui~=atividade-tarefa]_>_&]:my-[14px]',
                '[[data-ui~=usuario-direita]_[data-ui~=atividade-tarefa]_>_&]:my-0',
                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:bg-selecionado',
                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:rounded-[12px]',
                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-principal',
                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:px-[18px]',
                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:py-[14px]',
                '[[data-ui~=raciocinio-mensagem]_&]:max-h-[240px]',
                '[[data-ui~=raciocinio-mensagem]_&]:overflow-y-auto',
                '[[data-ui~=raciocinio-mensagem]_&]:pr-[8px]',
            ].join(' ')}
        >
            <Suspense fallback={<p>{texto}</p>}>
                <TextoMarkdown texto={texto} />
            </Suspense>
        </div>
    );
}

function TempoTrabalho({ inicio }: { inicio: string }) {
    const [agora, definirAgora] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => definirAgora(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    const segundos = Math.max(0, Math.floor((agora - Date.parse(inicio)) / 1000)) || 0;
    return <span className="tabular-nums">Trabalhando há {segundos >= 60 ? Math.floor(segundos / 60) + ' min ' : ''}{segundos % 60} s</span>;
}

/** Apresenta o texto e recolhe sequências concluídas na ordem real da conversa. */
export const MensagemConversa = memo(function MensagemConversa({
    mensagem,
    conversaId,
    modo = 'chat',
    emExecucao = false,
    ponte,
    executar,
    reenviar,
    editando = false,
    cancelarEdicao,
    regerar,
    edicaoDesativada = false,
    previaNavegador,
    falando = false,
    alternarFala,
    enviarOpenUI,
}: {
    enviarOpenUI?: (texto: string) => void;
    mensagem: Mensagem;
    conversaId?: string;
    modo?: 'chat' | 'code';
    emExecucao?: boolean;
    ponte?: PonteSelene;
    executar: Executar;
    reenviar?: (mensagemId: string, texto: string) => void;
    editando?: boolean;
    cancelarEdicao?: () => void;
    regerar?: (mensagemId: string) => Promise<void>;
    edicaoDesativada?: boolean;
    previaNavegador?: PreviaNavegador;
    falando?: boolean;
    alternarFala?: (mensagemId: string, texto: string) => void;
}) {
    const [mostrarTokens, definirMostrarTokens] = useState(false);
    const tokens = mensagem.desempenho?.tokensPorSegundo;
    const gerando = emExecucao && mensagem.estado === 'gerando' && !mensagem.concluidoEm;
    const resumo = modo === 'code' ? obterResumoTrabalho(mensagem) : null;
    const podeOuvir = !!alternarFala && mensagem.papel === 'assistant' && !gerando && !!mensagem.texto.trim();
    const trabalhando = gerando && modo === 'code' && mensagem.papel === 'assistant';
    const blocos = resumo?.atividade ?? agruparAtividade(mensagem);
    function apresentarBloco(bloco: BlocoApresentacao, indice: number): React.ReactNode {
        return bloco.tipo === 'texto' ? (
            <Texto key={`texto-${indice}`} texto={bloco.texto} openui={mensagem.papel === 'assistant'}
                gerando={gerando} enviar={enviarOpenUI} />
        ) : bloco.tipo === 'raciocinio' ? (
            <details key={`raciocinio-${bloco.inicio}`}
                data-ui="raciocinio-mensagem"
                className={[
                    'text-[var(--texto-secundario,_#9299a3)] text-[13px] mt-[10px] mb-[18px] mx-0',
                    '[&_>_summary]:flex [&_>_summary]:items-center [&_>_summary]:gap-[8px]',
                    '[&_>_summary]:cursor-pointer [&_>_summary]:list-none',
                    '[&_>_summary::-webkit-details-marker]:hidden',
                    '[&[open]_>_summary_svg]:[transform:rotate(90deg)]',
                ].join(' ')}
            >
                <summary>
                    <TextoAtividade ativo={bloco.ultimo && gerando && mensagem.faseGeracao === 'raciocinando'}>
                        {bloco.ultimo && gerando && mensagem.faseGeracao === 'raciocinando' ? 'Raciocinando' : 'Raciocínio'}
                    </TextoAtividade>
                    <CaretRightIcon size={13} />
                </summary>
                <Texto texto={bloco.texto} />
            </details>
        ) : bloco.tipo === 'grupo' ? (
            <GrupoAcoesConversa
                key={`grupo-${bloco.acoes[0]!.id}`}
                acoes={bloco.acoes}
                emExecucao={gerando}
                comRaciocinio={bloco.itens.some((item) => item.tipo === 'raciocinio')}
                raciocinando={gerando && mensagem.faseGeracao === 'raciocinando' &&
                    bloco.itens.some((item) => item.tipo === 'raciocinio' && item.ultimo)}
            >
                {bloco.itens.map(apresentarBloco)}
            </GrupoAcoesConversa>
        ) : (
            <AcaoConversa
                key={bloco.acao.id}
                acao={bloco.acao}
                emExecucao={gerando}
                ponte={ponte}
                executar={executar}
            />
        );
    }
    const atividade = blocos.map(apresentarBloco);
    const mostrarNavegador =
        gerando &&
        previaNavegador?.origem === 'navegador' &&
        mensagem.acoes.some((acao) => acao.nome === 'controlar_navegador');
    const painelNavegador = mostrarNavegador ? (
        <NavegadorConversa previa={previaNavegador} ponte={ponte} executar={executar} />
    ) : null;
    return (
        <article
            id={`mensagem-${mensagem.id}`}
            data-ui={`mensagem ${mensagem.papel === 'user' ? 'mensagem-usuario usuario-direita' : ''}`}
            className={[
                'group/mensagem mb-[35px] text-[14px] leading-[1.8]',
                'transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none',
                editando ? '[&_[data-ui~=markdown]]:outline [&_[data-ui~=markdown]]:outline-dashed' : '',
                editando ? '[&_[data-ui~=markdown]]:outline-[#7772bc] [&_[data-ui~=markdown]]:bg-transparent!' : '',
                mensagem.papel === 'user'
                    ? ['[&&]:flex', '[&&]:flex-col', '[&&]:items-end', '[&&]:gap-[8px]'].join(' ')
                    : '',
            ].join(' ')}
        >
            {trabalhando ? (
                <div data-ui="tempo-trabalho" className="mb-3 border-b border-borda pb-2 text-[14px] leading-[22px] text-secundario">
                    <TempoTrabalho inicio={mensagem.criadoEm} />
                </div>
            ) : <div
                data-ui="autor"
                className={[
                    'text-secundario text-[11px] mb-[9px]',
                    '[[data-ui~=usuario-direita]_&]:text-right',
                    '[[data-ui~=usuario-direita]_&]:text-[#b5a2dc]',
                    '[[data-ui~=usuario-direita]_&]:mb-[4px]',
                ].join(' ')}
            >
                {mensagem.papel === 'user' ? 'Você' : 'Selene'}
            </div>}
            <div
                data-ui="conteudo"
                className={[
                    'relative',
                    '[[data-ui~=usuario-direita]_&]:flex',
                    '[[data-ui~=usuario-direita]_&]:flex-col',
                    '[[data-ui~=usuario-direita]_&]:gap-[12px]',
                    '[[data-ui~=usuario-direita]_&]:items-end',
                ].join(' ')}
            >
                {!!mensagem.imagens?.length && (
                    <div data-ui="imagens-mensagem" className="flex flex-wrap gap-[10px] mb-[12px]">
                        {mensagem.imagens.map((imagem) => (
                            <ImagemConversa key={imagem.id} imagem={imagem} ponte={ponte} />
                        ))}
                    </div>
                )}
                {!!mensagem.compactacoes?.length && (
                    <details
                        data-ui="compactacao-contexto"
                        className="mb-[12px] text-secundario text-[12px] [&_summary]:cursor-pointer"
                    >
                        <summary>Contexto compactado automaticamente</summary>
                        {mensagem.compactacoes.map((item, indice) => (
                            <p key={indice}>
                                Estimativa: {item.tokensAntes.toLocaleString('pt-BR')} para{''}
                                {item.tokensDepois.toLocaleString('pt-BR')} tokens. Histórico preservado.
                            </p>
                        ))}
                    </details>
                )}
                <div data-ui="atividade-tarefa" className={trabalhando ? [
                    'flex flex-col gap-3 text-[14px] leading-[1.6]',
                    '[&>[data-ui~=markdown]]:my-0! [&>[data-ui~=grupo-acoes]]:my-0',
                    '[&>[data-ui~=acao]]:my-0! [&_summary]:text-[14px]!',
                    '[&_[data-ui~=grupo-acoes]>summary>span:first-child]:opacity-60',
                ].join(' ') : undefined}>
                        {resumo ? (
                            <>
                                <details data-ui="resumo-trabalho" className="mb-[10px] text-secundario group/trabalho">
                                    <summary className="flex min-h-6 items-center gap-1 cursor-pointer text-sm list-none hover:text-principal [&::-webkit-details-marker]:hidden">
                                        Trabalhou por {resumo.duracao}
                                        <CaretRightIcon size={12} className="group-open/trabalho:rotate-90" />
                                    </summary>
                                    <div className="pt-[10px]">
                                        {atividade}
                                    </div>
                                </details>
                                <Texto texto={resumo.textoFinal} openui gerando={gerando} enviar={enviarOpenUI} />
                            </>
                        ) : (
                            atividade
                        )}
                        {painelNavegador}
                </div>
                {editando && (
                    <div className="flex items-center justify-end gap-3 text-[11px] text-secundario">
                        <span>Editando no campo de mensagem</span>
                        <button type="button" onClick={cancelarEdicao} disabled={edicaoDesativada}
                            className="font-medium text-principal hover:underline">Cancelar</button>
                    </div>
                )}
                {modo === 'chat' && mensagem.papel === 'user' && reenviar && !editando && (
                    <button
                        type="button"
                        data-ui="editar-mensagem"
                        aria-label="Editar e reenviar mensagem"
                        title="Editar e reenviar mensagem"
                        disabled={edicaoDesativada}
                        onClick={() => reenviar(mensagem.id, mensagem.texto)}
                        className={[
                            'absolute top-full right-0 z-10 grid place-items-center rounded-[6px] size-[24px]',
                            'transition-opacity duration-200 motion-reduce:transition-none',
                            'opacity-0 pointer-events-none group-hover/mensagem:opacity-100',
                            'group-hover/mensagem:pointer-events-auto focus-visible:opacity-100',
                            'focus-visible:pointer-events-auto text-secundario hover:text-principal hover:bg-hover',
                        ].join(' ')}
                    >
                        <PencilSimpleIcon size={14} />
                    </button>
                )}
                {gerando && mensagem.faseContexto === 'compactando' && (
                    <span
                        data-ui="texto-secundario indicador-geracao"
                        className={[
                            'text-secundario text-[12px] leading-[1.7] block pt-[8px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:block',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:pt-[8px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:leading-[1.7]',
                            '[[data-ui~=usuario-direita]_&]:block',
                            '[[data-ui~=usuario-direita]_&]:pt-[8px]',
                            '[[data-ui~=usuario-direita]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_&]:leading-[1.7]',
                        ].join(' ')}
                        role="status"
                    >
                        Compactando contexto
                    </span>
                )}
                {gerando && mensagem.faseGeracao === 'ligandoModelo' && (
                    <div role="status" data-ui="ligando-modelo" className="text-[13px] pt-[8px]">
                        <TextoAtividade ativo>Ligando modelo</TextoAtividade>
                    </div>
                )}
                {gerando && mensagem.acoes.at(-1)?.estado === 'aguardando' && (
                    <span
                        data-ui="texto-secundario indicador-geracao"
                        className={[
                            'text-secundario text-[12px] leading-[1.7] block pt-[8px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:block',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:pt-[8px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:leading-[1.7]',
                            '[[data-ui~=usuario-direita]_&]:block',
                            '[[data-ui~=usuario-direita]_&]:pt-[8px]',
                            '[[data-ui~=usuario-direita]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_&]:leading-[1.7]',
                        ].join(' ')}
                        role="status"
                    >
                        Aguardando sua decisão
                    </span>
                )}
                {gerando &&
                    !mensagem.texto.trim() &&
                    !mensagem.raciocinio &&
                    !mensagem.acoes.length &&
                    mensagem.faseGeracao !== 'ligandoModelo' &&
                    !mensagem.faseContexto && (
                        <span
                            data-ui="texto-secundario indicador-geracao"
                            className={[
                                'text-secundario text-[12px] leading-[1.7] block pt-[8px]',
                                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:block',
                                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:pt-[8px]',
                                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-secundario',
                                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[12px]',
                                '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:leading-[1.7]',
                                '[[data-ui~=usuario-direita]_&]:block',
                                '[[data-ui~=usuario-direita]_&]:pt-[8px]',
                                '[[data-ui~=usuario-direita]_&]:text-secundario',
                                '[[data-ui~=usuario-direita]_&]:text-[12px]',
                                '[[data-ui~=usuario-direita]_&]:leading-[1.7]',
                            ].join(' ')}
                            role="status"
                            aria-label="Preparando resposta"
                        >
                            ···
                        </span>
                    )}
                {mensagem.alteracoes && conversaId && !gerando && (
                    <AlteracoesTurno
                        alteracoes={mensagem.alteracoes}
                        conversaId={conversaId}
                        mensagemId={mensagem.id}
                        ponte={ponte}
                        executar={executar}
                    />
                )}
                {mensagem.checkpoint && conversaId && ponte && !gerando && (
                    <RestaurarTurno conversaId={conversaId} mensagemId={mensagem.id} ponte={ponte} executar={executar} />
                )}
                {mensagem.checkpointRestaurado && (
                    <p className="text-xs text-secundario mt-2">Arquivos restaurados.</p>
                )}
                {mensagem.estado === 'interrompida' && (
                    <span
                        data-ui="texto-secundario"
                        className={[
                            'text-secundario text-[12px] leading-[1.7]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:leading-[1.7]',
                            '[[data-ui~=usuario-direita]_&]:text-secundario',
                            '[[data-ui~=usuario-direita]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_&]:leading-[1.7]',
                        ].join(' ')}
                    >
                        Interrompida
                    </span>
                )}
                {mensagem.estado === 'erro' && (
                    <span
                        data-ui="texto-erro"
                        className={[
                            'text-[#e9aaa7] text-[12px]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[#e9aaa7]',
                            '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-[12px]',
                            '[[data-ui~=usuario-direita]_&]:text-[#e9aaa7]',
                            '[[data-ui~=usuario-direita]_&]:text-[12px]',
                        ].join(' ')}
                    >
                        A tarefa não foi concluída
                    </span>
                )}
                {mensagem.papel === 'assistant' &&
                    !trabalhando && (!!tokens || podeOuvir ||
                        (modo === 'chat' && regerar && !gerando)) && (
                        <div
                            data-ui="velocidade-mensagem"
                            className={[
                                'flex items-center gap-[8px] mt-[8px] text-[11px] opacity-0 pointer-events-none',
                                'group-hover/mensagem:opacity-100 group-hover/mensagem:pointer-events-auto',
                                'focus-within:opacity-100 focus-within:pointer-events-auto',
                            ].join(' ')}
                        >
                            {(!!tokens) && (
                                <button
                                    data-ui="botao-icone botao-icone-tokens"
                                    className={[
                                        '[[data-ui~=marca]_&]:ml-auto [[data-ui~=sidebar-recolhida]_[data-ui~=marca]_&]:m-0',
                                        [
                                            'inline-flex items-center justify-center bg-transparent text-secundario',
                                            'rounded-[6px] p-[8px]',
                                        ].join(' '),
                                        'border-0 border-solid border-current [&:hover:not(:disabled)]:text-principal',
                                        '[&:hover:not(:disabled)]:bg-hover [[data-ui~=rodape-entrada]_&]:p-0',
                                        '[[data-ui~=velocidade-mensagem]_&]:inline-flex',
                                        '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:text-secundario',
                                        '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&]:border-borda',
                                        '[[data-ui~=usuario-direita]_[data-ui~=conteudo]_&:hover:not(:disabled)]:bg-hover',
                                        '[[data-ui~=usuario-direita]_&]:text-secundario',
                                        '[[data-ui~=usuario-direita]_&]:border-borda',
                                        '[[data-ui~=usuario-direita]_&:hover:not(:disabled)]:text-principal',
                                        '[[data-ui~=usuario-direita]_&:hover:not(:disabled)]:bg-hover',
                                        "[[data-ui~=rodape-sidebar]_&[aria-current='page']]:text-[#b5a2dc]",
                                        '[@media(width<=760px)]:[[data-ui~=sidebar]_[data-ui~=marca]_&]:hidden',
                                    ].join(' ')}
                                    onClick={() => definirMostrarTokens(!mostrarTokens)}
                                    aria-label={
                                        mostrarTokens
                                            ? 'Esconder informações da resposta'
                                            : 'Mostrar informações da resposta'
                                    }
                                >
                                    <InfoIcon size={14} />
                                </button>
                            )}
                            {modo === 'chat' && regerar && !gerando && (
                                <button
                                    type="button"
                                    aria-label="Regerar mensagem"
                                    title="Regerar mensagem"
                                    disabled={edicaoDesativada}
                                    onClick={() => void regerar(mensagem.id)}
                                    className={[
                                        'inline-flex items-center justify-center rounded-[6px] p-[8px] text-secundario',
                                        'hover:text-principal hover:bg-hover disabled:opacity-40',
                                    ].join(' ')}
                                >
                                    <ArrowsClockwiseIcon size={14} />
                                </button>
                            )}
                            {podeOuvir && (
                                <button
                                    type="button"
                                    aria-label={falando ? 'Parar leitura' : 'Ouvir resposta'}
                                    title={falando ? 'Parar leitura' : 'Ouvir resposta'}
                                    aria-pressed={falando}
                                    onClick={() => alternarFala!(mensagem.id, mensagem.texto)}
                                    className={[
                                        'inline-flex items-center justify-center rounded-[6px] p-[8px] text-secundario',
                                        'hover:text-principal hover:bg-hover aria-pressed:text-[#b5a2dc]',
                                    ].join(' ')}
                                >
                                    {falando ? <StopIcon size={14} /> : <SpeakerHighIcon size={14} />}
                                </button>
                            )}
                            {mostrarTokens && !!tokens && (
                                <span role="tooltip">
                                    {tokens.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} tokens/s
                                </span>
                            )}
                            {mostrarTokens && mensagem.desempenho?.tokensEntrada !== undefined && (
                                <span role="tooltip">
                                    Entrada desta resposta: {mensagem.desempenho.tokensEntrada.toLocaleString('pt-BR')}{' '}
                                    tokens
                                </span>
                            )}
                            {mostrarTokens && mensagem.medicoesModelo?.length && (
                                <details className="text-[11px] text-secundario">
                                    <summary className="cursor-pointer">
                                        {mensagem.medicoesModelo.length} chamadas ao modelo
                                    </summary>
                                    <ol className="mt-1 space-y-1">
                                        {mensagem.medicoesModelo.map((medicao, indice) => (
                                            <li key={indice}>
                                                {indice + 1}:{' '}
                                                {medicao.finalidade === 'compactacao' ? 'Resumo' : 'Resposta'}. Entrada:{' '}
                                                {medicao.tokensEntrada?.toLocaleString('pt-BR') ?? 'sem medição'}.{' '}
                                                Cache:{' '}
                                                {medicao.tokensEntradaCache?.toLocaleString('pt-BR') ?? 'sem medição'}.{' '}
                                                Saída: {medicao.tokensGerados.toLocaleString('pt-BR')} tokens.
                                            </li>
                                        ))}
                                    </ol>
                                </details>
                            )}
                        </div>
                    )}
            </div>
        </article>
    );
});
