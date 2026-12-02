# SEMEAR 2.2 — observações meteorológicas instrumentais e chuva

**Execução:** 26/11/2026. **Escopo:** consulta e preservação de fontes públicas; nenhum dado, segredo ou configuração de produção foi alterado. A produção Cloudflare Pages `e02e5f84` permanece intacta. As frentes já encerradas de cobertura temporal e integridade NASA POWER não foram reabertas.

## Resultado da janela Aurassure

Janela civil de 19 a 25/11/2026 em Brasília convertida para UTC: **[2026-11-19 03:00Z, 2026-11-26 03:00Z)**.

Não foi obtida uma série meteorológica instrumental completa ou compatível com essa janela:

- As consultas ao endpoint oficial de observações do INMET para A626, A609 e A611 retornaram **HTTP 204**, sem corpo e sem observações. O hash do corpo vazio em cada resposta é `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`. Isso comprova que essas consultas não entregaram linhas; **não prova** que os equipamentos não mediram ou que não há registros em outra rota oficial.
- O catálogo INMET consultado lista as três estações como `Operante`, o que é metadado cadastral, não prova de cobertura para a semana.
- O histórico público do CEMADEN preservado abaixo é um instantâneo de acumulado móvel de 24 horas atualizado depois do fim da janela Aurassure, não uma série diária/horária de 19–25/11.
- O arquivo telemétrico do INEA da estação mais próxima obtida termina em julho, quatro meses antes da janela.

Assim, **nenhuma correlação temporal ou análise conjunta com Aurassure foi feita**. Os dados não sustentam inferência de direção de dispersão, origem emissora, exposição ou causalidade.

## INMET — Rio Claro, Resende e Valença

Foi preservado o catálogo completo de estações retornado por `https://apitempo.inmet.gov.br/estacoes/T` em `data/meteorologia/inmet/estacoes-catalogo.raw.json` (259.884 bytes; SHA-256 `c1cf2e3114bccc864f5a47fcd519cb60c74269f560f94c4ec2c11db7cb8fa223`). Coordenadas e altitude abaixo são os campos do catálogo, mantidos como texto de origem.

| Código | Nome no catálogo | Situação cadastral | Latitude | Longitude | Altitude (m) | Identificadores adicionais |
|---|---|---|---:|---:|---:|---|
| A626 | RIO CLARO | Operante | -22.653579 | -44.040916 | 516 | OSCAR `0-2000-0-84803`; WSI `0-76-0-3304409000000518` |
| A609 | RESENDE | Operante | -22.45138888 | -44.44499999 | 438.83 | OSCAR `0-2000-0-86874`; WSI `0-76-0-3304201000000114` |
| A611 | VALENCA | Operante | -22.35805555 | -43.69555555 | 370 | OSCAR `0-2000-0-86875`; WSI `0-76-0-3306107000000111` |

As três consultas para `2026-11-19` a `2026-11-26` estão guardadas como respostas brutas vazias e sidecars HTTP em `data/meteorologia/inmet/`. Cada sidecar registra status 204, zero bytes e o hash acima. Nenhuma série foi inventada a partir do status do catálogo.

