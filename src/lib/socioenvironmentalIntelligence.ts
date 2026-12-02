import {
  SCIENTIFIC_INDICATOR_CATALOG,
  getIndicatorById,
  type ScientificIndicatorSpec,
} from "../data/scientific/indicatorCatalog.ts";
import { SMALL_CELL_SUPPRESSION_THRESHOLD } from "./collectiveHealthContracts.ts";
import {
  evaluateEpidemiologicalDiagnostics,
  exploratoryMonthlyAssociation,
  type MonthlyEnvironmentRow,
  type MonthlyHealthRow,
} from "./healthEnvironmentIntegration.ts";
import { lagOneAutocorrelation } from "./scientificIntegration.ts";
import type { NeighborhoodAgeProfile, TerritoryAtlasRecord } from "./territorialComparison.ts";

export type TemporalScale = "hourly" | "daily" | "monthly" | "annual" | "census_snapshot";
export type GeographicScale = "point_station" | "neighborhood" | "municipality" | "wide_grid";
export type MethodologicalNature = "measured" | "modeled" | "inferred";
export type PopulationScale = "none" | "residents_neighborhood" | "residents_municipality" | "sus_aih_events";

export interface DomainIndicatorContract {
  id: string;
  label: string;
  domain: "qualidade-ar" | "meteorologia" | "territorio-socioambiental" | "saude-exposicao";
  temporalScale: TemporalScale;
  geographicScale: GeographicScale;
  methodologicalNature: MethodologicalNature;
  populationScale: PopulationScale;
  periodStart: string;
  periodEnd: string;
  coveragePct: number | null;
}

export type CompatibilityVerdict = "valid" | "exploratory" | "blocked";

export interface CrossDomainCompatibilityResult {
  verdict: CompatibilityVerdict;
  blockedRulesTriggered: string[];
  reasons: string[];
  requiredSafeguards: string[];
}

export const PRIORITY_RESEARCH_QUESTIONS: ReadonlyArray<{
  id: string;
  title: string;
  focus: "territorial" | "monitoring_gaps" | "health_trends" | "env_health" | "evidence_limits";
  guidance: string;
}> = [
  {
    id: "q-territorial-inequalities",
    title: "Quais desigualdades socioambientais são observáveis entre os bairros?",
    focus: "territorial",
    guidance: "Compara renda mediana (não aditiva), saneamento, arborização e estrutura etária entre os 58 bairros do Censo 2022 sem criar índices compostos arbitrários.",
  },
  {
    id: "q-monitoring-gaps",
    title: "Onde existem lacunas importantes de monitoramento?",
    focus: "monitoring_gaps",
    guidance: "Identifica bairros com vulnerabilidade demográfica ou de infraestrutura que não possuem estação oficial fixa do INEA ou apresentam baixa cobertura horária.",
  },
  {
    id: "q-respiratory-trends",
    title: "Como evoluem os indicadores respiratórios ao longo do tempo?",
    focus: "health_trends",
    guidance: "Analisa os 81 meses reais do SIH-SUS (2020-01 a 2026-09) para residentes em Volta Redonda, separando meses consolidados, provisórios, suprimidos (< 5) e ausentes.",
  },
  {
    id: "q-env-health-patterns",
    title: "Quais padrões ambientais e epidemiológicos merecem investigação adicional?",
    focus: "env_health",
    guidance: "Cruza séries mensais de PM10/PM2.5 do INEA com internações respiratórias municipais apenas quando há compatibilidade temporal e cobertura suficiente (≥ 24 meses).",
  },
  {
    id: "q-sufficient-evidence",
    title: "Quais hipóteses possuem evidências suficientes?",
    focus: "evidence_limits",
    guidance: "Distingue fatos medidos com proveniência verificável de associações ecológicas exploratórias sujeitas a sazonalidade e múltiplas comparações.",
  },
  {
    id: "q-non-conclusive",
    title: "Quais informações ainda não permitem conclusões?",
    focus: "evidence_limits",
    guidance: "Explicita o que está bloqueado cientificamente: atribuição de saúde municipal a bairros, exposição individual a partir de estação pontual e séries SIM/circ_age indisponíveis.",
  },
];

