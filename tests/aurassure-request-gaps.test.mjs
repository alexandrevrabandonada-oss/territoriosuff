import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { diagnoseRequestGaps } from '../scripts/aurassure-request-gaps.mjs';
import { cloneSnapshot, validSyntheticSnapshots, provenanceFixtureWindow as window } from './fixtures/aurassure-sprint02-fixture.mjs';

const from = window.from_time;
const now = Date.parse('2026-11-20T00:00:00Z');
const row = (time) => ({ station_id: window.station_id, aggregation_period_seconds: 900, measured_at: new Date(time * 1000).toISOString() });
const run = (snapshots, staging = [], windows = [window]) => diagnoseRequestGaps(snapshots, staging, windows, { now })[0];
const hash = (snapshot) => {
  snapshot.response_text = JSON.stringify(snapshot.response_json);
  snapshot.response_sha256 = createHash('sha256').update(snapshot.response_text).digest('hex');
  return snapshot;
};

test('distinguishes response omissions from raw rows missing in staging', () => {
  const result = run(validSyntheticSnapshots, [row(from), row(from + 900)]);
  assert.equal(result.expected_slots, 4);
  assert.deepEqual(result.counts, {
    staged: 2, raw_without_staging: 1, absent_from_persisted_response: 1,
    request_not_observed: 0, boundary_only: 0, indeterminate: 0,
  });
  assert.doesNotMatch(JSON.stringify(result), /provider_values|response_text|999\.0/);
});

test('a different station or period does not establish a request', () => {
  const snapshot = cloneSnapshot(validSyntheticSnapshots[0]);
  snapshot.request_meta.aggregation_period = 3600;
  assert.equal(run([snapshot]).counts.request_not_observed, 4);
  const peer = run(validSyntheticSnapshots, [], [{ ...window, station_id: 46561 }]);
  assert.equal(peer.counts.request_not_observed, 4);
  assert.equal(peer.slots_without_target_raw_with_peer_raw, 3);
});

test('boundary-only coverage does not prove omission', () => {
  const snapshot = cloneSnapshot(validSyntheticSnapshots[0]);
  snapshot.response_json.data = [];
  const result = run([hash(snapshot)]);
  assert.equal(result.counts.boundary_only, 1);
  assert.equal(result.counts.absent_from_persisted_response, 3);
});

test('malformed and tampered payloads are indeterminate', () => {
  const snapshot = cloneSnapshot(validSyntheticSnapshots[0]);
  snapshot.response_json.data = { invalid: true };
  assert.equal(run([hash(snapshot)]).counts.indeterminate, 4);
  assert.equal(run([{ ...validSyntheticSnapshots[0], response_sha256: '0'.repeat(64) }]).counts.indeterminate, 4);
});

test('staging without correlated raw is indeterminate and windows must be aligned', () => {
  assert.equal(run([], [row(from)]).counts.indeterminate, 1);
  assert.throws(() => run([], [], [{ ...window, from_time: from + 1 }]), /invalid_gap_diagnostic_window/);
});

test('distinguishes a missing pollutant in a present station row and an unrequested pollutant', () => {
  const snapshot = cloneSnapshot(validSyntheticSnapshots[0]);
  snapshot.response_json.data[1].parameter_values.pm10 = {};
  const result = run([hash(snapshot)], [], [{ ...window, parameter: 'pm10' }]);
  assert.equal(result.counts.raw_without_staging, 2);
  assert.equal(result.counts.absent_from_persisted_response, 2);
  const unrequested = run([snapshot], [], [{ ...window, parameter: 'so2' }]);
  assert.equal(unrequested.counts.request_not_observed, 4);
});
