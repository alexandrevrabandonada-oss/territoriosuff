# SEMEAR 2.2 — cobertura diária e simultaneidade

As contagens apresentadas são reproduzidas da [consulta independente na Issue #6](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205161521); não houve nova leitura produtiva nesta implementação. A janela é `[19/11/2026 00h, 26/11/2026 00h)` em `America/Sao_Paulo`, equivalente a `[19/11 03hZ, 26/11 03hZ)`. Não somar diretamente os totais à auditoria anterior de dias UTC.

Cada dia da janela tem 96 intervalos esperados de 15 minutos. A matriz informa staging, preliminar e horas civis com pelo menos um intervalo preliminar por estação. A seleção de pares ou das três estações mostra a interseção de intervalos preliminares em que PM2,5 e PM10 estavam preenchidos em todas as estações selecionadas. Para as três, há 447/672 intervalos, 66,52%; o maior intervalo diário sem simultaneidade foi de 53, 72 e 75 slots nos dias 19, 20 e 21, e zero nos demais dias. As métricas dos pares foram posteriormente apuradas na [consulta completa](https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205303726): horas com pelo menos um slot, horas parciais (1–3), horas com 3–4, horas completas (4) e maior lacuna estão disponíveis na tabela e no CSV. Os dados são contagens da consulta, não estimativas.

O cálculo local aceita janelas alinhadas a 15 minutos dentro de um dia civil ou uma parte dele, usa limites UTC inclusivo/exclusivo e offset explícito, rejeita duplicatas, tipos inválidos e seleções inválidas, preserva zero como valor presente e não preenche lacunas. Ele permite calcular maior sequência faltante e horas com algum slot simultâneo quando um conjunto de registros autorizado estiver disponível; não substitui a consulta que produziu os dados exibidos. A exportação contém somente os agregados escolhidos e sua proveniência.

## Compatibilidade metodológica

O histórico INEA/WebLakes disponível no projeto é horário e apresenta suas próprias limitações de QA por registro; os dados Aurassure aqui são intervalos preliminares de 15 minutos. Uma hora com um único slot presente não é média horária validada, e a presença de registros ao longo de um dia não comprova representatividade científica. Sem método de agregação, unidades efetivas, calibração, incerteza, posição dos instrumentos e revisão documentados, não se deve afirmar equivalência instrumental, espacial ou regulatória, nem comparar médias com limites ambientais. A [OMS descreve métodos de monitoramento e suas limitações](https://www.who.int/publications/i/item/9789240073494); a documentação de metodologia INEA do próprio portal registra a granularidade horária e as ressalvas do histórico. Ausência temporal não equivale a ausência de poluição.

Os critérios de amostragem e agregação foram acrescentados à minuta já existente, sem envio. Gases e AQI permanecem bloqueados; a consulta e os testes usam contagens ou fixtures sintéticas, sem publicar concentrações individuais.

## Referência temporal e ressalvas

O [relatório MMA/UFSC, seção 2.4, tabela 4](https://arquivos.lcqar.ufsc.br/br-airquality-report/chpt02/sec02_4.html) descreve 3/4 de medições válidas por hora e 2/3 de médias horárias válidas por dia. A interface simula somente a presença temporal: 3 ou 4 slots por hora e pelo menos 16 dessas horas por dia. Presença não comprova validade; a interseção entre estações é escolha analítica do projeto. Resultados não demonstram conformidade ambiental, equivalência instrumental ou validade científica.

