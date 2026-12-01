# Atlas FCU e carregamento geográfico — 28/11/2026

As 59 FCUs setorizadas correspondem a 101 setores únicos, com 34.617 residentes, total conciliado com a SIDRA 9887. Os 88 polígonos não setorizados não receberam população ou domicílios inventados. Os dados SGB e FCU são carregados sob demanda e mantidos no cache após acesso online.

Testes anteriores: Chromium 10/10, integridade Node 2/2, TypeScript e ESLint focal aprovados. O chunk Atlas caiu de 1.784.145 para 1.570.005 bytes brutos (12%). Os tempos runtime da comparação anterior foram descartados por usar documentos HTML diferentes; ainda falta benchmark runtime equivalente.

O teste Python de interseções permanece pendente: `ModuleNotFoundError: No module named 'shapely'`. O runner cancela downloads nativos; os testes verificaram os Blobs CSV gerados, não a gravação no disco. O conciliador externo passou em 10 testes e `--help` com `PYTHONUTF8=1`.
