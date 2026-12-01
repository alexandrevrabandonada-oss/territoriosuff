import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { normalizeConcentrationRow } from "../src/lib/inea/weblakesClient";
import { summarizeHours } from "./inea-hourly-evidence.mjs";

const sha = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const [directory, baseline, output] = process.argv.slice(2);
if (!directory || !baseline || !output) throw Error("Informe diretório normalizado, manifesto Sprint 20 e saída.");
const manifest = JSON.parse(await readFile(baseline, "utf8"));
const fields = [
  "source", "source_system", "station_id", "station_name", "parameter_id",
  "pollutant", "datetime", "value", "unit", "wind_speed", "wind_direction",
  "qaqc", "is_public_platform_data", "validation_status"
] as const;
const result = [];
for (const entry of manifest.input) {
  const match = /^(69|70|71|72)[/\\](18|20)[/\\](2025|2026)\.json$/.exec(entry.path);
  if (!match) throw Error("Caminho inesperado no manifesto.");
  const [, stationId, parameterId, year] = match;
  if (entry.state === "input_absent") {
    result.push({ path: entry.path, level: "incomplete", reason: "normalized_input_absent" });
    continue;
  }
  const bytes = await readFile(resolve(directory, stationId, parameterId, year + ".json"));
  if (sha(bytes) !== entry.sha256) throw Error("Hash divergente: " + entry.path);
  const rows = JSON.parse(bytes.toString("utf8"));
  if (!Array.isArray(rows) || rows.length !== entry.rows) throw Error("Inventário divergente: " + entry.path);
  const rawDigest = createHash("sha256");
  const differences: Record<string, number> = {};
  const rawMonths = new Set<string>();
  let embeddedRows = 0;
  let wrongYear = 0;
  for (const row of rows) {
    if (typeof row.datetime !== "string" || !row.datetime.startsWith(year + "-")) wrongYear++;
    if (!Array.isArray(row.raw?.cell)) continue;
    embeddedRows++;
    rawDigest.update(JSON.stringify(row.raw) + "\n");
    const date = String(row.datetime).slice(0, 10);
    rawMonths.add(date.slice(0, 7));
    try {
      const restored = normalizeConcentrationRow(row.raw, {
        stationId, parameterId, startDate: date, endDate: date
      });
      for (const field of fields) {
        if (!Object.is(restored[field], row[field])) differences[field] = (differences[field] ?? 0) + 1;
      }
      if (row.raw.cell[4] !== restored.station_name) differences.rawStation = (differences.rawStation ?? 0) + 1;
    } catch {
      differences.parse = (differences.parse ?? 0) + 1;
    }
  }
  const start = year === "2025" ? "2025-03-01T00:00:00" : "2026-01-01T00:00:00";
  const end = year === "2025" ? "2026-01-01T00:00:00" : "2026-06-01T00:00:00";
  const { summary } = summarizeHours(rows, stationId, parameterId, start, end);
  const { monthly, seasonalWindows, gaps, ...coverage } = summary;
  void monthly;
  void seasonalWindows;
  void gaps;
  const level = wrongYear || Object.keys(differences).length || (embeddedRows > 0 && embeddedRows !== rows.length)
    ? "incomplete" : embeddedRows ? "traceable_to_embedded_raw_rows" : "normalized_only";
  result.push({
    path: entry.path, sha256: entry.sha256, rows: rows.length, embeddedRows, wrongYear, differences, level,
    rawRowsSha256: embeddedRows ? rawDigest.digest("hex") : null,
    rawMonths: [...rawMonths].sort(), coverageWindow: { start, end }, coverage
  });
}
await writeFile(output, JSON.stringify({
  homologation: "not_established",
  originalHttpResponseVerified: false,
  sourceContract: "INEAPublico/ConcentrationWithWindArrows/GridData",
  queryIdentity: "station and parameter from cache path; raw station label checked; raw payload does not identify the parameter independently",
  clock: "nominal local timestamps without UTC offset; no conversion applied",
  quality: "normalizer assigns local review flags; WebLakes row does not contain an explicit QA/QC flag",
  coverageDenominator: "all nominal hours in the interval; missing and unusable hours are excluded from the numerator",
  inputManifestSha256: sha(await readFile(baseline)),
  files: result
}, null, 2) + "\n", { flag: "wx" });
