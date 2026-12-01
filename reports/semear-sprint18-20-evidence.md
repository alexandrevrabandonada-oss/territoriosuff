# SEMEAR SF · Sprints 18–20

## Fontes históricas

- O [MonitorAr 2025](https://dados.mma.gov.br/dataset/ar-puro-monitorar) tem 4.926.747 linhas de dados. A varredura encontrou 1.027.624 linhas do RJ, todas do município do Rio de Janeiro, e nenhuma para o código IBGE 3306305. ZIP SHA-256 `5a19031caf1c989286ed4fa49f62b1dab2ce2ae6a19200c731d60ebcfee7b010`. CSV SHA-256 `8f0d95481e811b278dff73da9dccc1145fc8b3c40ab35c10281bb7777683bb8a`.
- O [catálogo UFSC](https://arquivos.lcqar.ufsc.br/br-airquality-report/chpt01/sec01_3.html) identifica RJ0069–RJ0071 para MP10 e MP2,5, com último ano 2024. O coletor do relatório mapeia também 72 a Ilha das Águas Cruas, estação meteorológica. Catálogo SHA-256 `8389624da7774ca10e351238902d52d3083743b2d94d6d20ecd8b621883ff`.
- A [planilha INEA](https://dadosabertos.rj.gov.br/dataset/seguranca-hidrica-qualidade-ambiental-do-ar-agua-e-solo) tem 2.594 linhas de Volta Redonda com datas numéricas de 02/01/2022 a 13/02/2025. As colunas são de IQA. SHA-256 `e584f8d8278c0449989c075764e35d1223498b1d842cc16b2acc361c71ec01f0`. As sondagens de concentração no WebLakes retornaram HTTP 503. O histórico público oficial posterior a fevereiro de 2025 continua sem atualização comprovada neste ciclo.

## Fila bibliográfica

Os 60 registros públicos foram reconciliados com a fila. A triagem consultou 46 URLs de fontes no escopo e encontrou metadados de citação em 26. Dez casos prioritários receberam revisão focal e dois receberam propostas pendentes de decisão editorial.

- O DOI `10.4136/1980-993X` cadastrado é da revista. O artigo exibe `10.4136/ambi-agua.2696`. [PDF do periódico](https://ambi-agua.net/seer/index.php/ambi-agua/article/download/2349/pdf_2)
- A página editorial confirma o subtítulo “Estudo de caso: Volta Redonda/RJ”. [Página do artigo](https://revistas.unifoa.edu.br/cadernos/article/view/196)
- Relações de área de estudo documentadas incluem Volta Grande IV, o trecho de Volta Redonda na margem do Paraíba do Sul e modelagem de MP2,5 no município em 2012. A associação é com a área do estudo. [UFF](https://ppgdc.uff.br/wp-content/uploads/sites/681/2021/04/CONFLITO-SOCIOAMBIENTAL-EM-VOLTA-GRANDE-IV_INJUSTICA-AMBIENTAL-PRINCIPIO-DEMOCRATICO-E-DIREITOS-AMBIENTAIS-PROCEDIMENTAIS.pdf) · [UGB](https://revista.ugb.edu.br/episteme/article/download/2190/1346/4003) · [SciELO](https://doi.org/10.1590/1516-3180.2015.0237250216)

A matriz local preserva os valores originais e a evidência de cada proposta. SHA-256 `716a39e365433f3f6583d7648d05cbcd0882a7c881191cd42d87015aa6ec1c62`.

## Análise descritiva

Foram usados 12 arquivos do cache normalizado WebLakes, entre março de 2025 e maio de 2026, com 10.968 horas esperadas por par estação/poluente. Os horários são nominais locais. Cobertura por estação em MP10 / MP2,5: Belmonte 95,32% / 93,31%, Retiro 90,48% / 87,48%, Santa Cecília 92,00% / 88,60%. Retiro teve lacuna máxima de 326 horas. Ilha das Águas Cruas ficou sem série de particulados compatível no inventário.

O analisador calcula lacunas, comparação por pares nas mesmas horas, médias mensais e médias por estação do ano. Exige três meses completos e pelo menos 75% de horas utilizáveis para resumos sazonais. Esse limiar é analítico. Os resumos são observações descritivas e não demonstram sazonalidade, conformidade ou fontes emissoras. Resultado SHA-256 `d6e66106f0da22fa5363bcf22d42b973ca50cce13e784e2a8eb8e5028ac4e353`.

Sete testes automatizados do novo analisador e ESLint focal passaram. O inventário e as evidências estão no diretório irmão `sprint18-evidence`. Permanecem preservados os manifestos das Sprints 07 e 14.
