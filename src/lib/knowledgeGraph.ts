import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { SCIENTIFIC_INDICATOR_CATALOG } from "../data/scientific/indicatorCatalog";
import { STUDY_CATALOG } from "../data/scientific/studyCatalog";
import {
  CANONICAL_INDICATORS,
  CANONICAL_STATIONS,
  normalizeCanonicalNeighborhood,
  normalizeAsciiKey
} from "./portalContextContract";

export type KnowledgeEntityType =
  | "neighborhood"
  | "station"
  | "indicator"
  | "study"
  | "dataset"
  | "source";

export type KnowledgeRelationType =
  | "monitored_by"
  | "near_station"
  | "measures"
  | "documented_in"
  | "derived_from"
  | "supplied_by"
  | "contextualized_by";

export interface KnowledgeEntity {
  id: string;
  type: KnowledgeEntityType;
  label: string;
  summary: string;
  href: string;
  meta?: Record<string, string | number | boolean | null>;
}

export interface KnowledgeRelation {
  from: string;
  to: string;
  relation: KnowledgeRelationType;
  label: string;
}

export interface CompatibilityAssessment {
  compatible: boolean;
  level: "compatible" | "caution" | "incompatible";
  title: string;
  explanation: string;
  allowedActions: string[];
}

interface RawAtlasNeighborhood {
  code: string;
  name: string;
  population: number | null;
  sewer?: { householdCounts?: Record<string, number>; householdDenominator?: number | null };
  income?: { medianMonthlyNominalBRL?: number | null };
  surroundings?: { denominatorResidents?: number | null; counts?: Record<string, number> };
}

const RAW_NEIGHBORHOODS = (
  (atlasSource as unknown as { neighborhoods?: RawAtlasNeighborhood[] }).neighborhoods || []
).filter((n) => Boolean(n.name));

const STATION_NEARBY_NEIGHBORHOODS: Record<string, string[]> = {
  "69": ["Belmonte", "Siderlândia", "Água Limpa", "Dom Bosco"],
  "70": ["Retiro", "Voldac", "São João Batista", "Siderópolis"],
  "71": ["Vila Santa Cecília", "Laranjal", "Conforto", "São João", "Sessenta"],
  "72": ["Brasilândia", "Vila Rica", "Tiradentes"],
  "46560": ["Vila Santa Cecília", "Sessenta", "Conforto"],
  "46561": ["N. S. das Graças", "Aterrado", "São Geraldo"],
  "46562": ["Vila Mury", "Retiro", "Niterói"]
};

const DATASETS: KnowledgeEntity[] = [
  {
    id: "dataset:inea-air",
    type: "dataset",
    label: "Série Pública INEA (2020–2026)",
    summary: "Concentrações horárias/diárias consolidadas e subíndices IQAr de Belmonte, Retiro e Santa Cecília.",
    href: "/qualidade-ar/inea/metodologia",
    meta: { period: "2020–2026", license: "Dados abertos públicos" }
  },
  {
    id: "dataset:uff-aurassure",
    type: "dataset",
    label: "Telemetria Operacional UFF/Aurassure",
    summary: "Cobertura de envio 24h das estações UFF, IFRJ e CRIAAD (concentrações em validação técnica).",
    href: "/dados",
    meta: { period: "Janela móvel 24h", validatedConcentrations: false }
  },
  {
    id: "dataset:ibge-censo-2022",
    type: "dataset",
    label: "IBGE Censo 2022 — Bairros e Setores (Volta Redonda)",
    summary: "Agregados oficiais de saneamento, arborização viária e rendimento nominal nos 58 bairros.",
    href: "/territorios",
    meta: { period: "Censo 2022", unitCount: 58 }
  },
  {
    id: "dataset:sih-sus-respiratorio",
    type: "dataset",
    label: "SIH-SUS Respiratório e Circulatório (2020–2026)",
    summary: "81 meses contínuos por município de residência (12.069 internações respiratórias J00–J99).",
    href: "/saude",
    meta: { period: "jan/2020–set/2026", provisionalMonths: 21 }
  },
  {
    id: "dataset:cnes-estrutura",
    type: "dataset",
    label: "CNES Estrutura Assistencial (Volta Redonda)",
    summary: "1.227 registros cadastrais (1.119 ativos, 115 administração pública) — cadastro administrativo.",
    href: "/saude?aba=rede",
    meta: { totalFacilities: 1227, activeFacilities: 1119 }
  }
];

