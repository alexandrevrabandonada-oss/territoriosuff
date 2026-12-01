# SEMEAR 2.2 — Sprints 61–65: meteorologia e material particulado

**Data local da análise:** 26/11/2026. **Produção preservada:** Cloudflare Pages `e02e5f84`; nenhuma publicação, alteração produtiva ou mensagem externa foi feita.

## Resultado

Foram preservadas duas respostas meteorológicas originais, verificadas por hash, e produzidos cruzamentos exploratórios separados com a série Aurassure de 19/11 03:00Z a 26/11 03:00Z. A resposta NASA POWER/GEOS-IT tem cobertura completa de cinco variáveis em 141/168 rótulos horários (83,93%); 27 horas incompletas ficam no final da janela, de 25/11 00:00Z a 26/11 02:00Z. A resposta ECMWF IFS servida pelo Open-Meteo tem 168/168 horas completas. As fontes permanecem separadas.

O cruzamento é **descritivo por rótulo de hora UTC coincidente**, não uma validação de sincronismo físico: a semântica de início/fim dos timestamps de 15 minutos do fornecedor Aurassure não está documentada nas evidências disponíveis. Foram excluídos buckets PM2,5 incompletos e horas sem todas as cinco variáveis meteorológicas daquela fonte. Não houve interpolação, preenchimento ou exclusão dos zeros.

Todas as medições Aurassure consultadas continuam com `qa_status=pending_units_calibration_and_methodology`. Seus valores, unidades, calibração e método não estão homologados. Os cálculos abaixo não constituem avaliação de qualidade do ar nem inferência causal.

## Respostas originais e proveniência

| Fonte | Captura e integridade | Janela da resposta | Ponto e unidades | Natureza e limite |
|---|---|---|---|---|
| NASA POWER Hourly API, fontes `GEOSIT` + `POWER` | HTTP 200; 18.881 bytes; SHA-256 `5f4ecd99fff91d84545ae7ab702ff13b25eafc9f67882cc9fe588af781499a4b`; captura registrada `2026-11-27T00:15:46Z` | UTC, 192 horas, 19/11 00Z–26/11 23Z; fill `-999`; versão API v2.10.5 | Pedido `-22.52, -44.10`; T2M °C, RH2M %, WS10M m/s, WD10M graus, PRECTOTCORR mm/h. Geometria devolvida inclui altitude 824,03 m, metadado do grid/fonte, não altitude do instrumento. | Reanálise GEOS-IT de baixa latência. A grade de origem documentada é 0,5° latitude × 0,625° longitude. A fonte pode receber revisão posterior; não é observação local. |
| Open-Meteo Historical Weather API, `ecmwf_ifs` | HTTP 200; 8.288 bytes; SHA-256 `2041e6a2f60dbcd7d84e44c4ee19484c4a9ff6083ebd92775a8e19486d3be0ac`; captura registrada `2026-11-27T00:21:46Z` | GMT/UTC, 192 horas, 19/11 00Z–26/11 23Z | Pedido `-22.52, -44.10`; ponto resolvido `-22.530756, -44.066376`, elevação de grid 419 m; temperatura °C, umidade %, vento m/s e graus, precipitação mm. | Série ECMWF IFS de reanálise histórica, declarada pelo provedor como 9 km. Grade, seleção de célula, ajustes e pipeline diferentes da NASA POWER. Não é observação local e não foi combinada com a série GEOS-IT. |

Os arquivos brutos e metadados completos ficam em `data/meteorologia/nasa-power/` e `data/meteorologia/open-meteo/`. A captura NASA foi lida e gravada em bytes pelo cliente HTTP nativo; a captura Open-Meteo foi preservada como resposta JSON original. A requisição Open-Meteo Archive API foi bem-sucedida. A tentativa anterior do Historical Forecast API não produziu resposta verificável e não foi repetida.

### Referências metodológicas

- NASA POWER, fontes e resolução: <https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/>.
- NASA POWER, FAQ sobre unidades, grade e dados horários: <https://power.larc.nasa.gov/docs/faqs/data/>.
- Open-Meteo Historical Weather API: <https://open-meteo.com/en/docs/historical-weather-api>.
- Open-Meteo Historical Forecast API, metodologia distinta: <https://open-meteo.com/en/docs/historical-forecast-api>.

