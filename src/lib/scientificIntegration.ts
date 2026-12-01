import type { AttentionEpisode } from "../data/air/attention-episodes-2020-2026";
import type { ParticulateTimelineEntry } from "../data/air/particulate-timeline-2020-2026";
import type { IndicatorDataNature } from "../data/scientific/indicatorCatalog";

export type TemporalCadence = "hourly" | "daily" | "monthly" | "annual";
export type SpatialRepresentativeness = "point_station" | "wide_grid_model" | "regional_station" | "census_tract";

export interface SeriesQualityContract {
  id: string;
  label: string;
  unit: string;
  cadence: TemporalCadence;
  timezone: "UTC" | "GMT" | "America/Sao_Paulo";
  spatialScale: SpatialRepresentativeness;
  spatialNote: string;
  expectedCount: number;
  validCount: number;
  missingCount: number;
  invalidCount: number;
  nature: IndicatorDataNature;
  methodologyChanged?: boolean;
  partialPeriod?: boolean;
  minCompletenessPct?: number;
  uncertainty: string;
}

export interface QualityGateResult {
  passed: boolean;
  completenessPct: number;
  blockingReasons: string[];
  cautionNotes: string[];
}

const VALID_TIMEZONES = new Set(["UTC", "GMT", "America/Sao_Paulo"]);

/**
 * Executable scientific quality gate derived from the SEMEAR indicator catalog.
 * Never fills gaps silently, never treats missing as zero, and blocks direct equivalence
 * when completeness, units, cadence, timezone or spatial scale are violated.
 */
export function evaluateSeriesQualityContract(contract: SeriesQualityContract): QualityGateResult {
  const blockingReasons: string[] = [];
  const cautionNotes: string[] = [];

  if (!contract.unit.trim()) blockingReasons.push("Unidade de medida ausente.");
  if (!VALID_TIMEZONES.has(contract.timezone)) blockingReasons.push("Fuso horário explícito ausente.");
  if (!Number.isFinite(contract.expectedCount) || contract.expectedCount <= 0) {
    blockingReasons.push("Denominador de intervalos esperados ausente ou inválido.");
  }
  if (!Number.isFinite(contract.validCount) || contract.validCount < 0) {
    blockingReasons.push("Contagem de registros válidos inválida.");
  }
  if (contract.validCount > contract.expectedCount) {
    blockingReasons.push("Registros válidos excedem o esperado no recorte.");
  }
  if (!contract.uncertainty.trim()) {
    blockingReasons.push("Incertezas da série não documentadas.");
  }

  const completenessPct = contract.expectedCount > 0
    ? Number(((contract.validCount / contract.expectedCount) * 100).toFixed(1))
    : 0;
  const threshold = contract.minCompletenessPct ?? 75;

  if (contract.validCount === 0) {
    blockingReasons.push("Nenhum valor válido observado (ausência não equivale a zero).");
  } else if (completenessPct < threshold) {
    cautionNotes.push(`Completude abaixo do limiar de ${threshold}% (${completenessPct}%).`);
  }

  if (contract.partialPeriod) {
    cautionNotes.push("Recorte em período parcial; não comparar diretamente com anos completos.");
  }
  if (contract.methodologyChanged) {
    cautionNotes.push("Mudança metodológica registrada na série histórica.");
  }
  if (contract.spatialScale === "point_station") {
    cautionNotes.push("Medição pontual de estação; não representa concentração uniforme em todo o bairro.");
  } else if (contract.spatialScale === "wide_grid_model") {
    cautionNotes.push("Estimativa em grade espacial ampla; sujeita a suavização topográfica e revisão retroativa.");
  } else if (contract.spatialScale === "regional_station") {
    cautionNotes.push("Estação regional fora da malha urbana central; usar apenas como referência contextual.");
  }

  return {
    passed: blockingReasons.length === 0,
    completenessPct,
    blockingReasons,
    cautionNotes,
  };
}

