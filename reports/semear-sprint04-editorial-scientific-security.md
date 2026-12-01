# SEMEAR 2.0 — Sprint 04

**Estado atualizado em 22/11/2026:** **PRONTO PARA AUTORIZAÇÃO SQL** da candidata local, sujeito a novo catálogo sem drift, cópia de segurança recente restaurável e pausa de DDL na janela. Isto não autoriza nem representa aplicação em produção. Nenhuma alteração foi aplicada ao Supabase hospedado, ao Storage ou ao conteúdo produtivo.

**Base:** HEAD local `12843ec74d066cb2d232ff12d2f562cd9615d072`; a versão estática de produção consultada em modo somente leitura é o deployment Pages `ee81989c-a5ed-4925-8ddd-cc705951a49e`, derivado do commit `cd06c5a4c6f0caafb270938b2ec2a99aea3930ed`. Evidências anteriores nas Issues [#15, comentário 7071942809](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/15#issuecomment-7071942809), [#6, comentário 7071942398](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7071942398) e na [matriz editorial canônica](https://docs.google.com/document/d/1BmXl7l-eEM6rlgAbBmDOkXTMwKmzn_o99r8G6zLjhsY/edit). O registro mais recente de produção indica branch `main`, deployment bem-sucedido, domínio `www.semearsf.org` ativo e validação do domínio/certificado ativa.

**SHA-256:** migration `B6050A99497A7C5F5F8E7D6D37138C1EB3553F463F64AFECC28CC20553623132` (35.695 bytes); rollback `4D916B73F57855AD07BBB9520D97283AC894AE0B9A6BA406589E0A60BE151F97` (12.230 bytes). Manifesto canônico dos dois arquivos, caminhos relativos, SHA-256 em maiúsculas, duas colunas separadas por dois espaços e LF final: `7D47A57AC7F33ABD7861F5FFB81CB4253FD8CE3407DBC53FE37AF5D91685DC2D` (307 bytes).

## A — Visibilidade editorial reversível

A candidata `supabase/migrations/20261121190000_sprint04_editorial_visibility_demo_redaction.sql` trata exatamente **24 registros com coluna `status`** (18 acervo, 3 blog, 2 conversas e 1 relatório) e **7 pais sem estado editorial** (3 coleções, 3 corredores e 1 link de transparência). Os 31 UUIDs/slugs estão explícitos na migration e na fixture. Nenhuma seleção usa prefixo ou regex para decidir o que alterar.

A migration abre uma transação, exige advisory lock e locks nas dez tabelas envolvidas, confere IDs, slugs, estado anterior, metadados, dependências, policies nomeadas e modos de segurança das funções. Cria snapshots privados protegidos por RLS, arquiva estados sem apagar linhas e adiciona políticas **restritivas** para estados, relações e comentários de pais arquivados. Mantém as policies permissivas existentes e os grants de tabela; a condição restritiva continua limitando a leitura mesmo se outra policy permissiva `USING (true)` for acrescentada. As RPCs passam a respeitar os filtros de publicação para público e usuário comum, mantendo leitura administrativa por `is_admin()`.

O rollback em `supabase/rollback/20261121190000_sprint04_editorial_visibility_demo_redaction_rollback.sql` exige snapshots e ausência de drift. Restaura os 24 status e os 7 estados anteriores, repõe as quatro definições de RPC salvas, remove somente as dez policies e três colunas adicionadas e elimina apenas as tabelas/schemas de snapshot. Não contém `DELETE`, `CASCADE` ou alteração de grants. A restauração em tabela `reports` pode atualizar `updated_at` se a instalação tiver trigger de auditoria; esse timestamp é metadado operacional e não é revertido ao valor histórico.

**Defeito corrigido pelo PostgreSQL 17:** a candidata e o rollback usavam `FOUND` depois de `EXECUTE ... INTO`. Em PL/pgSQL, `EXECUTE` não atualiza `FOUND`; a checagem podia depender do resultado de uma instrução anterior. Ambos agora capturam `ROW_COUNT` via `GET DIAGNOSTICS` e exigem exatamente uma linha para cada ID explícito.

### Ensaio PostgreSQL 17 descartável

O executor `supabase/tests/sprint04/run-editorial-visibility-pg17.ps1` validou o ZIP oficial EDB verificado (SHA-256 `A2CD8A774389347B70BE7748AC4A37EF43CB6EE539C5FC3E85AE264B15E4A04C`), assinatura Authenticode válida e servidor PostgreSQL **17.12 / 170012**, escutando apenas em `127.0.0.1`. A fixture usou dados sintéticos e os 31 UUIDs da matriz; não houve conexão ao Supabase remoto. O cluster e binários temporários foram removidos ao final.

Resultado do runner: **exit 0**.

| Verificação | Resultado |
|---|---|
| Fixture sintética e papéis anon/authenticated/admin/service_role | PASS |
| Lock ocupado | migration recusada antes de DDL/snapshot; PASS |
| Drift de estado de um UUID | migration recusada; fixture permaneceu sem efeitos; PASS |
| Aplicação transacional | PASS |
| Leitura de anon e usuário autenticado comum | legítimos visíveis; 31 candidatos ocultos; PASS |
| Administrador e service role | acesso sintético esperado preservado; PASS |
| Relações e comentários de conversa arquivada | ocultos; PASS |
| Policy permissiva `USING (true)` adicionada durante o teste | não reabriu leitura; PASS |
| Grants e policies anteriores | inalterados; PASS |
| Reaplicação da migration | recusada sem mudar o estado; PASS |
| Drift antes do rollback | rollback recusado sem alteração parcial; PASS |
| Conteúdo das linhas editoriais após apply | snapshots JSONB iguais fora dos campos de status; PASS |
| Conteúdo após rollback | snapshots JSONB e tuplas de vínculos/comentários/share_events exatamente iguais; PASS |
| Rollback transacional | PASS |
| Pós-rollback | funções iguais às definições de catálogo anteriores, policies/grants/contagens e relações restauradas; nenhuma linha removida; PASS |

Os harnesses estão em `supabase/tests/sprint04/`. `editorial_visibility_fixture.sql` reproduz schemas, papéis, policies e controles legítimos; os scripts de pós-apply, pós-rollback e ausência de efeitos verificam a leitura por papel, a preservação e os bloqueios. A restauração de IDs não depende de copiar conteúdo produtivo.

## B — Evidência científica Aurassure

Os números abaixo são o **snapshot de auditoria anterior**, em 21/11/2026 por volta de 21:57 BRT, não uma nova leitura do banco nesta execução: 8.376 medições normalizadas, 37 anotações de QA abertas, zero registros formalmente homologados; três anotações `block_release` de gases após lacunas pertencem à CRIAAD. A cobertura é operacional, não metrológica:

| Estação | ID | Cobertura 24 h observada | Interpretação limitada |
|---|---:|---:|---|
| UFF — Vila Santa Cecília | 46560 | 87,50% | disponibilidade de coletas no intervalo; não comprova acurácia/calibração |
| IFRJ — Nossa Senhora das Graças | 46561 | 83,33% | o snapshot indica degradação recente; causa não determinada |
| CRIAAD — Vila Mury | 46562 | 17,71% | cobertura baixa e três bloqueios de QA de gases após lacunas |

| Parâmetro/evidência | Comprovado/documentado | Ainda desconhecido; não publicar como validado |
|---|---|---|
| PM2,5 e PM10 | Contrato normalizado existente registra unidade interna `µg/m³`, período de 900 s e proveniência; dados públicos são preliminares e QA permanece pendente. | modelo/módulo instalado, série/firmware, rastreabilidade de transformação por valor, calibração vigente, incerteza e direitos específicos de republicação. |
| NO₂, SO₂ e O₃ | Metadados comerciais indicam exibição em `ppb` e unidade interna `µg/m³`. | unidade efetiva e transformação do endpoint de médias; não assumir conversão, período ou equivalência. Há flags de bloqueio na CRIAAD. |
| CO | Campo presente na API atual. | unidade, transformação, agregação, sensor instalado e comparabilidade. |
| CO₂ e TVOC | Folheto histórico do modelo Infra GT lista esses parâmetros. | nenhuma evidência de que esse modelo/módulo esteja instalado ou de que a API atual os reporte da mesma forma. |
| Hardware por estação | UFF, IFRJ e CRIAAD identificadas na rede e no contrato operacional. | modelo efetivo, módulos/sensores, números de série técnicos, firmware e cadeia de manutenção de cada unidade. |
| Calibração, incerteza e licença | Nenhuma evidência suficiente no snapshot fornecido. | certificados, rastreabilidade, incerteza, protocolo de comparação e autorização de publicação. |

Não se conclui que há aparelho incorreto, causa industrial, causa da degradação, conformidade ou risco sanitário a partir desses dados. O pedido documental à Aurassure já existe e **não foi recriado nem enviado**.

### UI focal

O estado já implementado distingue coleta de validação, marca cobertura como provisória, sinaliza atraso, timestamp futuro, ausência de leituras e cache. Em Chrome local, com URL/chave Supabase fictícias e interceptação de todas as chamadas externas, os testes `tests/station-status-reliability.spec.ts` e `tests/aurassure-map.spec.ts` passaram **10/10** em 360/390 px. O teste verifica seleção, idade, cobertura provisória, estados vazios sem zeros, lacunas, filtros/CSV, lista acessível, teclado/foco, indisponibilidade de tiles e recuperação online. Não houve mudança de UI neste sprint. A configuração focal bloqueia Service Workers; isso não é uma nova homologação de instalação ou offline real do PWA — o gate PWA anterior do Sprint 03 permanece a referência.

## C — Hardening Aurassure: avaliação local

- O inventário anterior descreve três tabelas em `aurassure_internal` com RLS desabilitada, mas sem `USAGE`/grants de anon ou authenticated; os jobs operacionais usam permissões de serviço. Não foi aplicada mudança indiscriminada de RLS, que poderia interromper o pipeline.
- `public.aurassure_preliminary_readings` foi descrita na evidência anterior como superfície intencional limitada a PM preliminar. Views PostgreSQL podem executar com permissões do dono e não obedecer RLS por padrão; qualquer alteração para `security_invoker` precisa verificar a cadeia de grants e o consumidor do portal antes, sem retirar a leitura pretendida.
- A compatibilidade real das funções foi recapturada em 22/11/2026; ver a seção D. `search_all` e `is_admin()` são `SECURITY INVOKER`; somente `get_top_shared_items`, `get_ops_kpis_7d` e `get_ops_kpis_month` são `SECURITY DEFINER`. A candidata não altera grants de tabela e preserva o caminho administrativo.
- O app e a fixture continuam distinguindo telemetria preliminar das séries oficiais INEA. Nenhuma leitura Aurassure foi aprovada, migrada ou reclassificada.

## Gates e operações fora do escopo local

**GO local:** candidata reversível e testes focais passaram em PostgreSQL 17.12; UI focal passou em Chrome real no ambiente local. A alteração desta passada corrige a diferença material entre o modo de segurança real de `search_all` e o modo que a candidata esperava originalmente.

**Ainda não autorizado/executado:** aplicar a migration no Supabase hospedado, alterar QA/dados, ajustar policies/RLS da view ou tabelas internas, publicar gases/índice de qualidade, enviar o pedido à Aurassure ou publicar/deployar código. Uma aplicação produtiva exige autorização separada, catálogo recente sem drift, coordenação de DDL e validação do rollback. Nenhum desses passos é inferido do GO LOCAL.

Fontes técnicas consultadas: [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), [PostgreSQL 17 — Row Security Policies](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) e [PostgreSQL 17 — CREATE POLICY](https://www.postgresql.org/docs/17/sql-createpolicy.html). Policies permissivas combinam-se por OR; restrictive policies intersectam as permissivas, razão pela qual a regressão adiciona uma policy permissiva de teste para provar que o filtro continua ativo.

## D — Preflight de compatibilidade para autorização SQL — 22/11/2026

### Estado e divergência corrigida

Foi feita uma nova leitura de catálogo e dos registros-alvo no projeto `semearsf` correto (`ojedgswernwbzrcfomqq`). A migration `20261121190000` continua **ausente** do histórico hospedado; a última migration relevante anterior é `20261117100000 public_read_only_launch`. A versão Cloudflare ativa consultada foi `ee81989c-a5ed-4925-8ddd-cc705951a49e` (`https://ee81989c.semearsf-resgate-20261112.pages.dev`), com alias `www.semearsf.org` ativo.

A diferença material era a expectativa da candidata sobre `public.search_all(text,integer)`: a produção usa `SECURITY INVOKER`, enquanto a candidata anterior a classificava como `SECURITY DEFINER`. A alteração local mantém `search_all` como `SECURITY INVOKER`, requer explicitamente esse modo no preflight e adiciona precondição para `is_admin()` também invoker. A fixture e o pós-teste agora reproduzem e verificam o estado real. O teste de pós-rollback foi corrigido para descrever “quatro definições de RPC” em vez de afirmar incorretamente que as quatro são `SECURITY DEFINER`.

Modos observados por leitura de catálogo (o MD5 é apenas fingerprint do corpo, não SHA de artefato):

| Função | `SECURITY DEFINER` | Dono / linguagem / `search_path` | Fingerprint do corpo |
|---|---:|---|---|
| `search_all(text,integer)` | não | postgres / PL/pgSQL / vazio | `c144572f47f1bbc48f7c6875c840ee77` |
| `get_top_shared_items(integer)` | sim | postgres / SQL / vazio | `8bb1f0ab873534fdd82b2ad96e76bb56` |
| `get_ops_kpis_7d()` | sim | postgres / SQL / vazio | `dbdca8da88d5d90d2dee11a1bee075b2` |
| `get_ops_kpis_month(integer,integer)` | sim | postgres / SQL / vazio | `99149185beda67623785e8e958da8854` |
| `is_admin()` (helper) | não | postgres / PL/pgSQL / vazio | `dc57222bb87f4a54833de01d9b0da902` |

As quatro RPCs previstas continuam com suas definições capturadas em snapshot privado para rollback. `search_all` usa invoker, filtros explícitos e RLS do chamador; `get_top_shared_items` filtra conteúdo compartilhável pela publicação; os dois KPIs só retornam agregados, sem enumerar slugs/IDs ocultos. `is_admin()` segue invoker e consulta `admin_users` com a política de auto-leitura autenticada. No PostgreSQL 17 descartável, o ensaio cobriu anon, authenticated comum, admin e service_role; o teste de policy permissiva adicional não revelou linhas arquivadas.

### Catálogo, estrutura, ACL e pré-condições

As dez tabelas afetadas existem, pertencem a `postgres` e têm RLS habilitada (`FORCE RLS` permanece desabilitado). Os papéis Supabase requeridos existem. Estrutura observada na consulta de catálogo (colunas / constraints / FKs / índices): `acervo_items` 29/7/2/9; `blog_posts` 17/4/1/7; `reports` 18/7/2/9; `conversations` 8/3/0/4; `conversation_comments` 11/2/1/4; `acervo_collections` 11/2/0/4; `acervo_collection_items` 3/3/2/2; `climate_corridors` 11/2/0/5; `climate_corridor_links` 4/2/1/1; `transparency_links` 5/2/0/1. Colunas consumidas pela migration (`id`, `slug`, `status`, `meta`, `featured`, vínculos, campos do relatório/link e atributos de publicação) estão presentes; a ausência de qualquer dependência usada no SQL abortaria a transação. Triggers semânticos encontrados nas tabelas-alvo: validação de conversas e atualização de `reports.updated_at`; eles não são alterados pela migration. A fixture PostgreSQL não simula esses triggers: rollback pode atualizar novamente `reports.updated_at`, que não é restaurado ao timestamp anterior, conforme a ressalva acima. A migration não modifica grants de tabela nem grants existentes das RPCs; adiciona as novas políticas como `RESTRICTIVE`, mantendo as permissivas e intersectando seus resultados.

Policies lidas: `acervo_items` e `blog_posts` permitem SELECT público de conteúdo publicado e têm policy `ALL` para admin autenticado; `reports` permite SELECT publicado, CRUD admin e caminho service_role; `conversations` permite SELECT publicado e CRUD admin; comentários exigem `is_hidden=false` e `moderation_status='published'` na leitura, com policies admin/service; coleções, vínculos de coleção, corredores, vínculos de corredor e transparência têm policy pública permissiva `USING (true)`, justamente as superfícies cruzadas pelas novas policies restritivas. A migration não substitui nem remove essas policies.

ACL catalogada por papel: `anon` tem apenas SELECT em `acervo_items`, `reports` e `conversation_comments`; privilégios amplos (incluindo DML) em `blog_posts`, `acervo_collections`, `acervo_collection_items` e `transparency_links`; INSERT e alguns privilégios auxiliares em `conversations`; e SELECT/privilégios auxiliares sem DML em `climate_corridors` e `climate_corridor_links`. `authenticated` também tem privilégios de escrita em algumas tabelas, enquanto suas policies de escrita exigem `is_admin()`; `service_role` mantém as permissões já existentes. Esses grants são **preexistentes**, não alterados pela candidata. Nas policies atuais, `anon` não tem policy DML; por RLS, os grants não criam por si sós permissão de linha. O harness PG17 confirma negação DML sintética sem policy, mas não substitui auditoria independente de rotas/Edge Functions. Qualquer mudança em ACL, policy, função, owner, trigger ou estrutura em relação ao catálogo recapturado deve interromper antes da migration.

A candidata verifica versões PostgreSQL, papéis, schema/snapshot inexistente, ausência das colunas/policies próprias, RLS nas dez tabelas, 24 estados esperados, seis pais e suas cardinalidades, vínculo de transparência, ausência de comentários nos dois eventos e ausência de referências PDF do relatório sintético. Qualquer falha aborta antes de snapshot persistente, alteração de dados ou DDL. A migration não embute uma assinatura criptográfica de todo o catálogo anterior; por isso, para tornar a condição de “qualquer drift = bloqueio” efetiva, a sequência de janela abaixo exige captura/comparação completa imediatamente antes, além do preflight dentro da transação e da confirmação de pausa operacional. A autorização deve ser para o SHA atual, não para uma versão anterior.

**Matriz exata, antes da migration.** Todos os 24 itens com coluna `status` estão `published`; os sete pais/links ainda não têm `editorial_status` (sua leitura efetiva pública atual decorre das policies permissivas existentes). `demo=true` é exigido somente onde anotado na migration; a linha de relatório usa o UUID histórico mantido e slug de fixture aprovado. Os vínculos continuam presentes e contados.

| Tabela | UUID | slug/identidade | Estado atual / precondição |
|---|---|---|---|
| `acervo_items` | `f8e9108a-f982-451f-bf56-f9218642de68` | `demo-acervo-artigo-1` | published; `meta.demo=true` |
| `acervo_items` | `149f7398-a16f-4690-b1fc-97b65d911fda` | `demo-acervo-artigo-2` | published; `meta.demo=true` |
| `acervo_items` | `8b54868c-aaa8-4c75-a118-d190214a836f` | `demo-acervo-artigo-3` | published; `meta.demo=true` |
| `acervo_items` | `2738455e-2f44-4e09-bfa7-330d0ce937bc` | `demo-acervo-artigo-4` | published; `meta.demo=true` |
| `acervo_items` | `441eaa35-d598-4be6-a06a-2ecf75065090` | `demo-acervo-artigo-5` | published; `meta.demo=true` |
| `acervo_items` | `900a6295-6e45-4566-9736-498103fa4f1d` | `demo-acervo-artigo-6` | published; `meta.demo=true` |
| `acervo_items` | `e8650b5b-01e7-4d08-927f-bc49fadf582c` | `demo-acervo-artigo-7` | published; `meta.demo=true` |
| `acervo_items` | `999e5a6f-7003-4f6a-9e9a-d2d1233bd81c` | `demo-acervo-artigo-8` | published; `meta.demo=true` |
| `acervo_items` | `f3e3279c-90ed-45a7-8d6e-7bb9d47d524b` | `demo-acervo-news-1` | published; `meta.demo=true` |
| `acervo_items` | `cc1edc98-3dc6-4dce-8cce-e6a415fb37c0` | `demo-acervo-news-2` | published; `meta.demo=true` |
| `acervo_items` | `f515d781-baf6-4293-8a58-9bec54dcd8aa` | `demo-acervo-news-3` | published; `meta.demo=true` |
| `acervo_items` | `cda5e179-3115-44ba-9011-a27a88cc4c3a` | `demo-acervo-news-4` | published; `meta.demo=true` |
| `acervo_items` | `6a37268f-e733-4b38-8099-a25c7ae13e63` | `demo-acervo-news-5` | published; `meta.demo=true` |
| `acervo_items` | `93048a8f-7580-4127-a6dc-4446f50bf5ca` | `demo-acervo-news-6` | published; `meta.demo=true` |
| `acervo_items` | `23fc7c5b-c235-4ae4-b5ca-3f81df48b980` | `demo-acervo-news-7` | published; `meta.demo=true` |
| `acervo_items` | `a4e89fe6-e69b-4ec1-9452-19b8d0ebc50e` | `demo-acervo-video-1` | published; `meta.demo=true` |
| `acervo_items` | `8bcf84d9-1060-454e-a769-8ce805bc7278` | `demo-acervo-video-2` | published; `meta.demo=true` |
| `acervo_items` | `89b927d9-e4c6-48c3-bc5f-0111559a0463` | `demo-acervo-video-3` | published; `meta.demo=true` |
| `blog_posts` | `c8a5ee69-8fde-4e3e-9050-d530d34347be` | `demo-blog-analise-dados-setembro` | published; identity from approved matrix |
| `blog_posts` | `377c76dc-43c7-4016-b268-f1c4c8d64cba` | `demo-blog-entrevista-lideranca-comunitaria` | published; identity from approved matrix |
| `blog_posts` | `e67f85b4-2469-4cd8-916d-afb1dd374824` | `demo-blog-tutorial-instalacao` | published; identity from approved matrix |
| `conversations` | `efd3772d-283c-40c0-988e-11eb613bff5d` | `roda-de-conversa-caju-2024` | published; `meta.demo=true`; 0 comments |
| `conversations` | `a8ad63a3-d6b6-440d-894a-7d94cb44b4bd` | `roda-de-conversa-volta-redonda-2024` | published; `meta.demo=true`; 0 comments |
| `reports` | `61b2bcba-3491-415c-8b3f-e5cfe374f6cc` | `admin-fixture-relatorio-teste` | published; PDF URL/asset nulos |
| `acervo_collections` | `7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff` | `demo-dossie-justica-climatica` | editorial_status ausente; featured; 4 itens |
| `acervo_collections` | `d70d2df5-b966-45ad-b97f-5df3b54623ab` | `demo-dossie-memoria-industrial-vr` | editorial_status ausente; featured; 3 itens |
| `acervo_collections` | `bd8b21d1-d002-42e6-8e11-38d89dc8c8cc` | `demo-dossie-tecnologias-monitoramento` | editorial_status ausente; featured; 1 item |
| `climate_corridors` | `9cfdf313-086d-4a7c-ba64-eca79e52c1a7` | `caminho-do-caju` | editorial_status ausente; featured; `meta.demo=true`; 3 vínculos |
| `climate_corridors` | `55784a38-9cc9-46d9-9111-20058006ce30` | `corredor-av-brasil` | editorial_status ausente; featured; `meta.demo=true`; 1 vínculo |
| `climate_corridors` | `269e843a-d0fb-421b-9373-6793b781b3a3` | `eixo-vila-santa-cecilia` | editorial_status ausente; featured; `meta.demo=true`; 3 vínculos |
| `transparency_links` | `ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41` | `Ato de Formalização da Emenda` | editorial_status ausente; URL placeholder conferida; candidato exato |

Resultado da conferência das linhas: **31/31 identidades e estados iguais à matriz**, nenhum UUID faltante ou duplicado e nenhuma divergência de dependência. Os 18 itens de acervo, 3 posts, 2 conversas, 1 relatório, 3 coleções, 3 corredores e 1 link formam o total auditado; a contagem histórica 31 não foi usada como critério de seleção.

### Efeito no Pages, rotas vazias, cache e APIs

O deployment Pages e o domínio foram consultados somente por leitura; nenhum artefato ou Worker foi alterado. Esta migration não modifica Worker, rewrites, headers, sitemap, PWA ou endpoints INEA. O `dist` local existente não contém os slugs/UUIDs dessa matriz nos arquivos HTML/JS/JSON pesquisados. A lista de relatórios, acervo, coleções, conversas e transparência já possui estados vazios no app. O Service Worker usa rede para `/api/` e não tem estratégia de cache de respostas PostgREST; mantém caches estáticos de páginas e caches runtime de PDFs/imagens públicos. Portanto, após a aplicação, novas consultas online passam pelo RLS atualizado sem redeploy. Conteúdo de mídia pública já baixado em dispositivo pode continuar em cache local até expiração; a migration não apaga arquivos nem limpa caches de clientes. Os handlers de APIs INEA não consultam as tabelas editoriais afetadas.

### Integridade e procedimento mínimo da janela

O backup real criptografado e restauração em PostgreSQL isolado tiveram GO documentado em 18/11/2026: arquivo de 5.839.141 bytes, SHA-256 `1152afd44a14f438e08da41af9ba7d30c0ad3e2490bbaa79326f443817645b2e`; restauração relatada com 87 tabelas, 278 índices, 282 constraints, 105 policies e 31 UUIDs. A cópia **é histórica, não é backup fresco para uma execução atual** e não inclui bytes dos objetos Storage nem associações globais de roles. Antes de qualquer janela produtiva, é obrigatório gerar uma cópia criptografada nova, verificar o hash, restaurá-la integralmente no contêiner isolado e validar manifesto/extensões/objetos. Não se repetiu backup nesta passada.

Sequência futura, sujeita à autorização específica para esta versão da migration:

1. Confirmar projeto/ref e que `20261121190000` está ausente; acordar pausa de DDL com todos os operadores conhecidos.
2. Capturar novo catálogo completo (tabelas/colunas, constraints/FKs, owners/RLS, expressões e roles de policies, grants/ACL, funções/definições/configuração, triggers, dependências e histórico) e comparar com o baseline auditado. **Qualquer diferença, ou impossibilidade de confirmar a pausa, resulta em STOP antes do SQL.**
3. Gerar e provar restauração do backup criptografado fresco imediatamente antes da janela; confirmar os dois SHA-256 deste pacote.
4. Depois de autorização explícita ao hash atual, executar o arquivo inteiro uma vez, pelo mesmo cliente/conexão, em transação; advisory lock indisponível, preflight divergente, erro, ou pós-condição diferente deve abortar/rollback.
5. Fazer leitura independente pós-commit: histórico da versão, 24 status, 7 estados arquivados, 10 restrictive policies, definições e modos das funções, ACL inalterada e consultas dos perfis anon, authenticated comum, admin e service_role; testar `search_all`, compartilhamento, agregados e estados vazios.
6. Se as pós-condições falharem, preservar evidências e parar. Rollback somente dentro de transação e se seus snapshots/preflight passarem; comparar os catálogos, funções, policies, grants, relações, status e contagens depois. Não usar rollback automático diante de drift desconhecido.

### Aurassure: lacunas correlacionadas, sem atribuição de causa

Consultas somente de leitura observaram 192/192 execuções bem-sucedidas em 48 h em cada um dos três cronjobs de captura, normalização e health. `success` do cron/job significa que a tarefa e a resposta foram processadas; não significa que a resposta contém leituras de cada estação.

| Lacuna BRT | Evidência observada | Conclusão permitida |
|---|---|---|
| IFRJ (`46561`), 19/11 10:30 → 20/11 16:15 (29h45) | 127 snapshots de API no intervalo ampliado com status `success`; 0 observações IFRJ e 0 linhas de staging dentro da lacuna. | Nenhuma leitura IFRJ estava nos payloads salvos; os dados não chegaram à normalização para essa estação nesse intervalo. Causa upstream/equipamento/conectividade não determinada. |
| CRIAAD (`46562`), 20/11 19:30 → 21/11 17:15 (21h45) | 95 snapshots `success`; 0 observações CRIAAD e 0 staging durante a lacuna. | Mesmo limite: ausência na captura persistida, sem causa física demonstrada. |
| UFF e IFRJ, 21/11 16:00 → 18:45 (2h45) | 19 snapshots `success` para cada estação acompanhada; 0 observações e 0 staging para ambas. | Ausência simultânea dos dados das duas estações nos payloads salvos; nenhum backlog de normalização foi evidenciado. |

As observações vizinhas tinham diferença aproximada de 294–297 s entre `source_fetched_at` e `last_imported_at`, incompatível com atribuir as lacunas acima a atraso de ingestão desses registros. Histórico de saúde/incidentes mostrou `stale`/`coverage_degraded` alinhado com as lacunas, mas isso é sinal operacional e não diagnóstico de hardware. Permanecem **37 anotações de QA abertas**, incluindo **3 `block_release`** da CRIAAD por decaimento coincidente de gases após lacuna, e **zero medições Aurassure homologadas/publicadas**. Preservam-se os três bloqueios científicos. Não se afirma falha do sensor, rede, energia, fornecedor ou equipamento sem evidência.

### Divergências e decisão

| Item | Estado antes | Tratamento | Resultado |
|---|---|---|---|
| Modo de `search_all` | Produção invoker; candidata esperava definer | Migration, fixture, pós-teste e drift guard alinhados a invoker | resolvido localmente; SHA novo registrado |
| Modo de `is_admin()` | Produção invoker; não era pré-condição explícita | Preflight fail-closed e teste de drift adicionados | resolvido localmente |
| Mensagem do teste de rollback | Afirmava quatro RPCs `SECURITY DEFINER` | Rótulo corrigido para quatro definições de RPC | resolvido localmente; sem efeito SQL |
| Versão Sprint04 no histórico hospedado | Ausente | Nenhuma escrita executada | esperado; aguardará autorização específica |
| Backup pré-janela | Backup real restaurado em 18/11 | Evidência válida de capacidade, porém não é fresco | obrigatório gerar/verificar um novo antes de apply |

**Decisão:** **PRONTO PARA AUTORIZAÇÃO SQL**, não “GO para aplicar”. O catálogo lido nesta auditoria correspondia aos alvos; a execução futura permanece condicionada a nova pausa de DDL, captura completa imediatamente antes, backup criptografado fresco com restauração comprovada e autorização expressa para a migration de SHA-256 `B6050A99497A7C5F5F8E7D6D37138C1EB3553F463F64AFECC28CC20553623132`. Nenhum SQL produtivo foi executado.
