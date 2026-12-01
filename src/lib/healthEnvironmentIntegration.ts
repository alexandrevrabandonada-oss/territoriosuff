/**
 * SEMEAR 3.2 — integração exploratória saúde coletiva × ambiente.
 *
 * Funções puras. Nenhum dado de saúde é embutido: as séries entram por arquivos
 * oficiais agregados (ex.: exportações TabNet) fornecidos e validados externamente.
 * Ausência nunca vira zero; células pequenas são suprimidas; nada é causal.
 */
// Espelha SMALL_CELL_SUPPRESSION_THRESHOLD de collectiveHealthContracts.ts (import de valor evitado para
// manter o módulo executável por Node sem extensão; a igualdade é garantida por teste).
export const SMALL_CELL_SUPPRESSION_THRESHOLD = 5;
export const MAX_HEALTH_CSV_BYTES = 256 * 1024;

/** Pesos agregados da População Padrão Mundial da OMS (2000–2025) em 3 estratos compatíveis com o perfil IBGE 2022. */
export const WHO_3GROUP_STANDARD_WEIGHTS = {
  children0to4: 0.0886,
  age5to59: 0.7959,
  age60Plus: 0.1155,
} as const;

export interface MunicipalAgeDenominators {
  neighborhoodCount: number;
  ageUniverseTotal: number;
  children0to4: number;
  age5to59: number;
  age60Plus: number;
  note: string;
}

export function summarizeMunicipalAgeDenominators(
  profiles: Record<string, { ageUniverse: number; children0to4: number; age60Plus: number }>
): MunicipalAgeDenominators {
  let neighborhoodCount = 0;
  let ageUniverseTotal = 0;
  let children0to4 = 0;
  let age60Plus = 0;
  for (const p of Object.values(profiles)) {
    if (!p || !Number.isFinite(p.ageUniverse) || p.ageUniverse <= 0) continue;
    neighborhoodCount++;
    ageUniverseTotal += p.ageUniverse;
    children0to4 += Math.max(0, p.children0to4 || 0);
    age60Plus += Math.max(0, p.age60Plus || 0);
  }
  const age5to59 = Math.max(0, ageUniverseTotal - children0to4 - age60Plus);
  return {
    neighborhoodCount,
    ageUniverseTotal,
    children0to4,
    age5to59,
    age60Plus,
    note: "Soma dos universos etários dos 58 bairros oficiais (IBGE Censo 2022). Setores censitários sem bairro oficial e diferenças de domicílios coletivos permanecem explicitamente fora deste recorte.",
  };
}

export interface MonthlyAttentionEpisodeLike {
  station_id: string;
  pollutant: "PM10" | "PM2.5";
  month: string;
  valid_days: number;
  who_exceedance_days: number;
  max_hourly_value: number | null;
  coverage_percent: number;
}

export function buildMonthlyEnvironmentSeries(
  episodes: readonly MonthlyAttentionEpisodeLike[],
  stationId: string,
  pollutant: "PM10" | "PM2.5",
  metric: "who_exceedance_days" | "max_hourly_value" = "who_exceedance_days"
): MonthlyEnvironmentRow[] {
  return episodes
    .filter((e) => e.station_id === stationId && e.pollutant === pollutant)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((e) => ({
      month: e.month,
      value: e.valid_days > 0 ? (metric === "who_exceedance_days" ? e.who_exceedance_days : e.max_hourly_value) : null,
      coveragePct: Number.isFinite(e.coverage_percent) ? e.coverage_percent : null,
    }));
}

export interface MonthlyHealthRow {
  month: string; // YYYY-MM
  cases: number | null; // null = não informado / suprimido na origem
  suppressed: boolean;
}