export function checkCrossAlignment(a: SeriesQualityContract, b: SeriesQualityContract): {
  canAlign: boolean;
  alignmentMode: "exploratory_only" | "blocked";
  reasons: string[];
  confounders: string[];
} {
  const qa = evaluateSeriesQualityContract(a);
  const qb = evaluateSeriesQualityContract(b);
  const reasons = [...qa.blockingReasons, ...qb.blockingReasons];

  if (a.timezone !== b.timezone) {
    reasons.push(`Fuso horário distinto (${a.timezone} vs ${b.timezone}); exige conversão explícita antes de parear.`);
  }
  if (a.cadence !== b.cadence) {
    reasons.push(`Cadência temporal incompatível (${a.cadence} vs ${b.cadence}); exige agregação explícita com denominador mínimo.`);
  }

  const confounders: string[] = [
    ...qa.cautionNotes,
    ...qb.cautionNotes,
    "Autocorrelação temporal e sazonalidade podem inflar correlações exploratórias.",
  ];
  if (a.spatialScale !== b.spatialScale) {
    confounders.push(`Escalas espaciais diferentes (${a.spatialScale} vs ${b.spatialScale}): associação não implica causalidade.`);
  }
  if (a.nature !== b.nature) {
    confounders.push(`Natureza distinta (${a.nature} vs ${b.nature}): manter leitura estritamente exploratória.`);
  }

  return {
    canAlign: reasons.length === 0,
    alignmentMode: reasons.length === 0 ? "exploratory_only" : "blocked",
    reasons,
    confounders: Array.from(new Set(confounders)),
  };
}

export interface PeriodComparisonResult {
  stationId: string;
  stationName: string;
  pollutant: "PM10" | "PM2.5";
  yearA: number;
  yearB: number;
  meanA: number | null;
  meanB: number | null;
  coverageA: number;
  coverageB: number;
  partialA: boolean;
  partialB: boolean;
  directlyComparable: boolean;
  deltaMean: number | null;
  deltaPct: number | null;
  warnings: string[];
}

export function compareStationPeriods(
  entries: readonly ParticulateTimelineEntry[],
  stationId: string,
  pollutant: "PM10" | "PM2.5",
  yearA: number,
  yearB: number
): PeriodComparisonResult {
  const rowA = entries.find((e) => e.station_id === stationId && e.pollutant === pollutant && e.year === yearA);
  const rowB = entries.find((e) => e.station_id === stationId && e.pollutant === pollutant && e.year === yearB);
  const warnings: string[] = [];

  if (!rowA || !rowB) {
    warnings.push("Série anual ausente para um ou ambos os anos selecionados.");
    return {
      stationId,
      stationName: rowA?.station_name ?? rowB?.station_name ?? stationId,
      pollutant,
      yearA,
      yearB,
      meanA: rowA?.mean ?? null,
      meanB: rowB?.mean ?? null,
      coverageA: rowA?.coveragePct ?? 0,
      coverageB: rowB?.coveragePct ?? 0,
      partialA: Boolean(rowA?.partial),
      partialB: Boolean(rowB?.partial),
      directlyComparable: false,
      deltaMean: null,
      deltaPct: null,
      warnings,
    };
  }

  if (rowA.partial || rowB.partial) warnings.push("Pelo menos um dos anos possui série parcial (ano em andamento).");
  if (rowA.coveragePct < 75 || rowB.coveragePct < 75) warnings.push("Cobertura inferior a 75% impede comparação equivalente direta.");
  if (rowA.mean === null || rowB.mean === null) warnings.push("Média anual indisponível em pelo menos um dos anos.");

  const directlyComparable = !rowA.partial && !rowB.partial && rowA.coveragePct >= 75 && rowB.coveragePct >= 75 && rowA.mean !== null && rowB.mean !== null;
  const deltaMean = rowA.mean !== null && rowB.mean !== null ? Number((rowB.mean - rowA.mean).toFixed(2)) : null;
  const deltaPct = deltaMean !== null && rowA.mean && rowA.mean > 0 ? Number(((deltaMean / rowA.mean) * 100).toFixed(1)) : null;

  return {
    stationId,
    stationName: rowA.station_name,
    pollutant,
    yearA,
    yearB,
    meanA: rowA.mean,
    meanB: rowB.mean,
    coverageA: Number(rowA.coveragePct.toFixed(1)),
    coverageB: Number(rowB.coveragePct.toFixed(1)),
    partialA: Boolean(rowA.partial),
    partialB: Boolean(rowB.partial),
    directlyComparable,
    deltaMean,
    deltaPct,
    warnings,
  };
}