export const OFFICIAL_STATION_NEIGHBORHOODS: ReadonlyArray<{
  stationId: string;
  stationName: string;
  exactNormalizedNeighborhood: string;
}> = [
  { stationId: "69", stationName: "VR - Belmonte (INEA)", exactNormalizedNeighborhood: "belmonte" },
  { stationId: "70", stationName: "VR - Retiro (INEA)", exactNormalizedNeighborhood: "retiro" },
  { stationId: "71", stationName: "VR - Santa Cecília (INEA)", exactNormalizedNeighborhood: "vila santa cecilia" },
];

function periodsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * Contrato executável de compatibilidade entre domínios científicos.
 * Distingue explicitamente cruzamentos válidos, exploratórios e bloqueados.
 */
export function evaluateCrossDomainCompatibility(
  a: DomainIndicatorContract,
  b: DomainIndicatorContract
): CrossDomainCompatibilityResult {
  const blockedRulesTriggered: string[] = [];
  const reasons: string[] = [];
  const requiredSafeguards: string[] = [];

  const isHealth = (c: DomainIndicatorContract) => c.domain === "saude-exposicao";
  const isAir = (c: DomainIndicatorContract) => c.domain === "qualidade-ar";

  // Regra 1: Nunca atribuir dados municipais de saúde a bairros individuais
  if (
    (isHealth(a) && a.geographicScale === "municipality" && b.geographicScale === "neighborhood") ||
    (isHealth(b) && b.geographicScale === "municipality" && a.geographicScale === "neighborhood")
  ) {
    blockedRulesTriggered.push("ecological_fallacy_municipal_health_to_neighborhood");
    reasons.push("Bloqueado: dados epidemiológicos municipais (SIH-SUS/SIM) não podem ser atribuídos ou desagregados para bairros individuais.");
  }

  // Regra 2: Estação pontual de qualidade do ar não representa exposição uniforme de bairro/indivíduo
  if (
    (isAir(a) && a.geographicScale === "point_station" && b.geographicScale === "neighborhood") ||
    (isAir(b) && b.geographicScale === "point_station" && a.geographicScale === "neighborhood")
  ) {
    blockedRulesTriggered.push("point_station_not_uniform_territory_exposure");
    reasons.push("Bloqueado como exposição direta: medições pontuais de estação fixa não equivalem a concentração uniforme no bairro nem a exposição individual.");
  }

  // Regra 3: Sobreposição temporal (exceto retrato censitário estático usado apenas como contexto estrutural)
  const involvesCensus = a.temporalScale === "census_snapshot" || b.temporalScale === "census_snapshot";
  if (!involvesCensus && !periodsOverlap(a.periodStart, a.periodEnd, b.periodStart, b.periodEnd)) {
    blockedRulesTriggered.push("no_temporal_overlap");
    reasons.push(`Bloqueado: períodos sem sobreposição temporal (${a.periodStart}..${a.periodEnd} vs ${b.periodStart}..${b.periodEnd}).`);
  }

  // Regra 4: Cobertura mínima observada (< 60% bloqueia associação quantitativa)
  if ((a.coveragePct !== null && a.coveragePct < 60) || (b.coveragePct !== null && b.coveragePct < 60)) {
    blockedRulesTriggered.push("insufficient_coverage_below_60pct");
    reasons.push("Bloqueado: cobertura observada inferior a 60% compromete a representatividade temporal da série.");
  }

  // Regra 5: Diferença de cadência temporal sem agregação explícita
  if (!involvesCensus && a.temporalScale !== b.temporalScale) {
    blockedRulesTriggered.push("mismatched_temporal_cadence");
    reasons.push(`Bloqueado: escalas temporais incompatíveis (${a.temporalScale} vs ${b.temporalScale}) sem etapa explícita de agregação e auditoria de cobertura.`);
  }

  if (blockedRulesTriggered.length > 0) {
    return {
      verdict: "blocked",
      blockedRulesTriggered,
      reasons,
      requiredSafeguards: [
        "Rever escala geográfica, temporal ou populacional antes de qualquer cruzamento quantitativo.",
        "Documentar a limitação metodológica sem imputar valores ausentes.",
      ],
    };
  }

  // Cruzamento válido direto: mesmo domínio, mesma escala geográfica, mesma natureza metodológica
  if (
    a.domain === b.domain &&
    a.geographicScale === b.geographicScale &&
    a.methodologicalNature === b.methodologicalNature &&
    a.populationScale === b.populationScale
  ) {
    return {
      verdict: "valid",
      blockedRulesTriggered: [],
      reasons: ["Compatibilidade direta: mesmo domínio, mesma escala geográfica, temporal e natureza metodológica."],
      requiredSafeguards: [
        "Preservar denominadores e unidades originais em toda comparação.",
        "Não somar categorias sobrepostas nem medianas censitárias.",
      ],
    };
  }

  // Cruzamento exploratório (ex.: qualidade do ar mensal × SIH-SUS mensal municipal)
  reasons.push("Compatibilidade exploratória: cruzamento ecológico entre domínios ou escalas distintas permitido apenas para geração de hipóteses.");
  requiredSafeguards.push(
    "Declarar explicitamente que correlação ecológica não estabelece causalidade.",
    "Controlar sazonalidade, autocorrelação lag-1 e múltiplas comparações (ex.: Bonferroni nas defasagens 0–3 meses).",
    "Listar confundidores (circulação viral, temperatura/umidade, variação demográfica e faturamento AIH)."
  );
  if (a.populationScale === "sus_aih_events" || b.populationScale === "sus_aih_events") {
    requiredSafeguards.push(`Manter supressão de células pequenas (< ${SMALL_CELL_SUPPRESSION_THRESHOLD} casos) sem converter ausências em zero.`);
  }

  return {
    verdict: "exploratory",
    blockedRulesTriggered: [],
    reasons,
    requiredSafeguards,
  };
}

