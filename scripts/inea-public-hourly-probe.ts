import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { cleanHtml, fetchConcentrationWithWindArrows, initPublicSession, normalizeConcentrationRow, parseJqGridRows } from "../src/lib/inea/weblakesClient";
import { SITES } from "../src/lib/inea/weblakesDictionary";

const [out, ...days] = process.argv.slice(2);
if (!out || !days.length || days.length > 3 || days.some(day => !/^\d{4}-\d{2}-\d{2}$/.test(day))) {
  throw Error("Uso: informe diretório novo e até três datas AAAA-MM-DD.");
}
await mkdir(out);
const host = process.env.INEA_PUBLIC_HOST ?? "qualidadedoar.inea.rj.gov.br";
if (!["qualidadedoar.inea.rj.gov.br", "ei.weblakes.com"].includes(host)) throw Error("Host INEA público desconhecido.");
const source = "https://" + host + "/INEAPublico/ConcentrationWithWindArrows/GridData";
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, options) => fetchOriginal(input, { ...options, signal: AbortSignal.timeout(12000) });
const evidence = [];
const cap = 2;
let faults = 0;
for (const day of days) {
  for (const stationId of ["69", "70", "71", "72"]) {
    const params = { stationId, parameterId: "18", startDate: day, endDate: day };
    const fetchedAt = new Date().toISOString();
    const base = stationId + "-18-" + day;
    if (faults >= cap) {
      evidence.push({ params, state: "not_checked_after_errors" });
      continue;
    }
    try {
      const cookies = await initPublicSession(host);
      const { body } = await fetchConcentrationWithWindArrows(host, cookies, params);
      const raw = base + ".raw.json";
      await writeFile(join(out, raw), body, { flag: "wx" });
      const rawSha256 = createHash("sha256").update(body).digest("hex");
      const parsed = JSON.parse(body);
      if (!Array.isArray(parsed?.rows) || Number(parsed.records) !== parsed.rows.length || Number(parsed.total) > 1) {
        evidence.push({ params, fetchedAt, raw, rawSha256, state: "incomplete_or_unexpected_response" });
        faults++;
        continue;
      }
      const rows = parseJqGridRows(body);
      const normalized = rows.map(row => normalizeConcentrationRow(row, params));
      const matches = rows.every(row => cleanHtml(String(row.cell[4])) === SITES[stationId].name)
        && normalized.every(row => row.datetime.startsWith(day + "T"));
      const normalizedFile = base + ".normalized.json";
      if (matches) await writeFile(join(out, normalizedFile), JSON.stringify(normalized, null, 2) + "\n", { flag: "wx" });
      evidence.push({ params, fetchedAt, raw, rawSha256, rows: rows.length,
        ...(matches ? { normalized: normalizedFile } : {}),
        state: !matches ? "station_or_window_mismatch" : rows.length ? "available" : "no_rows_in_window" });
    } catch (error) {
      evidence.push({ params, fetchedAt, state: "collection_failed", detail: error instanceof Error ? (error.message + (error.cause instanceof Error ? " / " + error.cause.message : "")).slice(0, 180) : "unknown" });
      faults++;
    }
  }
}
await writeFile(join(out, "probe.json"), JSON.stringify({ source, requestedTimezone: "America/Sao_Paulo", unit: "µg/m³", qaqc: "absent_in_grid", evidence }, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify(evidence.map(({params, state}) => ({params, state})), null, 2));