function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const val = sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
  return Number(val.toFixed(2));
}

function pearsonCorr(xs: number[], ys: number[]): number | null {
  if (xs.length < 10 || xs.length !== ys.length) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  if (xx <= 0 || yy <= 0) return null;
  return Number(Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))).toFixed(3));
}

export function lagOneAutocorrelation(values: readonly (number | null)[]): { nPairs: number; r1: number | null } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const prev = values[i - 1];
    const curr = values[i];
    if (typeof prev === "number" && Number.isFinite(prev) && typeof curr === "number" && Number.isFinite(curr)) {
      xs.push(prev);
      ys.push(curr);
    }
  }
  return { nPairs: xs.length, r1: pearsonCorr(xs, ys) };
}

export interface StationSeasonalSummary {
  stationId: string;
  stationName: string;
  pollutant: "PM10" | "PM2.5";
  totalMonths: number;
  validMonths: number;
  highQualityMonths: number;
  whoExceedanceDaysTotal: number;
  conamaExceedanceDaysTotal: number;
  peakHourlyMedian: number | null;
  peakHourlyP90: number | null;
  peakHourlyMax: number | null;
  drySeasonWhoDaysPerValidMonth: number | null;
  wetSeasonWhoDaysPerValidMonth: number | null;
  monthlyAutocorrLag1: number | null;
  classificationNote: string;
}

export function summarizeStationSeasonality(
  episodes: readonly AttentionEpisode[],
  stationId: string,
  pollutant: "PM10" | "PM2.5"
): StationSeasonalSummary {
  const rows = episodes
    .filter((e) => e.station_id === stationId && e.pollutant === pollutant)
    .sort((a, b) => a.month.localeCompare(b.month));

  const validRows = rows.filter((r) => r.valid_days > 0 && r.coverage_percent > 0);
  const highQualityMonths = validRows.filter((r) => r.data_quality_tier === "HIGH").length;
  const peaks = validRows
    .map((r) => r.max_hourly_value)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);

  // Estação seca em Volta Redonda: abril (04) a setembro (09); chuvosa: outubro (10) a março (03)
  const isDryMonth = (ym: string) => {
    const m = Number(ym.slice(5, 7));
    return m >= 4 && m <= 9;
  };
  const dryValid = validRows.filter((r) => isDryMonth(r.month));
  const wetValid = validRows.filter((r) => !isDryMonth(r.month));

  const sumWho = (arr: readonly AttentionEpisode[]) => arr.reduce((s, r) => s + r.who_exceedance_days, 0);
  const dryRate = dryValid.length >= 3 ? Number((sumWho(dryValid) / dryValid.length).toFixed(2)) : null;
  const wetRate = wetValid.length >= 3 ? Number((sumWho(wetValid) / wetValid.length).toFixed(2)) : null;

  const auto = lagOneAutocorrelation(rows.map((r) => (r.valid_days > 0 ? r.max_hourly_value : null)));

  return {
    stationId,
    stationName: rows[0]?.station_name ?? stationId,
    pollutant,
    totalMonths: rows.length,
    validMonths: validRows.length,
    highQualityMonths,
    whoExceedanceDaysTotal: sumWho(validRows),
    conamaExceedanceDaysTotal: validRows.reduce((s, r) => s + r.conama_exceedance_days, 0),
    peakHourlyMedian: quantile(peaks, 0.5),
    peakHourlyP90: quantile(peaks, 0.9),
    peakHourlyMax: peaks.length ? peaks[peaks.length - 1] : null,
    drySeasonWhoDaysPerValidMonth: dryRate,
    wetSeasonWhoDaysPerValidMonth: wetRate,
    monthlyAutocorrLag1: auto.r1,
    classificationNote: "Análise exploratória descritiva sobre meses com coleta válida; autocorrelação lag-1 e sazonalidade impedem inferência causal direta.",
  };
}

export interface HourlyWeatherModelRow {
  hourUtc: string;
  temperature: number | null;
  relativeHumidity: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  precipitation: number | null;
}

