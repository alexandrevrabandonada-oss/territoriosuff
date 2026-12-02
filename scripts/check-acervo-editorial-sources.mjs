import { readFile, writeFile } from "node:fs/promises";
import { foldSearch, publicSourceUrl } from "../src/lib/acervoDiscovery.ts";

const [snapshot, output] = process.argv.slice(2);
if (!snapshot || !output) throw Error("Informe o snapshot público e um novo caminho para a evidência.");
const { rows } = JSON.parse(await readFile(snapshot, "utf8"));
const officialHosts = new Set([
  "benzeno.ensp.fiocruz.br", "www.geografia.ufrj.br", "geo.ufv.br", "rima.ufrrj.br", "revistas.unifoa.edu.br",
  "pgta.uff.br", "www.itr.ufrrj.br", "www.migracaosites.uff.br", "itr.ufrrj.br", "www.embrapa.br", "arca.fiocruz.br",
  "pantheon.ufrj.br", "revista.ugb.edu.br", "periodicos.ufpe.br", "www.scielo.br", "www.e-publicacoes.uerj.br",
  "revistaft.com.br", "revistas.ufj.edu.br", "editorarealize.com.br", "noticias.uol.com.br", "www.band.com.br",
  "www.brasildefato.com.br", "g1.globo.com", "www.nexojornal.com.br", "anovademocracia.com.br",
  "agenciabrasil.ebc.com.br", "noticias.cancaonova.com", "www.atribunarj.com.br", "sbtnews.sbt.com.br",
  "reporterpopular.com.br", "tribunasf.com.br", "oglobo.globo.com", "iclnoticias.com.br",
]);
const allowKeys = new Set(["citation_title", "citation_doi", "citation_publication_date", "citation_date", "og:title"]);
function tags(html) {
  const result = {};
  for (const match of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const attributes = Object.fromEntries([...match[0].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)]
      .map(([, key, value]) => [key.toLowerCase(), value]));
    const key = (attributes.name ?? attributes.property)?.toLowerCase();
    if (allowKeys.has(key) && attributes.content) result[key] ??= attributes.content.slice(0, 500);
  }
  return result;
}

async function check(row) {
  const source = publicSourceUrl(row.source_url);
  if (!source) return { slug: row.slug, state: "no_usable_url" };
  const url = new URL(source);
  if (url.protocol !== "https:" || !officialHosts.has(url.hostname) || url.search) {
    return { slug: row.slug, source, state: "outside_known_origin_scope" };
  }
  url.hash = "";
  const checkedAt = new Date().toISOString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(9000), redirect: "manual",
      headers: { accept: "text/html", "user-agent": "SEMEAR bibliography evidence/1.0" } });
    const contentType = response.headers.get("content-type");
    const evidence = { slug: row.slug, source: url.href, checkedAt, http: response.status, contentType };
    if (!response.ok || !contentType?.toLowerCase().startsWith("text/html")) {
      await response.body?.cancel();
      return { ...evidence, state: !response.ok ? "http_response" : "not_html" };
    }
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let html = "", bytes = 0;
    while (reader && bytes < 256 * 1024) {
      const next = await reader.read();
      if (next.done) break;
      const remaining = 256 * 1024 - bytes;
      const chunk = next.value.subarray(0, remaining);
      bytes += chunk.length;
      html += decoder.decode(chunk, { stream: true });
      if (html.toLowerCase().includes("</head>")) break;
    }
    await reader?.cancel();
    const meta = tags(html);
    const observedTitle = meta.citation_title ?? meta["og:title"];
    return { ...evidence, state: Object.keys(meta).length ? "metadata_observed" : "no_metadata_in_sample",
      sampledBytes: bytes, meta, sameNormalizedTitle: observedTitle ? foldSearch(observedTitle) === foldSearch(row.title) : null };
  } catch {
    return { slug: row.slug, source: url.href, checkedAt, state: "transport_error" };
  }
}
const results = [];
for (let i = 0; i < rows.length; i += 4) results.push(...await Promise.all(rows.slice(i, i + 4).map(check)));
await writeFile(output, JSON.stringify({ scanned: results.length, results }, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify(results.reduce((stats, item) => ({ ...stats, [item.state]: (stats[item.state] ?? 0) + 1 }), {})));
