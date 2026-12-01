import assert from "node:assert/strict";
import test from "node:test";
import { summarizeHours, comparePairedHours } from "../scripts/inea-hourly-evidence.mjs";

const start = "2025-03-01T00:00:00";
const end = "2025-03-01T04:00:00";
const row = (h, value, extra = {}) => ({ source: "INEA", source_system: "WEBLAKES_CONCENTRATION_WITH_WIND",
  station_id: "69", parameter_id: "18", unit: "µg/m³", datetime: "2025-03-01T0" + h + ":00:00",
  value, validation_status: "NO_EXPLICIT_QAQC_IN_TABLE", ...extra });

test("duplicates, zeros and invalid values do not fill the calendar", () => {
  const { summary } = summarizeHours([row(0, 10), row(0, 10), row(1, 0, { validation_status: "ZERO_VALUE_REVIEW" }),
    row(3, null, { validation_status: "INVALID_VALUE" })], "69", "18", start, end);
  assert.equal(summary.coveragePct, 25);
  assert.equal(summary.observedHours, 3);
  assert.equal(summary.duplicateRows, 1);
  assert.deepEqual(summary.gaps, [{ from: "2025-03-01T01:00:00", toExclusive: end, hours: 3 }]);
});
test("contradictory same-hour values are excluded from concentrations", () => {
  const data = summarizeHours([row(0, 10), row(0, 11)], "69", "18", start, end);
  assert.equal(data.summary.conflictingHours, 1);
  assert.equal(data.summary.monthly[0].mean, null);
});
test("source, station, unit, and exact hour are required", () => {
  const data = summarizeHours([row(0, 10, { source: "Aurassure" }), row(0, 8, { unit: "ppm" }),
    row(0, 11, { station_id: "70" }), row(0, 5, { datetime: "2025-03-01T00:15:00" })], "69", "18", start, end);
  assert.equal(data.summary.rejected, 4);
  assert.equal(data.summary.usableHours, 0);
});
test("comparison uses only common hours and leaves missing result null", () => {
  const a = summarizeHours([row(0, 11), row(1, 22)], "69", "18", start, end);
  const b = summarizeHours([row(1, 17, { station_id: "70" })], "70", "18", start, end);
  assert.deepEqual(comparePairedHours(a, b), { stations: ["69", "70"], parameter: "18", pairedHours: 1, means: [22, 17], meanDifference: 5 });
  assert.equal(comparePairedHours(a, summarizeHours([], "70", "18", start, end)).meanDifference, null);
});
test("calendar includes missing months; a partial season cannot yield a mean", () => {
  const result = summarizeHours([row(0, 18)], "69", "18", start, "2025-05-02T00:00:00").summary;
  assert.equal(result.monthly[1].expectedHours, 720);
  assert.equal(result.monthly[1].mean, null);
  assert.equal(result.seasonalWindows[0].state, "partial_window");
  assert.equal(result.seasonalWindows[0].mean, null);
});
test("entire seasonal window with insufficient coverage suppresses its mean", () => {
  const result = summarizeHours([row(0, 18)], "69", "18", start, "2025-06-01T00:00:00").summary;
  assert.equal(result.seasonalWindows[0].state, "low_coverage");
  assert.equal(result.seasonalWindows[0].mean, null);
});
test("comparison of other windows or pollutants is rejected", () => {
  const a = summarizeHours([], "69", "18", start, end);
  assert.throws(() => comparePairedHours(a, summarizeHours([], "70", "20", start, end)));
  assert.throws(() => comparePairedHours(a, summarizeHours([], "70", "18", start, "2025-03-02T00:00:00")));
});
