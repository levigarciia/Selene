import { expect, test } from 'bun:test';
import { montarMensagemAcaoOpenUI } from '../shared/acoesOpenUI';

test('preserva os dados preenchidos sem expor metadados dos controles', () => {
    const mensagem = montarMensagemAcaoOpenUI({ type: 'continue_conversation', params: { context: 'Planejar viagem' },
        humanFriendlyMessage: 'Próximo passo', formName: 'viagem', formState: { viagem: {
            destino: { value: 'Lisboa' }, duracao: { value: [7], componentType: 'Slider' },
            datas: { value: { from: new Date('2026-11-20'), to: new Date('2026-11-24') } },
        } } });
    expect(mensagem).toContain('"destino":"Lisboa"');
    expect(mensagem).toContain('"duracao":[7]');
    expect(mensagem).toContain('"from":"2026-11-20T00:00:00.000Z"');
    expect(mensagem).not.toContain('componentType');
});
