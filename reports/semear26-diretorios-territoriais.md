# SEMEAR 2.6 — Diretórios municipais e comparações territoriais

## Fontes e alcance

- [Diretório SME](https://www2.voltaredonda.rj.gov.br/sme/mod/unidades/) — 105 URLs de detalhes distintas percorridas em 29/11/2026. São entradas de um diretório sem competência declarada, incluindo conveniadas e FEVRE. O HTML bruto do host retornou 403 ou timeout no acesso nativo. A captura por consulta web forneceu o extrato factual de 105 registros, preservado localmente com URL e SHA-256 do conjunto. Esse hash pertence ao extrato, não aos documentos HTML originais. Foram aproveitados 99 endereços institucionais. Quatro detalhes ficaram sem endereço extraído e dois endereços de conveniadas identificadas como lar foram omitidos por precaução. A planilha pública mantém IDs federais nulos.
- [Diretório SMAS](https://smas.voltaredonda.rj.gov.br/a-secretaria/telefones-das-unidades) — HTML original preservado, com SHA-256 no manifesto. São 35 entradas CRAS, um CREAS e um Centro POP. A lista elimina telefones, e-mails e unidades de acolhimento residencial. Duas entradas têm associação por bairro declarado e nenhuma ganhou coordenada.
- [Catálogo INEP](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/inep-data/catalogo-de-escolas/) e [Base dos Dados](https://basedosdados.org/dataset/dae21af4-4b6a-42f4-b94a-4c2061ea9de5) — a fonte derivada declara origem INEP e intervalo 2007–2025, mas não foi obtido extrato municipal verificável desta rodada que permitisse confirmar IDs, edição e funcionamento.
- [CadSUAS](https://paineis.mds.gov.br/public/extensions/CadSuas/CadSuas.html) e [Observatório 2024](https://paineis.mds.gov.br/public/extensions/observatorio-do-censo-suas-2024/index.html) — o acesso nativo recebeu o HTML inicial, mas não houve exportação municipal verificável. A consulta web ao Observatório devolveu 403. Os nomes da SMAS permanecem listagens municipais.
- [CNEFE 2022](https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html) — cinco estabelecimentos de ensino tiveram nome e endereço compatíveis com um único ponto histórico de nível 1, inserido em setor oficial e sem conflito com bairro declarado reconhecido. O ponto representa endereço histórico, sem comprovar funcionamento atual. Sem correspondência, o registro permanece textual. Nenhum dado residencial do CNEFE é exportado.

## Leitura territorial

O Atlas permite filtrar saúde, educação e assistência, consultar o município ou o território selecionado, exportar o diretório e ordenar cada indicador estrutural em ambas as direções. Valores não publicados ficam no fim da ordenação. A comparação mantém os universos nas fichas.

Um contraste observado no Censo 2022 é o destino de esgoto à rede geral ou pluvial. No Pinto da Serra, são 104 de 232 domicílios do universo publicado (44,8%). Em São João Batista, são 302 de 302 (100%). A categoria do destino declarado não informa tratamento do esgoto, qualidade de serviço ou causalidade ambiental. [Agregados do IBGE](https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/)

## Reprodução

Com os insumos locais em `../semear26-infra-raw`, execute `python scripts/reconcile-municipal-directories.py ../semear26-infra-raw ../sprint33-raw public/data/geografia` no ambiente com lxml, pyshp e Shapely. A saída publica uma linha por entrada do diretório e separa proveniência cadastral, bairro declarado e coordenada histórica. O manifesto verifica o derivado com SHA-256.
