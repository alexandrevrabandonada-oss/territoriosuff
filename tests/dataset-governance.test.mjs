import test from "node:test";
import assert from "node:assert/strict";

import {
  evaluateDatasetUpdate,
  SEMEAR_40_DATASET_CONTRACTS,
} from "../src/lib/datasetGovernance.ts";

test("contratos 4.0 mantêm autoUpdateEnabled=false e autoDeployEnabled=false na SEMEAR 3.4", () => {
  assert.ok(SEMEAR_40_DATASET_CONTRACTS.length >= 4);
  for (const c of SEMEAR_40_DATASET_CONTRACTS) {
    assert.equal(c.autoUpdateEnabled, false);
    assert.equal(c.autoDeployEnabled, false);
    assert.ok(c.retrospectiveRevisionPolicy.length > 20);
    assert.ok(c.qualityGateRule.length > 20);
    assert.ok(c.privacyRule.length > 15);
  }
});

test("evaluateDatasetUpdate detecta alteração SHA-256, revisão retrospectiva e expiração temporal", () => {
  const sih = SEMEAR_40_DATASET_CONTRACTS[0];
  const prev = {
    datasetId: sih.datasetId,
    version: "2026-09",
    sha256: "a".repeat(64),
    extractedAt: "2026-11-01T00:00:00Z",
    recordCount: 81,
    operationalStatus: "available",
  };
  const sameCountNewHash = {
    ...prev,
    sha256: "b".repeat(64),
    extractedAt: "2026-12-01T00:00:00Z",
  };
  const ev = evaluateDatasetUpdate(sih, prev, sameCountNewHash, "2026-12-01T12:00:00Z");
  assert.equal(ev.changed, true);
  assert.equal(ev.retrospectiveRevisionDetected, true);
  assert.equal(ev.temporalValidity, "valid");
  assert.equal(ev.requiresHumanReview, true);

  const stale = evaluateDatasetUpdate(sih, prev, prev, "2027-02-01T00:00:00Z");
  assert.equal(stale.temporalValidity, "stale");
  assert.equal(stale.requiresHumanReview, true);
});
