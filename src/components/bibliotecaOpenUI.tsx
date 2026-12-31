import { openuiLibrary } from '@openuidev/react-ui/genui-lib';
import { useFormName, useSetDefaultValue, useStateField } from '@openuidev/react-lang';
import { createElement } from 'react';

const sliderOriginal = openuiLibrary.components.Slider;

/** Usa os componentes oficiais, registrando também os valores iniciais dos sliders nos formulários. */
export const bibliotecaOpenUI = openuiLibrary.extend({ components: { override: [{
    ...sliderOriginal,
    component: (entrada) => {
        const formulario = useFormName();
        const campo = useStateField(entrada.props.name, entrada.props.value);
        useSetDefaultValue({ formName: formulario, componentType: 'Slider', name: campo.name,
            existingValue: campo.value, defaultValue: entrada.props.defaultValue ?? [entrada.props.min] });
        return createElement(sliderOriginal.component, entrada);
    },
}] } });