export interface NeighborhoodSocioenvironmentalProfile {
  code: string;
  name: string;
  population: number | null;
  incomeMedianBRL: number | null;
  waterNetworkPct: number | null;
  sewerNetworkPct: number | null;
  wasteCollectedPct: number | null;
  noTreesPct: number | null;
  pavingPct: number | null;
  lightingPct: number | null;
  sidewalkPct: number | null;
  children0to4Pct: number | null;
  elderly60PlusPct: number | null;
  hasOfficialAirStation: boolean;
  stationNames: string[];
  monitoringGapFlag: boolean;
  inequalitySignals: string[];
}

function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function pct(num: number | null | undefined, den: number | null | undefined): number | null {
  if (typeof num !== "number" || typeof den !== "number" || den <= 0) return null;
  return Number(((num / den) * 100).toFixed(1));
}

function medianOf(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Constrói perfis socioambientais objetivos dos bairros de Volta Redonda
 * sem criar rankings arbitrários nem índices compostos sem fundamentação.
 */
export function buildNeighborhoodSocioenvironmentalProfiles(
  neighborhoods: readonly TerritoryAtlasRecord[],
  ageProfilesByCode?: Record<string, NeighborhoodAgeProfile>
): {
  profiles: NeighborhoodSocioenvironmentalProfile[];
  municipalMedianIncomeOfNeighborhoods: number | null;
  monitoredNeighborhoodCount: number;
  unmonitoredNeighborhoodCount: number;
  methodologicalNote: string;
} {
  const incomes = neighborhoods
    .map((n) => n.income.medianMonthlyNominalBRL)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const medIncome = medianOf(incomes);

  const profiles: NeighborhoodSocioenvironmentalProfile[] = neighborhoods.map((n) => {
    const prof = ageProfilesByCode?.[n.code];
    const wasteNum =
      n.waste.householdCounts.V00397 === null && n.waste.householdCounts.V00398 === null
        ? null
        : (n.waste.householdCounts.V00397 ?? 0) + (n.waste.householdCounts.V00398 ?? 0);

    const waterNetworkPct = pct(n.water.sourceCounts.V00111, n.water.sourceDenominator);
    const sewerNetworkPct = pct(n.sewer.householdCounts.V00309, n.sewer.householdDenominator);
    const wasteCollectedPct = pct(wasteNum, n.waste.householdDenominator);
    const noTreesPct = pct(n.surroundings.counts.v05200_v05230, n.surroundings.denominatorResidents);
    const pavingPct = pct(n.surroundings.counts.v05206, n.surroundings.denominatorResidents);
    const lightingPct = pct(n.surroundings.counts.v05209, n.surroundings.denominatorResidents);
    const sidewalkPct = pct(n.surroundings.counts.v05221, n.surroundings.denominatorResidents);
    const children0to4Pct = prof ? pct(prof.children0to4, prof.ageUniverse) : null;
    const elderly60PlusPct = prof ? pct(prof.age60Plus, prof.ageUniverse) : null;

    const norm = normalizeName(n.name);
    const stations = OFFICIAL_STATION_NEIGHBORHOODS.filter((s) => norm === s.exactNormalizedNeighborhood).map(
      (s) => s.stationName
    );
    const hasOfficialAirStation = stations.length > 0;

    const inequalitySignals: string[] = [];
    if (medIncome !== null && n.income.medianMonthlyNominalBRL !== null && n.income.medianMonthlyNominalBRL < medIncome) {
      inequalitySignals.push("Rendimento mediano abaixo da mediana dos bairros");
    }
    if (sewerNetworkPct !== null && sewerNetworkPct < 90) {
      inequalitySignals.push("Esgoto em rede geral abaixo de 90%");
    }
    if (noTreesPct !== null && noTreesPct >= 40) {
      inequalitySignals.push("≥ 40% dos moradores em vias sem arborização na face");
    }
    if (pavingPct !== null && pavingPct < 90) {
      inequalitySignals.push("Pavimentação de vias abaixo de 90%");
    }
    if (elderly60PlusPct !== null && elderly60PlusPct >= 20) {
      inequalitySignals.push("Proporção elevada de idosos (≥ 20% com 60+ anos)");
    }
    if (!hasOfficialAirStation) {
      inequalitySignals.push("Sem estação fixa oficial do INEA no bairro (lacuna de monitoramento local)");
    }

    return {
      code: n.code,
      name: n.name,
      population: n.population,
      incomeMedianBRL: n.income.medianMonthlyNominalBRL,
      waterNetworkPct,
      sewerNetworkPct,
      wasteCollectedPct,
      noTreesPct,
      pavingPct,
      lightingPct,
      sidewalkPct,
      children0to4Pct,
      elderly60PlusPct,
      hasOfficialAirStation,
      stationNames: stations,
      monitoringGapFlag: !hasOfficialAirStation,
      inequalitySignals,
    };
  });

  const monitoredNeighborhoodCount = profiles.filter((p) => p.hasOfficialAirStation).length;
  return {
    profiles,
    municipalMedianIncomeOfNeighborhoods: medIncome,
    monitoredNeighborhoodCount,
    unmonitoredNeighborhoodCount: profiles.length - monitoredNeighborhoodCount,
    methodologicalNote:
      "Perfis descritivos baseados exclusivamente em dados medidos do Censo IBGE 2022 e localização de estações oficiais INEA. Não constitui índice composto, ranking de vulnerabilidade nem atribuição de dados municipais de saúde a bairros.",
  };
}

export interface IntegratedEnvHealthResult {
  status: "exploratory_computed" | "blocked";
  blockReasons: string[];
  pollutant: "PM10" | "PM2.5";
  healthGroupLabel: string;
  stationName: string;
  suppressedMonthsExcluded: number;
  missingMonthsExcluded: number;
  lagResults: Array<{
    lagMonths: number;
    validPairs: number;
    spearmanRho: number | null;
    approximateTwoSidedP: number | null;
    bonferroniThreshold: number;
    passesBonferroniExploratory: boolean;
  }>;
  diagnostics: ReturnType<typeof evaluateEpidemiologicalDiagnostics>;
  healthAutocorrLag1: { nPairs: number; r1: number | null };
  envAutocorrLag1: { nPairs: number; r1: number | null };
  confounders: string[];
  alternativeExplanations: string[];
  causalDisclaimer: string;
}

/**
 * Aproximação bilateral para teste de significância de Spearman (t = rho * sqrt((n-2)/(1-rho^2)))
 * com aproximação normal para n >= 24. Estritamente exploratória (não prova causalidade).
 */
function approxTwoSidedPFromSpearman(rho: number | null, n: number): number | null {
  if (rho === null || n < 24) return null;
  if (Math.abs(rho) >= 0.999999) return 0.0001;
  const t = Math.abs(rho) * Math.sqrt((n - 2) / (1 - rho * rho));
  // Complementary error function approximation (Abramowitz & Stegun 7.1.26)
  const z = t / Math.SQRT2;
  const p = 1 / (1 + 0.3275911 * z);
  const poly = p * (0.254829592 + p * (-0.284496736 + p * (1.421413741 + p * (-1.453152027 + p * 1.061405429))));
  const erfc = poly * Math.exp(-z * z);
  return Number(Math.max(0.0001, Math.min(1, erfc)).toFixed(4));
}

export function runIntegratedEnvironmentHealthAnalysis(params: {
  healthRows: readonly MonthlyHealthRow[];
  envRows: readonly MonthlyEnvironmentRow[];
  pollutant: "PM10" | "PM2.5";
  healthGroupLabel: string;
  stationName: string;
  minCoveragePct?: number;
}): IntegratedEnvHealthResult {
  const minCov = params.minCoveragePct ?? 75;
  const suppressedMonthsExcluded = params.healthRows.filter((r) => r.suppressed).length;
  const missingMonthsExcluded = params.healthRows.filter((r) => !r.suppressed && r.cases === null).length;

  const lags = [0, 1, 2, 3];
  const bonferroniThreshold = Number((0.05 / lags.length).toFixed(4));

  const lagResults = lags.map((lagMonths) => {
    const res = exploratoryMonthlyAssociation(params.healthRows, params.envRows, lagMonths, minCov);
    const rho = res.allowed && typeof res.spearman === "number" && Number.isFinite(res.spearman) ? res.spearman : null;
    const pVal = approxTwoSidedPFromSpearman(rho, res.pairedMonths);
    return {
      lagMonths,
      validPairs: res.pairedMonths,
      spearmanRho: rho,
      approximateTwoSidedP: pVal,
      bonferroniThreshold,
      passesBonferroniExploratory: pVal !== null && pVal <= bonferroniThreshold,
    };
  });

  const diagnostics = evaluateEpidemiologicalDiagnostics(params.healthRows, params.envRows, 0);
  const healthAutocorrLag1 = lagOneAutocorrelation(params.healthRows.map((r) => (r.suppressed ? null : r.cases)));
  const envAutocorrLag1 = lagOneAutocorrelation(
    params.envRows.map((r) => (r.coveragePct !== null && r.coveragePct >= minCov ? r.value : null))
  );

  const anyComputed = lagResults.some((l) => l.spearmanRho !== null);
  const blockReasons: string[] = [];
  if (!anyComputed) {
    blockReasons.push(
      `Cruzamento bloqueado: número insuficiente de meses válidos simultâneos (mínimo de 24 meses com cobertura ambiental ≥ ${minCov}% e sem supressão epidemiológica).`
    );
  }

  return {
    status: anyComputed ? "exploratory_computed" : "blocked",
    blockReasons,
    pollutant: params.pollutant,
    healthGroupLabel: params.healthGroupLabel,
    stationName: params.stationName,
    suppressedMonthsExcluded,
    missingMonthsExcluded,
    lagResults,
    diagnostics,
    healthAutocorrLag1,
    envAutocorrLag1,
    confounders: [
      "Sazonalidade viral respiratória (influenza, VSR e COVID-19)",
      "Meteorologia (amplitude térmica, inversão térmica, umidade relativa e precipitação)",
      "Mudanças na oferta hospitalar, faturamento AIH e busca por serviços SUS vs rede privada",
      "Envelhecimento etário e exposição ocupacional/tabagismo não captados no dado agregado",
    ],
    alternativeExplanations: [
      "Coincidência sazonal: meses secos de outono/inverno elevam simultaneamente material particulado e infecções virais respiratórias.",
      "Autocorrelação temporal (lag-1) nas duas séries pode inflar correlações de Spearman não ajustadas por séries temporais.",
      "Testar múltiplas defasagens (0 a 3 meses) aumenta a probabilidade de falsos positivos, exigindo ajuste de Bonferroni (α = 0,0125).",
    ],
    causalDisclaimer:
      "Análise ecológica estritamente exploratória sobre contagens municipais de AIH e estação pontual do INEA. Não demonstra causalidade, não representa exposição individual e nunca substitui valores suprimidos ou ausentes por zero.",
  };
}

export interface ReproducibleAnalysisRecord {
  schemaVersion: 1;
  id: string;
  publicationStatus: "local_draft_unpublished";
  generatedAt: string;
  question: string;
  sources: string[];
  parameters: Record<string, string | number | boolean | null>;
  methodology: string[];
  compatibilityVerdict: CompatibilityVerdict;
  resultsSummary: string[];
  limitations: string[];
  counterevidence: string[];
  alternativeHypotheses: string[];
  datasetVersions: Array<{ id: string; versionOrPeriod: string; reference: string }>;
}

export function buildReproducibleAnalysisRecord(input: {
  question: string;
  sources: string[];
  parameters: Record<string, string | number | boolean | null>;
  methodology: string[];
  compatibilityVerdict: CompatibilityVerdict;
  resultsSummary: string[];
  limitations: string[];
  counterevidence: string[];
  alternativeHypotheses: string[];
  datasetVersions: Array<{ id: string; versionOrPeriod: string; reference: string }>;
}): ReproducibleAnalysisRecord {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: `semear-analysis-${now.replace(/[^0-9]/g, "").slice(0, 14)}`,
    publicationStatus: "local_draft_unpublished",
    generatedAt: now,
    ...input,
  };
}

