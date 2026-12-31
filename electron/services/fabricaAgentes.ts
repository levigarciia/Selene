import type { Conversa, Dados, Evento, Mensagem } from '../../shared/contratos';
import { Agente } from './agente';
import type { EnviosCode } from './enviosCode';
import type { Memorias } from './memorias';
import type { ServicoWeb } from '../../shared/web';
import type { ServicoComputador } from '../../shared/computador';
import { Checkpoints } from './checkpoints';

export type ContextoAgentes = {
    dados: () => Dados;
    salvar: () => Promise<void>;
    publicar: (evento: Evento) => void;
    publicarEstado: () => void;
    memorias: Memorias;
    enviosCode: EnviosCode;
    web: ServicoWeb;
    computador?: ServicoComputador;
    pastaAlteracoes: string;
    rtkDisponivel: () => boolean;
    lerImagem: (id: string) => Promise<string>;
    completarLocal: (corpo: unknown, sinal: AbortSignal) => Promise<Response>;
    contextoProjetoChat: (conversa: Conversa) => { instrucao: string; referencias: string } | null;
};

export function criarAgente(contexto: ContextoAgentes): Agente {
    const publicarMensagem = (mensagem: Mensagem) => {
        const conversaId =
            agente.conversaId ??
            contexto.dados().conversas.find((conversa) => conversa.mensagens.some((item) => item.id === mensagem.id))
                ?.id;
        if (conversaId) contexto.publicar({ tipo: 'mensagem', conversaId, mensagem });
        if (!agente.conversaId) contexto.publicarEstado();
    };
    const agente: Agente = new Agente({
        checkpoints: new Checkpoints(contexto.pastaAlteracoes + '/checkpoints'),
        pastaAlteracoes: contexto.pastaAlteracoes,
        memorias: contexto.memorias,
        conversas: () => contexto.dados().conversas,
        receberDirecoes: (conversa) =>
            conversa.modo === 'code' ? contexto.enviosCode.receberDirecoes(conversa) : Promise.resolve([]),
        web: contexto.web,
        rtkDisponivel: contexto.rtkDisponivel,
        computador: contexto.computador,
        contextoProjetoChat: contexto.contextoProjetoChat,
        completar: contexto.completarLocal,
        lerImagem: contexto.lerImagem,
        salvar: contexto.salvar,
        publicar: publicarMensagem,
    });
    return agente;
}
