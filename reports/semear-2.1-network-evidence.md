# SEMEAR 2.1 · diagnóstico e limites científicos da rede Aurassure

## Diagnóstico executável

O auditor de proveniência aceita o campo opcional `gap_windows` no mesmo JSON local protegido de snapshots e staging. Cada janela requer `station_id`, `from_time` e `upto_time` em epoch UTC e alinhados a 900 s. Usa o intervalo semiaberto [início, fim). Para lacunas entre duas leituras conhecidas, informe como início o primeiro slot interior e como fim o timestamp da leitura seguinte. Use o campo opcional `parameter` (por exemplo, `pm10` ou `pm2.5`) para contar slots com campo numérico por poluente. Nesse modo o auditor exige que a consulta inclua o poluente e distingue uma estação sem linha de uma métrica ausente por meio da comparação com o resultado sem filtro. Este comando não faz requisições.

```powershell
node scripts/aurassure-provenance-audit.mjs C:\caminho\protegido\export.json --now 2026-11-26T13:30:00Z
```

| Resultado | Significado para uma janela de 15 min |
| --- | --- |
| staged | Há uma linha RAW de snapshot verificado e chave temporal presente no staging. A reconciliação geral ainda verifica valores e proveniência. |
| raw_without_staging | Há linha em resposta preservada, mas falta a chave no staging fornecido. Investigue o normalizador, sua janela de processamento e a abrangência do export. |
| absent_from_persisted_response | Um snapshot verificado requisitou o slot estritamente dentro da janela e os snapshots correspondentes disponíveis não trazem linha para a estação. |
| request_not_observed | O export não comprova uma requisição. Falhas antes da persistência ou export incompleto podem produzir o mesmo resultado. |
| boundary_only / indeterminate | O slot só aparece no limite da consulta, há evidência inválida ou há staging sem RAW correlato. |

O auditor informa presença simultânea de outra estação separadamente e emite somente contagens, estação e período. Não exporta medições nem payloads. A investigação de produção de 26/11 documenta 224 slots-estação interiores ausentes nas respostas preservadas: 118 IFRJ, 86 CRIAAD e 10 em cada uma das séries UFF e IFRJ no intervalo simultâneo. Esses números são do diagnóstico original. [Issue #6](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7193481525)

## Inventário de evidência

| Estação | ID | Cobertura operacional no retrato de 26/11 | Modelo, firmware, calibração e método |
| --- | --- | --- | --- |
| UFF, Vila Santa Cecília | 46560 | 94/96 slots, 97,92% | Sem comprovação rastreável por aparelho |
| IFRJ, Nossa Senhora das Graças | 46561 | 94/96 slots, 97,92% | Sem comprovação rastreável por aparelho |
| CRIAAD, Vila Mury | 46562 | 94/96 slots, 97,92% | Sem comprovação rastreável por aparelho e com três anotações de bloqueio |

As limitações abaixo valem para as três estações. A cobertura de slots, com agregação solicitada de 900 s, mede recepção operacional da estação. O retrato não fornece cobertura por poluente, algoritmo de agregação, incerteza ou equivalência metrológica.

| Parâmetro | Evidência de unidade / metodologia | Limite de uso |
| --- | --- | --- |
| MP1, MP2,5 e MP10 | Valores de origem preservados. Falta confirmar o contrato físico do endpoint e confrontá-lo com CSVs originais e calibração de cada aparelho. | Dados preliminares e análise técnica. |
| NO₂, SO₂ e O₃ | Metadados de unidade de exibição em ppb e unidade interna em µg/m³. A unidade efetiva das médias permanece indeterminada. | Bloqueio científico. Sem conversão ou classificação automática. |
| CO, CO₂ e TVOC | Unidade efetiva e metodologia do fluxo sem confirmação nesta etapa. | Bloqueio científico. |
| AQI | Fórmula, janelas e critérios de aplicação sem confirmação. | Bloqueio científico. |

O retrato original registrou 0 medições homologadas. Boletins oficiais do INEA permanecem separados. Vento e chuva do INMET e indicadores territoriais do IBGE são fontes de contexto. Uma análise combinada exige selecionar estação, período e resolução compatíveis. [INMET](https://portal.inmet.gov.br/dadoshistoricos) · [IBGE](https://www.ibge.gov.br/cidades-e-estados/rj/volta-redonda.html)

## Roteamento Pages

`public/_routes.json` mantém a lista congelada da Sprint 27 e inclui `/dados/piloto` e `/dados/piloto/`. O Vite copia esse arquivo para o dist. Na futura montagem do Pages, preserve essa cópia e reaproveite os outros arquivos operacionais aprovados. O preparador local histórico copiava também o `_routes.json` do candidato antigo e deve deixar de copiar esse arquivo quando montar a próxima release. A lógica do Worker, as reescritas e os demais headers não precisam mudar.