const SOURCES: KnowledgeEntity[] = [
  {
    id: "source:inea",
    type: "source",
    label: "INEA / Dados Abertos RJ",
    summary: "Instituto Estadual do Ambiente — rede automática estadual de qualidade do ar.",
    href: "/qualidade-ar/inea"
  },
  {
    id: "source:uff-semear",
    type: "source",
    label: "UFF SEMEAR / Rede Aurassure",
    summary: "Projeto de pesquisa e extensão da Universidade Federal Fluminense em Volta Redonda.",
    href: "/programa-uff-territorio"
  },
  {
    id: "source:ibge",
    type: "source",
    label: "IBGE (Censo Demográfico 2022 / SIDRA)",
    summary: "Fundação Instituto Brasileiro de Geografia e Estatística — tabelas censitárias oficiais.",
    href: "/territorios"
  },
  {
    id: "source:datasus",
    type: "source",
    label: "DATASUS / Ministério da Saúde (SIH-SUS & CNES)",
    summary: "Bases oficiais do Sistema Único de Saúde por município de residência e estabelecimentos.",
    href: "/saude"
  }
];

let cachedGraph: {
  entities: KnowledgeEntity[];
  byId: Map<string, KnowledgeEntity>;
  relations: KnowledgeRelation[];
} | null = null;

