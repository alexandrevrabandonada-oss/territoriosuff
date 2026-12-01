import assert from "node:assert/strict";
import test from "node:test";

import {
  checkIndicatorCrossDomainCompatibility,
  getIndicatorById,
  NATURE_META,
  SCIENTIFIC_INDICATOR_CATALOG,
} from "../src/data/scientific/indicatorCatalog.ts";

test("every scientific indicator exposes all 10 required methodological metadata fields", () => {
  assert.ok(SCIENTIFIC_INDICATOR_CATALOG.length >= 5);
  const requiredFields = [
    "source",
    "unit",
    "spatialCoverage",
    "period",
    "updateFrequency",
    "methodology",
    "limitations",
    "uncertainties",
    "context",
    "history",
  ];
  for (const item of SCIENTIFIC_INDICATOR_CATALOG) {
    assert.ok(item.nature in NATURE_META, `Unknown nature on ${item.id}`);
    for (const field of requiredFields) {
      assert.equal(typeof item[field], "string", `${item.id}.${field} must be string`);
      assert.ok(item[field].trim().length >= 15, `${item.id}.${field} must be substantive`);
    }
  }
});

test("cross-domain indicator check prevents false causal comparability between measured, modeled, and inferred indicators", () => {
  const air = getIndicatorById("inea-iqar-historico");
  const census = getIndicatorById("ibge-censo2022-saneamento");
  const meteo = getIndicatorById("meteorologia-inmet-cemaden-nasa");
  const exposure = getIndicatorById("exposicao-social-suscetibilidade");

  assert.ok(air && census && meteo && exposure);
  const airVsCensus = checkIndicatorCrossDomainCompatibility(air, census);
  assert.equal(airVsCensus.directlyComparable, false);
  assert.match(airVsCensus.guidance, /não estabelece relação causal/i);

  const airVsMeteo = checkIndicatorCrossDomainCompatibility(air, meteo);
  assert.equal(airVsMeteo.directlyComparable, false);

  const same = checkIndicatorCrossDomainCompatibility(census, census);
  assert.equal(same.directlyComparable, true);
});
