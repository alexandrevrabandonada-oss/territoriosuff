# SEMEAR 2.1 — homologação focal do Atlas

Base `f4ef547995d239333fae88fa3d1f729cd87f1225`. Execução em cópia desse commit, sem credenciais, na imagem oficial `mcr.microsoft.com/playwright:v1.58.2-noble` digest `sha256:6446946a1d9fd62d9ae501312a2d76a43ee688542b21622056a372959b65d63d`. O contêiner dos testes utilizou `--network none`; o servidor respondeu HTTP 200 em loopback. A instalação de dependências ocorreu previamente em contêiner separado.

Na primeira rodada funcional, cinco testes passaram e o axe apontou que a tabela rolável não recebia foco. A correção adiciona região nomeada, foco por teclado e indicação visual. O teste afetado passou na repetição focal (1/1). Os demais cinco haviam passado na rodada anterior; não se afirma uma rodada única 6/6 após a correção.

O teste PWA inicialmente falhou porque o servidor do teste retornava 404 para rotas presentes no precache. Corrigido o servidor de teste, o teste passou (1/1): dois builds reais distintos, troca de controlador, recarga offline do Atlas e retorno online. Hashes de `sw.js`: A `c08944c6a26d097f78f587ebb0e9009f69c3c971cff9599238e3d51cb034f420`; B `839d200528c7734dc4e5856bc648fab8b8879ce1ed6246dd075ecad3a381657a`. Builds de teste não possuem configuração produtiva e não são artefatos de publicação.

O conjunto de dados mantém zero distinto de valor indisponível; a origem específica de um `null` não está preservada. A correção HSTS do piloto consta do ancestral `e38b713`. Preparar um artefato oficial requer configuração pública correta, inventário e manifesto, validação final e autorização expressa antes de qualquer publicação no Cloudflare Pages `semearsf-resgate-20261112`. Nenhuma publicação foi realizada.