function buildGraph() {
  if (cachedGraph) return cachedGraph;

  const entities: KnowledgeEntity[] = [];
  const relations: KnowledgeRelation[] = [];

  for (const n of RAW_NEIGHBORHOODS) {
    const sewDen = n.sewer?.householdDenominator ?? null;
    const sewNum = (n.sewer?.householdCounts?.V00309 ?? 0) + (n.sewer?.householdCounts?.V00310 ?? 0);
    const sewerPct = sewDen && sewDen > 0 ? Number(((sewNum / sewDen) * 100).toFixed(1)) : null;

    const treeDen = n.surroundings?.denominatorResidents ?? null;
    const noTree = n.surroundings?.counts?.v05200_v05230 ?? null;
    const noTreePct =
      treeDen && treeDen > 0 && typeof noTree === "number"
        ? Number(((noTree / treeDen) * 100).toFixed(1))
        : null;

    const entityId = `neighborhood:${normalizeAsciiKey(n.name).replace(/\s+/g, "-")}`;
    entities.push({
      id: entityId,
      type: "neighborhood",
      label: n.name,
      summary: `Bairro oficial IBGE 2022 (${n.population ?? "—"} moradores${sewerPct !== null ? `, ${sewerPct}% rede de esgoto` : ""}).`,
      href: `/atlas?modo=explorar&bairro=${encodeURIComponent(n.name)}&tema=territorio`,
      meta: {
        code: n.code,
        population: n.population ?? null,
        sewerPct,
        noTreePct,
        medianIncomeBRL: n.income?.medianMonthlyNominalBRL ?? null
      }
    });

    relations.push(
      { from: entityId, to: "dataset:ibge-censo-2022", relation: "derived_from", label: "Agregado Censo 2022" },
      { from: entityId, to: "study:desigualdades-territoriais", relation: "contextualized_by", label: "Analisado em REL-34-C" }
    );
  }

  for (const st of Object.values(CANONICAL_STATIONS)) {
    const stationId = `station:${st.id}`;
    const isInea = st.network === "inea";
    entities.push({
      id: stationId,
      type: "station",
      label: st.label,
      summary: isInea
        ? `Estação oficial INEA em ${st.neighborhood} com série histórica PM10/PM2.5.`
        : st.network === "uff"
          ? `Estação universitária UFF/Aurassure (${st.neighborhood}) em coleta operacional.`
          : `Estação meteorológica INEA (${st.neighborhood}).`,
      href: isInea ? `/qualidade-ar/inea/estacoes/${st.id}?estacao=${st.id}&bairro=${encodeURIComponent(st.neighborhood)}` : `/dados?estacao=${st.id}`,
      meta: {
        stationId: st.id,
        network: st.network,
        neighborhood: st.neighborhood
      }
    });

    const hostNeighborhood = normalizeCanonicalNeighborhood(st.neighborhood);
    if (hostNeighborhood) {
      const nId = `neighborhood:${normalizeAsciiKey(hostNeighborhood).replace(/\s+/g, "-")}`;
      relations.push({ from: nId, to: stationId, relation: "monitored_by", label: "Sede de estação" });
    }
    for (const near of STATION_NEARBY_NEIGHBORHOODS[st.id] ?? []) {
      const canonicalNear = normalizeCanonicalNeighborhood(near);
      if (!canonicalNear || canonicalNear === hostNeighborhood) continue;
      const nId = `neighborhood:${normalizeAsciiKey(canonicalNear).replace(/\s+/g, "-")}`;
      relations.push({ from: nId, to: stationId, relation: "near_station", label: "Entorno territorial" });
    }

    if (st.network === "inea") {
      relations.push(
        { from: stationId, to: "dataset:inea-air", relation: "derived_from", label: "Integração série INEA" },
        { from: stationId, to: "study:qualidade-do-ar", relation: "documented_in", label: "Base de REL-34-A" },
        { from: stationId, to: "indicator:pm10", relation: "measures", label: "Mede PM10 (2020–2026)" },
        { from: stationId, to: "indicator:pm25", relation: "measures", label: "Mede PM2.5 (2021–2026)" }
      );
    } else if (st.network === "uff") {
      relations.push({ from: stationId, to: "dataset:uff-aurassure", relation: "derived_from", label: "Telemetria operacional" });
    }
  }

  for (const [indId, indLabel] of Object.entries(CANONICAL_INDICATORS)) {
    const spec = SCIENTIFIC_INDICATOR_CATALOG.find((item) => item.id.includes(indId.replace("_", "-")) || item.title.toLowerCase().includes(indId));
    const entityId = `indicator:${indId}`;
    entities.push({
      id: entityId,
      type: "indicator",
      label: indLabel,
      summary: spec?.natureExplanation || `Indicador canônico monitorado no Observatório SEMEAR (${indLabel}).`,
      href: `/atlas?modo=explorar&indicador=${encodeURIComponent(indId)}`,
      meta: {
        indicatorId: indId,
        nature: spec?.nature ?? "medido"
      }
    });
  }

  for (const study of STUDY_CATALOG) {
    const studyId = `study:${study.slug}`;
    entities.push({
      id: studyId,
      type: "study",
      label: `${study.code} · ${study.question}`,
      summary: study.shortSynthesis,
      href: `/conhecimento/${study.slug}`,
      meta: { code: study.code, theme: study.theme }
    });
  }

  entities.push(...DATASETS, ...SOURCES);

  relations.push(
    { from: "indicator:pm10", to: "dataset:inea-air", relation: "derived_from", label: "Série oficial INEA" },
    { from: "indicator:pm25", to: "dataset:inea-air", relation: "derived_from", label: "Série oficial INEA (2021+)" },
    { from: "indicator:saneamento", to: "dataset:ibge-censo-2022", relation: "derived_from", label: "Censo 2022" },
    { from: "indicator:arborizacao", to: "dataset:ibge-censo-2022", relation: "derived_from", label: "Entorno Censo 2022" },
    { from: "indicator:renda", to: "dataset:ibge-censo-2022", relation: "derived_from", label: "Rendimento Censo 2022" },
    { from: "indicator:sih_respiratorias", to: "dataset:sih-sus-respiratorio", relation: "derived_from", label: "SIH-SUS 81 meses" },
    { from: "indicator:cnes", to: "dataset:cnes-estrutura", relation: "derived_from", label: "Cadastro CNES" },
    { from: "study:qualidade-do-ar", to: "dataset:inea-air", relation: "derived_from", label: "Analisa série INEA" },
    { from: "study:internacoes-respiratorias", to: "dataset:sih-sus-respiratorio", relation: "derived_from", label: "Analisa SIH-SUS" },
    { from: "study:desigualdades-territoriais", to: "dataset:ibge-censo-2022", relation: "derived_from", label: "Analisa IBGE 2022" },
    { from: "study:rede-assistencial-cnes", to: "dataset:cnes-estrutura", relation: "derived_from", label: "Analisa CNES" },
    { from: "study:ambiente-e-saude-exploratorio", to: "dataset:inea-air", relation: "contextualized_by", label: "Contexto ambiental" },
    { from: "study:ambiente-e-saude-exploratorio", to: "dataset:sih-sus-respiratorio", relation: "contextualized_by", label: "Contexto epidemiológico" },
    { from: "dataset:inea-air", to: "source:inea", relation: "supplied_by", label: "Fonte oficial" },
    { from: "dataset:uff-aurassure", to: "source:uff-semear", relation: "supplied_by", label: "Rede UFF" },
    { from: "dataset:ibge-censo-2022", to: "source:ibge", relation: "supplied_by", label: "Fonte oficial" },
    { from: "dataset:sih-sus-respiratorio", to: "source:datasus", relation: "supplied_by", label: "Fonte oficial" },
    { from: "dataset:cnes-estrutura", to: "source:datasus", relation: "supplied_by", label: "Fonte oficial" }
  );

  const byId = new Map(entities.map((e) => [e.id, e]));
  cachedGraph = { entities, byId, relations };
  return cachedGraph;
}

