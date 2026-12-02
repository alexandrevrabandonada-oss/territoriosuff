import assert from "node:assert/strict";
import test from "node:test";
import { buildReview } from "../scripts/review-acervo-bibliography.mjs";

const entry = { slug: "artigo", title: "Título prévio", year: 2020, reference: { kind: "doi", value: "10.1234/aaa" },
  missing: [], yearDiffers: true, registry: { state: "found", year: 2021 } };
const matrix = { matrix: [entry] };
const territories = { entries: [] };
const proposal = { slug: "artigo", field: "year", action: "propose", proposedValue: 2021, rationale: "Ano de edição", evidence: "https://example.org/edicao" };

test("queue preserves the original and verified comparison", () => {
  const [item] = buildReview(matrix, territories, [proposal]);
  assert.equal(item.original.year, 2020);
  assert.equal(item.registry.year, 2021);
  assert.equal(item.decisions[0].proposedValue, 2021);
  assert.deepEqual(item.flags, ["catalog_year_difference"]);
});
test("old matrices cannot authorize a proposal that overwrites unknown raw reference", () => {
  assert.throws(() => buildReview(matrix, territories, [{ ...proposal, field: "reference", proposedValue: "10.1234/bbb" }]), /valor original/);
});
test("new matrices preserve original raw DOI with a proposed change", () => {
  const original = "D.O.I.: 10.1234/aaa";
  const [item] = buildReview({ matrix: [{ ...entry, referenceRaw: original }] }, territories,
    [{ ...proposal, field: "reference", proposedValue: "10.1234/bbb" }]);
  assert.equal(item.original.referenceRaw, original);
});
test("evidence and rationale are mandatory and URL rejects credentials", () => {
  assert.throws(() => buildReview(matrix, territories, [{ ...proposal, evidence: "https://user:secret@example.org/" }]));
  assert.throws(() => buildReview(matrix, territories, [{ ...proposal, rationale: "" }]));
});
test("territories come only from explicit evidence matching the inventory", () => {
  assert.throws(() => buildReview(matrix, { entries: [{ article: "outro" }] }));
  assert.deepEqual(buildReview(matrix, territories)[0].territoryEvidence, []);
});
test("decisions cannot conflict for item and field", () => {
  assert.throws(() => buildReview(matrix, territories, [proposal, proposal]));
});