## Disponibilidade Aurassure e interseção por hora

Foi feita somente leitura de `public.aurassure_measurements_staging`, para os IDs UFF 46560, IFRJ 46561 e CRIAAD 46562 e a janela UTC indicada. Por estação e hora, o agregado contou registros de origem, períodos de 900 s, valores não nulos de PM2,5, zeros, média dos valores PM2,5 de 900 s e estados de QA. A média só entra no cruzamento quando há quatro registros de 900 s e quatro valores PM2,5 não nulos naquela hora. Horas sem registro não são materializadas como zero.

| Estação | Rótulos com registros / 168 | Registros de origem | Registros de 900 s | Buckets completos 4×900 s | Parcial/inconsistente | Rótulos sem registro | Valores PM2,5 iguais a zero | Horas cruzadas NASA | Horas cruzadas ECMWF |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| UFF (46560) | 167 | 660 | 660 | 163 | 4 | 1 | 0 | 136 | 163 |
| IFRJ (46561) | 138 | 536 | 536 | 129 | 9 | 30 | 0 | 102 | 129 |
| CRIAAD (46562) | 146 | 579 | 579 | 143 | 3 | 22 | 16 | 116 | 143 |

Os 16 zeros foram preservados como dados numéricos válidos para a descrição; isso não determina se representam medição ambiental válida, limite instrumental ou outra condição. Os resultados de CRIAAD, como os das demais estações, permanecem preliminares. As lacunas indicam ausência de linhas compatíveis na tabela consultada, não ausência de poluição.

## Associações lineares descritivas

Pearson foi calculado sem ajuste, usando somente as horas com bucket PM2,5 completo e os cinco campos meteorológicos numéricos. `n` é o número de pares válidos daquela estação e daquela fonte. Precipitação, temperatura, umidade e vento têm intervalos/definições próprios nos produtos; por isso, os resultados dos dois provedores são apresentados lado a lado, mas não comparados como se fossem a mesma série.

| Estação | Fonte e n | Temperatura 2 m | Umidade 2 m | Velocidade do vento | Precipitação |
|---|---|---:|---:|---:|---:|
| UFF | NASA GEOS-IT, n=136 | +0,150 | −0,120 | +0,050 | +0,083 |
| UFF | ECMWF IFS, n=163 | +0,214 | −0,250 | +0,316 | −0,072 |
| IFRJ | NASA GEOS-IT, n=102 | +0,800 | −0,804 | +0,127 | −0,091 |
| IFRJ | ECMWF IFS, n=129 | +0,800 | −0,796 | +0,418 | −0,227 |
| CRIAAD | NASA GEOS-IT, n=116 | +0,674 | −0,637 | +0,031 | −0,042 |
| CRIAAD | ECMWF IFS, n=143 | +0,691 | −0,693 | +0,272 | −0,174 |

As associações elevadas entre temperatura e PM2,5, com sinal oposto para umidade em IFRJ e CRIAAD, podem refletir ciclos temporais compartilhados e covariáveis. Não foram ajustadas por hora do dia, precipitação acumulada, autocorrelação, diferenças de instrumento, localização ou metrologia. Correlação não indica efeito causal nem identifica fonte emissora.

### Direção do vento — quadrantes descritivos

Direção é agrupada grosseiramente como N `[315°,360°) ∪ [0°,45°)`, E `[45°,135°)`, S `[135°,225°)` e W `[225°,315°)`. Células mostram média dos valores PM2,5 da tabela e número de pares; direção vem de um ponto de grade e não identifica transporte local nem fonte.

| Estação / fonte | N | E | S | W |
|---|---:|---:|---:|---:|
| UFF / NASA | 7,274 (n=65) | 7,332 (n=23) | 6,803 (n=27) | 6,213 (n=21) |
| UFF / ECMWF | 7,484 (n=73) | 5,969 (n=35) | 7,090 (n=19) | 6,269 (n=36) |
| IFRJ / NASA | 5,928 (n=55) | 4,503 (n=17) | 5,104 (n=16) | 6,831 (n=14) |
| IFRJ / ECMWF | 6,111 (n=62) | 4,594 (n=24) | 6,862 (n=14) | 4,613 (n=29) |
| CRIAAD / NASA | 3,474 (n=54) | 4,294 (n=21) | 4,658 (n=25) | 3,551 (n=16) |
| CRIAAD / ECMWF | 3,842 (n=67) | 3,396 (n=33) | 5,817 (n=14) | 2,400 (n=29) |

