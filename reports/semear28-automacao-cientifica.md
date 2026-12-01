# SEMEAR 2.8 — automação científica local

## Uso e limites

Execute `node scripts/scientific-pipeline.mjs ../semear28-science-evidence` ou `npm run science:review`. A saída é local, revisável e marcada como rascunho; não há upload, SQL, mutação remota ou publicação. `npm run science:test` executa os contratos. O catálogo `scripts/scientific-sources.json` contém três fontes GET públicas, formato, janela, unidades, método, acesso, atualização e licença não verificada. A fonte INEA é um endpoint público de metadados do SEMEAR, não uma captura independente da base INEA. Não se adquire nem persiste material preliminar Aurassure.

As respostas são validadas antes da persistência; bytes originais são armazenados em `objects/<SHA-256>.json`. Resposta inválida, HTML, unidade incorreta, chaves JSON duplicadas, HTTP 429/503 ou timeout não substituem o último ponteiro válido. Há uma repetição limitada para timeout, 429 e erros 5xx. Repetições de bytes idênticos reutilizam o objeto. NASA inclui tempos de processamento na resposta: bytes e hashes podem variar mesmo com séries numéricas iguais; o hash semântico das séries é guardado separadamente. Atualidade sem timestamp oficial e limite explícito é desconhecida, não presumida.

Um arquivo JSON de análise opcional pode ser passado como segundo argumento após o diretório de saída. `episodes` exigem fonte, variável, unidade, limiar, referência de limiar, duração, linhas ordenadas, hash de evidência declarado e referências declaradas de revisão, unidades e método. O pipeline não comprova essas referências: o boletim indica que elas ainda exigem verificação humana. Entradas declaradas preliminares são recusadas para episódios. `instrumentDiagnostics` utiliza o verificador existente; `territorialContrasts` exige definição, unidade, referência e denominadores coerentes. Sinais são para revisão, não provam causalidade, exposição, infração ou falha instrumental. Eventos têm IDs determinísticos e estados de abertura, continuidade, correção, encerramento ou estado desconhecido em caso de fonte indisponível. A captura dos eventos em si não constitui homologação científica.

## Rodada real de leitura

O pipeline local consultou por GET IBGE, metadados públicos INEA do SEMEAR e NASA POWER; 3/3 passaram nos contratos. O boletim, resultados JSON, ponteiros e respostas originais ficam fora da árvore pública, em `../semear28-science-evidence`. Um sinal de revisão `c66d69de5b2da9f0dc57d9b1` compara a janela horária UTC de 19 a 26/11/2026: a evidência NASA preservada tem 144/192 horas completas e a resposta atual 192/192. A comparação não identifica causa da diferença e não é observação instrumental. A estimativa antiga de 141 horas se refere a uma janela de sete dias diferente. As licenças e atualização das duas fontes cadastrais continuam sem confirmação.

## Verificação

20 testes focais passaram, incluindo indisponibilidade parcial, retries limitados, timeout, JSON/HTML, schema e unidade incompatíveis, valores ausentes, zero, duplicação, persistência e repetição. O healthcheck atualizado reconheceu JSON e CSV do manifesto e passou em 38/38 verificações operacionais; cobertura etária territorial tem 30 setores sem agregado. TypeScript, ESLint focal e build Vite passaram. A CSP candidata foi avaliada apenas em report-only em servidor local, com Chromium nas rotas Home, Mapa e Radar, sem violações observadas no percurso; serviços externos foram bloqueados e a cobertura não é completa. Nenhum cabeçalho de produção foi alterado. O workflow novo é somente `workflow_dispatch`; nenhum agendamento remoto foi ativado.

Limitações: fontes e critérios ainda são um catálogo inicial; não há publicação automática, revisão científica automática, dados de Aurassure preliminares, colocalização metrológica ou comprovação de infração. Não foi preparado candidato de release 2.8.

