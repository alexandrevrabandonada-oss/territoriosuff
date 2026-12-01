import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const base = new URL("../public/data/geografia/", import.meta.url);
const bytes = name => readFileSync(new URL(name, base));
const read = name => JSON.parse(bytes(name));
const manifest = read("volta-redonda-setores-2022.manifest.json");
const sectors = read("volta-redonda-setores-2022.geojson").features;
const profiles = read("volta-redonda-bairros-perfil-2022.json");

test("IBGE sector IDs, municipal control, boundaries and uncovered neighborhood codes", () => {
  assert.equal(sectors.length, 739);
  assert.equal(new Set(sectors.map(s => s.id)).size, sectors.length);
  for (const { id, properties, geometry } of sectors) {
    assert.match(id, /^3306305\d{8}$/);
    assert.equal(id, properties.code);
    assert.ok(properties.neighborhoodCode === null || Object.hasOwn(profiles, properties.neighborhoodCode));
    assert.ok(geometry.type === "Polygon" || geometry.type === "MultiPolygon");
    for (const polygon of geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) {
      for (const ring of polygon) {
        assert.ok(ring.length >= 4);
        assert.deepEqual(ring[0], ring.at(-1));
        assert.ok(ring.every(([x,y]) => x > -45 && x < -43 && y > -24 && y < -21));
      }
    }
    assert.ok(properties.dwellings === null || properties.occupiedPrivateDwellings === null ||
      properties.occupiedPrivateDwellings <= properties.dwellings);
  }
  assert.equal(sectors.reduce((sum, s) => sum + s.properties.population, 0), 261563);
  assert.equal(sectors.filter(s => s.properties.neighborhoodCode === null).length, 31);
  assert.equal(Object.keys(profiles).length, 58);
  assert.equal(manifest.sectorAgeRows, 709);
  assert.equal(manifest.sectorsWithoutAgeRow, 30);
  for (const { properties: p } of sectors) {
    if (p.ageUniverse === null) continue;
    assert.ok((p.children0to4 ?? 0) + (p.age60Plus ?? 0) <= p.ageUniverse);
  }
});

test("published digests and age-group universes match", () => {
  for (const [name, expected] of [
    ["volta-redonda-setores-2022.geojson", manifest.output],
    ["volta-redonda-bairros-perfil-2022.json", manifest.neighborhoodProfile],
  ]) {
    const data = bytes(name);
    assert.equal(data.length, expected.bytes);
    assert.equal(createHash("sha256").update(data).digest("hex"), expected.sha256);
  }
  for (const p of Object.values(profiles)) {
    assert.ok(p.children0to4 + p.age60Plus <= p.ageUniverse);
    assert.ok(p.occupiedPrivateDwellings <= p.dwellings);
  }
});
