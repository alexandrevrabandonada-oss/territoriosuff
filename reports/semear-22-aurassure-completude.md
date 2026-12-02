# SEMEAR 2.2 — auditoria agregada Aurassure

Base: [Issue #6, comentário 7204766413](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7204766413), consulta independente somente leitura. Este registro reproduz os agregados informados na evidência; não constitui nova extração nem publica valores individuais. Janela fixa `[2026-11-19T00:00Z, 2026-11-26T00:00Z)`, intervalos de 900 segundos, 672 por estação.

**Correção de interpretação:** segundo o responsável pelo projeto, os três equipamentos não medem PM1 ([esclarecimento](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7204908759)). A coluna histórica abaixo registra o campo bruto não preenchido; PM1 é não aplicável, não uma falha ou variável esperada. Trata-se de declaração do responsável, ainda sem certificação documental do fabricante.

| Estação | Intervalos presentes | Intervalos ausentes | AQI ausente entre presentes | PM1 preenchido |
| --- | ---: | ---: | ---: | ---: |
| UFF | 660 | 12 | 0 | 0 |
| IFRJ | 536 | 136 | 53 | 0 |
| CRIAAD | 579 | 93 | 47 | 0 |

Os dez demais campos listados na matriz estavam preenchidos nos registros presentes, segundo a evidência. Isso não comprova validade, unidade ou calibração. As contagens de zeros não informadas são **não apuradas**, não zero. A auditoria identificou 16 zeros de PM2,5 no CRIAAD, em seis sequências de 1, 2, 3, 6, 3 e 1 intervalos; 15 em 20/11 UTC e um em 25/11 UTC. Não havia zero de PM10 no CRIAAD nessa janela. Snapshots distintos e a ausência de flag específica não provam valor ambiental nem falha instrumental.

A consulta registrou três exclusões IFRJ/CRIAAD em cada estação na passagem staging → preliminar, correspondentes a seis anotações de revisão abertas. As contagens da matriz usam staging; não são a contagem da view preliminar. Em 26/11 às 22h32 UTC havia zero linhas na tabela pública homologada e três bloqueios abertos; é um retrato, não estado atual garantido. Unidades dos gases, AQI, calibração e metodologia permanecem bloqueados.

O componente exibe agregados por estação e variável, intervalos ausentes, campos indisponíveis e contagens de zeros conhecidas, sem divulgar concentrações de gases ou AQI. A minuta ao fornecedor foi complementada e não enviada. Contrato agregado, TypeScript e ESLint focal passaram; teste Chromium móvel passou em Docker sem rede. A primeira execução do teste de interface falhou por seletor de linha; a identificação pelo nome acessível foi corrigida e repetida com sucesso.

## Reconciliação posterior entre respostas e staging

Segundo [Issue #6, comentário 7205055372](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205055372), os 1.775 registros de staging da janela se vinculavam a 668 snapshots: 668/668 hashes do texto UTF-8 e espelhos JSON conferiam, e cada registro tinha uma única correspondência em sua resposta vinculada. PM2,5 coincidiu em 1.775/1.775 registros, incluindo os 16 zeros numéricos do CRIAAD. Dos AQI, 1.675 valores preenchidos coincidiam e os 100 ausentes já apareciam como `aqi: {}` no original (53 IFRJ, 47 CRIAAD). Esses resultados são agregados informados por consulta independente; não foram reobtidos nesta alteração local.

O verificador offline agora diferencia ausência do objeto, objeto nulo, objeto vazio, campo ausente, `null` explícito, zero numérico, outros números, número em texto e tipos inválidos. Confere o hash e espelho de cada snapshot, exige correspondência única por estação/instante no snapshot indicado e compara MP2,5 e AQI normalizados. Objetos vazios continuam nulos na normalização; números em texto são identificados e geram aviso, sem mudar a regra histórica de conversão. Duplicatas ambíguas, tipos inválidos, divergências de conteúdo e referências quebradas falham a auditoria. A saída do CLI contém somente contagens e códigos sanitizados. Hash sobre `response_text` preservado não é assinatura do fornecedor nem demonstra validação científica.
