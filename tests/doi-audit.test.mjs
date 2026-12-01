import assert from "node:assert/strict";
import test from "node:test";
import { auditBibliography, lookupDoi } from "../scripts/doi-audit.mjs";

const doi = "10.1234/example";
const other = "10.1234/second";
const crossref = { message: { DOI: doi, title: ["Poluição urbana"], issued: { "date-parts": [[2023]] } } };
const datacite = { data: { attributes: { doi, titles: [{ title: "Tradução", titleType: "TranslatedTitle" }, { title: "Poluição urbana" }], publicationYear: 2023 } } };
const row = { slug: "poluicao", type: "artigo_cientifico", title: "Poluição urbana", year: 2023, doi, authors: "Autora", source_name: "Revista", source_url: "https://publication.invalid/paper", tags: ["ar"] };
const response = (status, payload) => ({ status, json: async () => payload });
const mock = (...responses) => {
  const urls = [];
  return { urls, request: async url => { urls.push(url); return responses.shift(); } };
};

test("Crossref returns matching identity and evidence", async () => {
  const m = mock(response(200, crossref));
  const found = await lookupDoi(doi, m.request, () => "2026-11-25T00:00:00Z");
  assert.equal(found.registry, "Crossref");
  assert.equal(found.year, 2023);
  assert.equal(found.evidence[0].checkedAt, "2026-11-25T00:00:00Z");
});
test("DOI is encoded within the registry URL", async () => {
  const m = mock(response(404), response(404));
  await lookupDoi("10.1234/a?b#c", m.request);
  assert.match(m.urls[0], /10.1234%2Fa%3Fb%23c$/);
});
test("DataCite fallback only after Crossref 404", async () => {
  const m = mock(response(404), response(200, datacite));
  assert.equal((await lookupDoi(doi, m.request)).title, "Poluição urbana");
  assert.equal(m.urls.length, 2);
});
test("two 404s mean missing in searched public catalogs", async () => {
  assert.equal((await lookupDoi(doi, mock(response(404), response(404)).request)).state, "not_found_in_public_catalogs");
});
test("429 is recorded and never triggers fallback", async () => {
  const m = mock(response(429));
  assert.equal((await lookupDoi(doi, m.request)).state, "http_error");
  assert.equal(m.urls.length, 1);
});
test("transport failure is distinct", async () => {
  const result = await lookupDoi(doi, async () => { throw new Error("timeout"); });
  assert.equal(result.state, "transport_error");
  assert.equal(result.evidence[0].http, null);
});
test("malformed reply is not accepted", async () => {
  assert.equal((await lookupDoi(doi, mock(response(200, {})).request)).state, "invalid_response");
});
test("different returned DOI is quarantined", async () => {
  const result = await lookupDoi(doi, mock(response(200, { message: { ...crossref.message, DOI: other } })).request);
  assert.equal(result.state, "identity_mismatch");
});
test("alternate casing and DOI resolver forms share a lookup", async () => {
  const m = mock(response(200, crossref));
  const result = await auditBibliography([row, { ...row, doi: "https://doi.org/10.1234/EXAMPLE" }], m.request);
  assert.equal(m.urls.length, 1);
  assert.ok(result.every(entry => entry.duplicateDoi));
});
test("non-DOI and missing DOI never reach registries", async () => {
  const m = mock();
  const result = await auditBibliography([{ ...row, doi: "ISSN 1234-5678" }, { ...row, doi: "Não tem" }], m.request);
  assert.deepEqual(result.map(x => x.reference.kind), ["other", "missing"]);
  assert.equal(m.urls.length, 0);
});
test("metadata gaps are recorded independently", async () => {
  const [result] = await auditBibliography([{ ...row, doi: null, authors: "", year: null, source_name: "", source_url: "javascript:1", tags: [] }], mock().request);
  assert.deepEqual(result.missing, ["authors", "year", "source_name", "usable_source_url", "tags", "reference"]);
});
test("accents and punctuation alone are not title divergence", async () => {
  const [result] = await auditBibliography([{ ...row, title: "POLUICAO—URBANA" }], mock(response(200, crossref)).request);
  assert.equal(result.titleDiffers, false);
});
test("different title or year is flagged for review", async () => {
  const [result] = await auditBibliography([{ ...row, title: "Outro artigo", year: 2024 }], mock(response(200, crossref)).request);
  assert.equal(result.titleDiffers, true);
  assert.equal(result.yearDiffers, true);
});
test("absent comparable fields remain null", async () => {
  const [result] = await auditBibliography([{ ...row, year: null }], mock(response(200, { message: { DOI: doi } })).request);
  assert.equal(result.yearDiffers, null);
  assert.equal(result.titleDiffers, null);
});
test("an upstream fault suspends later lookups and preserves the matrix", async () => {
  const m = mock(response(503));
  const result = await auditBibliography([row, { ...row, doi: other }], m.request);
  assert.deepEqual(result.map(x => x.registry.state), ["http_error", "not_checked_after_error"]);
  assert.equal(m.urls.length, 1);
});
test("audit never invents a license from registry fields", async () => {
  const [result] = await auditBibliography([row], mock(response(200, { message: { ...crossref.message, license: [{ URL: "https://license.invalid" }] } })).request);
  assert.equal(Object.hasOwn(result.registry, "license"), false);
});
