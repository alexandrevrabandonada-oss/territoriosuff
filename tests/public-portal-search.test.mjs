import assert from "node:assert/strict";
import test from "node:test";
import { publicSearchRows, searchLiteral, settlePublicSearch } from "../src/lib/api/search.ts";

const asOf = "2026-11-25T12:00:00Z";
const a = { id: "1", slug: "monitoramento", title: "Monitoramento", type: "artigo_cientifico", status: "published", publish_at: null };

test("publishes explicit types, deduplicates and constructs internal routes", () => {
  const items = publicSearchRows("acervo", [a, a, { ...a, id: "2", slug: "noticia", type: "noticia" }], asOf);
  assert.deepEqual(items.map(item => item.type), ["Artigo científico", "Notícia"]);
  assert.equal(items[0].href, "/acervo/item/monitoramento");
});
test("filters draft, archive, demo, future and route traversal", () => {
  assert.deepEqual(publicSearchRows("acervo", [
    { ...a, status: "draft" }, { ...a, status: "archived" }, { ...a, demo: true },
    { ...a, publish_at: "2099-01-01" }, { ...a, slug: "../admin" },
  ], asOf), []);
});
test("territorial publication must be explicit", () => {
  assert.deepEqual(publicSearchRows("dossies", [a], asOf), []);
  assert.equal(publicSearchRows("dossies", [{ ...a, editorial_status: "published" }], asOf)[0].href, "/dossies/monitoramento");
});
test("invalid response does not masquerade as an empty source", () => {
  assert.throws(() => publicSearchRows("relatorios", [{}, null], asOf));
});
test("a partial failure retains successful lists and classifies unavailable sources", async () => {
  const results = await settlePublicSearch(async source => {
    if (source === "blog") throw Error("failed");
    return source === "acervo" ? publicSearchRows("acervo", [a], asOf) : [];
  });
  assert.equal(results.find(result => result.source === "blog").unavailable, true);
  assert.equal(results.find(result => result.source === "acervo").items.length, 1);
  assert.equal(results.find(result => result.source === "agenda").unavailable, false);
});
test("PostgREST pattern is one literal with escaped wildcards", () => {
  const slash = String.fromCharCode(92);
  assert.equal(JSON.parse(searchLiteral('50%_,(x)"')), "%50" + slash + "%" + slash + '_,(x)"%');
});
