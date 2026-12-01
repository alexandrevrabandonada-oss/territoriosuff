# Relatório de Healthcheck do Observatório do Ar

Este relatório apresenta o status operacional automatizado das rotas públicas, APIs de backend e datasets abertos do Observatório do Ar em Volta Redonda.

---

## 1. Resumo do Diagnóstico

*   **Host Alvo:** [https://www.semearsf.org](https://www.semearsf.org)
*   **Data e Hora Local:** 30/11/2026, 00:04:24 (Horário de Brasília)
*   **Data e Hora UTC:** `2026-11-30T03:04:24.064Z`
*   **Total de Testes:** 38
*   **Aprovados:** 38 ✅
*   **Falhas:** 0
*   **Status de Saúde Geral:** **PASS (OPERACIONAL)** 🟢

---

## 2. Detalhamento dos Componentes

| Recurso | Tipo | URL Testada | Status HTTP | Tempo de Resp. | Status | Notas |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **Portal - Radar INEA** | `page` | [Link](https://www.semearsf.org/qualidade-ar/inea) | 200 | 225 ms | ✅ PASS |  |
| **Portal - Metodologia** | `page` | [Link](https://www.semearsf.org/qualidade-ar/inea/metodologia) | 200 | 47 ms | ✅ PASS |  |
| **Portal - Dados Gerais** | `page` | [Link](https://www.semearsf.org/dados) | 200 | 80 ms | ✅ PASS |  |
| **Dataset Manifest** | `manifest` | [Link](https://www.semearsf.org/data/air/manifest.json) | 200 | 67 ms | ✅ PASS | Manifest parsed. Version: 1.6.2, datasets: 21 |
| **API: Resumo Geral** | `api` | [Link](https://www.semearsf.org/api/air/inea/summary) | 200 | 350 ms | ✅ PASS | API JSON parsed successfully |
| **API: Estações** | `api` | [Link](https://www.semearsf.org/api/air/inea/stations) | 200 | 368 ms | ✅ PASS | API JSON parsed successfully |
| **API: Últimas Leituras** | `api` | [Link](https://www.semearsf.org/api/air/inea/latest) | 200 | 412 ms | ✅ PASS | API JSON parsed successfully |
| **API: Observabilidade** | `api` | [Link](https://www.semearsf.org/api/air/inea/observability) | 200 | 573 ms | ✅ PASS | API JSON parsed successfully |
| **API: Catálogo de Exportação** | `api` | [Link](https://www.semearsf.org/api/air/inea/export-catalog) | 200 | 510 ms | ✅ PASS | API JSON parsed successfully |
| **API: Classificação IQAr** | `api` | [Link](https://www.semearsf.org/api/air/inea/classification-days) | 200 | 463 ms | ✅ PASS | API JSON parsed successfully |
| **API: Dias Degradados** | `api` | [Link](https://www.semearsf.org/api/air/inea/analytics/degraded-days) | 200 | 461 ms | ✅ PASS | API JSON parsed successfully |
| **API: Poluente Controlador** | `api` | [Link](https://www.semearsf.org/api/air/inea/analytics/controller-frequency) | 200 | 434 ms | ✅ PASS | API JSON parsed successfully |
| **API: Perfil Mensal** | `api` | [Link](https://www.semearsf.org/api/air/inea/analytics/monthly-profile) | 200 | 546 ms | ✅ PASS | API JSON parsed successfully |
| **API: Ranking de Estações** | `api` | [Link](https://www.semearsf.org/api/air/inea/analytics/station-ranking) | 200 | 604 ms | ✅ PASS | API JSON parsed successfully |
| **API: Lacunas (Gaps)** | `api` | [Link](https://www.semearsf.org/api/air/inea/analytics/data-gaps) | 200 | 500 ms | ✅ PASS | API JSON parsed successfully |
| **IBGE: Proveniência dos Setores** | `geo-manifest` | [Link](https://www.semearsf.org/data/geografia/volta-redonda-setores-2022.manifest.json) | 200 | 65 ms | ✅ PASS | Setores: 739; sem agregado etário: 30. Cobertura não é validade científica. |
| **IBGE: Perfil dos Bairros** | `api` | [Link](https://www.semearsf.org/data/geografia/volta-redonda-bairros-perfil-2022.json) | 200 | 51 ms | ✅ PASS | API JSON parsed successfully |
| **JSON: Metadados Públicos do Release do Radar INEA** | `api` | [Link](https://www.semearsf.org/data/air/radar-release-metadata.json) | 200 | 35 ms | ✅ PASS | API JSON parsed successfully |
| **JSON: Histórico Público de Revisão do Radar INEA** | `api` | [Link](https://www.semearsf.org/data/air/radar-revision-history-2026-06.json) | 200 | 46 ms | ✅ PASS | API JSON parsed successfully |
| **CSV: Resumo de Estações PM10 (2020)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-2020-station-summary.csv) | 200 | 42 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM10 (2021)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-2021-station-summary.csv) | 200 | 43 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2021)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2021-station-summary.csv) | 200 | 34 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2022)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2022-station-summary.csv) | 200 | 54 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2023)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2023-station-summary.csv) | 200 | 44 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM10 (2024)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-2024-station-summary.csv) | 200 | 31 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2024)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2024-station-summary.csv) | 200 | 39 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações SO2 (2024)** | `csv` | [Link](https://www.semearsf.org/data/air/so2-2024-station-summary.csv) | 200 | 32 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações CO (2024)** | `csv` | [Link](https://www.semearsf.org/data/air/co-2024-station-summary.csv) | 200 | 68 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM10 (2025)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-2025-station-summary.csv) | 200 | 37 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2025)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2025-station-summary.csv) | 200 | 31 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM10 (2026 Parcial)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-2026-partial-station-summary.csv) | 200 | 44 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Resumo de Estações PM2.5 (2026 Parcial)** | `csv` | [Link](https://www.semearsf.org/data/air/pm25-2026-partial-station-summary.csv) | 200 | 33 ms | ✅ PASS | CSV content valid. Row count parsed: 3 (excluding headers) |
| **CSV: Linha do Tempo de Particulados (2020-2026)** | `csv` | [Link](https://www.semearsf.org/data/air/particulate-timeline-2020-2026.csv) | 200 | 29 ms | ✅ PASS | CSV content valid. Row count parsed: 39 (excluding headers) |
| **CSV: Linha do Tempo de PM10 (2013-2026)** | `csv` | [Link](https://www.semearsf.org/data/air/pm10-timeline-2013-2026.csv) | 200 | 80 ms | ✅ PASS | CSV content valid. Row count parsed: 42 (excluding headers) |
| **CSV: Linha do Tempo de SO2 (2013-2026)** | `csv` | [Link](https://www.semearsf.org/data/air/so2-timeline-2013-2026.csv) | 200 | 31 ms | ✅ PASS | CSV content valid. Row count parsed: 22 (excluding headers) |
| **CSV: Linha do Tempo de CO (2013-2026)** | `csv` | [Link](https://www.semearsf.org/data/air/co-timeline-2013-2026.csv) | 200 | 37 ms | ✅ PASS | CSV content valid. Row count parsed: 22 (excluding headers) |
| **CSV: Episódios de Atenção Mensais (2020-2026)** | `csv` | [Link](https://www.semearsf.org/data/air/attention-episodes-2020-2026.csv) | 200 | 53 ms | ✅ PASS | CSV content valid. Row count parsed: 462 (excluding headers) |
| **CSV: Dicionário de Dados do Observatório do Ar** | `csv` | [Link](https://www.semearsf.org/data/air/data-dictionary.csv) | 200 | 60 ms | ✅ PASS | CSV content valid. Row count parsed: 33 (excluding headers) |

---

## 3. Veredito Operacional

> [!TIP]
> **VEREDITO: VERIFICAÇÕES OPERACIONAIS APROVADAS**
> Todos os serviços de API, páginas estáticas, manifesto e downloads físicos estão integrados e respondendo corretamente com status 200 e content-type válidos. Esta verificação não valida cientificamente os dados nem comprova todos os fluxos.