export interface ParsedHealthCsv {
  rows: MonthlyHealthRow[];
  rejected: Array<{ line: number; reason: string }>;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** CSV mensal agregado: cabeçalho `month,cases`. `-`, vazio, `...` ou `NA` = não informado (null). */
export function parseMonthlyHealthCsv(text: string): ParsedHealthCsv {
  const rows: MonthlyHealthRow[] = [];
  const rejected: Array<{ line: number; reason: string }> = [];
  if (typeof text !== "string" || text.length > MAX_HEALTH_CSV_BYTES) {
    return { rows, rejected: [{ line: 0, reason: "arquivo excede o limite seguro de 256 KB" }] };
  }
  const seen = new Set<string>();
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { rows, rejected: [{ line: 0, reason: "arquivo vazio" }] };
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const mi = header.indexOf("month");
  const ci = header.indexOf("cases");
  if (mi < 0 || ci < 0) return { rows, rejected: [{ line: 1, reason: "cabeçalho exige colunas month e cases" }] };
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(",").map((c) => c.trim());
    const month = cells[mi] ?? "";
    const raw = cells[ci] ?? "";
    if (!MONTH_RE.test(month)) { rejected.push({ line: i + 1, reason: "mês inválido" }); continue; }
    if (seen.has(month)) { rejected.push({ line: i + 1, reason: "mês duplicado" }); continue; }
    seen.add(month);
    if (raw === "" || raw === "-" || raw === "..." || raw.toUpperCase() === "NA") {
      rows.push({ month, cases: null, suppressed: false });
      continue;
    }
    if (!/^\d+$/.test(raw)) { rejected.push({ line: i + 1, reason: "contagem não inteira" }); seen.delete(month); continue; }
    const n = Number(raw);
    const suppressed = n > 0 && n < SMALL_CELL_SUPPRESSION_THRESHOLD;
    rows.push({ month, cases: suppressed ? null : n, suppressed });
  }
  return { rows, rejected };
}

export interface AgeStratum {
  label: string;
  cases: number | null;
  population: number | null;
  standardWeight: number; // pesos da população-padrão informada (somam 1 sobre os estratos)
}

export interface StandardizedRate {
  ratePer100k: number | null;
  reasons: string[];
}

/** Taxa padronizada direta. Qualquer estrato ausente/suprimido/sem denominador invalida a taxa (sem imputação). */
export function directAgeStandardizedRate(strata: readonly AgeStratum[]): StandardizedRate {
  const reasons: string[] = [];
  if (strata.length === 0) return { ratePer100k: null, reasons: ["sem estratos"] };
  const wsum = strata.reduce((s, x) => s + x.standardWeight, 0);
  if (Math.abs(wsum - 1) > 1e-6) reasons.push("pesos da população-padrão não somam 1");
  let acc = 0;
  for (const s of strata) {
    if (s.cases === null) { reasons.push(`estrato ${s.label}: contagem ausente ou suprimida`); continue; }
    if (s.cases > 0 && s.cases < SMALL_CELL_SUPPRESSION_THRESHOLD) { reasons.push(`estrato ${s.label}: célula pequena`); continue; }
    if (s.population === null || !(s.population > 0)) { reasons.push(`estrato ${s.label}: denominador ausente`); continue; }
    acc += (s.cases / s.population) * s.standardWeight;
  }
  if (reasons.length > 0) return { ratePer100k: null, reasons };
  return { ratePer100k: Number((acc * 100000).toFixed(2)), reasons: [] };
}

function rank(values: number[]): number[] {
  const idx = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(values.length);
  let k = 0;
  while (k < idx.length) {
    let j = k;
    while (j + 1 < idx.length && idx[j + 1].v === idx[k].v) j++;
    const avg = (k + j) / 2 + 1;
    for (let t = k; t <= j; t++) out[idx[t].i] = avg;
    k = j + 1;
  }
  return out;
}

function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n; i++) { xx += (xs[i] - mx) ** 2; yy += (ys[i] - my) ** 2; xy += (xs[i] - mx) * (ys[i] - my); }
  if (xx <= 0 || yy <= 0) return null;
  return xy / Math.sqrt(xx * yy);
}

export const MIN_PAIRED_MONTHS = 24;

export interface MonthlyEnvironmentRow {
  month: string;
  value: number | null;
  coveragePct: number | null; // cobertura mensal da série ambiental
}

