import type { ActionEvent } from '@openuidev/lang-core';

function extrairValores(valor: unknown): unknown {
    if (valor instanceof Date) return valor.toISOString();
    if (Array.isArray(valor)) return valor.map(extrairValores);
    if (!valor || typeof valor !== 'object') return valor;
    const objeto = valor as Record<string, unknown>;
    if (Object.hasOwn(objeto, 'value') && Object.keys(objeto)
        .every((chave) => chave === 'value' || chave === 'componentType')) return extrairValores(objeto.value);
    return Object.fromEntries(Object.entries(objeto).map(([chave, item]) => [chave, extrairValores(item)]));
}

/** Envia à conversa os valores preenchidos, sem metadados internos dos controles visuais. */
export function montarMensagemAcaoOpenUI(evento: ActionEvent): string {
    const contexto = typeof evento.params.context === 'string' ? evento.params.context : '';
    const formulario = evento.formName && evento.formState?.[evento.formName] || evento.formState;
    return [evento.humanFriendlyMessage, contexto,
        formulario ? 'Valores do formulário: ' + JSON.stringify(extrairValores(formulario)) : '']
        .filter(Boolean).join('\n');
}
