# SEMEAR 2.6 — Base territorial do Censo 2022

A malha IBGE de setores com atributos do RJ e o agregado básico revisado convergem nos **739 geocódigos de 15 dígitos** do município 3306305. A soma de **261.563 moradores** coincide com o total do [IBGE para Volta Redonda](https://www.ibge.gov.br/cidades-e-estados/rj/volta-redonda.html). A soma de domicílios de todos os tipos no agregado básico é 115.652. Esse universo inclui mais que domicílios particulares permanentes ocupados.

O arquivo recuperado `RJ_bairros_CD2022.shp` contém **58 feições e 58 códigos** para 3306305. A referência anterior a 59 feições não se confirmou nesse arquivo. Há 31 setores sem código de bairro, com 1.426 moradores. Seus códigos setoriais e dados próprios foram mantidos. Nenhuma contagem foi redistribuída.

Os grupos 0–4 e 60+ usam o denominador próprio V01006. O agregado demográfico por setor oferece 709 linhas para o município. Trinta setores ficaram sem linha correspondente e outros 14 têm V01006 indisponível. A ausência fica distinta de zero. No conjunto por bairro, mantêm-se os totais divulgados pela fonte no seu próprio universo. Não há média de renda per capita derivada do rendimento do responsável.

## Reprodução

1. Use os arquivos de `work/sprint33-raw` ou baixe os ZIPs pelos endereços no [manifesto](../public/data/geografia/volta-redonda-setores-2022.manifest.json), mantendo os nomes locais registrados nas chaves. O agregado setorial demográfico foi adquirido em 29/11/2026. Os demais insumos foram recuperados do trabalho local anterior. Guarde os dicionários, ZIPs e o arquivo de projeção.
2. Extraia as malhas e os agregados básicos e por bairro mantendo os nomes originais. O script lê o agregado etário setorial diretamente do ZIP.
3. Com Python 3.12+, pyshp 3.1.9 e Shapely 2.2.0, execute `python scripts/build-official-sectors.py <diretório-de-insumos> public/data/geografia`. Os arquivos extraídos são comparados com os membros dos ZIPs por SHA-256. O pipeline valida geometrias e cobertura antes e depois da simplificação de arestas compartilhadas, com tolerância de 0,000025° e contorno externo preservado.
4. Execute `node --test tests/official-territorial-data.test.mjs`. O GeoJSON é carregado sob demanda. São 1.674.743 bytes brutos e 348.890 bytes com gzip local. Este tamanho gzip não é uma medição de transferência em produção.

## Legado e equipamentos

Os originais estão em [territorial-legacy](territorial-legacy). A história do Git local introduz esses arquivos em `b996926`. O manifesto histórico cita uma versão e fontes genéricas, porém não documenta uma correspondência oficial por registro. Os 30 identificadores têm 11 dígitos e não foram usados no join. Os rankings e os downloads legados ficaram fora da consulta pública da 2.6 local.

A [auditoria por equipamento](territorial-legacy/facilities-audit.json) abrange 25 linhas, com verificação de plausibilidade regional e indicação da fonte a consultar por tipo. Todos os pontos continuam aproximados e sem identificador confirmado. Para adicionar um equipamento à camada, concilie município, tipo, código de cadastro, nome e endereço na edição consultada, registre a URL e o hash da fonte e mantenha a qualidade da coordenada separada da confirmação cadastral. Os catálogos candidatos são INEP, CNES e CadSUAS. Nenhum ponto legado é publicado sobre a malha oficial.

O Atlas apresenta referências institucionais Aurassure associadas ao bairro do endereço e oferece a consulta operacional e os metadados INEA. Instituição, posição do instrumento, cobertura e exposição são informações distintas. Equipamentos sem cadastro conciliado e posição verificada ficam de fora de cruzamentos espaciais.
