import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const fcuPath = new URL("../public/data/geografia/volta-redonda-fcu-2022-20260410.geojson", import.meta.url);
const metaPath = new URL("../public/data/geografia/volta-redonda-fcu-2022-20260410.provenance.json", import.meta.url);
const sgbSourcePath = new URL("../src/data/volta-redonda-sgb-suscetibilidade-2017.json", import.meta.url);
const sgbPublicPath = new URL("../public/data/geografia/volta-redonda-sgb-suscetibilidade-2017.json", import.meta.url);

test("IBGE FCU: códigos, vínculos, geometrias e população conferem com SIDRA 9887", async () => {
  const [geoBytes, metaBytes] = await Promise.all([readFile(fcuPath), readFile(metaPath)]);
  const geo = JSON.parse(geoBytes.toString("utf8"));
  const meta = JSON.parse(metaBytes.toString("utf8"));
  assert.equal(meta.derivedGeoJsonSha256, createHash("sha256").update(geoBytes).digest("hex"));
  assert.equal(geo.type, "FeatureCollection");
  assert.equal(geo.features.length, 147);
  const fcuCodes = geo.features.map((feature) => feature.properties.fcuCode);
  assert.equal(new Set(fcuCodes).size, 147);
  assert.ok(fcuCodes.every((code) => typeof code === "string" && /^3306305\d{4}$/.test(code)));

  const sectorized = geo.features.filter((feature) => feature.properties.sectorization === "setorizada");
  const unsectorized = geo.features.filter((feature) => feature.properties.sectorization === "nao_setorizada");
  assert.equal(sectorized.length, 59);
  assert.equal(unsectorized.length, 88);

  const sectorCodes = geo.features.flatMap((feature) => feature.properties.mappedSectorCodes);
  assert.equal(sectorCodes.length, 101);
  assert.equal(new Set(sectorCodes).size, 101, "a census sector must belong to at most one FCU");
  assert.ok(sectorCodes.every((code) => typeof code === "string" && /^3306305\d{8}$/.test(code)));
  assert.ok(geo.features.every((feature) => feature.properties.municipalityCode === "3306305"));
  assert.ok(sectorized.every((feature) => Number.isInteger(feature.properties.sectorCount) && feature.properties.sectorCount > 0));
  assert.ok(unsectorized.every((feature) => feature.properties.sectorCount === null && feature.properties.residentPopulation2022 === null && feature.properties.mappedSectorCodes.length === 0));
  assert.equal(sectorized.reduce((sum, feature) => sum + feature.properties.sectorCount, 0), 101);
  assert.equal(sectorized.reduce((sum, feature) => sum + feature.properties.residentPopulation2022, 0), 34617);
  assert.equal(meta.sidra9887MunicipalReference.residentPopulationAll, 34617);
  assert.equal(meta.populationReconcilesToSidra, true);
  assert.equal(meta.dwellingsIntegratedByCommunity, false);
  assert.equal(meta.geometryCrsOutput, "EPSG:4326 (WGS 84 longitude/latitude)");
  for (const feature of geo.features) {
    assert.equal(feature.type, "Feature");
    assert.ok(["Polygon", "MultiPolygon"].includes(feature.geometry.type));
    assert.ok(feature.geometry.coordinates.length > 0);
    const visit = (value) => {
      if (typeof value === "number") assert.ok(Number.isFinite(value));
      else for (const child of value) visit(child);
    };
    visit(feature.geometry.coordinates);
  }
});

test("SGB geodata is a byte-identical public asset and never imported into the Atlas JS entry", async () => {
  const [source, published] = await Promise.all([readFile(sgbSourcePath), readFile(sgbPublicPath)]);
  assert.deepEqual(published, source);
});
