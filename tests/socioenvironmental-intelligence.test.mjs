import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  buildNeighborhoodSocioenvironmentalProfiles,
  buildReproducibleAnalysisRecord,
  evaluateCrossDomainCompatibility,
  exportAnalysisRecordAsMarkdown,
  listCatalogIndicatorsByDomain,
  runIntegratedEnvironmentHealthAnalysis,
} from "../src/lib/socioenvironmentalIntelligence.ts";

test("contrato executável bloqueia falácia ecológica (saúde municipal atribuída a bairro) e estação pontual como exposição uniforme", () => {
  const municipalHealth = {
    id: "sih-sus-internacoes-vr",
    label: "SIH-SUS Respiratórias",
    domain: "saude-exposicao",
    temporalScale: "monthly",
    geographicScale: "municipality",
    methodologicalNature: "measured",
    populationScale: "sus_aih_events",
    periodStart: "2020-01",
    periodEnd: "2026-09",
    coveragePct: 100,
  };
  const neighborhoodCensus = {
    id: "ibge-atlas-vr",
    label: "Atlas IBGE Bairros",
    domain: "territorio-socioambiental",
    temporalScale: "census_snapshot",
    geographicScale: "neighborhood",
    methodologicalNature: "measured",
    populationScale: "residents_neighborhood",
    periodStart: "2022-01",
    periodEnd: "2022-12",
    coveragePct: 100,
  };
  const airPointStation = {
    id: "inea-pm10-retiro",
    label: "INEA PM10 Retiro",
    domain: "qualidade-ar",
    temporalScale: "monthly",
    geographicScale: "point_station",
    methodologicalNature: "measured",
    populationScale: "none",
    periodStart: "2020-01",
    periodEnd: "2026-09",
    coveragePct: 82,
  };

  const healthToNb = evaluateCrossDomainCompatibility(municipalHealth, neighborhoodCensus);
  assert.equal(healthToNb.verdict, "blocked");
  assert.ok(healthToNb.blockedRulesTriggered.includes("ecological_fallacy_municipal_health_to_neighborhood"));

  const stationToNb = evaluateCrossDomainCompatibility(airPointStation, neighborhoodCensus);
  assert.equal(stationToNb.verdict, "blocked");
  assert.ok(stationToNb.blockedRulesTriggered.includes("point_station_not_uniform_territory_exposure"));

  const airToHealth = evaluateCrossDomainCompatibility(airPointStation, municipalHealth);
  assert.equal(airToHealth.verdict, "exploratory");
  assert.equal(airToHealth.blockedRulesTriggered.length, 0);
  assert.ok(airToHealth.requiredSafeguards.some((s) => /causalidade/i.test(s)));
});

test("perfis socioambientais dos 58 bairros reais de Volta Redonda preservam lacunas de monitoramento sem criar ranking arbitrário", () => {
  const atlas = JSON.parse(
    fs.readFileSync(new URL("../src/data/volta-redonda-atlas-integrado-2022.json", import.meta.url), "utf8")
  );
  const res = buildNeighborhoodSocioenvironmentalProfiles(atlas.neighborhoods);
  assert.equal(res.profiles.length, 58);
  assert.equal(res.monitoredNeighborhoodCount + res.unmonitoredNeighborhoodCount, 58);
  assert.ok(res.monitoredNeighborhoodCount >= 2 && res.unmonitoredNeighborhoodCount >= 50);
  assert.match(res.methodologicalNote, /Não constitui índice composto/i);
});

test("análise integrada ambiente x saúde bloqueia séries insuficientes e aplica Bonferroni + exclusão de suprimidos sem zerar", () => {
  const shortHealth = Array.from({ length: 10 }, (_, i) => ({
    month: `2024-${String(i + 1).padStart(2, "0")}`,
    cases: 50 + i,
    suppressed: false,
  }));
  const shortEnv = Array.from({ length: 10 }, (_, i) => ({
    month: `2024-${String(i + 1).padStart(2, "0")}`,
    coveragePct: 85,
    value: 4 + i,
  }));
  const blocked = runIntegratedEnvironmentHealthAnalysis({
    healthRows: shortHealth,
    envRows: shortEnv,
    pollutant: "PM10",
    healthGroupLabel: "Respiratórias J00-J99",
    stationName: "Retiro",
  });
  assert.equal(blocked.status, "blocked");
  assert.ok(blocked.blockReasons.length >= 1);

  const realHealthJson = JSON.parse(
    fs.readFileSync(new URL("../public/data/saude/volta-redonda-saude-coletiva.json", import.meta.url), "utf8")
  );
  const realRows = realHealthJson.monthlySeries.map((m) => ({
    month: m.month,
    cases: m.sihHospitalizations.asma_j45_j46.value,
    suppressed: m.sihHospitalizations.asma_j45_j46.suppressed,
  }));
  const envRows = realHealthJson.monthlySeries.map((m, idx) => ({
    month: m.month,
    coveragePct: 85,
    value: (idx % 12) + 1,
  }));
  const computed = runIntegratedEnvironmentHealthAnalysis({
    healthRows: realRows,
    envRows,
    pollutant: "PM10",
    healthGroupLabel: "Asma J45-J46",
    stationName: "Retiro",
  });
  assert.equal(computed.status, "exploratory_computed");
  assert.equal(computed.suppressedMonthsExcluded, 23);
  assert.equal(computed.missingMonthsExcluded, 1);
  assert.equal(computed.lagResults.length, 4);
  assert.equal(computed.lagResults[0].bonferroniThreshold, 0.0125);
  assert.ok(computed.confounders.length >= 3);
  assert.ok(computed.alternativeExplanations.length >= 2);
});

test("registro reproduzível gera rascunho local não publicado em Markdown e inclui catálogo CNES", () => {
  const cnesList = listCatalogIndicatorsByDomain("saude-exposicao");
  assert.ok(cnesList.some((i) => i.id === "cnes-estrutura-assistencial-vr"));
  const rec = buildReproducibleAnalysisRecord({
    question: "Onde existem lacunas importantes de monitoramento?",
    sources: ["IBGE Censo 2022", "INEA 2020-2026"],
    parameters: { minCoveragePct: 75, pollutant: "PM10" },
    methodology: ["Comparação descritiva sem ranking arbitrário"],
    compatibilityVerdict: "exploratory",
    resultsSummary: ["55 de 58 bairros sem estação fixa INEA"],
    limitations: ["Estação pontual não mede exposição individual"],
    counterevidence: ["Sensores móveis ou campanhas pontuais podem cobrir parte do território"],
    alternativeHypotheses: ["Gradientes de vento alteram a pluma além dos limites administrativos de bairro"],
    datasetVersions: [{ id: "volta-redonda-saude-coletiva.json", versionOrPeriod: "2020-01..2026-09", reference: "SIH-SUS" }],
  });
  assert.equal(rec.publicationStatus, "local_draft_unpublished");
  const md = exportAnalysisRecordAsMarkdown(rec);
  assert.match(md, /local_draft_unpublished/);
  assert.match(md, /## 7\. Contraevidências/);
  assert.match(md, /## 8\. Hipóteses Alternativas/);
});