Unidade de concentração não é declarada nesta tabela porque permanece pendente na fonte Aurassure. Quadrantes e médias são exploratórios; não representam direções de origem ou atribuição a instalações.

## Implementação e validação

- `scripts/nasa-power-hourly-contract.mjs`: contrato estrito para hash/bytes, UTC, grade horária, origem, ponto, unidades, sentinelas e faixas das variáveis.
- `scripts/ecmwf-hourly-contract.mjs`: contrato independente para integridade, modelo, timezone, grade, unidades e faixas ECMWF.
- `scripts/meteorology-particulate-crosswalk.mjs`: normalização de horas sem preencher lacunas, chave UTC canônica, rejeição de dados duplicados/inválidos, exclusão de buckets incompletos, preservação de zeros e correlações descritivas por fonte declarada.
- `tests/semear-sprint61-65-meteorology.test.mjs`: positivos e negativos para hashes, fontes, unidades, UTC, valores/limites, cobertura, zeros, buckets incompletos, lacunas e duplicidades.

**Testes focais na revisão inicial:** `node --test tests/nasa-power-hourly-contract.test.mjs tests/semear-sprint61-65-meteorology.test.mjs` — 7/7 passaram. A rodada das Sprints 66–70 amplia o mesmo arquivo de testes para 10 casos focais, resultado repetido ao final deste relatório.

**Limitações restantes:** a semântica temporal do timestamp Aurassure de 15 minutos, unidades/calibração/método do PM2,5 e comparabilidade metrológica não estão resolvidos. Os produtos meteorológicos são reanálises de grade, não observações das estações; GEOS-IT e ECMWF IFS não foram fundidos. INMET, CEMADEN e INEA instrumentais seguem conforme os bloqueios documentados anteriormente, sem novas tentativas.

## Sprints 66–70 — comparação pareada e sensibilidade temporal

### Base comparável e integridade

