import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const base = new URL("../public/data/geografia/", import.meta.url);
const read = file => readFileSync(new URL(file, base));
const source = read("volta-redonda-infraestrutura.json");
const data = JSON.parse(source);
const manifest = JSON.parse(read("volta-redonda-infraestrutura.manifest.json"));
const sectors = new Map(JSON.parse(read("volta-redonda-setores-2022.geojson")).features.map(f => [f.id, f.properties]));

test("infrastructure provenance, official identifiers and data minimization", () => {
  assert.equal(createHash("sha256").update(source).digest("hex"), manifest.outputSha256);
  assert.equal(data.facilities.length, 103);
  assert.equal(new Set(data.facilities.map(row => row.id)).size, data.facilities.length);
  assert.equal(data.facilities.filter(row => row.coordinates != null).length, 99);
  for (const row of data.facilities) {
    assert.match(row.id, /^\d{7}$/);
    assert.equal(row.status, "ATIVO");
    assert.equal(row.registry, "CNES");
    assert.equal(row.period, "202609");
    assert.equal(row.sector !== null, row.coordinates !== null);
    assert.ok(row.sector === null || sectors.has(row.sector));
    assert.equal(row.neighborhood, sectors.get(row.sector)?.neighborhoodCode ?? null);
    assert.ok(!["CNPJ", "EMAIL", "TELEFONE", "COD_UNICO_ENDERECO"].some(key => Object.hasOwn(row, key)));
  }
  assert.deepEqual(manifest.cnefeRowsBySpecies, { 4: 243, 5: 267 });
});

test("structural availability uses population weights and preserves suppressed denominators", () => {
  assert.equal(Object.keys(data.sectorMetrics).length, 739);
  assert.equal(Object.keys(data.neighborhoodMetrics).length, 58);
  for (const [key, residents] of Object.entries(data.coverage.sector.residentsInAreasWithIndicator)) {
    const recalculated = [...sectors].reduce((sum,[code, props]) => {
      const [n, d, published] = data.sectorMetrics[code][key];
      return sum + (published != null || n != null && d != null && d > 0 ? props.population : 0);
    }, 0);
    assert.equal(residents, recalculated);
    assert.ok(residents > 0 && residents <= 261563);
  }
  assert.ok(Object.values(data.sectorMetrics).some(entry => entry.literacy[1] === null));
  assert.ok(Object.values(data.sectorMetrics).some(entry => entry.paved[1] === null && entry.paved[2] != null));
});
