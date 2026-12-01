import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const hour = 3600_000;
const timestamp = time => new Date(time).toISOString().slice(0, 19);
const parseHour = value => {
  if (typeof value !== "string" || value.length !== 19 || !value.endsWith(":00:00")) return NaN;
  const time = Date.parse(value + "Z");
  return Number.isFinite(time) && timestamp(time) === value ? time : NaN;
};
const mean = points => points.length ? points.reduce((sum, value) => sum + value, 0) / points.length : null;

function australSeason(month) {
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  if (number === 12 || number <= 2) return "verao-" + (number === 12 ? year + 1 : year);
  return (number <= 5 ? "outono-" : number <= 8 ? "inverno-" : "primavera-") + year;
}

export function summarizeHours(rows, station, parameter, start, end) {
  const from = parseHour(start);
  const to = parseHour(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw Error("Intervalo horário inválido.");
  const observations = new Map();
  let rejected = 0;
  let duplicateRows = 0;
  let conflictingHours = 0;
  const statusCounts = {};
  for (const row of rows) {
    const time = parseHour(row.datetime);
    if (row.source !== "INEA" || row.source_system !== "WEBLAKES_CONCENTRATION_WITH_WIND" ||
      row.station_id !== station || row.parameter_id !== parameter || row.unit !== "µg/m³" ||
      !Number.isFinite(time)) {
      rejected++;
      continue;
    }
    if (time < from || time >= to) continue;
    const status = row.validation_status;
    if (!["NO_EXPLICIT_QAQC_IN_TABLE", "ZERO_VALUE_REVIEW", "INVALID_VALUE"].includes(status)) {
      rejected++;
      continue;
    }
    const value = status === "NO_EXPLICIT_QAQC_IN_TABLE" && Number.isFinite(row.value) && row.value > 0 ? row.value : null;
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    if (observations.has(time)) {
      duplicateRows++;
      const seen = observations.get(time);
      if (!seen.conflict && (seen.value !== value || seen.status !== status)) {
        seen.conflict = true;
        conflictingHours++;
      }
    } else {
      observations.set(time, { value, status, conflict: false });
    }
  }

  const available = new Map();
  const months = new Map();
  const gaps = [];
  let gapStart = null;
  for (let time = from; time < to; time += hour) {
    const month = timestamp(time).slice(0, 7);
    const group = months.get(month) ?? { expectedHours: 0, observedHours: 0, values: [] };
    months.set(month, group);
    group.expectedHours++;
    const observation = observations.get(time);
    if (observation) group.observedHours++;
    if (observation && !observation.conflict && observation.value !== null) {
      available.set(time, observation.value);
      group.values.push(observation.value);
      if (gapStart !== null) {
        gaps.push({ from: timestamp(gapStart), toExclusive: timestamp(time), hours: (time - gapStart) / hour });
        gapStart = null;
      }
    } else {
      gapStart ??= time;
    }
  }
  if (gapStart !== null) gaps.push({ from: timestamp(gapStart), toExclusive: end, hours: (to - gapStart) / hour });
  const expectedHours = (to - from) / hour;
  const monthly = [...months].map(([month, data]) => ({
    month, expectedHours: data.expectedHours, observedHours: data.observedHours,
    usableHours: data.values.length, coveragePct: 100 * data.values.length / data.expectedHours,
    mean: mean(data.values),
  }));
  const seasons = new Map();
  for (const [month, data] of months) {
    const season = australSeason(month);
    const group = seasons.get(season) ?? { months: [], expectedHours: 0, values: [], wholeMonths: true };
    seasons.set(season, group);
    group.months.push(month);
    group.expectedHours += data.expectedHours;
    group.values.push(...data.values);
    const [year, number] = month.split("-").map(Number);
    group.wholeMonths &&= data.expectedHours === 24 * new Date(Date.UTC(year, number, 0)).getUTCDate();
  }
  const seasonalWindows = [...seasons].map(([season, data]) => {
    const coveragePct = 100 * data.values.length / data.expectedHours;
    const state = data.months.length !== 3 || !data.wholeMonths ? "partial_window"
      : coveragePct < 75 ? "low_coverage" : "descriptive_only";
    return { season, months: data.months, expectedHours: data.expectedHours, usableHours: data.values.length, coveragePct,
      state, mean: state === "descriptive_only" ? mean(data.values) : null };
  });
  const summary = { station, parameter, start, endExclusive: end, expectedHours,
    observedHours: observations.size, usableHours: available.size, coveragePct: 100 * available.size / expectedHours,
    rejected, duplicateRows, conflictingHours, statusCounts, monthly, seasonalWindows, gaps,
  };
  return { summary, available };
}

export function comparePairedHours(a, b) {
  if (a.summary.parameter !== b.summary.parameter || a.summary.start !== b.summary.start || a.summary.endExclusive !== b.summary.endExclusive) {
    throw Error("As séries comparadas precisam do mesmo parâmetro e janela.");
  }
  let paired = 0, sumA = 0, sumB = 0;
  for (const [time, value] of a.available) {
    if (!b.available.has(time)) continue;
    paired++;
    sumA += value;
    sumB += b.available.get(time);
  }
  return { stations: [a.summary.station, b.summary.station], parameter: a.summary.parameter,
    pairedHours: paired, means: paired ? [sumA / paired, sumB / paired] : [null, null],
    meanDifference: paired ? (sumA - sumB) / paired : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [dir, output] = process.argv.slice(2);
  if (!dir || !output) throw Error("Informe o diretório normalizado INEA e um arquivo novo de saída.");
  const input = [];
  const series = [];
  for (const station of ["69", "70", "71", "72"]) for (const parameter of ["18", "20"]) {
    const data = [];
    for (const year of [2025, 2026]) {
      const rel = join(station, parameter, year + ".json");
      let bytes;
      try { bytes = await readFile(join(dir, rel)); } catch (error) {
        if (error.code !== "ENOENT") throw error;
        input.push({ path: rel, state: "input_absent" });
        continue;
      }
      const rows = JSON.parse(bytes);
      if (!Array.isArray(rows)) throw Error("Cache INEA inválido: " + rel);
      input.push({ path: rel, sha256: createHash("sha256").update(bytes).digest("hex"), rows: rows.length });
      data.push(...rows);
    }
    series.push(summarizeHours(data, station, parameter, "2025-03-01T00:00:00", "2026-06-01T00:00:00"));
  }
  const pairs = series.flatMap((a, i) => series.slice(i + 1)
    .filter(b => b.summary.parameter === a.summary.parameter)
    .map(b => comparePairedHours(a, b)));
  const result = {
    source: "INEA / WebLakes normalized snapshot",
    clock: "Horário local nominal America/Sao_Paulo, sem conversão de fuso na amostra",
    unit: "µg/m³", durationHours: 1,
    interpretation: "Estatística descritiva do cache público. Valores zero sob revisão, inválidos e conflitos ficam fora das médias; grade sem QA/QC explícito.",
    seasonality: "Janelas austrais de três meses completos e pelo menos 75% das horas têm médias descritivas. O limiar é analítico, sem valor regulatório. Sazonalidade e causalidade não são inferidas.",
    input, series: series.map(item => item.summary), pairs,
  };
  await writeFile(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ inputFiles: input.filter(item => item.sha256).length, pairs: pairs.filter(item => item.pairedHours > 0).length,
    series: result.series.map(({station, parameter, usableHours, expectedHours, conflictingHours}) => ({station, parameter, usableHours, expectedHours, conflictingHours})) }, null, 2));
}