Foram reutilizadas as respostas RAW já preservadas; seus hashes e contratos foram verificados novamente durante a análise. O resultado-base foi confrontado com [a evidência registrada na Issue #6, comentário 7206944560](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7206944560). NASA POWER/GEOS-IT manteve 141/168 horas completas na janela-alvo; ECMWF IFS manteve 168/168. O agregado de leitura produziu 504 posições estação-hora (168 × 3): 451 com registros, 435 buckets PM2,5 completos (quatro períodos de 900 s e quatro valores), 16 parciais/inconsistentes e 53 sem linhas. Não houve conflito entre valores do mesmo slot de 900 s. As linhas continuam com `pending_units_calibration_and_methodology`; zeros foram mantidos. A comparação não homologa essas medidas.

| Amostra de disponibilidade | UFF–IFRJ | UFF–CRIAAD | IFRJ–CRIAAD | Três estações |
|---|---:|---:|---:|---:|
| ECMWF IFS + PM completo | 129 | 140 | 107 | 107 |
| NASA e ECMWF completos + PM completo | 102 | 113 | 80 | 80 |

Por estação, ECMWF teve 163, 129 e 143 horas com PM completo para UFF, IFRJ e CRIAAD; a interseção correspondente com NASA caiu para 136, 102 e 116. Para todas as três estações simultaneamente, a amostra ECMWF foi 107 horas; a interseção das duas fontes foi 80 horas. A maior sequência contínua nessa interseção foi **69 horas**, de `2026-11-22T03:00:00Z` até antes de `2026-11-25T00:00:00Z`. As outras 11 horas comuns estão fora dessa sequência contínua.

### Diferenças entre os modelos nas mesmas horas

Convenção: ECMWF menos NASA; as diferenças são entre produtos de grade distintos, não erro relativo a observação de superfície. MAE e RMSE estão na unidade meteorológica da variável; para umidade, o viés é em pontos percentuais.

| Variável | n=80: viés | MAE | RMSE | n=69: viés | RMSE | Correlação entre os valores, n=80 / n=69 |
|---|---:|---:|---:|---:|---:|---:|
| Temperatura a 2 m (°C) | +1,9177 | 1,9392 | 2,3355 | +1,9993 | 2,4225 | 0,963 / 0,965 |
| Umidade relativa (%) | −4,5106 pp | 5,9641 pp | 8,9128 pp | −5,4006 pp | 9,2803 pp | 0,919 / 0,928 |
| Velocidade do vento (m/s) | +0,7848 | 0,9220 | 1,3263 | +0,8783 | 1,3594 | 0,184 / 0,292 |
| Precipitação por intervalo horário (NASA mm/h; ECMWF mm) | −0,1972 | 0,3235 | 0,4664 | −0,2187 | 0,3541 | 0,739 / 0,748 |

O acordo linear entre os valores dos dois modelos foi menor para a velocidade do vento (`r=0,184` em 80 h; `r=0,292` em 69 h) do que para temperatura, umidade e precipitação; isso não é uma classificação de qualidade. Precipitação é mantida nas unidades nativas reportadas — NASA `mm/h`, ECMWF `mm` acumulados no intervalo — e a tabela mostra somente um contraste numérico pareado, sem afirmar harmonização dimensional/semântica ou erro físico. A alta autocorrelação das diferenças torna a contagem bruta de horas enganosa para inferência. A amostra de 69 horas produz magnitudes próximas às 80 em várias variáveis, mas não é validação independente: está aninhada na amostra de 80. Não se calculou desempenho contra estação meteorológica instrumental.

As autocorrelações lag-1 das diferenças em 80 h foram `0,785 / 0,834 / 0,842 / 0,248` para temperatura, umidade, velocidade do vento e precipitação; em 69 h, `0,777 / 0,813 / 0,839 / 0,234`. A aproximação AR(1) para o tamanho efetivo das médias das diferenças resultou em `19,0 / 14,3 / 13,7 / 70,8` em 80 h e `17,0 / 14,1 / 12,0 / 61,8` em 69 h. São diagnósticos aproximados, não intervalos de confiança nem correção inferencial.

### Direção circular e calmaria

Direções foram comparadas por menor diferença angular assinada, nunca subtraindo graus linearmente. Horas em que qualquer modelo ficou abaixo do limiar de velocidade foram excluídas da comparação de direção naquele limiar.

| Janela | Limiar de calmaria | Horas abaixo: NASA / ECMWF | Horas direcionais pareadas | Diferença angular média assinada ECMWF−NASA | Diferença angular média absoluta |
|---|---:|---:|---:|---:|---:|
| 80 comuns | <0,5 m/s | 21 / 8 | 52 | −7,94° | 61,50° |
| 80 comuns | <1,0 m/s | 68 / 35 | 7 | +6,73° | 27,50° |
| sequência 69 h | <0,5 m/s | 20 / 6 | 44 | −12,48° | 62,27° |
| sequência 69 h | <1,0 m/s | 62 / 29 | 5 | +11,31° | 15,76° |

O limiar de 1 m/s deixa apenas 7 ou 5 direções comparáveis; seus resumos angulares são instáveis e não sustentam interpretação de rumo. Como verificação circular PM2,5–direção com limiar <0,5 m/s, os coeficientes circular-lineares na janela de 80 foram, por estação UFF/IFRJ/CRIAAD: NASA `0,207 / 0,381 / 0,196` (n=59 cada) e ECMWF `0,299 / 0,272 / 0,176` (n=72 cada). Na sequência de 69 h foram NASA `0,253 / 0,477 / 0,386` (n=49 cada) e ECMWF `0,329 / 0,311 / 0,219` (n=63 cada). Esses números são descrições de associações circulares preliminares, não direção de transporte, exposição ou origem emissora.

### Sensibilidade à seleção das horas

A média dos agregados horários PM2,5 mudou somente pela composição da amostra — sem mudança nos registros usados por hora. A tabela mostra a variação relativa ao restringir as médias ECMWF de cada estação para todas as três estações (107 h) e, depois, para as horas completas nas duas fontes (80 h):

| Estação | ECMWF da própria estação → três estações (107 h) | Três estações (107 h) → interseção dos modelos (80 h) |
|---|---:|---:|
| UFF | −6,02% | +2,64% |
| IFRJ | −1,12% | +2,21% |
| CRIAAD | +0,06% | +9,91% |

As correlações Pearson entre PM2,5 preliminar e temperatura também mudam com seleção. Valores `r`, sem inferência: NASA compara amostra própria → interseção 80 h → sequência 69 h; ECMWF mostra amostra própria → todas as estações/ECMWF 107 h → 80 h → 69 h.

| Estação | NASA GEOS-IT: própria → 80 → 69 | ECMWF IFS: própria → 107 → 80 → 69 |
|---|---|---|
| UFF | 0,150 → 0,464 → 0,463 | 0,214 → 0,478 → 0,488 → 0,481 |
| IFRJ | 0,800 → 0,849 → 0,850 | 0,800 → 0,835 → 0,876 → 0,867 |
| CRIAAD | 0,674 → 0,644 → 0,681 | 0,691 → 0,629 → 0,679 → 0,688 |

Assim, coeficientes da amostra por estação não podem ser comparados diretamente com os da interseção sem expor a mudança de amostra. As demais associações também variam; por exemplo, no UFF/ECMWF, a associação PM–precipitação vai de `r=−0,062` na amostra comum de 107 h a `r=+0,120` em 80 h e `r=+0,103` em 69 h. O sinal não é estável à seleção.

### Alinhamento e autocorrelação

Como a semântica de início/fim do timestamp Aurassure de 15 minutos permanece desconhecida, foi feita apenas uma sensibilidade **pré-fixada e simétrica**: parear hora meteorológica `t` com rótulos PM em `t−1`, `t` e `t+1`. Não se pesquisou a defasagem “melhor”, não foram calculados p-valores e nenhum dos alinhamentos foi escolhido como resultado. Na amostra de 80, o pareamento efetivo variou de 78 a 80 pares por conta de limites/lacunas. O maior deslocamento absoluto observado entre `r` no alinhamento zero e um dos deslocamentos ±1 h foi 0,183 (CRIAAD, NASA, precipitação; `t−1`); um exemplo adicional é 0,169 para velocidade do vento CRIAAD/ECMWF em `t+1`. Isso demonstra sensibilidade, não uma correção temporal.

Para os PM2,5 em 80 horas, a autocorrelação lag-1 foi 0,575 (UFF), 0,881 (IFRJ) e 0,835 (CRIAAD); na sequência de 69 h, 0,561, 0,874 e 0,825. Foi apresentada somente como diagnóstico uma aproximação AR(1) `n_eff = n × (1−ρPMρmet)/(1+ρPMρmet)`, limitada a `[1,n]`, sem alegação de independência. Para as associações nas amostras 80/69, os valores efetivos aproximados variaram de 7,0 a 37,9 e de 6,2 a 33,3, respectivamente, conforme estação, fonte e variável — bem abaixo do n nominal de 80/69 em parte dos casos. A aproximação não substitui modelo de série temporal, não corrige confundimento e não justifica significância estatística.

### Interpretação e fechamento técnico

Os recortes pareados quantificam diferenças entre reanálises/produtos meteorológicos e a dependência dos resumos em relação à seleção e ao rótulo temporal. Não demonstram qual modelo está mais próximo das condições instrumentais locais. PM2,5 Aurassure continua preliminar, sem unidade/metrologia homologadas; não há inferência sobre conformidade, saúde, dispersão, fonte industrial ou causalidade. Gases e AQI permanecem bloqueados. A infraestrutura/prod do SEMEAR permanece no deployment Cloudflare Pages `e02e5f84`; não houve deploy, envio de mensagens nem escrita produtiva.

**Mudanças locais desta rodada:** o cruzador existente agora seleciona interseções explícitas e reproduzíveis, compara diferenças lineares/circulares, separa limiares de calmaria, calcula associações em offsets predefinidos e relata autocorrelação/`n_eff` aproximado. O mesmo arquivo de testes adicionou validação negativa de contagens incoerentes e horas fora da janela. Não foi criado painel nem verificador independente redundante.

**Testes focais finais:** `node --test tests/nasa-power-hourly-contract.test.mjs tests/semear-sprint61-65-meteorology.test.mjs` — 10/10 aprovados. A comparação foi reproduzida sobre os RAWs locais com verificação dos dois SHA-256 listados acima e os 451 agregados horários com observações obtidos por leitura do Supabase.
