import { classifyReference, foldSearch, publicSourceUrl } from "../src/lib/acervoDiscovery.ts";

const works = [
  { name: "Crossref", base: "https://api.crossref.org/works/", record: json => json?.message,
    id: record => record.DOI, title: record => record.title?.[0],
    year: record => record.published?.["date-parts"]?.[0]?.[0] ?? record.issued?.["date-parts"]?.[0]?.[0] },
  { name: "DataCite", base: "https://api.datacite.org/dois/", record: json => json?.data?.attributes,
    id: record => record.doi, title: record => record.titles?.find(title => !title.titleType)?.title ?? record.titles?.[0]?.title,
    year: record => record.publicationYear },
];
const bibliographicTitle = value => foldSearch(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export async function lookupDoi(doi, request, now = () => new Date().toISOString()) {
  const evidence = [];
  for (const registry of works) {
    const url = registry.base + encodeURIComponent(doi);
    const checkedAt = now();
    let response;
    try { response = await request(url); } catch {
      evidence.push({ registry: registry.name, url, checkedAt, http: null });
      return { state: "transport_error", evidence };
    }
    evidence.push({ registry: registry.name, url, checkedAt, http: response.status });
    if (response.status === 404) continue;
    if (response.status !== 200) return { state: "http_error", evidence };
    try {
      const record = registry.record(await response.json());
      const identity = classifyReference(registry.id(record));
      if (identity.kind !== "doi" || identity.value.toLowerCase() !== doi.toLowerCase()) {
        return { state: "identity_mismatch", evidence };
      }
      const title = registry.title(record);
      const year = registry.year(record);
      return { state: "found", registry: registry.name, title: typeof title === "string" ? title : null,
        year: Number.isInteger(year) ? year : null, evidence };
    } catch { return { state: "invalid_response", evidence }; }
  }
  return { state: "not_found_in_public_catalogs", evidence };
}

export async function auditBibliography(rows, request) {
  const references = rows.map(row => classifyReference(row.doi));
  const counts = new Map();
  for (const ref of references) if (ref.kind === "doi") {
    const id = ref.value.toLowerCase();
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const checked = new Map();
  const matrix = [];
  let paused = false;
  for (const [index, row] of rows.entries()) {
    const ref = references[index];
    const key = ref.kind === "doi" ? ref.value.toLowerCase() : null;
    if (key && !checked.has(key)) {
      const result = paused ? { state: "not_checked_after_error", evidence: [] } : await lookupDoi(ref.value, request);
      checked.set(key, result);
      if (["transport_error", "http_error", "invalid_response"].includes(result.state)) paused = true;
    }
    const registry = key ? checked.get(key) : null;
    const localTitle = bibliographicTitle(row.title);
    const catalogTitle = bibliographicTitle(registry?.title);
    const localYear = Number.isInteger(row.year) ? row.year : null;
    matrix.push({
      slug: row.slug, type: row.type, title: row.title, year: localYear, reference: ref, referenceRaw: typeof row.doi === "string" ? row.doi : null,
      duplicateDoi: key ? counts.get(key) > 1 : false,
      missing: [
        !row.authors?.trim() && "authors", localYear === null && "year",
        !row.source_name?.trim() && "source_name", !publicSourceUrl(row.source_url) && "usable_source_url",
        !(Array.isArray(row.tags) && row.tags.some(tag => typeof tag === "string" && tag.trim())) && "tags",
        ref.kind === "missing" && "reference"
      ].filter(Boolean),
      registry,
      titleDiffers: localTitle && catalogTitle ? localTitle !== catalogTitle : null,
      yearDiffers: localYear !== null && registry?.year != null ? localYear !== registry.year : null,
    });
  }
  return matrix;
}
