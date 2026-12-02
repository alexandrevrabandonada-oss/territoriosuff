# Arquitetura de Saúde Coletiva — Preparação DATASUS (SEMEAR 3.2)

**Status:** Contratos técnicos (`src/lib/collectiveHealthContracts.ts`), motor de integração exploratória (`src/lib/healthEnvironmentIntegration.ts`) e bancada local-first acessível (`src/components/health/CollectiveHealthWorkbench.tsx` em `/qualidade-ar/inea/analises`) implementados na SEMEAR 3.2. Nenhuma taxa hospitalar ou clínica fictícia é exibida pelo portal; o usuário carrega localmente em memória exportações oficiais agregadas do TabNet/DATASUS.

---

## 1. Fontes Oficiais Mapeadas e Granularidade

| Fonte | Indicadores Prioritários | Granularidade Segura | Limitações Estruturais |
| --- | --- | --- | --- |
| **SIH/SUS** (TabNet / OpenDataSUS) | Internações por aparelho respiratório (`CID-10 J00–J99`), asma, DPOC e pneumonias por faixa etária (`0–4`, `5–59`, `60+`) | Municipal (`IBGE 330630` / `3306305`, mensal 2008+) | Separação obrigatória entre município de residência (`MUN_RES`) e de atendimento (`MUN_MOV`), pois Volta Redonda recebe demanda regional. |
| **SIM** (Mortalidade DATASUS) | Óbitos respiratórios (`J00–J99`) por município de residência | Municipal (com defasagem oficial de consolidação) | Exige padronização por faixa etária (SEGI/OMS) e leitura cuidadosa de causas básicas. |
| **CNES** | Leitos clínicos/UTI e capacidade de atenção primária | Estabelecimento / Municipal (mensal) | Mudanças na oferta de leitos alteram internações observadas sem refletir diretamente exposição ambiental. |

---

## 2. Regras Obrigatórias do Contrato Executável (`evaluateHealthIndicatorContract`)

1. **Separação residência vs atendimento:** internações por local de atendimento (`attendance_municipality`) são **bloqueadas** para cruzamentos territoriais de exposição.
2. **Privacidade e supressão de pequenas células:** contagens agregadas `1..4` são automaticamente marcadas como `suppressedSmallCell: true` para impedir reidentificação em subgrupos raros; nenhum registro com CPF/identificador individual entra no fluxo.
3. **Denominadores populacionais oficiais:** exigência de população IBGE (Censo 2022 / estimativas oficiais por faixa etária), distinguindo explicitamente **taxa bruta por 100 mil hab.** de **taxa padronizada por idade (OMS/SEGI)**.
4. **Proibição de atribuição causal / falácia ecológica:** séries municipais de saúde são estritamente contextuais e exigem documentação mínima de confundidores (sazonalidade viral, tabagismo, exposição ocupacional, acesso a leitos e pirâmide etária) antes de qualquer cruzamento exploratório com poluentes ou meteorologia na futura 3.2.
