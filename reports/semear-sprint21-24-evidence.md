# SEMEAR SF · Sprints 21–24

## Proveniência WebLakes

O auditor conferiu os 12 hashes do manifesto da Sprint 20 e reproduziu 68.533 linhas a partir das células brutas preservadas dentro dos arquivos. Os 14 campos auditados coincidiram, incluindo valor, unidade, timestamp, estação, poluente, vento e flags. Não foi localizada uma resposta HTTP original íntegra para verificar a consulta, a paginação e sua cadeia de custódia. O identificador do poluente e a unidade são atribuídos pelo contexto da consulta e pelo contrato do normalizador. Os horários são nominais locais, sem offset capturado de forma independente. As flags são locais e a fonte não incluiu QA/QC explícito por linha.

Classificação por arquivo no manifesto local: rastreável à linha bruta embutida para 69, 70 e 71 × MP10/MP2,5 × 2025/2026. Os quatro slots equivalentes de 72 estão incompletos por ausência de arquivo. Nenhuma série recebeu homologação oficial. O XLSX citado no novo comentário usa o mesmo identificador de recurso verificado na Sprint 18, portanto foi reaproveitado.

De março de 2025 a maio de 2026, houve 60.426 horas observadas e 60.017 utilizáveis, somadas entre as seis séries. Nenhuma duplicata ou conflito foi encontrado nessa janela. Horas esperadas sem registro e horas com registro inutilizável são situações distintas. A lacuna de 326 horas mede horas consecutivas sem leitura utilizável. A cobertura usa o calendário inteiro de cada janela e exclui as leituras inutilizáveis do numerador.

Manifesto local `weblakes-provenance-final.json`, SHA-256 `cef24d7a456d45bcee845773c3eac97e1c78b275e831f751bde7c2def4d25395`. Contém hashes de cada arquivo e das linhas brutas serializadas em ordem. Esses hashes não representam o corpo HTTP original.

## Revisão bibliográfica

As propostas aguardam decisão editorial. Os slugs e valores originais vêm do snapshot público da Sprint 19.

| Slug no Acervo | Campo e original | Proposta | Evidência |
| --- | --- | --- | --- |
| `risk-of-exposure-to-metals-in-soil-contaminated-by-steel-industry-waste-for-a-population-in-volta-redonda-rj` | DOI `10.4136/1980-993X` | `10.4136/ambi-agua.2696` | [Periódico](https://www.ambi-agua.net/seer/index.php/ambi-agua/article/view/2349) e [SciELO](https://www.scielo.br/j/ambiagua/a/njccnNDqcnJbBf6ppCpzrjv/abstract/?lang=pt) |
| `aspectos-do-licenciamento-ambiental-municipal-um-estudo-de-caso-do-municipio-de-volta-redonda-rj` | Título “Aspectos do licenciamento ambiental municipal: um estudo de caso do município de Volta Redonda/RJ” | “Aspectos relevantes do licenciamento ambiental municipal. Estudo de caso: Volta Redonda/RJ” | [UniFOA, artigo 196](https://revistas.unifoa.edu.br/cadernos/article/view/196), DOI `10.47385/cadunifoa.v9.n26.196` |

Relações documentadas para revisão: Pagliari et al. descrevem amostragem de solo em condomínio de Volta Redonda. Gurgel Júnior investiga licenciamento municipal em Volta Redonda de 2008 a 2011. O artigo UniFOA 348 identifica Volta Grande IV como área de investigação de solo. Essas relações descrevem o objeto e a escala de cada pesquisa. Nenhuma implica medição de qualidade do ar ou associação com sensores, corredores e períodos diferentes. [Periódico Pagliari](https://www.ambi-agua.net/seer/index.php/ambi-agua/article/view/2349) · [Licenciamento](https://revistas.unifoa.edu.br/cadernos/article/view/196) · [Estudo de solo no Volta Grande IV](https://revistas.unifoa.edu.br/cadernos/article/view/348)

## Portal e release única

O guia `/como-ler-dados` distingue o histórico oficial, os indicadores de cobertura do cache sob revisão e as medições preliminares do piloto. A página usa indicadores agregados e continua sem depender de consultas adicionais.

Inventário depois do candidato Sprint 14 (`d9dd32a`): fila bibliográfica local (`45e0816`), busca transversal e recuperação de falhas parciais (`18be42d`), sondagem de fontes, revisão editorial e análise horária (`504129b`), auditoria de proveniência, matriz de propostas e explicação pública (Sprints 21–24). Nada deste escopo requer migração SQL. A aprovação bibliográfica é independente da publicação do portal.

Quando houver decisão de publicar, congelar uma única revisão, gerar o dist em ambiente limpo com configuração oficial e comparar o manifesto com a Sprint 14. Excluir evidências locais, snapshots brutos, scripts internos e segredos. Conferir o destino Production e a revisão saudável para rollback. A referência histórica é `ee81989c-a5ed-4925-8ddd-cc705951a49e`, a reconfirmar. Validar busca, integridade editorial, guia, contratos de API e Service Worker antes de um único Direct Upload. Após publicar, repetir esses smokes no domínio. Em regressão crítica, usar rollback de Pages para o deployment confirmado e verificar a recuperação. Os candidatos 07 e 14 seguem congelados.
