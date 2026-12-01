import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const atlas = JSON.parse(await readFile(resolve(root, "src/data/volta-redonda-atlas-integrado-2022.json"), "utf8"));
const geometry = JSON.parse(await readFile(resolve(root, "src/data/volta-redonda-bairros-2022.json"), "utf8"));

assert.equal(atlas.municipality.ibgeCode, "3306305");
assert.equal(atlas.counts.sectors, 739);
assert.equal(atlas.sectors.length, 739);
assert.equal(atlas.counts.neighborhoods, 58);
assert.equal(atlas.neighborhoods.length, 58);
assert.equal(atlas.counts.sectorsWithoutNeighborhood, 31);

const sectorCodes = atlas.sectors.map(({ code }) => code);
assert.equal(new Set(sectorCodes).size, sectorCodes.length, "sector codes must be unique");
assert(sectorCodes.every((code) => /^3306305\d{8}$/.test(code)), "all sector codes must retain the complete IBGE key");
const unassigned = atlas.sectors.filter(({ neighborhoodCode }) => neighborhoodCode === null);
assert.equal(unassigned.length, 31);
assert.equal(unassigned.reduce((total, row) => total + (row.population ?? 0), 0), 1426);
assert(unassigned.every(({ name, code }) => name === `Setor ${code}`), "unassigned sectors must not be labeled as neighborhoods");

const featureCodes = geometry.features.map(({ properties }) => properties.code);
assert.equal(new Set(featureCodes).size, 58, "neighborhood geometry must remain unique");
assert.deepEqual(
  new Set(atlas.neighborhoods.map(({ code }) => code)),
  new Set(featureCodes),
  "neighborhood indicator rows must join to the existing official geometry by code",
);

for (const [name, source] of Object.entries(atlas.sources.hashes)) {
  assert.match(name, /\.(zip|csv|xlsx|json)$/i);
  assert.match(source.sha256, /^[a-f0-9]{64}$/i);
  assert(source.bytes > 0);
}

const { waterNetwork, pipedWater, sewer } = atlas.municipalReference.households;
assert.equal(waterNetwork.usesGeneralNetwork + waterNetwork.connectedButMainlyOther + waterNetwork.notConnected, waterNetwork.total);
assert.equal(pipedWater.insideDwelling + pipedWater.onlyOnProperty + pipedWater.noPipedWater, pipedWater.total);
assert.equal(
  sewer.networkOrPluvial + sewer.connectedSeptic + sewer.septicUnconnected + sewer.rudimentaryPit + sewer.ditch + sewer.waterBody + sewer.other + sewer.noBathroom,
  sewer.total,
);
const garbage = atlas.municipalReference.residents.garbage;
assert.equal(garbage.collectedAtHome + garbage.communalContainer, garbage.collectedTotal);
assert.equal(garbage.collectedTotal + garbage.burned + garbage.buried + garbage.publicPlace + garbage.other, garbage.totalResidents);

assert(atlas.sectors.some(({ income }) => income.meanMonthlyNominalBRL === null), "missing income must remain null, not zero");
assert(atlas.sectors.some(({ water }) => water.sourceCounts.V00111 === null), "unpublished water values must remain null");
assert(atlas.sectors.every(({ surroundings }) => surroundings.denominatorResidents === null), "sector entorno extract has no direct denominator; do not synthesize one");
assert(atlas.sectors.some(({ surroundings }) => surroundings.sourcePercentages?.v05206 !== null && surroundings.sourcePercentages?.v05206 !== undefined));
assert(atlas.neighborhoods.every(({ surroundings }) => typeof surroundings.denominatorResidents === "number"));
assert(atlas.neighborhoods.every(({ surroundings }) => typeof surroundings.counts.v05200_v05230 === "number"));

console.log(JSON.stringify({
  result: "PASS",
  sectors: atlas.sectors.length,
  neighborhoods: atlas.neighborhoods.length,
  unassignedSectors: unassigned.length,
  unassignedPopulation: atlas.counts.populationWithoutNeighborhood,
  sourceHashes: Object.keys(atlas.sources.hashes).length,
  missingnessPreserved: true,
  municipalTotalsBalanced: true,
}));
