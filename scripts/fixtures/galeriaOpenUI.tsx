import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import InterfaceOpenUI from '../../src/components/InterfaceOpenUI';
import { exemplosOpenUI } from './interfacesOpenUI';
import { MensagemConversa } from '../../src/components/MensagemConversa';
import { esquemaMensagem } from '../../shared/contratos';

function Galeria() {
    const exemplos = { ...exemplosOpenUI, ...(window as unknown as {
        exemplosOpenUI?: Partial<typeof exemplosOpenUI>;
    }).exemplosOpenUI };
    const [exemplo, definirExemplo] = useState<keyof typeof exemplosOpenUI>('hoteis');
    const [mensagem, definirMensagem] = useState('');
    const [etapa, definirEtapa] = useState(0);
    const codigoStreaming = etapa === 1
        ? 'root = Stack([Card([CardHeader("Hotéis modernos")])])'
        : 'root = Stack([Card([CardHeader("Hotéis modernos"), TextContent("Detalhes da seleção")])])';
    return <main className="mx-auto max-w-5xl p-6">
        <nav className="mb-5 flex gap-3">{Object.keys(exemplosOpenUI).map((nome) =>
            <button key={nome} className="rounded-lg border border-borda px-4 py-2"
                onClick={() => definirExemplo(nome as keyof typeof exemplosOpenUI)}>{nome}</button>)}</nav>
        <button onClick={() => definirEtapa((atual) => atual + 1)}>Avançar streaming</button>
        {etapa > 0 && <MensagemConversa executar={async () => undefined} emExecucao
            mensagem={esquemaMensagem.parse({ id: '00000000-0000-4000-8000-000000000001', papel: 'assistant',
                texto: 'Seleção de hotéis:\n\n```\n' + codigoStreaming,
                estado: 'gerando', criadoEm: new Date().toISOString() })} />}
        <InterfaceOpenUI key={exemplo} codigo={exemplos[exemplo]} gerando={false} enviar={definirMensagem} />
        <output data-testid="acao" className="block whitespace-pre-wrap wrap-anywhere">{mensagem}</output>
    </main>;
}

createRoot(document.getElementById('root')!).render(<Galeria />);
