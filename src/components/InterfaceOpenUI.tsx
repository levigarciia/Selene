import { BuiltinActionType, Renderer, type ActionEvent } from '@openuidev/react-lang';
import { bibliotecaOpenUI } from './bibliotecaOpenUI';
import { ThemeProvider } from '@openuidev/react-ui';
import { useMemo, useState } from 'react';
import { normalizarCodigoOpenUI } from '../../shared/normalizarOpenUI';
import InterfaceOpenUILegada from './InterfaceOpenUILegada';
import { montarMensagemAcaoOpenUI } from '../../shared/acoesOpenUI';

/** Apresenta a biblioteca oficial e encaminha ações e valores à conversa atual. */
export default function InterfaceOpenUI({ codigo, gerando, enviar }: {
    codigo: string;
    gerando: boolean;
    enviar?: (texto: string) => void;
}) {
    const [falha, definirFalha] = useState(false);
    const [link, definirLink] = useState<string>();
    const codigoNormalizado = useMemo(() => normalizarCodigoOpenUI(codigo), [codigo]);
    if (/root\s*=\s*Painel\(/.test(codigo)) {
        return <InterfaceOpenUILegada codigo={codigo} gerando={gerando} enviar={enviar} />;
    }
    const agir = (evento: ActionEvent) => {
        if (gerando || !enviar) return;
        if (evento.type === BuiltinActionType.ContinueConversation) {
            enviar(montarMensagemAcaoOpenUI(evento));
        }
        if (evento.type === BuiltinActionType.OpenUrl && typeof evento.params.url === 'string') {
            try {
                const url = new URL(evento.params.url);
                if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
                    definirLink(url.href);
                    if (window.selene?.abrirUrlExterna) void window.selene.abrirUrlExterna(url.href);
                    else window.open(url.href, '_blank', 'noopener,noreferrer');
                }
            } catch { definirFalha(true); }
        }
    };
    return <section data-ui="openui" className={[
        'my-4 min-w-0 w-full text-left text-[14px] leading-normal',
        '[&_[data-radix-aspect-ratio-wrapper]]:pb-0! [&_[data-radix-aspect-ratio-wrapper]]:aspect-[3/2]',
        '[&_[data-radix-aspect-ratio-wrapper]]:max-h-[320px]',
        '[&_.openui-image]:max-h-[320px] [&_.openui-image]:object-cover [&_.openui-image]:w-full',
    ].join(' ')}>
        <ThemeProvider mode="dark">
            <div className={!enviar || gerando ? 'pointer-events-none opacity-80' : ''}>
                <Renderer response={codigoNormalizado} library={bibliotecaOpenUI} isStreaming={gerando}
                    publishObservability={false} onAction={agir}
                    onError={(erros) => definirFalha(erros.some((erro) => erro.severity !== 'warning'))} />
            </div>
            {link && <a href={link} target="_blank" rel="noopener noreferrer" onClick={(evento) => {
                if (window.selene?.abrirUrlExterna) {
                    evento.preventDefault();
                    void window.selene.abrirUrlExterna(link);
                }
            }}
                className="mt-3 block break-all underline">{link}</a>}
            {falha && !gerando && <div role="alert" className="mt-3 rounded-lg border border-borda p-3">
                <p>Não foi possível apresentar toda a interface.</p>
                {enviar && <button className="mt-2 rounded-lg border border-borda px-3 py-2"
                    onClick={() => enviar('Refaça a última interface usando apenas componentes e sintaxe OpenUI válidos.')}>
                    Refazer interface
                </button>}
                <details className="mt-2 text-xs text-secundario"><summary>Detalhes técnicos</summary>
                    <pre className="overflow-auto whitespace-pre-wrap">{codigo}</pre>
                </details>
            </div>}
        </ThemeProvider>
    </section>;
}
