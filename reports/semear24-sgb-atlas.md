# SEMEAR 2.4 — suscetibilidade do terreno em Volta Redonda

Fonte: Lana e Silva, CPRM/SGB, carta municipal de fevereiro de 2017. [Registro e arquivos](https://rigeo.sgb.gov.br/handle/doc/17590) · [Metodologia SGB](https://www.sgb.gov.br/saiba-mais-cartas-de-suscetibilidade). O repositório indica acesso aberto. O Atlas atribui o produto ao SGB/CPRM e inclui apenas agregados derivados, sem republicar o SIG original.

## Custódia e fontes

ZIP SIG e PDF oficiais preservados em `work/semear24-sgb-source`. SHA-256 do SIG: `03fd3e002722414ca0d6bcf78ecf6dd70c9fa9b4cde2827329488dc0bb2c6acb`. PDF: `dee1d9a3ad546a2999bbe4a018beb279133aac4508bc6e23c0fe544e23c7a69f`. O agregado registra hashes da malha de bairros e dos componentes da malha setorial. A consulta exata no serviço de [setorização de risco](https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/risco/FeatureServer/0) retornou zero registros para RJ/Volta Redonda. Isso não demonstra inexistência de risco ou de estudos fora desse serviço. A camada incluída é de suscetibilidade histórica.

Metadados do item, arquivos e serviços e respostas de contagem foram preservados junto aos originais. Em uma caixa exploratória de longitude −44,22 a −43,98 e latitude −22,61 a −22,39, risco retornou zero e o serviço Inundação Área retornou 887 registros. A caixa não segue os limites do município e não determina a edição da carta. Essa contagem não entra nos agregados do Atlas.

## Processamento

`python scripts/sgb-atlas-intersections.py <sig.zip> <bairros.json> <setores.shp> <atlas.json> <saida.json>`. Dependências usadas: Python 3.12, pyshp 3.1.9, Shapely 2.2.0 e pyproj 3.7.2. O script exige CRS SGB EPSG:31983; a malha setorial SIRGAS geográfica EPSG:4674 e os bairros são projetados em SIRGAS 2000 / UTM 23S. A chave IBGE deve corresponder exatamente ao inventário do Atlas, sem duplicatas.

Inundação: 296 polígonos. Movimentos de massa: 913 registros, 11 reparos topológicos com variação de área inferior à resolução registrada de 0,0001 m². A feição 912 na ordem original (índice zero), polígono de 2.119,26 m², foi segregada por ausência simultânea de município, UF, processo, atributo de geometria e fonte. Conservada no original, sem atribuição de classe no agregado. Nenhum reparo foi aplicado às malhas IBGE.

As áreas usam a união dos polígonos por classe, contato sem área conta zero, e a área classificada usa a união entre classes. O denominador é a área total do recorte IBGE. A área sem classe é o complemento. Sobreposições entre classes são reportadas separadamente. Nesse cruzamento a soma da sobreposição arredondada foi 0 m² nas duas escalas. Os recortes, edições e áreas totais de bairros e setores são distintos. Percentuais agregados de uma escala não substituem a outra.

| Escala | Processo | Recortes sem classe | Área classificada sobre o conjunto da escala |
| --- | --- | ---: | ---: |
| 58 bairros | Inundação | 18 | 27,42% |
| 58 bairros | Movimentos de massa | 0 | 100,00% (arredondado) |
| 739 setores | Inundação | 358 | 12,67% |
| 739 setores | Movimentos de massa | 0 | 99,95% |

## Atlas

O mapa de bairros oferece duas camadas por proporção territorial na classe alta. Cinza representa ausência de classificação para o processo. O painel A/B funciona também por setor, mantém a relação com os indicadores censitários selecionados e mostra áreas em cada classe. O CSV SGB exporta a geometria agregada em m², por código IBGE e processo, com fonte, CRS e denominador. Nenhuma população foi repartida ou estimada por área. A carta não prova exposição, causalidade, risco atual ou situação de um imóvel.

O kit anterior de recuperação permanece separado. A preparação de custódia em unidade criptografada está documentada no kit; a cópia física depende de destino autorizado.
