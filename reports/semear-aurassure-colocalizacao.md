# SEMEAR — investigação instrumental e protocolo de colocalização

## Inventário de evidências

| Estação | ID da plataforma | Modelo e série física do nó | Sensor por variável, firmware e vigência | Unidade efetiva da API, método e calibração |
| --- | --- | --- | --- | --- |
| UFF | 46560 | Pendente | Pendente | Pendente |
| IFRJ | 46561 | Pendente | Pendente | Pendente |
| CRIAAD | 46562 | Pendente | Pendente | Pendente |

Criar no inventário privado uma linha por estação, nó, sensor, variável e vigência, inclusive após troca de hardware ou software. Registrar série do nó e do módulo separadamente, versão de firmware, versão de transformação, unidade do canal bruto e da API, método, faixa, resolução, limite de detecção, calibração, incerteza e referência documental de cada campo. Os IDs acima identificam estações na plataforma. MP1 permanece não aplicável conforme declaração do responsável. AQI é cálculo derivado e precisa de fórmula, janela e tratamento de faltantes verificáveis.

| Variável | UFF | IFRJ | CRIAAD | Dependência específica |
| --- | --- | --- | --- | --- |
| MP2,5 | Bloqueado | Bloqueado | Bloqueado, 16 zeros na janela anterior | Unidade efetiva, resposta a umidade e aerossol, calibração, referência e sequência dos zeros |
| MP10 | Bloqueado | Bloqueado | Bloqueado | Identificação do módulo, método para a fração grossa e comparação com referência |
| NO₂, SO₂, O₃ e CO | Bloqueados | Bloqueados | Bloqueados | Capacidade e faixa por gás, unidade da API, interferentes e deriva |
| AQI | Bloqueado | Bloqueado, 53 ausências | Bloqueado, 47 ausências | Entradas validadas, algoritmo e política de completude |
| MP1 | Não aplicável | Não aplicável | Não aplicável | Confirmação documental da capacidade declarada |

As contagens são da janela de 19 a 25/11/2026 em UTC, descrita em `semear-22-aurassure-completude.md`. A matriz deve ser versionada por configuração e usar datas para novas evidências.

## Hipóteses que podem ser testadas

O CSTEP avaliou nós colocalizados em Bengaluru, com fase curta e acompanhamento de aproximadamente oito meses. A seção 6 distingue um exemplo de teto de NO₂ em um nó e relata séries longas com patamares de O₃ e zeros de CO. Houve também um sensor de particulado reportando zero após parar de funcionar. A precisão entre réplicas não substitui o erro contra referência, e o relatório não fez avaliação de exatidão de CO por limitação do analisador. [CSTEP-RR-2026-02](https://cstep.in/wp-content/uploads/2026/04/Performance-evaluation-of-multipollutant-air-quality-sensors-at-IndiSET-Bengaluru-India.pdf)

No SEMEAR, os 16 zeros numéricos de MP2,5 no CRIAAD foram preservados na reconciliação anterior. A contagem não informa se os zeros foram consecutivos. Os 100 AQI vazios tinham objeto vazio na origem e não contam como zeros. Não há evidência local suficiente de teto, patamar, troca de regime, equivalência de sensor ou falha física. Os resumos diários locais não permitem reconstruir sequências de 900 segundos. A série autorizada por configuração é a dependência para testar essas hipóteses.

Executar `node scripts/aurassure-instrument-diagnostics.mjs <serie.json>` após a conciliação de proveniência existente. A entrada privada representa uma única estação, configuração, unidade e variável, com `rows` ordenadas de objetos `{epochSeconds, value}` em UTC e valor numérico ou nulo. `period` e `runLength` têm padrões exploratórios de 900 segundos e quatro pontos. Configurar `upperBound` somente com ficha técnica aplicável, e `stepDelta`, `regimeDelta` e `regimeWindow` antes de examinar resultados. Lacunas internas e nulos interrompem sequências. O detector não avalia lacunas antes da primeira ou depois da última observação. A saída contém janelas e contagens para revisão, sem concentrações ou alteração do arquivo de entrada. Guardar internamente a configuração, referência de proveniência e versão do código junto à saída.

## Protocolo de campo

1. Definir uso informativo, variáveis, janela e critérios de aceitação antes do ensaio. Selecionar referência contemporânea com método e QA documentados para cada variável. Planejar réplicas da mesma configuração e pelo menos 30 dias consecutivos como ponto de partida, estendendo a campanha para cobrir concentração, temperatura, umidade e condições locais relevantes. Usar comparação simultânea e entradas de ar próximas, com alturas, obstáculos, energia, manutenção e posição registrados. [Protocolos EPA NSIM](https://www.epa.gov/air-sensor-toolbox/air-sensor-performance-targets-and-testing-protocols) · [Guia EPA](https://www.epa.gov/air-sensor-toolbox/air-sensor-collocation-instruction-guide)
2. Conservar originais e referência em UTC, identificar se o timestamp marca início ou fim e alinhar janelas com suporte comum. Pré-definir mínimos de completude e regras de QA por série. Reportar denominadores esperados, válidos e simultâneos, além de concentração e condições não representadas. Usar avaliação de campo e ensaios dirigidos, conforme a variável, para umidade, interferentes, deriva e saturação.
3. Reportar viés, MAE, RMSE, inclinação, intercepto, R², precisão entre réplicas e incerteza da referência. Estratificar desempenho por concentração, temperatura e umidade. Estimar intervalos de incerteza por blocos temporais e verificar sensibilidade a exclusões justificadas. Fixar métricas, tolerâncias e limites de uso por variável antes da avaliação independente, com aprovação técnica local.
4. Se houver ajuste, separar treino, seleção e avaliação por blocos cronológicos sem sobreposição. Congelar parâmetros antes de pontuar o bloco posterior. Comparar valores originais e ajustados na mesma amostra e registrar validade por unidade, firmware, período e faixa observada. Reavaliar após troca, deriva ou manutenção. Os modelos de Bengaluru ficam restritos à sua evidência de origem.

Até a colocalização e a documentação metrológica, a Home comunica operação e mantém as concentrações, gases e AQI bloqueados. O protocolo é para uso informativo e não certifica equivalência regulatória.
