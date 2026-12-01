# SEMEAR 2.0 — Sprint 03: mapa e release consolidada

Data: 20/11/2026
Resultado: **GO LOCAL — candidato preparado para decisão de publicação**

## Base e preservação

- Branch `main`; commit de código: `3ab16d484b34d68947a6b33e68818184e058197a`.
- Os commits `1a57bd9`, `7968931`, `e047fee` e `d85774f` continuam ancestrais do HEAD.
- Baseline de produção preservado: deployment `d0c002a7-2f7c-4d03-ba2b-d822475bc8ca`, artefato local `release-artifacts/official-candidate-1b33eb2` (242 arquivos).
- O `dist` raiz homologado anteriormente não foi alterado. O candidato novo foi montado em diretório isolado; o SQL privado de cobertura não foi incluído.
- As outras alterações preexistentes do checkout permaneceram fora do commit do Sprint 03.

## Entregue

- Mapa mobile-first com seleção das três estações, estado de coleta, idade da última medição e links para histórico.
- A lista acessível permanece disponível sem mapa, sem tiles e durante falha de rede.
- A camada cartográfica usa somente referências institucionais verificadas: UFF e IFRJ. Esses pontos não são apresentados como GPS dos sensores. CRIAAD permanece na lista e não ganha marcador sem coordenada pública verificável.
- Endereço exibido do IFRJ corrigido para Rua Antônio Barreiros, 212; snapshots/valores RAW do fornecedor não foram alterados.
- Conteúdo mantém as leituras Aurassure como preliminares e separadas do histórico oficial INEA; não introduz índice de qualidade, avaliação de risco ou alegação de calibração.
- `/dados/piloto` passou a receber `noindex, nofollow` e segue ausente do sitemap.
- Corrigido o empacotamento para evitar HTML-shell antigo: o `app-shell.html` aponta para os assets do build novo, é client-rendered e tem `noindex`; `/relatorios` passou a usar o HTML prerenderizado deste build, em vez de `relatorios-root.html` que apontava para bundles removidos.

Fontes institucionais registradas no código: [UFF](https://engenhariavr.uff.br/contato/), [IFRJ](https://www.ifrj.edu.br/volta-redonda/contatos), [DEGASE](https://www.rj.gov.br/degase/unidades_semiliberdade), pontos institucionais da [SECTI-RJ para UFF](https://mapa.secti.rj.gov.br/instituicao/campus-uff-volta-redonda-vila) e [IFRJ](https://mapa.secti.rj.gov.br/instituicao/escola-ifrj-volta-redonda).

## Testes

| Gate | Resultado | Evidência |
|---|---:|---|
| TypeScript (`tsc --noEmit`) | PASS, exit 0 | Executado após a alteração focal |
| ESLint (`eslint .`) | PASS, exit 0 | Executado após a alteração focal |
| Build Vite isolado + prerender | PASS, exit 0 | Configuração de ambiente vazia; URL/chave pública do projeto correto já presente no artefato oficial; nenhum segredo privilegiado |
| SEO estático | PASS | 30 rotas com metadados e 5 rotas críticas com HTML prerenderizado; sitemap/canonical e `noindex` conferidos |
| Playwright focal | PASS, 6/6 | Chromium real, candidato estático, larguras 360 e 390 px, fixture sintética e todas as demais origens bloqueadas |
| Acessibilidade focal | PASS | Axe sem violações; foco visível, teclado e link para pular à lista verificados |
| Rotas do pacote | PASS, 4/4 HTTP 200 | `/mapa`, `/relatorios`, `/admin` e `/dados/piloto` no harness local lendo os rewrites do candidato |
| `git diff --check` | PASS | Nenhum erro de whitespace |
| Inspeção do pacote | PASS | 241 arquivos; sem `.env`, `.sql`, host `.invalid` ou valor de chave privada; apenas o domínio Supabase do projeto e uma chave pública `sb_publishable_` |

O Playwright cobriu seleção e horários das três estações, medição atrasada, ausência de medições, timestamp futuro, falha da API, falha de tiles, ausência de overflow, preservação da lista offline, navegação por teclado e axe.

O primeiro teste em `vite preview` produziu React #425/#423 porque esse servidor respondeu `/mapa` com o `index.html` da Home e não aplica `_redirects` do Pages. Isso foi delimitado ao harness: o candidato foi testado em servidor local que aplicou os rewrites reais do pacote; `/mapa` serviu `/_seo/mapa.html` e os seis casos passaram. Não foi uma regressão da aplicação.

O Worker e as regras de cabeçalhos foram reutilizados byte a byte do artefato oficial anterior. A inspeção confirmou CSP Report-Only, `X-Robots-Tag` para `pages.dev` e caminhos administrativos, e HSTS de uma hora somente para HTTPS em `www`. O bundle PWA e o Service Worker foram gerados pelo build isolado; os gates completos offline já homologados não foram repetidos porque o mecanismo do SW não mudou.

Não foi possível executar `wrangler pages dev` neste checkout: Wrangler não está instalado nem disponível no PATH. O teste final usou o roteamento estático derivado do `_redirects` do próprio candidato, e não é apresentado como execução do runtime workerd/Pages. O Worker não mudou e permaneceu idêntico ao baseline publicado.

## Candidato e integridade

- Pasta local: `release-artifacts/official-candidate-sprint03-d85774f`.
- 241 arquivos, 33.370.107 bytes.
- Comparação com o baseline: 148 caminhos comuns, 41 alterados, 94 arquivos antigos exclusivos (93 bundles com hash antigo e `relatorios-root.html` removido), 93 arquivos novos com hash.
- Worker, `_headers`, `_routes.json`, gateway e `404.html` preservados byte a byte; `_redirects` e `app-shell.html` atualizados para os assets novos.
- Manifesto por arquivo: `reports/semear-sprint03-release-manifest.json`.
- SHA-256 do manifesto JSON: `abef0928b1575f501c083fd523826808c57ad916ce7433ceb5b7172195b74025`.

## Checklist e rollback para uma decisão futura

1. Antes de qualquer publicação, conferir o commit e o SHA-256 do manifesto acima e confirmar que o deployment `d0c002a7-2f7c-4d03-ba2b-d822475bc8ca` continua sendo a versão funcional de retorno.
2. Com autorização separada, publicar uma única vez o diretório exato do candidato em Pages Production; não fazer rebuild, push, alteração de DNS, Supabase ou migration como parte da publicação estática.
3. Executar smoke no alias e URL imutável: rotas públicas, nove APIs INEA, headers/SEO/canonical, TLS, PWA, Service Worker, mapa e fallback da lista.
4. Se uma rota/API crítica ou a navegação offline regredir, promover de volta o deployment funcional `d0c002a7-2f7c-4d03-ba2b-d822475bc8ca` e repetir o smoke de recuperação. Não usar Vercel 402 como rollback.

## Decisão

**GO LOCAL:** código, pacote, manifesto e testes focais estão prontos para revisão e decisão de publicação. **Nenhuma publicação foi feita.** O runtime Pages local não foi reexecutado por falta de Wrangler; essa limitação está explícita e não foi mascarada como teste workerd.
