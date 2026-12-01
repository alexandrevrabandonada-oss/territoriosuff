# Sprint 45 — migração PWA entre candidatos reais

Produção permanece no deployment `e02e5f84-fd99-47a0-ae8b-a52368a36914`; nenhuma publicação ou reversão foi executada. O ensaio foi feito em Docker Playwright `v1.58.2-noble`, sem rede externa, usando os diretórios congelados Sprint 27 e SEMEAR 2.1 montados somente para leitura.

Os dois Workers têm entradas de `/mapa` e `/mapa/` com revisão explícita: `sprint27-f1d93a6` e `build-mwxxjg37`, respectivamente. Portanto, a hipótese de `revision:null` para essas entradas não corresponde aos artefatos examinados. O código atual também registra o precache antes da rota de navegação e preserva o tratamento NetworkOnly para APIs.

O teste abriu `/mapa` na versão anterior, com Service Worker controlando a página, e abriu uma segunda aba na mesma origem. Sem apagar caches, alternou o servidor para o candidato 2.1, confirmou a troca do controlador, desligou a rede e recarregou as duas abas antes de visitar o Atlas online na nova versão. A primeira recarga offline foi HTTP 200 via Service Worker; ambas exibiram o Atlas e a primeira filtrou Açude. O retorno online passou, sem erros React observados.

| Documento | SHA-256 |
| --- | --- |
| Sprint 27 `/mapa/index.html` | `6cb0cafdd0dc694aff12b1d66a6c7bd8b67eb4d0edd4d1aaa86dca1b2c6c7ca0` |
| SEMEAR 2.1 `/mapa/index.html` | `6af799ce6d90f1ec7df683f01b67e0760f304088d8d69d5fa22aefecad9b0cb3` |
| Servido na primeira recarga offline | `6af799ce6d90f1ec7df683f01b67e0760f304088d8d69d5fa22aefecad9b0cb3` |

Resultado: **1/1 PASS no ensaio isolado, falha produtiva ainda não reproduzida**. O servidor local simula o atendimento dos arquivos e rotas; não reproduz todos os caches e cabeçalhos da Cloudflare nem o perfil específico do usuário em produção. O teste produtivo anterior viu a troca de controlador, mas não o Atlas no prazo; não há evidência suficiente para atribuir sua causa. A ressalva permanece aberta e nenhuma mudança de estratégia de cache foi aplicada.

## Conferência HTTP posterior, somente leitura

As duas variantes `/mapa` e `/mapa/` responderam HTTP 200 tanto no deployment anterior quanto no novo e no domínio oficial. Os seis corpos corresponderam byte a byte aos respectivos `mapa/index.html` congelados, com os hashes acima; o antigo referencia `/assets/index-DW_x-mjw.js` e o novo `/assets/index-DkMa-1Rt.js`. As respostas informaram `text/html; charset=utf-8` e `Cache-Control: public, max-age=0, must-revalidate`.

Esta conferência mostra o estado atual das respostas de rede. Não recupera o HTML efetivamente servido à sessão offline durante a atualização produtiva anterior e não explica seu timeout; a ressalva sobre essa sessão permanece aberta.
