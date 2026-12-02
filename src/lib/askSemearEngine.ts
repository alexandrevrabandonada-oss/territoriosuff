import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { PARTICULATE_TIMELINE } from "../data/air/particulate-timeline-2020-2026";
import { STUDY_CATALOG } from "../data/scientific/studyCatalog";
import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../data/volta-redonda-neighborhood-names";
import { getNeighborhoodEntityId, getRelatedEntities } from "./knowledgeGraph";
import { normalizeAsciiKey, normalizeCanonicalNeighborhood } from "./portalContextContract";

export type AskClassification = "respondivel" | "parcial" | "incompativel";

export interface AskVisualRow {
  label: string;
  value: number;
  displayValue: string;
  unit: string;
  note?: string;
}

export interface AskSemearAction {
  label: string;
  href: string;
  primary?: boolean;
}

export interface AskSemearResponse {
  query: string;
  classification: AskClassification;
  classificationLabel: string;
  intentId: string;
  headline: string;
  directAnswer: string;
  evidencePoints: string[];
  visualTitle?: string;
  visualRows: AskVisualRow[];
  matchedNeighborhood: string | null;
  provenance: {
    source: string;
    period: string;
    scale: string;
    limitations: string;
  };
  actions: AskSemearAction[];
}

export const SUGGESTED_QUESTIONS: string[] = [
  "Como está o monitoramento do ar?",
  "Quais bairros têm menos saneamento?",
  "Como evoluíram as internações por asma?",
  "Onde ficam as unidades de saúde?",
  "O que sabemos sobre poluição e doenças respiratórias?",
  "Como está o saneamento no Retiro?"
];

interface RawNeighborhood {
  name: string;
  population: number | null;
  water?: { piped?: { counts?: Record<string, number>; denominator?: number | null } };
  sewer?: { householdCounts?: Record<string, number>; householdDenominator?: number | null };
  income?: { medianMonthlyNominalBRL?: number | null };
  surroundings?: { denominatorResidents?: number | null; counts?: Record<string, number> };
}

const NEIGHBORHOODS = ((atlasSource as unknown as { neighborhoods?: RawNeighborhood[] }).neighborhoods || []).filter(
  (n) => Boolean(n.name)
);

interface NeighborhoodRates {
  name: string;
  population: number;
  sewerPct: number | null;
  sewerNum: number;
  sewerDen: number;
  noTreePct: number | null;
  noTreeNum: number;
  noTreeDen: number;
  medianIncomeBRL: number | null;
}

const NEIGHBORHOOD_RATES: NeighborhoodRates[] = NEIGHBORHOODS.map((n) => {
  const sewDen = n.sewer?.householdDenominator ?? 0;
  const sewNum = (n.sewer?.householdCounts?.V00309 ?? 0) + (n.sewer?.householdCounts?.V00310 ?? 0);
  const sewerPct = sewDen > 0 ? Number(((sewNum / sewDen) * 100).toFixed(1)) : null;

  const treeDen = n.surroundings?.denominatorResidents ?? 0;
  const noTreeNum = n.surroundings?.counts?.v05200_v05230 ?? 0;
  const noTreePct = treeDen > 0 ? Number(((noTreeNum / treeDen) * 100).toFixed(1)) : null;

  return {
    name: n.name,
    population: n.population ?? 0,
    sewerPct,
    sewerNum: sewNum,
    sewerDen: sewDen,
    noTreePct,
    noTreeNum,
    noTreeDen: treeDen,
    medianIncomeBRL: n.income?.medianMonthlyNominalBRL ?? null
  };
});

// Verified totals from public/data/saude/volta-redonda-saude-coletiva.json (81 months: 2020-01..2026-09)
const VERIFIED_ASTHMA_SERIES = [
  { year: "2020", publishedCases: 28, publishedMonths: 3, note: "9 meses suprimidos (<5 casos)" },
  { year: "2021", publishedCases: 103, publishedMonths: 7, note: "5 meses suprimidos" },
  { year: "2022", publishedCases: 205, publishedMonths: 12, note: "12 meses publicados" },
  { year: "2023", publishedCases: 166, publishedMonths: 9, note: "3 meses suprimidos" },
  { year: "2024", publishedCases: 146, publishedMonths: 10, note: "2 meses suprimidos" },
  { year: "2025", publishedCases: 120, publishedMonths: 9, note: "Provisório SUS (3 meses suprimidos)" },
  { year: "2026 (jan–set)", publishedCases: 95, publishedMonths: 7, note: "Provisório SUS (2 meses suprimidos)" }
];

