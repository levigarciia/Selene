export const exemplosOpenUI = {
    hoteis: `root = Stack([Card([cabecalho, fotos, detalhes])])
cabecalho = CardHeader("Arquitetura para a próxima viagem", "Seleção visual de demonstração. Fotos ilustrativas, sem oferta de reserva.")
fotos = VisualCardBlock([primeiro, segundo, terceiro], "carousel")
primeiro = VisualCardItem(BoldText("text", "Le Horizon", "Terraço e linhas contemporâneas"), "horizon", "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800", Tag("Arquitetura", null, "sm", "info"), "Edifício contemporâneo")
segundo = VisualCardItem(BoldText("text", "Hôtel Atelier", "Design urbano e luz natural"), "atelier", "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=800", Tag("Design", null, "sm", "success"), "Arquitetura moderna")
terceiro = VisualCardItem(BoldText("text", "Maison Bois", "Materiais naturais e tranquilidade"), "bois", "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800", Tag("Natureza"), "Casa contemporânea")
detalhes = CompositeCardBlock([CompositeCardItem("destaque", Image("Arquitetura ilustrativa", "https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1000"), [BoldText("text", "Sua próxima estadia", "Compare localização, comodidades e estilo"), Text("text", "Uma seleção com foco em arquitetura. Informe as datas para pesquisar opções e tarifas atuais.")], {button: Button("Personalizar viagem", {type:"continue_conversation", context:"Quero personalizar minha viagem com datas e orçamento."})})])`,
    dashboard: `root = Stack([Card([cabecalho, metricas, barras, inferiores, tabela])])
cabecalho = CardHeader("Investimento e resultado", "Visão de 2025. Dados fictícios para demonstração.")
metricas = OverviewCardBlock([OverviewCardItem("gasto", Text("text", "Investimento"), MetricIndicatorInline("R$ 7,30 mi", "Total investido", {direction:"up", value:4.8})), OverviewCardItem("receita", Text("text", "Receita"), MetricIndicatorInline("R$ 16,19 mi", "Receita total", {direction:"up", value:10.7})), OverviewCardItem("retorno", Text("text", "Retorno"), MetricIndicatorInline("121,8%", "Sobre o investimento"))])
barras = BarChart(["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov"], [Series("Investimento", [0.6,0.74,0.72,0.58,0.46,0.48,0.62,0.8,0.88,0.78,0.6]), Series("Receita", [1.04,1.4,1.66,1.64,1.38,1.14,1.2,1.52,1.86,2,1.82])], "grouped", "Mês", "R$ milhões", 250)
inferiores = Stack([Card([CardHeader("Distribuição do investimento"), PieChart(["Brasil", "Europa", "Ásia", "Outros"], [38,28,22,12], "donut")]), Card([CardHeader("Evolução do resultado"), AreaChart(["2020", "2021", "2022", "2023", "2024", "2025"], [Series("Receita", [5,6.3,8.4,10.1,12.9,16.19]), Series("Investimento", [4.8,5.1,5.6,6.1,6.5,7.3])])])], "row", "m", "stretch", "start", true)
tabela = Table([Col("Área", ["Engenharia", "Vendas", "Marketing", "Operações"]), Col("Realizado", [316000,184000,117000,49000], "number"), Col("Orçamento", [516000,321000,251000,93000], "number")])`,
    viagem: `root = Stack([Card([CardHeader("Planeje sua próxima viagem", "Conte um pouco sobre seus planos para montar um roteiro."), formulario])])
formulario = Form("viagem", Buttons([Button("Planejar minha viagem", {type:"continue_conversation",context:"Monte um roteiro com as preferências informadas."})]), [destino, chegada, saida, adultos, interesses, estadia, orcamento])
destino = FormControl("Destino", Input("destino", "Lisboa e Porto", "text", {required:true}))
chegada = FormControl("Chegada", DatePicker("chegada", "single"))
saida = FormControl("Saída", DatePicker("saida", "single"))
adultos = FormControl("Adultos", Input("adultos", "2", "number"))
interesses = FormControl("Interesses", CheckBoxGroup("interesses", [CheckBoxItem("Gastronomia", "", "gastronomia"), CheckBoxItem("Cultura", "", "cultura"), CheckBoxItem("Praias", "", "praias"), CheckBoxItem("Trilhas", "", "trilhas")]))
estadia = FormControl("Hospedagem", OptionCards("estadia", "single", [OptionCard("hotel", "Hotel boutique", "Design e conforto"), OptionCard("apartamento", "Apartamento", "Mais independência"), OptionCard("resort", "Resort", "Descanso completo")]))
orcamento = FormControl("Orçamento por pessoa", Slider("orcamento", "continuous", 0, 5000, 100, [1000,2500], "Orçamento"))`,
};
