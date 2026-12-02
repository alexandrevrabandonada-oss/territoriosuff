import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { ATTENTION_EPISODES } from "../src/data/air/attention-episodes-2020-2026.ts";
import { SMALL_CELL_SUPPRESSION_THRESHOLD as CONTRACT_THRESHOLD } from "../src/lib/collectiveHealthContracts.ts";
import {
  buildMonthlyEnvironmentSeries,
  directAgeStandardizedRate,
  evaluateEpidemiologicalDiagnostics,
  exploratoryMonthlyAssociation,
  MAX_HEALTH_CSV_BYTES,
  MIN_PAIRED_MONTHS,
  parseMonthlyHealthCsv,
  SMALL_CELL_SUPPRESSION_THRESHOLD,
  summarizeMunicipalAgeDenominators,
  WHO_3GROUP_STANDARD_WEIGHTS,
} from "../src/lib/healthEnvironmentIntegration.ts";

const perfil = JSON.parse(
  fs.readFileSync(new URL("../public/data/geografia/volta-redonda-bairros-perfil-2022.json", import.meta.url), "utf8")
);

// Fixtures abaixo existem apenas para testar funções; NÃO representam dados reais e não são distribuídas.

test("limiar de supressão é idêntico ao do contrato 3.1", () => {
  assert.equal(SMALL_CELL_SUPPRESSION_THRESHOLD, CONTRACT_THRESHOLD);
});

test("CSV: ausência vira null (nunca zero), células <5 são suprimidas, duplicatas e linhas inválidas são rejeitadas", () => {
  const csv = "month,cases\n2024-01,12\n2024-02,-\n2024-03,3\n2024-04,0\n2024-04,9\n2024-13,5\n2024-05,x";
  const { rows, rejected } = parseMonthlyHealthCsv(csv);
  const by = Object.fromEntries(rows.map((r) => [r.month, r]));
  assert.equal(by["2024-01"].cases, 12);
  assert.equal(by["2024-02"].cases, null);
  assert.equal(by["2024-02"].suppressed, false);
  assert.equal(by["2024-03"].cases, null);
  assert.equal(by["2024-03"].suppressed, true);
  assert.equal(by["2024-04"].cases, 0); // zero informado é zero
  assert.equal(rejected.length, 3);
  assert.equal(parseMonthlyHealthCsv("a,b\n1,2").rejected[0].line, 1);
});

test("taxa padronizada exige todos os estratos válidos e pesos que somam 1", () => {
  const ok = directAgeStandardizedRate([
    { label: "0-4", cases: 10, population: 1000, standardWeight: 0.25 },
    { label: "5-59", cases: 20, population: 4000, standardWeight: 0.5 },
    { label: "60+", cases: 30, population: 1000, standardWeight: 0.25 },
  ]);
  assert.equal(ok.ratePer100k, 1250);
  const bad = directAgeStandardizedRate([
    { label: "0-4", cases: null, population: 1000, standardWeight: 0.5 },
    { label: "60+", cases: 3, population: 1000, standardWeight: 0.5 },
  ]);
  assert.equal(bad.ratePer100k, null);
  assert.ok(bad.reasons.length >= 2);
  assert.equal(directAgeStandardizedRate([{ label: "x", cases: 10, population: 100, standardWeight: 0.4 }]).ratePer100k, null);
});

test("associação exploratória: n mínimo, descarta lacunas/baixa cobertura, defasagem validada e sem alegação causal", () => {
  const months = [];
  for (let i = 0; i < 30; i++) months.push(`${2022 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  const env = months.map((m, i) => ({ month: m, value: i + 1, coveragePct: 90 }));
  const health = months.map((m, i) => ({ month: m, cases: 100 + i * 2, suppressed: false }));
  const res = exploratoryMonthlyAssociation(health, env);
  assert.equal(res.allowed, true);
  assert.equal(res.spearman, 1);
  assert.equal(res.evidenceType, "exploratory_association_not_causal");
  assert.ok(res.caveats.some((c) => /causalidade/.test(c)));

  const lowCov = env.map((e, i) => (i < 10 ? { ...e, coveragePct: 50 } : e));
  const r2 = exploratoryMonthlyAssociation(health, lowCov);
  assert.equal(r2.droppedMonths, 10);
  assert.equal(r2.pairedMonths, 20);
  assert.equal(r2.allowed, false);
  assert.equal(r2.spearman, null);
  assert.ok(r2.reasons[0].includes(String(MIN_PAIRED_MONTHS)));

  assert.equal(exploratoryMonthlyAssociation(health, env, 9).allowed, false);
  const lag1 = exploratoryMonthlyAssociation(health, env, 1);
  assert.equal(lag1.pairedMonths, 29);
});

test("limite de tamanho CSV, pesos OMS, denominadores IBGE 2022 e série mensal real do INEA", () => {
  const oversized = "month,cases\n" + "2024-01,10\n".repeat(Math.ceil(MAX_HEALTH_CSV_BYTES / 10) + 5);
  const ovRes = parseMonthlyHealthCsv(oversized);
  assert.equal(ovRes.rows.length, 0);
  assert.match(ovRes.rejected[0].reason, /256 KB/);

  const wSum = WHO_3GROUP_STANDARD_WEIGHTS.children0to4 + WHO_3GROUP_STANDARD_WEIGHTS.age5to59 + WHO_3GROUP_STANDARD_WEIGHTS.age60Plus;
  assert.ok(Math.abs(wSum - 1) < 1e-9);

  const denom = summarizeMunicipalAgeDenominators(perfil);
  assert.equal(denom.neighborhoodCount, 58);
  assert.equal(denom.children0to4 + denom.age5to59 + denom.age60Plus, denom.ageUniverseTotal);

  const envReal = buildMonthlyEnvironmentSeries(ATTENTION_EPISODES, "69", "PM10", "who_exceedance_days");
  assert.ok(envReal.length >= 24);
  assert.ok(envReal.every((r) => /^\d{4}-\d{2}$/.test(r.month)));

  const months = [];
  for (let i = 0; i < 30; i++) months.push(`${2022 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  const diag = evaluateEpidemiologicalDiagnostics(
    months.map((m, i) => ({ month: m, cases: 80 + (i % 12) * 3, suppressed: false })),
    months.map((m, i) => ({ month: m, value: 10 + (i % 6), coveragePct: i < 4 ? 65 : 92 })),
    0
  );
  assert.equal(diag.coverageSensitivity.length, 3);
  assert.equal(diag.lagSweepCount, 4);
  assert.match(diag.multipleComparisonsNote, /comparaç/i);
});
