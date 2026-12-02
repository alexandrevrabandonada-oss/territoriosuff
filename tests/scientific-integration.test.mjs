import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { ATTENTION_EPISODES } from "../src/data/air/attention-episodes-2020-2026.ts";
import { PARTICULATE_TIMELINE } from "../src/data/air/particulate-timeline-2020-2026.ts";
import {
  checkCrossAlignment,
  compareHourlyWeatherModels,
  compareStationPeriods,
  evaluateSeriesQualityContract,
  lagOneAutocorrelation,
  summarizeStationSeasonality,
} from "../src/lib/scientificIntegration.ts";
import { evaluateHealthIndicatorContract } from "../src/lib/collectiveHealthContracts.ts";

const weatherModels = JSON.parse(
  fs.readFileSync(new URL("../public/data/meteorologia/modelos-202611.json", import.meta.url), "utf8")
);

test("quality contract blocks missing units, invalid counts and separates incompatible temporal/spatial scales", () => {
  const validAir = {
    id: "bel-pm10",
    label: "Belmonte PM10",
    unit: "µg/m³",
    cadence: "hourly",
    timezone: "UTC",
    spatialScale: "point_station",
    spatialNote: "Estação Belmonte",
    expectedCount: 168,
    validCount: 140,
    missingCount: 28,
    invalidCount: 0,
    nature: "medido",
    uncertainty: "Lacunas horárias registradas.",
  };
  const gridModel = {
    id: "nasa-wind",
    label: "NASA POWER",
    unit: "m/s",
    cadence: "hourly",
    timezone: "UTC",
    spatialScale: "wide_grid_model",
    spatialNote: "Grade ~0.5°",
    expectedCount: 168,
    validCount: 141,
    missingCount: 27,
    invalidCount: 0,
    nature: "modelado",
    uncertainty: "Revisão retroativa de 2-3 dias.",
  };
  const dailyRain = {
    ...gridModel,
    id: "inea-rain",
    cadence: "daily",
    timezone: "GMT",
  };

  assert.equal(evaluateSeriesQualityContract(validAir).passed, true);
  assert.equal(evaluateSeriesQualityContract({ ...validAir, unit: "", validCount: 0 }).passed, false);

  const crossHourly = checkCrossAlignment(validAir, gridModel);
  assert.equal(crossHourly.canAlign, true);
  assert.equal(crossHourly.alignmentMode, "exploratory_only");
  assert.ok(crossHourly.confounders.some((c) => /autocorrelação/i.test(c)));

  const crossIncompatible = checkCrossAlignment(validAir, dailyRain);
  assert.equal(crossIncompatible.canAlign, false);
  assert.equal(crossIncompatible.alignmentMode, "blocked");
});

test("station period comparison blocks partial years and calculates seasonal distribution accurately", () => {
  const cmpPartial = compareStationPeriods(PARTICULATE_TIMELINE, "69", "PM10", 2025, 2026);
  assert.equal(cmpPartial.directlyComparable, false);
  assert.ok(cmpPartial.warnings.some((w) => /parcial|75%/i.test(w)));

  const seasonal = summarizeStationSeasonality(ATTENTION_EPISODES, "69", "PM10");
  assert.ok(seasonal.validMonths > 12);
  assert.ok(seasonal.peakHourlyMedian !== null && seasonal.peakHourlyP90 !== null);
  assert.ok(seasonal.peakHourlyP90 >= seasonal.peakHourlyMedian);
  assert.match(seasonal.classificationNote, /autocorrelação/i);
});

test("weather model intercomparison preserves null hours without turning them into zero", () => {
  const nasa = weatherModels.sources.find((s) => s.id === "nasa");
  const ecmwf = weatherModels.sources.find((s) => s.id === "ecmwf");
  assert.ok(nasa && ecmwf);

  const cmp = compareHourlyWeatherModels(nasa.rows, ecmwf.rows);
  assert.equal(cmp.alignedWindowCount, 168);
  const temp = cmp.results.find((r) => r.variable === "temperature");
  assert.ok(temp);
  assert.equal(temp.nCommonHours, 141); // 27 null hours at end of NASA window are NOT converted to zero
  assert.ok(temp.lag0Correlation !== null && temp.lag0Correlation > 0.7);
  assert.ok(temp.nasaLag1Autocorr !== null && temp.nasaLag1Autocorr > 0.7);

  const auto = lagOneAutocorrelation([10, 12, null, 15, 16]);
  assert.equal(auto.nPairs, 2);
});

test("collective health contract enforces residence basis, small-cell suppression, and confounder documentation", () => {
  const valid = evaluateHealthIndicatorContract({
    source: "SIH_SUS",
    icd10ChapterOrGroup: "CID-10 J00-J99",
    municipalityIbgeCode: "3306305",
    locationBasis: "residence_municipality",
    periodStart: "2024-01-01",
    periodEnd: "2024-12-31",
    caseCount: 520,
    populationDenominator: 261563,
    denominatorSource: "IBGE Censo 2022",
    rateBasis: "crude_per_100k",
    confoundersDocumented: ["sazonalidade viral", "fluxo hospitalar regional"],
  });
  assert.equal(valid.allowedForExploratoryDisplay, true);
  assert.equal(valid.suppressedSmallCell, false);
  assert.ok(valid.crudeRatePer100k !== null && valid.crudeRatePer100k > 190);

  const suppressed = evaluateHealthIndicatorContract({
    source: "SIM",
    icd10ChapterOrGroup: "CID-10 J45",
    municipalityIbgeCode: "3306305",
    locationBasis: "residence_municipality",
    periodStart: "2024-01-01",
    periodEnd: "2024-12-31",
    caseCount: 3,
    populationDenominator: 261563,
    denominatorSource: "IBGE Censo 2022",
    rateBasis: "age_standardized_segi",
    confoundersDocumented: ["idade", "tabagismo"],
  });
  assert.equal(suppressed.suppressedSmallCell, true);
  assert.equal(suppressed.allowedForExploratoryDisplay, false);
  assert.equal(suppressed.crudeRatePer100k, null);

  const attendanceRejected = evaluateHealthIndicatorContract({
    source: "SIH_SUS",
    icd10ChapterOrGroup: "CID-10 J00-J99",
    municipalityIbgeCode: "3306305",
    locationBasis: "attendance_municipality",
    periodStart: "2024-01-01",
    periodEnd: "2024-12-31",
    caseCount: 100,
    populationDenominator: 261563,
    denominatorSource: "IBGE",
    rateBasis: "crude_per_100k",
    confoundersDocumented: ["apenas um"],
  });
  assert.equal(attendanceRejected.allowedForExploratoryDisplay, false);
  assert.ok(attendanceRejected.blockingReasons.length >= 2);
});
