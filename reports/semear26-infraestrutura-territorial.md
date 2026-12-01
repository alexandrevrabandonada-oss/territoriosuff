# SEMEAR 2.6 — Infraestrutura pública e condições de vida

## Fontes e processamento

Os originais baixados em 29/11/2026 permanecem em `work/semear26-infra-raw`, fora do código e do diretório servido. O manifesto do derivado informa os URLs, tamanhos e SHA-256. O arquivo do CNEFE contém endereços residenciais e deve permanecer local. O pipeline usa apenas as espécies 4 e 5 para a conciliação histórica e não exporta linhas, coordenadas, identificadores de endereço, nomes ou endereços do CNEFE.

- **CNEFE 2022** trouxe 243 linhas de ensino e 267 de saúde. Esses totais contam registros de espécie e podem incluir estabelecimentos privados ou múltiplos registros. Uma entrada CNES apresentou correspondência histórica exata por nome normalizado, logradouro, número e CEP. As outras 102 não atingiram esse critério. O CNEFE não confirma funcionamento atual.
- **CNES, competência 202609** trouxe 1.223 registros municipais. O recorte usa situação ATIVO e grupo de natureza jurídica PUBLICO. São 103 IDs CNES únicos, dos quais 99 têm ponto cadastral dentro de um único setor e 97 têm também código de bairro. Quatro coordenadas ficaram fora do recorte e aparecem sem ponto espacial. A localização não comprova atendimento, capacidade, acessibilidade nem posição auditada presencialmente.
- **INEP**. O ZIP oficial 2025 retornou conexão reiniciada no Windows e HTTP 502 na consulta web. O link oficial 2024 também retornou HTTP 502 nessa consulta. Escolas identificadas no CNEFE permanecem candidatas históricas. Sem catálogo ativo conciliado, nenhum registro educacional entrou na camada.
- **CadSUAS**. A consulta pública está acessível, mas não foi obtido extrato municipal auditável com identificadores e coordenadas verificáveis nesta rodada. A página de bases da Vigilância redirecionou para avisos do MDS. Não foram projetadas localizações de CRAS ou CREAS.

## Indicadores e comparabilidade

No recorte setorial, de 261.563 moradores do Censo 2022, 189.823 vivem em setores com indicador de rede geral de água publicável, 139.248 com esgoto destinado à rede geral/pluvial, 259.876 com pavimentação na face e 222.865 com alfabetização de 15 anos ou mais. São contagens de residentes em áreas com valor disponível, sem estimativa de atendimento. Os indicadores têm universos distintos por domicílio ou morador. Para pavimentação, o percentual publicado é mantido quando o extrato setorial não informa o denominador.

A malha original recuperada tem 58 feições com 58 códigos de bairro. O registro anterior de 59 feições não tem artefato reconciliável nesta worktree. Os 31 setores sem código de bairro seguem presentes. Dos 30 setores sem linha do agregado etário, 11 também não têm bairro e todos têm população básica zero. Outros 14 setores têm linha etária com universo indisponível. No total, os 44 setores com universo etário indisponível somam 175 moradores e 17 deles não têm código de bairro.

O Atlas compara demografia, saneamento, alfabetização, pavimentação e unidades públicas de saúde separadamente. A cobertura temporal ambiental continua nas séries de cada estação. Distância industrial, exposição e causalidade não são derivadas dessa matriz.

## Reprodução

Execute com as dependências geoespaciais do ciclo anterior:

```text
python scripts/build-territorial-infrastructure.py --acquire ../semear26-infra-raw ../sprint33-raw public/data/geografia
python tests/test_territorial_infrastructure.py
node --test tests/territorial-infrastructure.test.mjs tests/official-territorial-data.test.mjs
```

O modo `--acquire` baixa apenas os insumos faltantes. Escolha outro diretório para capturar uma edição nova. A competência CNES e a revisão dos dicionários exigem confirmação explícita antes de atualizar a camada.
