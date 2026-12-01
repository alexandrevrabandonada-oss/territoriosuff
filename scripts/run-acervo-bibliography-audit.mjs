import { writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { collectPublicPages } from "../src/lib/acervoDiscovery.ts";
import { ACERVO_DEMO_COLUMNS, isPublicAcervoRow } from "../src/lib/api/content.ts";
import { auditBibliography } from "./doi-audit.mjs";

const output = process.argv[2];
if (!output) throw Error("Informe um novo caminho JSON para a matriz local.");
const project = "ojedgswernwbzrcfomqq";
const root = new URL("https://" + project + ".supabase.co");
const key = process.env.VITE_SUPABASE_ANON_KEY ?? "";
const parts = key.split(".");
let claims;
if (parts.length === 3) {
  try { claims = JSON.parse(Buffer.from(parts[1], "base64url")); } catch { /* rejected below */ }
}
if (!key.startsWith("sb_publishable_") && (claims?.role !== "anon" || claims?.ref !== project)) {
  throw Error("Configuração pública do projeto ausente ou inválida.");
}

const asOf = new Date().toISOString();
const catalog = await collectPublicPages(async (offset, limit) => {
  const url = new URL("/rest/v1/acervo_items", root);
  url.search = new URLSearchParams({
    select: "id,type,slug,title,authors,year,doi,source_name,source_url,tags,status,publish_at," + ACERVO_DEMO_COLUMNS,
    status: "eq.published", or: "(publish_at.is.null,publish_at.lte." + asOf + ")",
    order: "published_at.desc.nullslast,id.asc", offset: String(offset), limit: String(limit),
  }).toString();
  const response = await fetch(url, { headers: { apikey: key }, redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error("API pública Acervo HTTP " + response.status);
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== "string" || typeof row.slug !== "string")) {
    throw Error("Contrato público Acervo inesperado.");
  }
  return { rawCount: rows.length, rows: rows.filter(row => isPublicAcervoRow(row, asOf)) };
});
if (!catalog.complete) throw Error("Inventário público parcial. Auditoria cancelada.");

const matrix = await auditBibliography(catalog.items, async url => {
  await delay(400);
  return await fetch(url, { headers: { accept: "application/json", "user-agent": "SEMEAR-public-bibliography-audit/1.0" },
    redirect: "error", signal: AbortSignal.timeout(12000) });
});
const by = (values, key) => Object.fromEntries([...new Set(values.map(key))].sort().map(k => [k, values.filter(v => key(v) === k).length]));
const summary = {
  total: matrix.length, types: by(matrix, x => x.type), references: by(matrix, x => x.reference.kind),
  lookups: by(matrix.filter(x => x.registry), x => x.registry.state),
  catalogs: by(matrix.filter(x => x.registry?.state === "found"), x => x.registry.registry),
  duplicateDoiRows: matrix.filter(x => x.duplicateDoi).length,
  distinctDuplicateDois: new Set(matrix.filter(x => x.duplicateDoi).map(x => x.reference.value.toLowerCase())).size,
  titlesDiffer: matrix.filter(x => x.titleDiffers).length, yearsDiffer: matrix.filter(x => x.yearDiffers).length,
  gaps: by(matrix.flatMap(x => x.missing), x => x),
};
await writeFile(output, JSON.stringify({ asOf, source: new URL("/rest/v1/acervo_items", root).href, summary, matrix }, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify(summary, null, 2));