O BDMEP orienta que dados de estação de curta duração (até seis meses) sejam consultados pela Tabela de Dados de Estação do sistema TEMPO. A página oficial do TEMPO usa reCAPTCHA para a consulta por estação e envia o token na solicitação; não contornei o controle nem automatizei a emissão do token. O portal BDMEP também descreve fluxo de pedido histórico por e-mail; não foi enviado pedido. Referências: [BDMEP](https://bdmep.inmet.gov.br/), [Tabela de Estações TEMPO A626](https://tempo.inmet.gov.br/TabelaEstacoes/A626), [catálogo de estações](https://apitempo.inmet.gov.br/estacoes/T).

## INEA — precipitação telemétrica

O inventário oficial 2026 foi preservado em `data/meteorologia/inea/InventarioINEA2026.original.xlsx` (129.938 bytes; SHA-256 `11fd513ad4d477380f87047a0f895ba3f1621ad9b9568232e82d47f0ed9df3e8`). As abas de estações em operação e desativadas não contêm registro cujo município seja Volta Redonda. O inventário lista pluviômetros próximos em Barra Mansa, mas distância não os torna estações municipais equivalentes.

Foi baixado e preservado o arquivo original da estação **Fazenda Escola UBM**, município de Barra Mansa, código pluviométrico ANA `2244167`, código fluviométrico `58288000`, rio Barra Mansa, coordenadas `-22.597683, -44.169707`. A altitude está registrada como **“Não Possui”**; não foi preenchida. Arquivo `data/meteorologia/inea/Fazenda_Escola_UBM.original.xlsx`, 28.055.622 bytes, SHA-256 `78fe0bcfcce852061f526dd96189f830e973c59b2334d4afdbccf5e26943694c`.

O horário local de criação do arquivo preservado foi `2026-11-26T23:47:26Z`; esse é metadado do filesystem da cópia baixada, não data de publicação declarada pelo INEA. O sidecar registra essa distinção.

A extração verificável `data/meteorologia/inea/Fazenda_Escola_UBM-2026-derived.ndjson` mantém número da linha original, serial Excel, instante, valores numéricos como strings decimais, colunas de correção, origem, classificação e comentários. Tem 18.406 linhas de 2026-01-01 00:00Z a 2026-07-11 17:15Z; os 18.405 intervalos consecutivos são de 900 segundos. SHA-256 do derivado: `c5c1017f32bb93996d33057be994ff9c768edc1d7e3dd15678b360d61d8d6983`.

As classificações de chuva preservadas são: Bruto 18.404, Invalidado 1 e Ausente 1. A coluna original de chuva contém 17.144 valores `0` e uma célula vazia; zero e ausência permanecem diferentes. O dado de nível tem classes Bruto 13.431, Ajustado 1.403, Suspeito 3.571 e Ausente 1. Esses rótulos foram mantidos sem recodificação ou seleção automática de “válidos”. A planilha distingue valores e colunas de correção; nenhum valor corrigido foi silenciosamente substituído pelo original ou vice-versa.

Não há linha dessa série no intervalo Aurassure: o arquivo encerra em julho. Portanto, a série é uma referência hidrológica anterior de **Barra Mansa**, não precipitação de Volta Redonda para a semana nem variável de dispersão de poluentes. A página e as instruções públicas do INEA descrevem leituras telemétricas em intervalos de 15 minutos e fornecem o inventário e arquivos históricos: [Monitoramento Hidrometeorológico INEA](https://www.inea.rj.gov.br/ar-agua-e-solo/monitoramento-hidrometeorologico/), [instruções oficiais de acesso](https://www.inea.rj.gov.br/wp-content/uploads/2025/07/Orienta%C3%A7%C3%B5es_Drive.pdf).

## CEMADEN — pluviômetros de Volta Redonda

Foi preservada a resposta integral do feed público `https://resources.cemaden.gov.br/dados/311_24.json` em `data/meteorologia/cemaden/cemaden-311-24-raw.jsonp`: HTTP 200, 2.239.553 bytes, SHA-256 `9e4c04b9a9285772e9f4aa880bd19f381277db3a2dcf040c624afc0ca72b231c`. O feed declara atualização em **2026-11-26 23:44:41 UTC** e contém 6.059 estações.

O recorte municipal verificável está em `data/meteorologia/cemaden/volta-redonda-20261126.snapshot.json`:

| Estação | Código | Latitude | Longitude | Acumulado no snapshot |
|---|---|---:|---:|---:|
| Retiro | `330630501A` | -22.5017 | -44.1159 | 50,4 mm / 24 h |
| Santa Cruz | `330630502A` | -22.4639 | -44.0942 | `null` na resposta; dado indisponível, não zero |

O valor é o acumulado móvel de 24 horas exibido no mapa no instante de atualização, não um vetor temporal intradiário. O CEMADEN documenta visualização recente no mapa e download do histórico por estação/período; a plataforma PED exige JWT nos endpoints documentados de dados e agendamento, e o mapa orienta download histórico mensal por formulário/e-mail. Não solicitei token, não contornei CAPTCHA e não enviei formulário ou mensagem. Referências: [feed público](https://resources.cemaden.gov.br/dados/311_24.json), [Mapa Interativo e instruções CEMADEN](https://www2.cemaden.gov.br/mapainterativo/), [FAQ de acesso ao histórico](https://www2.cemaden.gov.br/contato-cemaden/), [documentação PED](https://sws.cemaden.gov.br/PED/api/ui/swagger.json).

O snapshot CEMADEN também é posterior à janela Aurassure e não permite reconstruí-la. Coordenadas estão preservadas como cadastro dos pluviômetros; altitude não foi fornecida nesse feed. O campo de status numérico foi preservado sem atribuir significado operacional.

## Código e verificações locais

- `scripts/inea-telemetry-extract.ps1` valida hashes do XLSX original e do inventário, localiza a estação pelo inventário ativo, exporta NDJSON mantendo células e estados e exige sequência de 15 minutos; não preenche lacunas.
- `scripts/extract-cemaden-vr-snapshot.mjs` cria o recorte municipal mantendo os campos originais e vínculo ao hash do feed.
- `scripts/meteorology-source-contract.mjs` verifica fontes brutas, sidecars, hashes, identidades, valores nulos/zero, classes de qualidade, integridade do derivado e a janela alvo.
- `tests/meteorology-source-contract.test.mjs` cobre contratos positivos e negativos: JSONP, códigos/município, zero versus `null`, timestamps, intervalo e identidade da linha original.

Execuções:

```text
pwsh -NoProfile -File scripts/inea-telemetry-extract.ps1  PASS — 18.406 linhas, 900 s, 0 linhas na janela alvo
node scripts/extract-cemaden-vr-snapshot.mjs              PASS — 2 estações municipais, hash do feed preservado
node scripts/meteorology-source-contract.mjs              PASS — hashes, fontes, período e limitações
node --test tests/meteorology-source-contract.test.mjs    PASS — 5/5
```

Não foi executado build ou teste de interface: as alterações desta entrega são coleta local, extração de evidência e contratos de dados. Nenhum dado foi enviado para o Supabase, nenhuma mensagem foi enviada e nenhum deploy foi feito.