// Verified summary from public/data/saude/volta-redonda-cnes-estrutura.json (1.227 records)
const VERIFIED_CNES_PUBLIC_TOP = [
  { neighborhood: "Aterrado", publicAdmin: 12, ubs: 1, urgency: 1, totalFacilities: 84 },
  { neighborhood: "Conforto", publicAdmin: 9, ubs: 1, urgency: 1, totalFacilities: 24 },
  { neighborhood: "Retiro", publicAdmin: 6, ubs: 3, urgency: 2, totalFacilities: 52 },
  { neighborhood: "Vila Mury", publicAdmin: 6, ubs: 2, urgency: 0, totalFacilities: 21 },
  { neighborhood: "Voldac", publicAdmin: 5, ubs: 0, urgency: 0, totalFacilities: 7 },
  { neighborhood: "N. S. das Graças", publicAdmin: 4, ubs: 0, urgency: 0, totalFacilities: 12 }
];

const SYNONYM_MAP: Array<[string, string]> = [
  ["nossa senhora das gracas", "n. s. das gracas"],
  ["vila santa cecilia", "vila santa cecilia"],
  ["santa cecilia", "vila santa cecilia"],
  ["arvore", "arborizacao"],
  ["arvores", "arborizacao"],
  ["esgoto", "saneamento"],
  ["agua", "saneamento"],
  ["lixo", "saneamento"],
  ["ubs", "unidades de saude"],
  ["upa", "unidades de saude"],
  ["hospital", "unidades de saude"],
  ["posto de saude", "unidades de saude"],
  ["clinica", "unidades de saude"],
  ["cnes", "unidades de saude"],
  ["poluicao", "qualidade do ar"],
  ["fumaca", "qualidade do ar"],
  ["poeira", "qualidade do ar"],
  ["pm10", "qualidade do ar"],
  ["pm2.5", "qualidade do ar"],
  ["pm25", "qualidade do ar"],
  ["doencas respiratorias", "respiratorio"],
  ["respiratorias", "respiratorio"],
  ["internacoes", "internacao"],
  ["pneumonia", "respiratorio"],
  ["bronquite", "respiratorio"]
];

function detectNeighborhoodInQuery(normalizedQuery: string): string | null {
  const exact = normalizeCanonicalNeighborhood(normalizedQuery);
  if (exact) return exact;

  // Match longest canonical neighborhood name inside query to prevent partial false matches
  const sortedNames = [...VOLTA_REDONDA_NEIGHBORHOOD_NAMES].sort((a, b) => b.length - a.length);
  for (const name of sortedNames) {
    const ascii = normalizeAsciiKey(name);
    if (normalizedQuery.includes(ascii)) return name;
  }
  if (normalizedQuery.includes("santa cecilia")) return "Vila Santa Cecília";
  if (normalizedQuery.includes("nossa senhora das gracas")) return "N. S. das Graças";
  return null;
}

function normalizeQueryWithSynonyms(raw: string): string {
  let norm = normalizeAsciiKey(raw);
  for (const [alias, canonical] of SYNONYM_MAP) {
    if (norm.includes(alias)) {
      norm += ` ${canonical}`;
    }
  }
  return norm;
}

function getStationPmSummary() {
  const stations = ["69", "70", "71"];
  return stations.map((id) => {
    const rows = PARTICULATE_TIMELINE.filter((r) => r.station_id === id);
    const pm10Who = rows.filter((r) => r.pollutant === "PM10").reduce((s, r) => s + r.exceedances_who, 0);
    const pm25Who = rows.filter((r) => r.pollutant === "PM2.5").reduce((s, r) => s + r.exceedances_who, 0);
    const name = rows[0]?.station_name ?? id;
    return { id, name, pm10Who, pm25Who };
  });
}

