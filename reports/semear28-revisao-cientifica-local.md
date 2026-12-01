# Revisão científica local — início da 2.8

`scripts/scientific-evidence-review.mjs` lê um único JSON local e reutiliza o diagnóstico instrumental existente. Gera no stdout um boletim interno com SHA-256 exato dos bytes de entrada, identidade e proveniência declaradas, intervalos e sinais de lacunas, valores indisponíveis, zeros persistentes e patamares. Não modifica os dados nem conecta a serviços externos.

Uso: `node scripts/scientific-evidence-review.mjs caminho-do-arquivo.json`. Entrada: `source` com `id` e `provenance`; `series` é uma lista de objetos com `id`, `unit`, `period` em segundos e `rows` ordenadas (`epochSeconds`, `value` numérico ou null). Não inclua credenciais, dados pessoais ou conteúdo privado em `id` ou `provenance` se o relatório for compartilhado. Parâmetros adicionais de detecção seguem o contrato de `aurassure-instrument-diagnostics.mjs`.

Os sinais são sugestões exploratórias, não defeitos instrumentais comprovados ou eventos de poluição. O relatório é marcado como não autorizado para publicação. Nenhuma informação de concentração é automaticamente divulgada e os bloqueios científicos permanecem em vigor. Atualização de fontes, limiares cientificamente validados, revisão humana e publicação não estão automatizados.
