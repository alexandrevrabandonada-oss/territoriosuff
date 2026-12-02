import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  applyComplementaryRowSuppression,
  applyComplementarySubtotalSuppression,
  auditPublicHealthPayload,
  SMALL_CELL_THRESHOLD,
  suppressPrimaryCount,
} from "../src/lib/healthPrivacy.ts";

test("supressão primária oculta contagens 1..4 mas preserva 0 e >= 5", () => {
  assert.equal(SMALL_CELL_THRESHOLD, 5);
  assert.deepEqual(suppressPrimaryCount(0), { value: 0, suppressed: false, suppressionReason: "none" });
  assert.deepEqual(suppressPrimaryCount(1), { value: null, suppressed: true, suppressionReason: "primary_small_cell" });
  assert.deepEqual(suppressPrimaryCount(4), { value: null, suppressed: true, suppressionReason: "primary_small_cell" });
  assert.deepEqual(suppressPrimaryCount(5), { value: 5, suppressed: false, suppressionReason: "none" });
  assert.deepEqual(suppressPrimaryCount(null), { value: null, suppressed: false, suppressionReason: "missing_source" });
});

test("supressão complementar em faixas etárias impede recuperação de célula pequena via Total - soma", () => {
  // Apenas 1 célula < 5 (3 casos): deve co-suprimir a menor célula positiva restante (7 casos)
  const row = applyComplementaryRowSuppression([3, 7, 12, 45], true);
  assert.equal(row[0].value, null);
  assert.equal(row[0].suppressionReason, "primary_small_cell");
  assert.equal(row[1].value, null);
  assert.equal(row[1].suppressionReason, "complementary_cell_suppression");
  assert.equal(row[2].value, 12);
  assert.equal(row[3].value, 45);

  // Quando 2+ células já são < 5, não é possível recuperar nenhuma por subtração do total
  const rowTwo = applyComplementaryRowSuppression([2, 4, 10, 50], true);
  assert.equal(rowTwo[0].value, null);
  assert.equal(rowTwo[1].value, null);
  assert.equal(rowTwo[2].value, 10);
  assert.equal(rowTwo[3].value, 50);
});

test("supressão complementar entre total J00-J99 e subgrupos impede recuperação por diferença", () => {
  const total = suppressPrimaryCount(40);
  const subs = [suppressPrimaryCount(25), suppressPrimaryCount(12), suppressPrimaryCount(3)];
  const safe = applyComplementarySubtotalSuppression(total, subs);
  assert.equal(safe.total.value, 40);
  assert.equal(safe.subgroups[2].value, null);
  assert.equal(safe.subgroups[2].suppressionReason, "primary_small_cell");
  // Menor subgrupo positivo restante (12) deve ser co-suprimido
  assert.equal(safe.subgroups[1].value, null);
  assert.equal(safe.subgroups[1].suppressionReason, "complementary_cell_suppression");
  assert.equal(safe.subgroups[0].value, 25);
});

test("auditoria pública rejeita células pequenas expostas, valores suprimidos vazados e caminhos locais", () => {
  assert.deepEqual(
    auditPublicHealthPayload({ ok: true, row: { value: null, suppressed: true, suppressionReason: "primary_small_cell" } }),
    []
  );
  const leakedVal = auditPublicHealthPayload({ row: { value: 3, suppressed: true, suppressionReason: "primary_small_cell" } });
  assert.ok(leakedVal.length >= 1);
  const leakedSmall = auditPublicHealthPayload({ month: "2024-01", cases: 2 });
  assert.ok(leakedSmall.length >= 1);
  const leakedPath = auditPublicHealthPayload({ note: "C:\\Users\\test\\reports/internal/a.json" });
  assert.ok(leakedPath.length >= 1);
});

test("dataset público real de Volta Redonda passa 100% na auditoria de privacidade e supressão complementar", () => {
  const realJson = JSON.parse(
    fs.readFileSync(new URL("../public/data/saude/volta-redonda-saude-coletiva.json", import.meta.url), "utf8")
  );
  assert.equal(realJson.municipality.ibgeCode7, "3306305");
  assert.equal(realJson.locationBasis, "residence_municipality");
  assert.equal(realJson.coverageSummary.firstMonth, "2020-01");
  assert.equal(realJson.coverageSummary.lastMonth, "2026-09");
  assert.equal(realJson.coverageSummary.reportedMonths, realJson.coverageSummary.calendarSpanMonths);
  assert.deepEqual(realJson.coverageSummary.missingCalendarMonths, []);
  assert.equal(realJson.monthlySeries.length, 81);
  assert.deepEqual(auditPublicHealthPayload(realJson), []);
  // Confirma que nenhuma célula suprimida vazou número e que critérios não-aditivos estão presentes
  assert.match(realJson.inclusionCriteria.nonAdditiveWarning, /não somar/i);
});
