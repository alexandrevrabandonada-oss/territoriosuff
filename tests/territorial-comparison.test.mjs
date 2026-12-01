import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { compareNeighborhoods } from "../src/lib/territorialComparison.ts";

const atlas = JSON.parse(
  fs.readFileSync(new URL("../src/data/volta-redonda-atlas-integrado-2022.json", import.meta.url), "utf8")
);
const perfil = JSON.parse(
  fs.readFileSync(new URL("../public/data/geografia/volta-redonda-bairros-perfil-2022.json", import.meta.url), "utf8")
);

test("territorial comparator computes real Censo 2022 deltas without fabricating missing denominators", () => {
  const pinto = atlas.neighborhoods.find((n) => /pinto da serra/i.test(n.name));
  const saoJoao = atlas.neighborhoods.find((n) => /s[aã]o jo[aã]o batista/i.test(n.name));
  assert.ok(pinto && saoJoao, "Expected real Volta Redonda neighborhoods in atlas dataset");

  const rows = compareNeighborhoods(pinto, saoJoao, perfil);
  assert.equal(rows.length, 8);

  const sewer = rows.find((r) => r.id === "sewer-network");
  assert.ok(sewer);
  assert.equal(sewer.comparable, true);
  assert.equal(sewer.numeratorA, 104);
  assert.equal(sewer.denominatorA, 232);
  assert.equal(sewer.numeratorB, 302);
  assert.equal(sewer.denominatorB, 302);
  assert.ok(sewer.delta !== null && sewer.delta < -50 && sewer.delta > -60);
  assert.match(sewer.limitation, /não comprova tratamento/i);

  const income = rows.find((r) => r.id === "income-median");
  assert.equal(income?.nonAdditiveMedian, true);

  const elderly = rows.find((r) => r.id === "elderly-60-plus");
  assert.ok(elderly && elderly.comparable);
  assert.equal(elderly.denominatorA, perfil[pinto.code].ageUniverse);
  assert.equal(elderly.denominatorB, perfil[saoJoao.code].ageUniverse);
});

test("territorial comparator marks rows non-comparable when denominator is zero or missing", () => {
  const syntheticMissing = {
    code: "0",
    name: "Teste Sem Denominador",
    neighborhoodCode: null,
    population: null,
    water: { sourceCounts: { generalNetwork: 10 }, sourceDenominator: 0 },
    sewer: { householdCounts: { generalOrPluvialNetwork: null }, householdDenominator: null },
    waste: { householdCounts: { collectedAtHome: null, communalContainer: null }, householdDenominator: null },
    income: { meanMonthlyNominalBRL: null, medianMonthlyNominalBRL: null },
    surroundings: { denominatorResidents: null, counts: { noTrees: null }, sourcePercentages: null },
  };
  const valid = atlas.neighborhoods[0];
  const rows = compareNeighborhoods(syntheticMissing, valid);
  for (const row of rows) {
    assert.equal(row.comparable, false, `Row ${row.id} should not be comparable when missing`);
    assert.equal(row.delta, null);
  }
});