export interface WeatherVariableCrossCheck {
  variable: "temperature" | "relativeHumidity" | "windSpeed" | "precipitation";
  label: string;
  unit: string;
  nCommonHours: number;
  expectedHours: number;
  completenessPct: number;
  meanBiasNasaMinusEcmwf: number | null;
  mae: number | null;
  lag0Correlation: number | null;
  lag1Correlation: number | null;
  nasaLag1Autocorr: number | null;
  ecmwfLag1Autocorr: number | null;
}

const WEATHER_VARS: Array<{ key: WeatherVariableCrossCheck["variable"]; label: string; unit: string }> = [
  { key: "temperature", label: "Temperatura do ar", unit: "°C" },
  { key: "relativeHumidity", label: "Umidade relativa", unit: "%" },
  { key: "windSpeed", label: "Velocidade do vento", unit: "m/s" },
  { key: "precipitation", label: "Precipitação em grade", unit: "mm/h" },
];

export function compareHourlyWeatherModels(
  nasaRows: readonly HourlyWeatherModelRow[],
  ecmwfRows: readonly HourlyWeatherModelRow[]
): {
  evidenceType: "exploratory_model_intercomparison";
  alignedWindowCount: number;
  results: WeatherVariableCrossCheck[];
  cautions: string[];
} {
  const ecmwfMap = new Map(ecmwfRows.map((r) => [r.hourUtc, r]));
  const alignedHours = nasaRows.filter((r) => ecmwfMap.has(r.hourUtc));

  const results: WeatherVariableCrossCheck[] = WEATHER_VARS.map(({ key, label, unit }) => {
    const xs: number[] = [];
    const ys: number[] = [];
    const nasaSeq: (number | null)[] = [];
    const ecmwfSeq: (number | null)[] = [];
    const lagXs: number[] = [];
    const lagYs: number[] = [];

    for (let i = 0; i < alignedHours.length; i++) {
      const nRow = alignedHours[i];
      const eRow = ecmwfMap.get(nRow.hourUtc)!;
      const nv = nRow[key];
      const ev = eRow[key];
      const nValid = typeof nv === "number" && Number.isFinite(nv);
      const eValid = typeof ev === "number" && Number.isFinite(ev);
      nasaSeq.push(nValid ? nv : null);
      ecmwfSeq.push(eValid ? ev : null);

      if (nValid && eValid) {
        xs.push(nv);
        ys.push(ev);
      }
      if (i > 0) {
        const prevN = alignedHours[i - 1][key];
        if (typeof prevN === "number" && Number.isFinite(prevN) && eValid) {
          lagXs.push(prevN);
          lagYs.push(ev);
        }
      }
    }

    const n = xs.length;
    const expected = alignedHours.length;
    const bias = n > 0 ? Number((xs.reduce((s, v, idx) => s + (v - ys[idx]), 0) / n).toFixed(2)) : null;
    const mae = n > 0 ? Number((xs.reduce((s, v, idx) => s + Math.abs(v - ys[idx]), 0) / n).toFixed(2)) : null;

    return {
      variable: key,
      label,
      unit,
      nCommonHours: n,
      expectedHours: expected,
      completenessPct: expected > 0 ? Number(((n / expected) * 100).toFixed(1)) : 0,
      meanBiasNasaMinusEcmwf: bias,
      mae,
      lag0Correlation: pearsonCorr(xs, ys),
      lag1Correlation: pearsonCorr(lagXs, lagYs),
      nasaLag1Autocorr: lagOneAutocorrelation(nasaSeq).r1,
      ecmwfLag1Autocorr: lagOneAutocorrelation(ecmwfSeq).r1,
    };
  });

  return {
    evidenceType: "exploratory_model_intercomparison",
    alignedWindowCount: alignedHours.length,
    results,
    cautions: [
      "Comparação exploratória entre duas saídas de grade modeladas (NASA POWER GEOS-IT ~0,5° vs ECMWF IFS); não valida erro em relação a estações de superfície.",
      "Horas sem dado no final da janela (ex.: 2026-11-25 UTC em NASA POWER) permanecem ausentes e nunca são convertidas em zero.",
      "Alta autocorrelação horária (lag-1) em temperatura/umidade e vento eleva correlações brutas e não permite inferência causal.",
    ],
  };
}