export function exportAnalysisRecordAsMarkdown(rec: ReproducibleAnalysisRecord): string {
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- Nenhum registro informado.");
  const paramsLines = Object.entries(rec.parameters)
    .map(([k, v]) => `- **${k}:** ${v ?? "ausente"}`)
    .join("\n");
  const dsLines = rec.datasetVersions
    .map((d) => `- \`${d.id}\` (${d.versionOrPeriod}) — ${d.reference}`)
    .join("\n");

  return [
    `# Registro Reproduzível de Análise Socioambiental — SEMEAR 3.3`,
    ``,
    `- **ID:** \`${rec.id}\``,
    `- **Status:** \`${rec.publicationStatus}\` *(rascunho local não publicado automaticamente)*`,
    `- **Gerado em:** ${rec.generatedAt}`,
    `- **Veredito de Compatibilidade:** \`${rec.compatibilityVerdict}\``,
    ``,
    `## 1. Pergunta Investigativa`,
    rec.question,
    ``,
    `## 2. Fontes e Versões de Datasets`,
    list(rec.sources),
    ``,
    `### Versões registradas`,
    dsLines || "- Nenhuma versão registrada.",
    ``,
    `## 3. Parâmetros`,
    paramsLines || "- Nenhum parâmetro registrado.",
    ``,
    `## 4. Metodologia`,
    list(rec.methodology),
    ``,
    `## 5. Resultados Observados`,
    list(rec.resultsSummary),
    ``,
    `## 6. Limitações`,
    list(rec.limitations),
    ``,
    `## 7. Contraevidências`,
    list(rec.counterevidence),
    ``,
    `## 8. Hipóteses Alternativas`,
    list(rec.alternativeHypotheses),
    ``,
  ].join("\n");
}

export function listCatalogIndicatorsByDomain(
  domain?: ScientificIndicatorSpec["domain"]
): ScientificIndicatorSpec[] {
  if (!domain) return [...SCIENTIFIC_INDICATOR_CATALOG];
  return SCIENTIFIC_INDICATOR_CATALOG.filter((i) => i.domain === domain);
}

export { getIndicatorById };
