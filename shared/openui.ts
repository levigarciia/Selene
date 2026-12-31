import { createParser, type LibraryJSONSchema } from '@openuidev/lang-core';
import especificacao from './openui.spec.json';
import { separarBlocosOpenUI } from './blocosOpenUI';

const tiposInterface = '(?:openui|opneui|interfaces?|dashboards?|graficos?|formularios?|paineis|painel|linha do tempo|cronologia|timeline)';
const padraoPedidoInterface = new RegExp(`\\b${tiposInterface}\\b`);
const padraoRecusaInterface = new RegExp(
    '\\b(?:sem|nao quero|n quero|nao mostre|nao gere)\\s+' + `(?:(?:uma?|mais|nenhuma?)\\s+)?${tiposInterface}\\b`,
);

/** Inclui o formato de interfaces quando o pedido atual trata dessa apresentação. */
export function instrucoesOpenUIParaPedido(
    pedido: string,
    pedidosAnteriores: readonly string[] = [],
    respostaAnterior = '',
): string {
    const normalizado = pedido.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const continuacao = new RegExp(
        '^(?:(?:ent|entao|sim|ok|certo)[,!.]?\\s+)?' +
        '(?:usa|use|faz|faca|mostra|mostre|pode fazer|pode usar)' +
        '(?:\\s+(?:isso|aqui|no chat|aqui no chat|um exemplo|pra mim|para mim))?[.!?]*$',
    );
    const pedeExemplos = /^(?:(?:me\s+)?(?:da|de|mostra|mostre|quero)\s+)?(?:mais|outros?|novos?)\s+exemplos?[.!?]*$/;
    const contextoInterface = respostaAnterior.includes('```openui') || pedidosAnteriores.slice(-3).some((anterior) => {
        const texto = anterior.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        return padraoPedidoInterface.test(texto) && !padraoRecusaInterface.test(texto);
    });
    const retomaInterface = contextoInterface &&
        (continuacao.test(normalizado.trim()) || pedeExemplos.test(normalizado.trim()));
    const solicitaInterface = padraoPedidoInterface.test(normalizado) || retomaInterface;
    const envioFormulario = /valores do formulario:\s*\{/.test(normalizado);
    const recusaInterface = padraoRecusaInterface.test(normalizado);
    const automatico = /\b(hote(?:l|is|ls)|viage(?:m|ns)|vacation|trip|budget|orcamento|dashboard|compare|comparar|planej\w*|plan my|recomend\w*|financ\w*|relatorios?|produtos?|tarefas?|treinos?|catalogos?|cards?)\b/.test(normalizado);
    const orientacao = 'Responda ao pedido atual. Use texto para perguntas simples e respostas a formulários. ' +
        'Use interfaces visuais para recomendações, comparações, planejamento, dados e formulários. ' +
        'A Selene renderiza blocos openui localmente. Não é necessária instalação nem pesquisa sobre OpenUI. ' +
        'Se apresentar uma interface, use exclusivamente o catálogo oficial e uma única raiz Stack.';
    return (solicitaInterface || automatico) && !recusaInterface
        ? orientacao + (envioFormulario
            ? ' Use os valores recebidos para realizar a tarefa do botão. Não reapresente o formulário.' : '') +
            '\n\n' + montarInstrucaoOpenUI(pedido + (retomaInterface
            ? /\bSteps\(/.test(respostaAnterior) ? ' cronologia'
                : /\bForm\(/.test(respostaAnterior) ? ' formulario'
                : /(?:BarChart|AreaChart|LineChart|PieChart)\(/.test(respostaAnterior) ? ' dashboard' : ''
            : ''), envioFormulario ? 'cards' : undefined)
        : orientacao;
}

/** Permite reapresentar uma interface quando o usuário pede explicitamente sua repetição. */
export function pedeRepeticaoInterface(pedido: string): boolean {
    const normalizado = pedido.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    return /^(?:repita|repete|reenvie|reenvia|mostre novamente|mostra de novo)\b/.test(normalizado);
}

/** Identifica uma interface inteira reapresentada sem um pedido explícito de repetição. */
export function repeteInterfaceAnterior(texto: string, anterior: string, pedido: string): boolean {
    if (pedeRepeticaoInterface(pedido)) return false;
    const extrair = (conteudo: string) =>
        Array.from(conteudo.matchAll(/```openui\s*([\s\S]*?)```/g), (parte) =>
            parte[1]
                .trim()
                .split('\n')
                .map((linha) => linha.trim())
                .join('\n'),
        );
    const atuais = extrair(texto);
    const anteriores = new Set(extrair(anterior));
    const descricao = descreverInterfacesAnteriores(anterior).trim();
    if (
        anterior.includes('```openui') &&
        descricao.length >= 80 &&
        !descricao.includes('```') &&
        texto.includes(descricao)
    )
        return true;
    return atuais.length > 0 && atuais.every((bloco) => anteriores.has(bloco));
}

/** Preserva dados dos componentes sem reenviar seu código como exemplo de resposta. */
export function descreverInterfacesAnteriores(texto: string): string {
    const apresentadas = new Set<string>();
    return texto.replace(/```openui\s*([\s\S]*?)(?:```|$)/g, (_bloco, codigo: string) => {
        const dados = Array.from(
            codigo.matchAll(/^\s*\w+\s*=\s*(Texto|Indicador|Grafico|Pergunta)\((.*)\)\s*$/gm),
            (parte) => descreverComponente(parte[1], parte[2]),
        );
        let programa = null;
        if (!dados.length) {
            try { programa = analisador.parse(codigo).root; } catch {}
        }
        const descricao = dados.length
            ? `Interface apresentada anteriormente:\n${[...new Set(dados)].join('\n')}`
            : programa ? 'Interface anterior como dados, não como exemplo de código:\n' + JSON.stringify(programa)
            : 'Foi apresentada uma interface OpenUI.';
        if (apresentadas.has(descricao)) return '';
        apresentadas.add(descricao);
        return descricao;
    });
}

function descreverComponente(nome: string, argumentos: string): string {
    let valores: unknown[];
    try {
        valores = JSON.parse(`[${argumentos}]`) as unknown[];
    } catch {
        return `Dados anteriores de ${nome}: ${argumentos}`;
    }
    const [titulo, segundo, terceiro] = valores;
    if (nome === 'Texto' && typeof titulo === 'string') return titulo;
    if (nome === 'Pergunta' && typeof titulo === 'string') return `Pergunta feita: ${titulo}`;
    if (nome === 'Indicador' && typeof titulo === 'string' && typeof segundo === 'string') {
        return `${titulo}: ${segundo}.`;
    }
    if (
        nome === 'Grafico' &&
        typeof titulo === 'string' &&
        Array.isArray(segundo) &&
        Array.isArray(terceiro) &&
        segundo.every((item) => typeof item === 'string') &&
        terceiro.every((item) => typeof item === 'number') &&
        segundo.length === terceiro.length
    ) {
        return `Gráfico ${titulo}: ${segundo.map((item, indice) => `${item}: ${terceiro[indice]}`).join(', ')}.`;
    }
    return `Dados anteriores de ${nome}: ${argumentos}`;
}

const base = ['Stack', 'Card', 'CardHeader', 'TextContent', 'Separator', 'Button', 'Buttons', 'Text', 'BoldText'];
const cards = ['Image', 'ImageBlock', 'ImageGallery', 'VisualCardBlock', 'VisualCardItem',
    'TagBlock', 'Tag', 'Icon', 'IconText', 'MetricIndicatorInline', 'OverviewCardBlock',
    'OverviewCardItem', 'Carousel'];
const graficos = ['BarChart', 'LineChart', 'AreaChart', 'PieChart', 'HorizontalBarChart', 'Series', 'Slice',
    'Table', 'Col', 'Tabs', 'TabItem'];
const formularios = ['Form', 'FormControl', 'Label', 'Input', 'TextArea', 'Select', 'SelectItem', 'DatePicker',
    'Slider', 'CheckBoxGroup', 'CheckBoxItem', 'RadioGroup', 'RadioItem', 'SwitchGroup', 'SwitchItem',
    'Chips', 'ChipItem', 'OptionCards', 'OptionCard'];
const cronologia = ['Steps', 'StepsItem', 'Accordion', 'AccordionItem', 'Tag', 'TagBlock'];

/** Deriva as assinaturas do catálogo oficial, selecionando os controles relevantes para o pedido. */
export function montarInstrucaoOpenUI(pedido: string, perfil?: 'cards'): string {
    const texto = pedido.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const grupos = perfil === 'cards' ? cards : /linha do tempo|cronologia|timeline/.test(texto) ? cronologia
        : /dashboard|grafico|chart|budget|orcamento|vendas|sales|financ/.test(texto) ? graficos
        : /formulario|form\b|vacation|viagem|trip|planej/.test(texto) ? formularios : cards;
    const solicitados = Object.keys(especificacao.components).filter((nome) =>
        new RegExp(`\\b${nome}\\b`, 'i').test(texto));
    const elementosBase = grupos === graficos ? base.filter((nome) => nome !== 'Text' && nome !== 'BoldText') : base;
    const nomes = [...new Set([...elementosBase, ...grupos, ...solicitados])];
    const componentes = especificacao.components as Record<string, { signature: string }>;
    const assinaturas = nomes.map((nome) => componentes[nome].signature
        .replace(/\((?:[A-Z]\w*(?: \| )?)+\)(\[\])/g, 'Node$1')).join('\n');
    const exemplo = grupos === cronologia
        ? 'root = Stack([Card([CardHeader("Linha do tempo", "Eventos verificados"), eventos])])\n' +
            'eventos = Steps([StepsItem("2020: início", "Descrição baseada na fonte consultada"), ' +
            'StepsItem("2021: continuação", "Descrição do evento seguinte")])'
        : grupos === formularios
        ? 'root = Stack([Card([CardHeader("Sua viagem"), formulario])])\n' +
            'formulario = Form("viagem", Buttons([Button("Planejar", {type:"continue_conversation",' +
            'context:"Planejar com estes dados"})]), [FormControl("Destino", Input("destino", "Cidade")), ' +
            'FormControl("Chegada", DatePicker("chegada", "single"))])'
        : grupos === graficos
            ? 'root = Stack([Card([CardHeader("Resultado", "Dados fictícios"), metricas, grafico, tabela])])\n' +
                'metricas = Stack([Card([CardHeader("Receita"), TextContent("R$ 50 mil", "large-heavy")]), ' +
                'Card([CardHeader("Custos"), TextContent("R$ 22 mil", "large-heavy")])], "row", "m", ' +
                '"stretch", "start", true)\n' +
                'grafico = BarChart(["Jan", "Fev"], [Series("Receita", [20,30]), Series("Custos", [10,12])])\n' +
                'tabela = Table([Col("Mês", ["Jan", "Fev"]), Col("Receita", [20,30], "number")])'
            : 'root = Stack([Card([CardHeader("Seleção", "Fotos ilustrativas"), fotos, detalhes])])\n' +
                'fotos = VisualCardBlock([item], "carousel")\n' +
                'item = VisualCardItem(BoldText("text", "Nome", "Descrição"), "id", ' +
                '"https://site.com/foto.jpg", Tag("Design"), "Descrição da foto")\n' +
                'detalhes = Card([Image("Foto ilustrativa", "https://site.com/foto.jpg"), ' +
                'CardHeader("Nome", "Localização"), TextContent("Descrição"), ' +
                'Buttons([Button("Detalhes", {type:"continue_conversation",context:"Mostrar detalhes"})])])';
    return 'Responda com um único bloco cercado por três crases e openui. Dentro dele use apenas OpenUI Lang. ' +
        (grupos === cronologia ? 'Apresente uma única linha do tempo com até oito marcos principais usando Steps. ' +
            'Para séries e campanhas de RPG, prefira a ordem de lançamento se o usuário não pediu a cronologia ' +
            'ficcional. Não expanda toda a mitologia. Use somente datas verificadas e ofereça aprofundamento por botão. ' : '') +
        'Uma atribuição por linha. Defina root = Stack([...]). Defina cada variável apenas uma vez. ' +
        'Argumentos são posicionais, nunca nome=valor. Use null para omitir argumentos intermediários. ' +
        'As assinaturas abaixo são documentação, não código para copiar: CardHeader(title: string) ' +
        'deve ser escrito CardHeader("Título"), nunca CardHeader(title: "Título"). ' +
        'Não coloque nomes de propriedades ou dois pontos dentro dos argumentos de chamadas. ' +
        'Strings com aspas duplas, números, true, false, arrays, objetos e referências. Node significa componente. ' +
        'Use somente os componentes abaixo. Componha cards e linhas com Stack, usando wrap=true em linhas. ' +
        'Faça uma apresentação completa, com hierarquia, seções, imagens quando houver fontes reais e ações úteis. ' +
        'Não use os componentes antigos Painel, Texto, Indicador, Grafico ou Pergunta. ' +
        'Prefira variáveis curtas para as seções em vez de aninhar todo o programa numa única linha. ' +
        'Conclua uma composição focada: três cards para recomendações, três métricas e dois gráficos para dashboards, ' +
        'ou um formulário com os campos necessários. Evite listas extensas e seções repetidas. ' +
        'Para hotéis use VisualCardBlock com fotos e detalhes em Card com Image, CardHeader, TextContent e Buttons. ' +
        'Para dashboards combine métricas, gráficos de séries e tabelas. ' +
        'Indicadores podem ser cards com CardHeader e TextContent(valor, "large-heavy"). ' +
        'Para viagens e coleta de dados use Form com campos, datas, opções e botão de envio. ' +
        'Se o usuário ainda não informou destino e datas, apresente o formulário de preferências sem pesquisar. ' +
        'Dados de demonstração devem ser identificados como fictícios. Não invente preços, fotos ou disponibilidade real. ' +
        'Demonstrações com dados fictícios não precisam de pesquisa na web: componha diretamente a interface. ' +
        'Pesquise dados atuais quando necessário. Nunca use imagens de exemplo como se fossem fotos reais do local. ' +
        'Consulte fontes antes de compor a interface. Após obter os dados necessários, conclua a apresentação. ' +
        'Para fotos, prefira o campo imagens retornado por ler_pagina_web; mantenha a relação entre a foto e sua fonte. ' +
        'Se as páginas não tiverem fotos, use pesquisar_imagens. Use imagens[].url como foto, nunca imagens[].fonte. ' +
        'Use exatamente as URLs observadas. Se um hotel não tiver foto nas fontes, omita sua foto ou o card; ' +
        'nunca complete a lista com arquivos placeholder ou endereços presumidos. ' +
        'Não reinicie a pesquisa se já houver fontes suficientes no turno. ' +
        'Ações de botões: {type:"continue_conversation",context:"pedido"} ou {type:"open_url",url:"https://..."}. ' +
        'Não invente links de reserva, download ou exportação. Sem URL verificada, use continue_conversation. ' +
        'Formulários enviam seus valores pelo botão continue_conversation. Não prometa reservas ou compras executadas.\n' +
        assinaturas + '\nExemplo mínimo de estrutura (adapte ao pedido):\n' +
        'root = Stack([conteudo])\nconteudo = Card([cabecalho, corpo, acoes])\n' +
        'cabecalho = CardHeader("Título", "Descrição")\ncorpo = TextContent("Conteúdo")\n' +
        'acoes = Buttons([Button("Detalhes", {type:"continue_conversation",context:"Mostrar detalhes"})])\n' +
        'Exemplo completo desta categoria (URLs ilustrativas, substitua por fontes verificadas):\n' + exemplo + '\n' +
        'Não copie os temas dos exemplos. Adapte ao pedido. Não misture vários root no mesmo programa.';
}

/** Mantém compatibilidade com integrações que solicitam explicitamente a instrução visual. */
export const instrucaoOpenUI = montarInstrucaoOpenUI('interface');

const analisador = createParser(especificacao.schema as unknown as LibraryJSONSchema, 'Stack');

/** Verifica a sintaxe e os componentes antes de concluir uma resposta visual do modelo. */
export function erroInterfaceOpenUI(
    texto: string,
    imagensPermitidas?: ReadonlySet<string>,
): string | null {
    for (const bloco of separarBlocosOpenUI(texto).filter((parte) => parte.tipo === 'interface')) {
        const codigo = bloco.conteudo;
        if (/root\s*=\s*Painel\(/.test(codigo)) {
            return 'Use a biblioteca oficial com root = Stack([...]). Painel e os componentes antigos não são válidos.';
        }
        try {
            const resultado = analisador.parse(codigo);
            if (imagensPermitidas) {
                const verificar = (valor: unknown): boolean => {
                    if (!valor || typeof valor !== 'object') return false;
                    const nodo = valor as { typeName?: string; props?: Record<string, unknown> };
                    if (['Image', 'ImageBlock', 'VisualCardItem'].includes(nodo.typeName ?? '')) {
                        const fonte = nodo.props?.src ?? nodo.props?.bgImageSrc;
                        if (typeof fonte === 'string' && fonte && !imagensPermitidas.has(fonte)) return true;
                    }
                    if (nodo.typeName === 'ImageGallery' && Array.isArray(nodo.props?.images)) {
                        if (nodo.props.images.some((imagem: { src?: unknown }) =>
                            typeof imagem.src === 'string' && !imagensPermitidas.has(imagem.src))) return true;
                    }
                    return Object.values(valor).some(verificar);
                };
                if (verificar(resultado.root)) {
                    return 'Uma foto usa URL não observada nas fontes. Use exatamente URLs do campo imagens ' +
                        'das páginas lidas ou omita a foto. Não invente caminhos placeholder.';
                }
            }
            if ((codigo.match(/^\s*root\s*=/gm) ?? []).length !== 1) return 'Defina root uma única vez.';
            if (resultado.meta.errors.length) {
                return 'Corrija os componentes OpenUI: ' + resultado.meta.errors.slice(0, 16)
                    .map((erro) => erro.message).join('; ');
            }
            if (!resultado.root || resultado.meta.incomplete || resultado.meta.unresolved.length ||
                resultado.meta.errors.length || resultado.meta.orphaned.length) {
                return 'Interface inválida. Use as assinaturas fornecidas e ligue todas as referências a root.';
            }
        } catch {
            return 'Sintaxe OpenUI inválida. Use atribuições e argumentos posicionais conforme o catálogo.';
        }
    }
    return null;
}
