import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const decisions = new Set(["retain", "research", "propose"]);
const fields = new Set(["title", "year", "reference", "authors", "source_name", "usable_source_url", "tags", "territory"]);

export function buildReview(matrix, territories, selected = []) {
  const rows = new Map();
  for (const entry of matrix.matrix) {
    if (typeof entry.slug !== "string" || rows.has(entry.slug)) throw Error("Slug ausente ou duplicado na matriz.");
    rows.set(entry.slug, entry);
  }
  const relationBySlug = new Map();
  for (const entry of territories.entries) {
    if (!rows.has(entry.article)) throw Error("A evidência territorial não corresponde a este inventário.");
    const links = relationBySlug.get(entry.article) ?? [];
    links.push(entry);
    relationBySlug.set(entry.article, links);
  }
  const decisionsBySlug = new Map();
  for (const decision of selected) {
    const { slug, field, action, rationale, evidence, proposedValue } = decision;
    if (!rows.has(slug) || !fields.has(field) || !decisions.has(action) || typeof rationale !== "string" || !rationale.trim()) {
      throw Error("Decisão editorial incompleta ou desconhecida.");
    }
    const previous = decisionsBySlug.get(slug) ?? [];
    if (previous.some(item => item.field === field)) throw Error("Há mais de uma decisão para o mesmo item e campo.");
    if (action === "propose") {
      const original = rows.get(slug);
      const hasOriginal = field === "title" || field === "year"
        ? Object.hasOwn(original, field)
        : field === "reference" && Object.hasOwn(original, "referenceRaw");
      if (!hasOriginal) throw Error("A matriz não registra o valor original deste campo. Registre uma decisão de pesquisa.");
      let url;
      try { url = new URL(evidence); } catch { throw Error("Proposta precisa de URL de evidência."); }
      if (url.protocol !== "https:" || url.username || url.password || (typeof proposedValue !== "string" && typeof proposedValue !== "number")
        || (typeof proposedValue === "string" && !proposedValue.trim()) || (field === "year" && (!Number.isInteger(proposedValue) || proposedValue < 1000 || proposedValue > 9999))) {
        throw Error("Proposta precisa de valor e evidência HTTPS válidos.");
      }
    }
    previous.push({ slug, field, action, rationale: rationale.trim(), evidence: typeof evidence === "string" ? evidence : null,
      ...(action === "propose" ? { proposedValue } : {}) });
    decisionsBySlug.set(slug, previous);
  }

  return [...rows.values()].flatMap(entry => {
    const missing = Array.isArray(entry.missing) ? entry.missing.filter(field => fields.has(field)) : [];
    const flags = [
      ...missing.map(field => "missing:" + field),
      ...(entry.reference?.kind === "other" ? ["unclassified_reference"] : []),
      ...(entry.duplicateDoi ? ["duplicate_doi"] : []),
      ...(entry.titleDiffers ? ["catalog_title_difference"] : []),
      ...(entry.yearDiffers ? ["catalog_year_difference"] : []),
      ...(entry.registry && entry.registry.state !== "found" ? ["registry:" + entry.registry.state] : []),
    ];
    const territoryEvidence = relationBySlug.get(entry.slug) ?? [];
    const reviewed = decisionsBySlug.get(entry.slug) ?? [];
    if (!flags.length && !territoryEvidence.length && !reviewed.length) return [];
    return [{ slug: entry.slug, flags, original: { title: entry.title, year: entry.year, reference: entry.reference, referenceRaw: entry.referenceRaw ?? null, referenceRawRecorded: Object.hasOwn(entry, "referenceRaw"), missing },
      registry: entry.registry, territoryEvidence, decisions: reviewed }];
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , matrixPath, territoryPath, outputPath, decisionsPath] = process.argv;
  if (!matrixPath || !territoryPath || !outputPath) {
    throw Error("Uso: node scripts/review-acervo-bibliography.mjs <matriz.json> <territorios.json> <nova-fila.json> [decisoes.json]");
  }
  const matrixBytes = await readFile(matrixPath);
  const territoryBytes = await readFile(territoryPath);
  const hash = bytes => createHash("sha256").update(bytes).digest("hex");
  const matrixSha256 = hash(matrixBytes);
  const territorySha256 = hash(territoryBytes);
  const submitted = decisionsPath ? JSON.parse(await readFile(decisionsPath, "utf8")) : null;
  if (submitted && (submitted.matrixSha256 !== matrixSha256 || submitted.territorySha256 !== territorySha256 || !Array.isArray(submitted.decisions))) {
    throw Error("As decisões não correspondem aos insumos desta revisão.");
  }
  const queue = buildReview(JSON.parse(matrixBytes), JSON.parse(territoryBytes), submitted?.decisions);
  const output = { matrixSha256, territorySha256, queued: queue.length, queue };
  await writeFile(outputPath, JSON.stringify(output, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify({ queued: queue.length, decisions: submitted?.decisions.length ?? 0 }));
}
