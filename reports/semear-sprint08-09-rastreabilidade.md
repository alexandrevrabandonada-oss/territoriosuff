# Acervo SEMEAR SF — auditoria bibliográfica e vínculos territoriais

## Coleta de 25/11/2026, 21h20 BRT

A consulta à API pública do Acervo usou a chave cliente do projeto, sem sessão administrativa, a seleção explícita de campos bibliográficos e o predicado editorial do catálogo público. A paginação terminou normalmente. Os arquivos locais de evidência ficam fora da distribuição.

| Evidência | Resultado |
|---|---:|
| Itens do catálogo público | 78 |
| Artigos científicos / notícias | 55 / 23 |
| DOI reconhecido pela sintaxe / outra referência / sem referência | 29 / 24 / 25 |
| DOI encontrado no Crossref / DataCite | 25 / 1 |
| DOI ausente nos dois catálogos públicos consultados | 3 |
| Grupos de DOI repetido | 0 |
| Diferenças em título / ano de publicação | 4 / 3 |
| Ausência de autoria / ano / URL utilizável / tags | 2 / 1 / 1 / 24 |

Dos 25 itens sem referência, dois são artigos e 23 são notícias. As 24 referências não DOI foram preservadas como informadas. As sete divergências são triagem editorial, pois tradução e diferenças entre publicação online e edição podem explicar parte delas. A matriz registra o slug, o título e ano comparados, o catálogo, o URL da consulta, o código HTTP e o horário. Crossref respondeu 25 vezes com HTTP 200 e quatro com 404. DataCite foi consultado nesses quatro casos e respondeu uma vez com HTTP 200 e três com 404. Esses 404 não comprovam invalidade do DOI. Nenhuma licença ou validação científica foi inferida.

## Reproduzir

Use Node 22 no checkout, com a chave pública do projeto fornecida somente ao processo em VITE_SUPABASE_ANON_KEY. Escolha um novo caminho local para a matriz.

```sh
node node_modules/tsx/dist/cli.mjs scripts/run-acervo-bibliography-audit.mjs <nova-matriz.json>
node node_modules/tsx/dist/cli.mjs --test tests/doi-audit.test.mjs tests/acervo-territory-relations.test.mjs
```

A auditoria não escreve no banco. Reutiliza o filtro editorial público, consulta DOI único uma vez, só recorre ao DataCite após 404 do Crossref e suspende novas consultas diante de falha de serviço.

- Matriz JSON local SHA-256 `18ca37a2eca534d67502f82ceb2cf3af4bfcdbf313aa8b6b5999d8049cb917c1`.
- Evidência JSON dos vínculos públicos SHA-256 `7f907f2f1bbbdddbc7824adafae57fceafa750c642c6c8f2b34e144fa1fb599`.

## Integração territorial

A leitura anônima de 25/11/2026, 21h21 BRT, retornou zero vínculos explícitos de itens do catálogo público com corredores publicados. A interface fica sem essa seção quando não encontra vínculos. Com vínculos publicados, mostra o corredor e oferece acesso às séries preliminares das estações com identificadores cadastrados no mesmo corredor. O vínculo não atribui a estação ou suas medições ao estudo. O fluxo positivo é comprovado com fixtures.

O candidato congelado da Sprint 07 permanece fora das mudanças.
