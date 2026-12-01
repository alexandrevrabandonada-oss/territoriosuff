# SEMEAR 2.9 — checkpoint local de inteligência investigativa

**Data:** 30/11/2026
**Worktree/branch:** `work/semear29-dev` / `codex/semear-2.9`
**Commit-base:** `c5d56a33bbe07258246fe13954163e07b6266474`
**Estado:** implementação local; sem candidato de release.

## Entrega

- Rota lazy `/investigacao`, ligada ao catálogo de fontes científicas.
- Caderno de perguntas e rascunhos no `localStorage` deste navegador, sem consultas de dados, API, Supabase ou publicação.
- Fichas de evidência com referência, SHA-256 declarado, variável, unidade, método, base temporal, intervalo, período, contagem e denominador ou justificativa explícita de ausência.
- Verificação SHA-256 em memória dos bytes de um arquivo selecionado. O arquivo não é armazenado nem enviado. A correspondência de bytes **não autentica a URL, a origem ou o conteúdo científico**. A indicação local de conferência é zerada ao reabrir rascunhos, pois o armazenamento do navegador é editável.
- Triagem documental exige pergunta, evidência favorável, contraevidência, cobertura/ausência do denominador documentada e avaliação de compatibilidade. Não gera conclusão, causalidade, nota ou autorização de publicação.
- Comparação conservadora sinaliza divergência de variável, unidade, método, intervalo, denominador, base temporal ou período. Não converte unidades nem declara equivalência científica; a interseção de datas é apenas um filtro preliminar.
- Exportação JSON identificada como rascunho não publicado, exibida em campo copiável. O botão de cópia usa a área de transferência e possui fallback de seleção manual. O teste com Chrome cancelou downloads locais por Blob; a interface não afirma que baixou um arquivo.

## Validação

- Motor: **9/9 testes unitários aprovados**, incluindo hash coincidente/divergente, zeros versus ausência, denominadores, compatibilidade e incompatibilidade, sanitização do armazenamento e exportação não autorizada.
- Navegador: **2/2 testes Playwright aprovados** em Chrome local, com fixtures sintéticas; nenhum registro ambiental real foi usado. O fluxo preenchido roda a 390 px e o estado vazio a 320 px. Ambos os estados passaram axe-core WCAG 2.1 A/AA, sem violações detectadas. O teste também cobre teclado, ausência de transbordamento, armazenamento local, ausência de requisições ao Supabase, comparação e cópia do JSON.
- TypeScript `tsc -b`: aprovado.
- ESLint focal: aprovado.
- Build Vite: aprovado; service worker compilado e 95 entradas precache.
- Prerender: 5 rotas críticas renderizadas; 10 revisões Workbox sincronizadas.
- Guards: meteorológico aprovado; CSP HTML aprovou 36 documentos sem scripts/handlers inline; SEO estático aprovou 30 rotas e 5 rotas críticas.
- Contratos locais do Worker: import assertion, 15 rotas INEA/7 share routes e router runtime smoke aprovados.
- `git diff --check`: aprovado.

## Limites e observações

- Esta entrega é um caderno manual de investigação, não um pipeline de aquisição ou análise automática. Não consulta fontes, não identifica eventos reais e não contém fatos ou medições incorporados.
- Os metadados são informados pelo pesquisador. Compatibilidade indicada pelo caderno não valida calibração, qualidade científica, autenticidade da fonte ou autorização de redistribuição.
- O build local emitiu avisos já presentes sobre a base Browserslist desatualizada e o chunk do Atlas demográfico acima de 500 kB; não houve otimização ou alteração do Atlas nesta etapa.
- A instalação `node_modules` desta worktree é uma junção local para dependências já disponíveis no workspace; não altera manifests de dependências. A configuração temporária do Playwright/Chrome foi removida após os testes.
- A produção 2.8 e o candidato congelado permaneceram intocados. Não houve push, deploy, alteração de DNS, Supabase, Storage ou agendamento.