export function getKnowledgeGraph() {
  return buildGraph();
}

export function getNeighborhoodEntityId(neighborhoodName: string): string | null {
  const canonical = normalizeCanonicalNeighborhood(neighborhoodName);
  if (!canonical) return null;
  return `neighborhood:${normalizeAsciiKey(canonical).replace(/\s+/g, "-")}`;
}

export function getRelatedEntities(entityId: string): Array<{
  relation: KnowledgeRelation;
  entity: KnowledgeEntity;
}> {
  const { byId, relations } = buildGraph();
  const seen = new Set<string>();
  const out: Array<{ relation: KnowledgeRelation; entity: KnowledgeEntity }> = [];

  for (const rel of relations) {
    let targetId: string | null = null;
    if (rel.from === entityId) targetId = rel.to;
    else if (rel.to === entityId) targetId = rel.from;
    if (!targetId || targetId === entityId) continue;
    const entity = byId.get(targetId);
    if (!entity) continue;
    const key = `${rel.relation}:${entity.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ relation: rel, entity });
  }
  return out;
}

export function checkScientificCompatibility(
  primaryIndicator: string | null | undefined,
  secondaryIndicator: string | null | undefined
): CompatibilityAssessment {
  if (!primaryIndicator || !secondaryIndicator || primaryIndicator === secondaryIndicator) {
    return {
      compatible: true,
      level: "compatible",
      title: "Recorte coerente",
      explanation: "Camada principal selecionada com denominador e unidade explícitos.",
      allowedActions: ["Visualizar gráfico/mapa/tabela", "Exportar CSV/JSON com proveniência"]
    };
  }

  const pair = new Set([primaryIndicator, secondaryIndicator]);
  if (pair.has("sih_respiratorias") && (pair.has("pm10") || pair.has("pm25"))) {
    return {
      compatible: true,
      level: "caution",
      title: "Cruzamento ecológico exploratório (não causal)",
      explanation:
        "Série municipal de internações SUS (SIH-SUS) comparada a estações pontuais do INEA: fatores como inverno e viroses afetam ambas as curvas. Não comprova causalidade individual.",
      allowedActions: ["Comparar tendências sazonais", "Consultar estudo REL-34-E"]
    };
  }

  if (
    (pair.has("saneamento") && pair.has("arborizacao")) ||
    (pair.has("saneamento") && pair.has("renda")) ||
    (pair.has("arborizacao") && pair.has("renda"))
  ) {
    return {
      compatible: true,
      level: "compatible",
      title: "Indicadores censitários compatíveis (IBGE 2022)",
      explanation:
        "Ambos pertencem ao mesmo recorte territorial oficial dos 58 bairros de Volta Redonda (Censo 2022), respeitando os universos distintos de domicílios e moradores.",
      allowedActions: ["Comparar nos 58 bairros", "Exportar recorte comparativo"]
    };
  }

  if (pair.has("uff_operacional")) {
    return {
      compatible: false,
      level: "incompatible",
      title: "Cross-filter bloqueado por rigor metodológico",
      explanation:
        "Cobertura operacional da rede UFF/Aurassure mede apenas envio de pacotes (%), não concentrações de poluentes. Não pode ser cruzada como exposição atmosférica, saneamento ou saúde.",
      allowedActions: ["Ver cobertura operacional em /dados", "Usar série oficial INEA em /ambiente"]
    };
  }

  return {
    compatible: false,
    level: "incompatible",
    title: "Escalas espaciais ou denominadores distintos",
    explanation:
      "Os indicadores selecionados possuem unidades geográficas (bairro censitário vs. estação pontual ou total municipal SUS) incompatíveis para correlação direta automática.",
    allowedActions: ["Explorar cada camada separadamente", "Consultar grafo de conhecimento"]
  };
}
