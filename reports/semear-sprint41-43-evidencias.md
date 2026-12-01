# SEMEAR 2.1 — Sprints 41–43: evidências locais

Referência de código: checkpoint `ec9222bceb4fa72e132dba6c9d035c6f81a01aec`. Os valores abaixo foram medidos no build isolado anterior em `work/semear-atlas-build-check/dist`, que também continha alterações independentes preexistentes; não é um artefato de publicação.

## Meteorologia

O comentário 7200311461 descreve um piloto NASA POWER de 19 a 21/11/2025, em UTC, no ponto aproximado -22,52 / -44,10. A transcrição apresentada não é a resposta HTTP original. Uma tentativa de recuperar os bytes originais falhou na resolução DNS de `power.larc.nasa.gov`; portanto, não há RAW, hash de RAW ou integração validada nesta execução. O CSV relatado ainda não foi comparado com os bytes da fonte.

Qualquer uso futuro deve identificar a fonte como reanálise/modelo espacial, preservar metadados, unidades, horários UTC, flags e resolução; não representa uma estação nem permite inferências para bairros ou causalidade industrial.

## Atlas: medição reproduzível

`node scripts/semear-atlas-bundle-measure.mjs <dist>` mede bytes com gzip nível 9 e Brotli qualidade 11. No build examinado:

| Componente | Bruto | gzip | Brotli |
| --- | ---: | ---: | ---: |
| Geometria JSON | 506.893 | 115.984 | 67.442 |
| Indicadores JSON | 1.034.144 | 82.609 | 51.292 |
| Fonte TSX do componente | 28.861 | 7.630 | 6.765 |
| Chunk gerado | 1.559.007 | 204.570 | 122.609 |

Os tamanhos das fontes individuais não são uma decomposição exata do JavaScript minificado. O chunk é lazy, mas consta no manifesto de precache do Service Worker, e assim participa do download de instalação. Separar arquivos, sem alterar seu conteúdo, não demonstrou redução do total e requer validação de atualização offline antes de mudar essa garantia; nenhuma otimização é alegada aqui.

## Homologação

Chromium permanece pendente por indisponibilidade do ambiente de teste local anteriormente documentada. Não houve nova tentativa de contornar o bloqueio nem GO de homologação. A medição e o relatório não alteram produção.
