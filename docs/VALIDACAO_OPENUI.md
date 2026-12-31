# Validação da OpenUI com Qwen

Validação realizada com o Qwen 3.5 9B Q4, usando o agente da Selene, as ferramentas reais de pesquisa,
o histórico isolado e o contexto efetivo de 120320 tokens do motor. A geração de interfaces desse modelo
usa temperatura zero e orçamento automático de até 3072 tokens. As demais respostas mantêm a configuração.

## Evidências

* Hotéis em Paris: carrossel com fotografias obtidas pela pesquisa de imagens, leitura de fonte e ações.
  Captura: `artifacts/openui/selene-hoteis.png`. Registro: `artifacts/openui-qwen-completo/hoteis-resumo.json`.
* Dashboard de orçamento: três indicadores, barras, rosca e tabela, sem pesquisa desnecessária.
  Captura: `artifacts/openui/selene-dashboard.png`. Registro: `artifacts/openui-agente-ajustes/dashboard-resumo.json`.
* Planejamento de viagem: formulário gerado pelo modelo com destino, seleção, sliders e datas.
  Registro: `artifacts/openui-qwen-formulario-final/viagem-resumo.json`.
* Cronologia: geração de Steps com pesquisa e leitura de fonte.
  Registro: `artifacts/openui-qwen-cronologia-final/cronologia-resumo.json`.
* Continuidade: pedido de mais exemplos depois de uma resposta antiga com Painel gera a biblioteca atual.
  Registro: `artifacts/openui-qwen-completo/continuidade-resumo.json`.
* Formulário preenchido pela interface: Lisboa, tipo cultural, valores iniciais dos sliders e intervalo de datas
  foram enviados. O Qwen usou esses dados em uma nova apresentação, sem reapresentar Form.
  Registro: `artifacts/openui-qwen-retorno-final/retorno-formulario-resumo.json`.

## Reprodução

`bun run test:openui-qwen` executa os cenários com o modelo local real. Um nome de cenário como argumento
seleciona somente aquele caso. O teste verifica o modelo carregado, usa o contexto do motor e registra
pedidos e respostas de conversas sintéticas em `artifacts`. Não registra credenciais nem conversas pessoais.
Se necessário, carrega o modelo pelo próprio MotorLocal e o encerra depois.
O cenário adicional `retorno-formulario` reutiliza a conversa e o envio capturados nos arquivos indicados acima;
ele exige que a validação interativa do formulário tenha sido executada antes.

`bun run test:openui` valida componentes, interação, largura compacta e streaming em Electron.
`bun scripts/testarDesktop.ts scripts/validarOpenUISelene.ts` captura as respostas no Chat da Selene.

Os testes verificam a integração, a composição, a sintaxe, o carregamento das fotos e o envio de valores.
Não garantem a precisão de todas as afirmações do modelo nem a associação perfeita entre uma foto e um hotel.
Resultados de pesquisa são fontes externas; o modelo ainda pode interpretar ou associar dados incorretamente.
