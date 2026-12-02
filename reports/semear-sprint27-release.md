# Sprint 27 · candidato consolidado do SEMEAR SF

**GO local para decisão de publicação.** Fonte `f1d93a6730f9af52e8cc85c1bca3ffeb8606a715`, descendente de `885c0dc`. Artefato `official-candidate-sprint27-f1d93a6`, 238 arquivos e 31.166.152 bytes. SHA-256 do manifesto de arquivos `b917fb325b82aa36fdda921ac1c5e17587fad27df64f65f9b4b5e849d8a5e551`. SHA-256 do JSON `fe8ed7ff679b52c39ba434aae8d26af7c166f20ed60b0f0b3a05374fe0b31c08`.

## Validação

- O comando padrão agora chama `tsc -b` para aplicação e Vite, ambos strict/noEmit. Duas injeções isoladas de tipo incorreto produziram TS2322, em `src/__typecheck_probe.ts` e `vite.config.ts`. A remoção das injeções restaurou exit 0. A verificação forçada passou sem emitir JS ou declarações. A opção skipLibCheck incide sobre declarações de bibliotecas. O gerador Vite ganhou tipos explícitos.
- O build isolado usa configuração pública do projeto correto e executa Vite, Workbox e pré-render das cinco rotas críticas. O pré-render recebe explicitamente o tsconfig JSX da aplicação. A asserção SEO confere a identidade do documento. Os 30 documentos de metadados, cinco pré-renderizados, as importações das funções e os contratos Vercel/Pages passaram. ESLint passou para o checkout arquivado, excluindo os auxiliares e caches gerados pelo ensaio.
- Os 19 testes unitários focais passaram. O smoke Playwright no Chromium com Wrangler local e fixtures passou 8/8. Verificou busca com falhas parciais e exclusão editorial, catálogo sem capa, jornada pública, guia e foco em 360/1440 px, hidratação e recarga offline em 360/390 px e troca efetiva do Service Worker. A primeira rodada reproduziu falha de importação de módulo na troca offline. A correção adicionou os módulos do mapa, dados e transparência ao precache. O teste restaurou o Worker servido após simular a troca.
- Os checksums dos 12 arquivos normalizados sob revisão e as assinaturas de linhas horárias não aparecem no artefato. As 24 exportações agregadas preexistentes em `data/air` mantêm os bytes da Sprint 14. O novo guia exibe apenas cobertura agregada com rótulos de proveniência. Foram verificados também arquivos operacionais Pages, referências de assets e ausência de caminhos e valores privados conhecidos.
- Frente à Sprint 14, 88 arquivos adicionados, 89 removidos, 37 modificados, 113 idênticos. Os manifestos 07 e 14 permaneceram com os hashes anteriores. As modificações independentes do checkout ficaram fora do archive.

## Publicação futura

Mediante autorização, reconfirmar projeto, branch main, configuração Production e deployment saudável para rollback. Referência histórica `ee81989c-a5ed-4925-8ddd-cc705951a49e`. Conferir todos os hashes e enviar uma única vez o diretório congelado ao Cloudflare Pages. Fazer smoke no domínio e na URL imutável com busca, proteção editorial, proveniência, APIs, rotas, SEO, cabeçalhos e atualização PWA. Em regressão crítica, aplicar o rollback Pages para a revisão saudável reconfirmada e verificar a recuperação.

A disponibilidade em produção das APIs, a aprovação editorial e a homologação de novas séries INEA permanecem decisões ou evidências independentes. Nenhuma operação produtiva foi executada.