export function askSemear(rawQuery: string): AskSemearResponse {
  const query = rawQuery.trim();
  const norm = normalizeQueryWithSynonyms(query);
  const matchedNeighborhood = detectNeighborhoodInQuery(norm);

  if (!query) {
    return {
      query,
      classification: "parcial",
      classificationLabel: "Consulta vazia",
      intentId: "empty",
      headline: "Digite ou escolha uma pergunta sobre Volta Redonda",
      directAnswer:
        "Você pode perguntar sobre qualidade do ar, saneamento e arborização dos 58 bairros, internações por asma ou doenças respiratórias, rede de saúde (CNES) ou cruzamentos exploratórios.",
      evidencePoints: [
        "3 estações oficiais INEA (série histórica) + 3 estações UFF/Aurassure (cobertura operacional)",
        "58 bairros oficiais do Censo IBGE 2022 e 81 meses contínuos de internações SUS (2020–2026)"
      ],
      visualRows: [],
      matchedNeighborhood: null,
      provenance: {
        source: "Catálogo integrado SEMEAR (INEA, UFF/Aurassure, IBGE 2022, DATASUS)",
        period: "2020–2026",
        scale: "Município, bairros e estações",
        limitations: "Cada tema obedece a escala e metodologia próprias; perguntas sem dados compatíveis são sinalizadas como incompatíveis."
      },
      actions: [{ label: "Explorar no Atlas Vivo", href: "/atlas?modo=explorar", primary: true }]
    };
  }

  // 1. Causal / individual diagnosis / forecast / unreleased UFF concentration traps -> INCOMPATÍVEL
  const isIndividualCausalTrap =
    /\b(causou|causa|culpa|provocou|explica minha|meu diagnostico|minha doenca)\b/.test(norm) ||
    /\b(previsao|amanha|proxima semana)\b/.test(norm) ||
    (/\buff\b/.test(norm) && /\b(concentracao|pm10|pm2|micrograma|tempo real)\b/.test(norm));

  if (isIndividualCausalTrap) {
    return {
      query,
      classification: "incompativel",
      classificationLabel: "Incompatível com os dados públicos",
      intentId: "incompatible-causal-or-unvalidated",
      headline: "Os dados disponíveis não permitem provar causalidade individual nem exibir concentrações não homologadas",
      directAnswer:
        "Séries ecológicas municipais (SIH-SUS) e estações pontuais (INEA) não comprovam causa individual de adoecimento, e a rede UFF/Aurassure ainda não publica concentrações homologadas nem previsões meteorológicas futuras.",
      evidencePoints: [
        "Correlação ecológica no município sofre influência simultânea de sazonalidade de inverno, circulação viral e exposição ocupacional.",
        "Para a rede UFF/Aurassure, somente cobertura operacional de envio (%), datas e endereços de referência são divulgados publicamente."
      ],
      visualRows: [],
      matchedNeighborhood,
      provenance: {
        source: "Governança Científica SEMEAR (REL-34-E e portão metodológico UFF)",
        period: "2020–2026",
        scale: "Municipal (SIH-SUS) vs. pontual (estações INEA)",
        limitations: "Não substitui avaliação clínica nem comprova nexo causal individual."
      },
      actions: [
        { label: "Ler limites em Ambiente e Saúde (REL-34-E)", href: "/conhecimento/ambiente-e-saude-exploratorio", primary: true },
        { label: "Ver situação operacional UFF", href: "/dados" }
      ]
    };
  }

  // 2. Poluição + doenças respiratórias (REL-34-E)
  const asksAirHealthCross =
    (norm.includes("qualidade do ar") || norm.includes("poluicao")) &&
    (norm.includes("respiratorio") || norm.includes("asma") || norm.includes("internacao") || norm.includes("saude"));

  if (asksAirHealthCross) {
    return {
      query,
      classification: "parcial",
      classificationLabel: "Parcialmente respondível (análise exploratória)",
      intentId: "air-health-exploratory",
      headline: "O que sabemos ao comparar poluição do ar e internações respiratórias",
      directAnswer:
        "Os dados mostram 12.069 internações respiratórias pelo SUS (jan/2020–set/2026) e 304 estação-dias de PM10 / 466 de PM2.5 acima da referência OMS 2021 nas 3 estações INEA — porém fatores sazonais e virais impedem afirmar causalidade direta.",
      evidencePoints: [
        "Picos respiratórios concentram-se no outono/inverno (ex.: mai/2025 com 341 AIHs em registro provisório), período também de menor dispersão atmosférica.",
        "As séries têm escalas diferentes: internações cobrem todo o município (residência), enquanto estações INEA medem pontos específicos (Belmonte, Retiro e Santa Cecília)."
      ],
      visualTitle: "Estação-dias acima da referência OMS 2021 por estação INEA (2020–2026)",
      visualRows: getStationPmSummary().map((s) => ({
        label: `${s.name} (PM10 / PM2.5)`,
        value: s.pm10Who + s.pm25Who,
        displayValue: `${s.pm10Who} PM10 · ${s.pm25Who} PM2.5`,
        unit: "estação-dias",
        note: "Unidade soma estações"
      })),
      matchedNeighborhood,
      provenance: {
        source: "INEA Dados Abertos + DATASUS SIH-SUS (Estudo REL-34-E)",
        period: "2020–2026 (SIH-SUS até 2026-09)",
        scale: "Estações fixas INEA vs. município de residência",
        limitations: "Correlação ecológica exploratória; 21 meses recentes do SIH-SUS são provisórios."
      },
      actions: [
        { label: "Abrir narrativa interativa (Aprender)", href: "/conhecimento/ambiente-e-saude-exploratorio", primary: true },
        { label: "Explorar no Atlas Vivo", href: "/atlas?modo=explorar&indicador=sih_respiratorias" }
      ]
    };
  }

  // 3. Internações por asma / doenças respiratórias (SIH-SUS)
  if (norm.includes("asma") || norm.includes("respiratorio") || norm.includes("internacao")) {
    const study = STUDY_CATALOG.find((s) => s.slug === "internacoes-respiratorias")!;
    return {
      query,
      classification: "parcial",
      classificationLabel: "Parcialmente respondível (supressão estatística < 5 casos)",
      intentId: "asthma-and-respiratory",
      headline: "Internações por asma (CID J45–J46) e respiratórias (J00–J99) no SUS",
      directAnswer:
        "No recorte específico de asma (J45–J46), 57 dos 81 meses têm contagem publicada (pico anual divulgado de 205 internações em 2022 e 95 entre jan–set/2026), enquanto 23 meses sofrem supressão estatística para proteger sigilo (< 5 casos). No total respiratório (J00–J99), foram 12.069 internações contínuas em 81 meses.",
      evidencePoints: [
        "Asma publicada por ano: 2020 (28 em 3m), 2021 (103 em 7m), 2022 (205 em 12m), 2023 (166 em 9m), 2024 (146 em 10m), 2025 (120 em 9m) e jan–set/2026 (95 em 7m).",
        "Os 21 meses mais recentes (2025–2026) são registros provisórios do SIH-SUS, sujeitos a revisão retroativa; não há desagregação oficial por bairro no dado público."
      ],
      visualTitle: "Internações por asma em meses publicados (contagens não suprimidas)",
      visualRows: VERIFIED_ASTHMA_SERIES.map((row) => ({
        label: row.year,
        value: row.publishedCases,
        displayValue: `${row.publishedCases} AIH (${row.publishedMonths}m)`,
        unit: "internações",
        note: row.note
      })),
      matchedNeighborhood,
      provenance: {
        source: "DATASUS SIH-SUS (Município de residência: Volta Redonda 330630)",
        period: "jan/2020 a set/2026 (81 meses)",
        scale: "Municipal (sem estratificação pública por bairro)",
        limitations: "23 meses de asma suprimidos por privacidade; 21 meses recentes provisórios; abrange somente rede SUS."
      },
      actions: [
        { label: "Ver gráfico e tabela em Saúde", href: "/saude?aba=internacoes&indicador=sih_respiratorias", primary: true },
        { label: `Ler estudo ${study.code}`, href: `/conhecimento/${study.slug}` }
      ]
    };
  }

  // 4. Unidades de saúde (CNES)
  if (norm.includes("unidades de saude")) {
    return {
      query,
      classification: "respondivel",
      classificationLabel: "Respondível com dados oficiais CNES",
      intentId: "health-facilities-cnes",
      headline: "Rede assistencial cadastrada no CNES em Volta Redonda (1.227 registros)",
      directAnswer:
        "Volta Redonda soma 1.227 estabelecimentos no CNES (1.119 ativos e 108 desabilitados), sendo 115 da administração pública (incluindo 52 UBS/postos, 3 UPAs/pronto-socorro e 19 hospitais no município) — com maior concentração administrativa pública em Aterrado (12), Conforto (9), Retiro (6) e Vila Mury (6).",
      evidencePoints: [
        "Dos 1.227 cadastros totais, 814 são consultórios isolados e 140 declaram atendimento ambulatorial SUS.",
        "Cadastro administrativo no CNES comprova registro formal e localização de referência, mas não equivale a oferta efetiva de vagas ou tempo de espera."
      ],
      visualTitle: "Bairros com mais estabelecimentos da administração pública (CNES)",
      visualRows: VERIFIED_CNES_PUBLIC_TOP.map((row) => ({
        label: row.neighborhood,
        value: row.publicAdmin,
        displayValue: `${row.publicAdmin} públicos (${row.totalFacilities} totais)`,
        unit: "estabelecimentos",
        note: `${row.ubs} UBS/posto · ${row.urgency} urgência/hospital`
      })),
      matchedNeighborhood,
      provenance: {
        source: "Ministério da Saúde — API Dados Abertos CNES",
        period: "Extração verificada (corte 2025/2026)",
        scale: "Estabelecimentos georreferenciados (97,2%) e bairro IBGE (83,5% exato)",
        limitations: "Registro cadastral não mede capacidade instalada em uso, equipes ativas ou tempo de fila."
      },
      actions: [
        { label: "Explorar estabelecimentos em Saúde", href: "/saude?aba=rede&indicador=cnes", primary: true },
        { label: "Ler estudo REL-34-D", href: "/conhecimento/rede-assistencial-cnes" }
      ]
    };
  }

  // 5. Específico de bairro (saneamento, arborização, renda, estação)
  if (matchedNeighborhood) {
    const rec = NEIGHBORHOOD_RATES.find((n) => n.name === matchedNeighborhood);
    const nEntityId = getNeighborhoodEntityId(matchedNeighborhood);
    const relatedStations = nEntityId
      ? getRelatedEntities(nEntityId)
          .filter((r) => r.entity.type === "station")
          .map((r) => r.entity.label)
      : [];

    if (rec) {
      return {
        query,
        classification: "respondivel",
        classificationLabel: "Respondível (Censo IBGE 2022)",
        intentId: "neighborhood-profile",
        headline: `${rec.name}: retrato territorial oficial (Censo IBGE 2022)`,
        directAnswer: `${rec.name} registra ${rec.population.toLocaleString("pt-BR")} moradores, ${
          rec.sewerPct !== null ? `${rec.sewerPct}% dos domicílios em rede geral/pluvial ou fossa ligada à rede (${rec.sewerNum.toLocaleString("pt-BR")}/${rec.sewerDen.toLocaleString("pt-BR")})` : "sem denominador válido de esgoto"
        } e ${
          rec.noTreePct !== null ? `${rec.noTreePct}% dos moradores em face de quadra sem árvores na via` : "sem leitura de arborização"
        }${rec.medianIncomeBRL ? `, com rendimento nominal mediano de R$ ${rec.medianIncomeBRL.toLocaleString("pt-BR")}` : ""}.`,
        evidencePoints: [
          relatedStations.length > 0
            ? `Monitoramento associado no grafo territorial: ${relatedStations.join("; ")}.`
            : "Este bairro não sedia estação automática própria no momento; o monitoramento oficial cobre Belmonte, Retiro e Vila Santa Cecília.",
          "Rede geral ou pluvial no IBGE não distingue ligação regular de coleta sem tratamento efetivo de efluentes."
        ],
        visualTitle: `Indicadores censitários de ${rec.name}`,
        visualRows: [
          ...(rec.sewerPct !== null
            ? [
                {
                  label: "Rede geral / fossa ligada (esgoto)",
                  value: rec.sewerPct,
                  displayValue: `${rec.sewerPct}%`,
                  unit: "% domicílios",
                  note: `${rec.sewerNum}/${rec.sewerDen} domicílios`
                }
              ]
            : []),
          ...(rec.noTreePct !== null
            ? [
                {
                  label: "Moradores sem árvores na face da via",
                  value: rec.noTreePct,
                  displayValue: `${rec.noTreePct}%`,
                  unit: "% moradores",
                  note: `${rec.noTreeNum}/${rec.noTreeDen} moradores`
                }
              ]
            : [])
        ],
        matchedNeighborhood: rec.name,
        provenance: {
          source: "IBGE Censo Demográfico 2022 (Domicílios e Entorno)",
          period: "Referência Censo 2022",
          scale: "Bairro oficial IBGE (3306305)",
          limitations: "Cobertura censitária não comprova tratamento de esgoto nem qualidade ambiental da arborização."
        },
        actions: [
          { label: `Abrir ${rec.name} no Atlas Vivo`, href: `/atlas?modo=explorar&bairro=${encodeURIComponent(rec.name)}&tema=territorio`, primary: true },
          { label: "Comparar com outro bairro", href: `/territorios?bairro=${encodeURIComponent(rec.name)}` }
        ]
      };
    }
  }

  // 6. Ranking de saneamento / esgoto / desigualdades urbanas
  if (norm.includes("saneamento") || norm.includes("desigualdade") || norm.includes("arborizacao") || norm.includes("renda")) {
    const validSewer = NEIGHBORHOOD_RATES.filter((n) => typeof n.sewerPct === "number").sort(
      (a, b) => (a.sewerPct ?? 100) - (b.sewerPct ?? 100)
    );
    const below90 = validSewer.filter((n) => (n.sewerPct ?? 100) < 90);
    const lowest6 = validSewer.slice(0, 6);

    return {
      query,
      classification: "respondivel",
      classificationLabel: "Respondível (Censo IBGE 2022 — 58 bairros)",
      intentId: "sanitation-inequality-ranking",
      headline: "Bairros com menor cobertura declarada de rede de esgoto em Volta Redonda",
      directAnswer: `Nos 58 bairros oficiais do Censo 2022, ${below90.length} bairros estão abaixo de 90% de domicílios em rede geral/pluvial ou fossa ligada à rede — destacando-se ${lowest6
        .slice(0, 3)
        .map((n) => `${n.name} (${n.sewerPct}%)`)
        .join(", ")}.`,
      evidencePoints: [
        "31 dos 58 bairros também registram 40% ou mais dos moradores sem árvores na face da via.",
        "A mediana nominal de rendimento varia de R$ 1.212 (Belo Horizonte) a R$ 6.000 (Jardim Suíça)."
      ],
      visualTitle: "Menor percentual em rede geral / fossa ligada à rede (IBGE 2022)",
      visualRows: lowest6.map((n) => ({
        label: n.name,
        value: n.sewerPct ?? 0,
        displayValue: `${n.sewerPct}%`,
        unit: "% domicílios",
        note: `${n.sewerNum}/${n.sewerDen} domicílios`
      })),
      matchedNeighborhood: null,
      provenance: {
        source: "IBGE Censo 2022 — Estudo REL-34-C",
        period: "Censo 2022 (Universos de domicílios e moradores)",
        scale: "58 bairros oficiais de Volta Redonda",
        limitations: "Categoria de ligação à rede não atesta tratamento efetivo dos efluentes nem obras após 2022."
      },
      actions: [
        { label: "Explorar ranking no Atlas Vivo", href: "/atlas?modo=explorar&indicador=saneamento&tema=territorio", primary: true },
        { label: "Ler estudo REL-34-C", href: "/conhecimento/desigualdades-territoriais" }
      ]
    };
  }

  // 7. Monitoramento do ar (INEA + UFF/Aurassure)
  if (norm.includes("qualidade do ar") || norm.includes("monitoramento") || norm.includes("estacao") || norm.includes("inea")) {
    const stations = getStationPmSummary();
    return {
      query,
      classification: "parcial",
      classificationLabel: "Parcialmente respondível (série histórica oficial + coleta operacional)",
      intentId: "air-monitoring-status",
      headline: "Situação do monitoramento da qualidade do ar em Volta Redonda",
      directAnswer:
        "Há duas frentes complementares mantidas separadas por rigor metodológico: (1) o Radar INEA consolida séries históricas oficiais de 3 estações (Belmonte, Retiro e Santa Cecília, somando 304 estação-dias PM10 e 466 PM2.5 acima da referência OMS 2021 entre 2020 e 2026); (2) a rede universitária UFF/Aurassure acompanha 3 estações (UFF, IFRJ e CRIAAD) apenas em cobertura operacional (%), sem concentrações homologadas publicadas.",
      evidencePoints: [
        "Radar INEA não é monitoramento em tempo real minuto a minuto: consolida lotes históricos oficiais com sinalização transparente de lacunas.",
        "Estação-dia soma cada estação em um dia específico acima da referência e não equivale a dias distintos do calendário."
      ],
      visualTitle: "Episódios históricos acima da referência OMS 2021 por estação INEA",
      visualRows: stations.map((s) => ({
        label: s.name,
        value: s.pm10Who + s.pm25Who,
        displayValue: `${s.pm10Who} PM10 · ${s.pm25Who} PM2.5`,
        unit: "estação-dias",
        note: "Série consolidada 2020–2026"
      })),
      matchedNeighborhood: null,
      provenance: {
        source: "INEA Dados Abertos RJ (Radar INEA) e Rede UFF/Aurassure (Estudo REL-34-A)",
        period: "2020–2026 (INEA) · Janela operacional 24h (UFF)",
        scale: "Estações pontuais em Volta Redonda",
        limitations: "Cobertura operacional da rede UFF não representa qualidade do ar nem substitui concentrações validadas."
      },
      actions: [
        { label: "Abrir Central Ambiental", href: "/ambiente?tema=ar&indicador=pm10", primary: true },
        { label: "Ver coleta operacional UFF", href: "/dados" },
        { label: "Ler estudo REL-34-A", href: "/conhecimento/qualidade-do-ar" }
      ]
    };
  }

  // Fallback transparente sem inventar resposta
  return {
    query,
    classification: "parcial",
    classificationLabel: "Consulta fora dos temas estruturados — veja opções compatíveis",
    intentId: "fallback-guided",
    headline: `Não encontramos um cruzamento automático completo para "${query}"`,
    directAnswer:
      "O motor Pergunte ao SEMEAR responde apenas a partir de bases verificadas (INEA, UFF/Aurassure, IBGE Censo 2022 e DATASUS SIH-SUS/CNES). Experimente consultar por um bairro de Volta Redonda ou pelos 5 grandes temas de monitoramento.",
    evidencePoints: [
      "Temas com cobertura direta: qualidade do ar, saneamento e arborização por bairro, internações respiratórias e asma (SUS) e estabelecimentos de saúde (CNES)."
    ],
    visualRows: [],
    matchedNeighborhood: null,
    provenance: {
      source: "Catálogo estruturado SEMEAR",
      period: "2020–2026",
      scale: "Volta Redonda (IBGE 3306305)",
      limitations: "Respostas são bloqueadas contra alucinação quando a pergunta exige fonte externa não integrada."
    },
    actions: [
      { label: "Buscar em todo o portal", href: `/buscar?q=${encodeURIComponent(query)}`, primary: true },
      { label: "Explorar no Atlas Vivo", href: "/atlas?modo=explorar" }
    ]
  };
}