export interface ExploratoryAssociation {
  evidenceType: "exploratory_association_not_causal";
  pairedMonths: number;
  droppedMonths: number;
  lagMonths: number;
  spearman: number | null;
  allowed: boolean;
  reasons: string[];
  caveats: string[];
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/**
 * Associação exploratória (Spearman) entre saúde mensal e ambiente mensal, com defasagem opcional
 * (ambiente do mês t−lag). Descarta meses com qualquer lado ausente, suprimido ou com cobertura < 75 %.
 */
export function exploratoryMonthlyAssociation(
  health: readonly MonthlyHealthRow[],
  env: readonly MonthlyEnvironmentRow[],
  lagMonths = 0,
  minCoveragePct = 75
): ExploratoryAssociation {
  const caveats = [
    "Associação ecológica municipal; não estabelece causalidade nem exposição individual.",
    "Sazonalidade comum (clima, viroses respiratórias) e autocorrelação mensal podem produzir associações espúrias; sem ajuste neste cálculo.",
    "Base de residência e denominador populacional devem ter sido verificados na origem dos dados de saúde.",
    "Convenção de defasagem: lag k pareia desfecho de saúde no mês t com variável ambiental do mês t−k.",
  ];
  if (!Number.isInteger(lagMonths) || lagMonths < 0 || lagMonths > 3) {
    return { evidenceType: "exploratory_association_not_causal", pairedMonths: 0, droppedMonths: 0, lagMonths, spearman: null, allowed: false, reasons: ["defasagem deve ser inteira entre 0 e 3 meses"], caveats };
  }
  const envBy = new Map(env.map((e) => [e.month, e]));
  const xs: number[] = [];
  const ys: number[] = [];
  let dropped = 0;
  for (const h of health) {
    const e = envBy.get(shiftMonth(h.month, -lagMonths));
    const ok = h.cases !== null && e && e.value !== null && e.coveragePct !== null && e.coveragePct >= minCoveragePct;
    if (!ok) { dropped++; continue; }
    xs.push(e!.value as number);
    ys.push(h.cases as number);
  }
  const reasons: string[] = [];
  if (xs.length < MIN_PAIRED_MONTHS) reasons.push(`menos de ${MIN_PAIRED_MONTHS} meses pareados válidos (n=${xs.length})`);
  const rho = xs.length >= 3 ? pearson(rank(xs), rank(ys)) : null;
  const allowed = reasons.length === 0 && rho !== null;
  return {
    evidenceType: "exploratory_association_not_causal",
    pairedMonths: xs.length,
    droppedMonths: dropped,
    lagMonths,
    spearman: allowed ? Number((rho as number).toFixed(3)) : null,
    allowed,
    reasons,
    caveats,
  };
}

function lag1Autocorr(values: readonly (number | null)[]): number | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i - 1] !== null && values[i] !== null) {
      xs.push(values[i - 1] as number);
      ys.push(values[i] as number);
    }
  }
  if (xs.length < 12) return null;
  const r = pearson(xs, ys);
  return r === null ? null : Number(r.toFixed(3));
}

export interface EpidemiologicalDiagnostics {
  healthAutocorrLag1: number | null;
  envAutocorrLag1: number | null;
  dryMonthsMeanCases: number | null;
  wetMonthsMeanCases: number | null;
  coverageSensitivity: Array<{ minCoveragePct: number; pairedMonths: number; spearman: number | null; allowed: boolean }>;
  lagSweepCount: number;
  multipleComparisonsNote: string;
}

export function evaluateEpidemiologicalDiagnostics(
  health: readonly MonthlyHealthRow[],
  env: readonly MonthlyEnvironmentRow[],
  selectedLag = 0
): EpidemiologicalDiagnostics {
  const sortedH = [...health].sort((a, b) => a.month.localeCompare(b.month));
  const sortedE = [...env].sort((a, b) => a.month.localeCompare(b.month));

  const dry = sortedH.filter((r) => r.cases !== null && Number(r.month.slice(5, 7)) >= 4 && Number(r.month.slice(5, 7)) <= 9).map((r) => r.cases as number);
  const wet = sortedH.filter((r) => r.cases !== null && (Number(r.month.slice(5, 7)) < 4 || Number(r.month.slice(5, 7)) > 9)).map((r) => r.cases as number);

  const mean = (arr: number[]) => (arr.length >= 3 ? Number((arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(1)) : null);

  const coverageSensitivity = [60, 75, 90].map((minCov) => {
    const res = exploratoryMonthlyAssociation(sortedH, sortedE, selectedLag, minCov);
    return { minCoveragePct: minCov, pairedMonths: res.pairedMonths, spearman: res.spearman, allowed: res.allowed };
  });

  return {
    healthAutocorrLag1: lag1Autocorr(sortedH.map((r) => r.cases)),
    envAutocorrLag1: lag1Autocorr(sortedE.map((r) => (r.coveragePct !== null && r.coveragePct >= 75 ? r.value : null))),
    dryMonthsMeanCases: mean(dry),
    wetMonthsMeanCases: mean(wet),
    coverageSensitivity,
    lagSweepCount: 4,
    multipleComparisonsNote:
      "Ter >= 24 meses não garante suficiência estatística nem poder causal. Ao testar 4 defasagens (t−0 a t−3) e múltiplos subgrupos, o maior |ρ| observado não deve ser interpretado como descoberta confirmatória devido a comparações múltiplas, sazonalidade e autocorrelação lag-1.",
  };
}
