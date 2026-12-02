import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const atlas = JSON.parse(
  fs.readFileSync(new URL("../src/data/volta-redonda-atlas-integrado-2022.json", import.meta.url), "utf8")
);
const geoBairros = JSON.parse(
  fs.readFileSync(new URL("../src/data/volta-redonda-bairros-2022.json", import.meta.url), "utf8")
);
const perfilBairros = JSON.parse(
  fs.readFileSync(new URL("../public/data/geografia/volta-redonda-bairros-perfil-2022.json", import.meta.url), "utf8")
);

test("IBGE neighborhood profiles, GeoJSON polygons, and integrated atlas share identical neighborhood keys and population", () => {
  const atlasNeighborhoods = atlas.neighborhoods;
  const perfilCodes = Object.keys(perfilBairros);
  const featureCodes = new Set(geoBairros.features.map((f) => f.properties.code));

  assert.equal(atlasNeighborhoods.length, atlas.counts.neighborhoods);
  assert.equal(perfilCodes.length, atlasNeighborhoods.length);
  assert.equal(featureCodes.size, atlasNeighborhoods.length);

  for (const nb of atlasNeighborhoods) {
    assert.ok(featureCodes.has(nb.code), `GeoJSON missing neighborhood ${nb.code}`);
    const geoFeature = geoBairros.features.find((f) => f.properties.code === nb.code);
    assert.equal(geoFeature.properties.population, nb.population, `GeoJSON population mismatch on ${nb.name}`);
    const profile = perfilBairros[nb.code];
    assert.ok(profile, `Perfil 2022 missing neighborhood ${nb.code}`);
    assert.ok(
      profile.ageUniverse > 0 && profile.ageUniverse <= nb.population,
      `Age universe (${profile.ageUniverse}) exceeds total population (${nb.population}) on ${nb.name} (${nb.code})`
    );
    assert.ok(profile.occupiedPrivateDwellings <= profile.dwellings, `Occupied > dwellings on ${nb.code}`);
    assert.ok(profile.children0to4 + profile.age60Plus <= profile.ageUniverse, `Age groups exceed universe on ${nb.code}`);
    // Household denominator cannot exceed total dwellings from official IBGE profile
    if (nb.sewer.householdDenominator !== null) {
      assert.ok(nb.sewer.householdDenominator <= profile.dwellings, `Sewer denominator exceeds dwellings on ${nb.code}`);
    }
  }
});

test("sector linkage counts, unassigned group separation, and SIDRA municipal references are internally consistent", () => {
  const neighborhoodSet = new Set(atlas.neighborhoods.map((n) => n.code));
  const assigned = atlas.sectors.filter((s) => s.neighborhoodCode !== null);
  const unassigned = atlas.sectors.filter((s) => s.neighborhoodCode === null);

  assert.equal(atlas.sectors.length, atlas.counts.sectors);
  assert.equal(unassigned.length, atlas.counts.sectorsWithoutNeighborhood);
  for (const s of assigned) {
    assert.ok(neighborhoodSet.has(s.neighborhoodCode), `Sector ${s.code} points to unknown neighborhood ${s.neighborhoodCode}`);
  }

  const unassignedPop = unassigned.reduce((sum, s) => sum + (s.population ?? 0), 0);
  assert.equal(unassignedPop, atlas.counts.populationWithoutNeighborhood);

  const ref = atlas.municipalReference;
  assert.ok(ref.households.waterNetwork.usesGeneralNetwork <= ref.households.waterNetwork.total);
  assert.ok(ref.households.pipedWater.insideDwelling <= ref.households.pipedWater.total);
  assert.ok(ref.households.sewer.networkOrPluvial <= ref.households.sewer.total);
  assert.ok(ref.residents.garbage.collectedTotal <= ref.residents.garbage.totalResidents);

  // Confirm assigned neighborhood sum matches total municipal population minus unassigned sectors
  const assignedNbPop = atlas.neighborhoods.reduce((sum, n) => sum + (n.population ?? 0), 0);
  assert.equal(assignedNbPop + unassignedPop, 261563);
});
