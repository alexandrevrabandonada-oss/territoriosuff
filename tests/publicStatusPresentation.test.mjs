import assert from "node:assert/strict";
import test from "node:test";

import { presentAurassurePublicStatus } from "../src/lib/aurassure/publicStatusPresentation.ts";

const now = Date.parse("2026-11-19T15:00:00.000Z");
const measured = (ageMs = 15 * 60_000) => new Date(now - ageMs).toISOString();
const fresh = (overrides = {}) => ({
  last_measured_at: measured(),
  last_capture_at: measured(),
  last_checked_at: new Date(now - 60_000).toISOString(),
  collection_status: "receiving",
  ...overrides
});

test("missing station status waits for confirmation", () => {
  assert.equal(presentAurassurePublicStatus(undefined, { now }).state, "awaiting");
});

test("fresh measurements may be described as receiving", () => {
  assert.equal(presentAurassurePublicStatus(fresh(), { now }).label, "Recebendo medições");
});

test("measurement age is human-readable", () => {
  const result = presentAurassurePublicStatus(fresh({ last_measured_at: measured(42 * 60_000) }), { now });
  assert.equal(result.measurementAgeLabel, "há 42 min");
});

test("a measurement exactly 90 minutes old is at, not beyond, the stale boundary", () => {
  const result = presentAurassurePublicStatus(fresh({ last_measured_at: measured(90 * 60_000) }), { now });
  assert.equal(result.state, "receiving");
});

test("a measurement older than 90 minutes is marked delayed", () => {
  const result = presentAurassurePublicStatus(fresh({ last_measured_at: measured(90 * 60_000 + 1) }), { now });
  assert.equal(result.label, "Medições atrasadas");
});

test("backend stale status is not hidden by a recent timestamp", () => {
  const result = presentAurassurePublicStatus(fresh({ collection_status: "stale" }), { now });
  assert.equal(result.label, "Medições atrasadas");
});

test("degraded coverage remains distinct from freshness", () => {
  const result = presentAurassurePublicStatus(fresh({ collection_status: "coverage_degraded" }), { now });
  assert.equal(result.state, "coverage_degraded");
});

test("explicit no-measurements state is not rendered as zero", () => {
  const result = presentAurassurePublicStatus(fresh({ last_measured_at: null, collection_status: "no_measurements" }), { now });
  assert.equal(result.label, "Sem medições");
  assert.equal(result.measurementAgeLabel, "Sem medição disponível");
});

test("a receiving status without a measurement fails closed to no measurements", () => {
  assert.equal(presentAurassurePublicStatus(fresh({ last_measured_at: null }), { now }).state, "no_measurements");
});

test("a timestamp at the five-minute clock-skew tolerance remains usable but explicit", () => {
  const result = presentAurassurePublicStatus(fresh({ last_measured_at: new Date(now + 5 * 60_000).toISOString() }), { now });
  assert.equal(result.state, "receiving");
  assert.match(result.measurementAgeLabel, /à frente do relógio/);
});

test("timestamps more than five minutes in the future are inconsistent", () => {
  for (const field of ["last_measured_at", "last_capture_at", "last_checked_at"]) {
    const result = presentAurassurePublicStatus(fresh({ [field]: new Date(now + 5 * 60_000 + 1).toISOString() }), { now });
    assert.equal(result.state, "clock_inconsistent", field);
  }
});

test("malformed timestamps are not treated as current", () => {
  assert.equal(presentAurassurePublicStatus(fresh({ last_measured_at: "yesterday-ish" }), { now }).state, "clock_inconsistent");
});

test("an old status check is presented as stale even when the measurement is recent", () => {
  const result = presentAurassurePublicStatus(fresh({ last_checked_at: new Date(now - 46 * 60_000).toISOString() }), { now });
  assert.equal(result.label, "Situação desatualizada");
});

test("saved cache is never labeled as live receiving data", () => {
  const result = presentAurassurePublicStatus(fresh(), { now, isCached: true });
  assert.equal(result.label, "Consulta salva");
  assert.equal(result.isCached, true);
  assert.notEqual(result.label, "Recebendo medições");
});
