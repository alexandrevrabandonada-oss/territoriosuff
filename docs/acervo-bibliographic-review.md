# Revisão bibliográfica local

Gere uma fila a partir da matriz Sprint 08 e da evidência territorial correspondente. O comando escreve um novo arquivo JSON.

```text
node scripts/review-acervo-bibliography.mjs <matriz.json> <territorios.json> <nova-fila.json>
```

A fila reúne diferenças para revisão humana, lacunas, referências de outros tipos, repetições e resultados dos catálogos. Cada item mantém o título, ano e referência originais disponíveis, além das consultas aos catálogos e dos vínculos territoriais observados. Um resultado ausente nos catálogos pode demandar investigação adicional.

Para registrar decisões, crie um JSON com `matrixSha256`, `territorySha256` (copiados da fila) e um array `decisions`. Cada entrada tem `slug`, `field`, `action` e `rationale`.

- `retain` mantém o valor.
- `research` registra uma pendência para investigação.
- `propose` registra uma sugestão com `proposedValue` e URL HTTPS em `evidence`. Só é aceita quando a matriz preserva o valor original do campo.

Gere uma segunda fila passando esse JSON como quarto argumento. Os arquivos de entrada e os registros produtivos não são alterados. A matriz Sprint 08 registra a referência classificada, mas não preserva sistematicamente a grafia original; nesta matriz, alterações de referência ficam em pesquisa. As novas exportações registram explicitamente o valor bruto observado.
