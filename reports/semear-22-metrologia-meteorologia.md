# SEMEAR 2.2 — metrologia e meteorologia verificável

Os equipamentos instalados não medem MP1; a ausência dessa variável não integra o denominador de capacidade. Permanecem sem homologação os gases e o AQI. Persistem questões documentadas ao fornecedor sobre unidades efetivas, rastreabilidade de calibração, incerteza, método de agregação, firmware, zeros de MP2,5 e AQI; a minuta não foi enviada. Presença temporal não valida uma medição.

## NASA POWER: resposta original preservada

A resposta horária original para 19–21/11/2025 foi recuperada em 26/11/2026 às 23:24:36 UTC, com HTTP 200, para o ponto solicitado (-22,52°, -44,10°), em UTC. São 72 horários para cada parâmetro T2M (°C), RH2M (%), WS10M (m/s), WD10M (graus) e PRECTOTCORR (mm/h). O SHA-256 dos 7.390 bytes originais é `74451f3c3830f1901b9011aa11b75fae21c2f8431ae6c896efc7e205271edbec`. Arquivo original e metadados estão em `data/meteorologia/nasa-power/`; o contrato verifica bytes, hash, grade temporal, unidades, valores ausentes e faixas físicas básicas.

Esta é reanálise/modelagem em grade, não observação instrumental local. A NASA descreve a resolução nativa MERRA-2 como 0,5° × 0,625°; o ponto é referência de consulta, não representação individual de bairros ou localização de estação meteorológica. O terceiro valor da geometria deve ser tratado como metadado do modelo, não altitude medida de uma estação. Ver [fontes meteorológicas NASA POWER](https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/) e [API horária](https://power.larc.nasa.gov/docs/services/api/temporal/hourly/).

A amostra de 2025 não coincide temporalmente com a matriz Aurassure de novembro de 2026 e não fundamenta comparações entre elas, exposição, direção de dispersão local ou causalidade industrial. A obtenção de observações instrumentais compatíveis e a documentação metrológica do operador permanecem pendentes.
