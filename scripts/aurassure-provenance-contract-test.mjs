import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AURASSURE_PROVENANCE_CONTRACT,
  auditSnapshot,
  classifyProviderField,
  inspectLinkedSources,
  normalizeSnapshots,
  reconcileMeasurements,
  summarizeCoverage,
} from './aurassure-provenance-contract.mjs';
import {
  cloneSnapshot,
  provenanceFixtureWindow,
  validSyntheticSnapshots,
} from '../tests/fixtures/aurassure-sprint02-fixture.mjs';

const now = Date.parse('2026-11-20T00:00:00.000Z');
const normalized = normalizeSnapshots(validSyntheticSnapshots, { now });
assert.deepEqual(normalized.errors, []);
assert.equal(normalized.rows.length, 3, 'source duplicate key should normalize to one newest record');
assert.ok(normalized.warnings.includes('duplicate_key_across_snapshots_resolved_by_latest_snapshot'));

const firstRow = normalized.rows.find((row) => row.measured_at === '2026-11-19T12:00:00.000Z');
const updatedRow = normalized.rows.find((row) => row.measured_at === '2026-11-19T12:15:00.000Z');
const suspectNo2Row = normalized.rows.find((row) => row.measured_at === '2026-11-19T12:45:00.000Z');
assert.ok(firstRow);
assert.equal(firstRow.source_snapshot_id, validSyntheticSnapshots[0].id);
assert.ok(updatedRow);
assert.equal(updatedRow.source_snapshot_id, validSyntheticSnapshots[1].id);
assert.equal(updatedRow.no2, 41);
assert.deepEqual(updatedRow.qa_flags.sort(), ['missing_pm10', 'provider_aqi_missing']);
assert.ok(updatedRow.quality_observations.includes('no2_unit_unverified'));
assert.equal(updatedRow.qa_status, 'pending_units_calibration_and_methodology');
assert.equal(updatedRow.provenance_status.publication_allowed, false);
assert.ok(suspectNo2Row);
assert.equal(suspectNo2Row.no2, -0.5, 'preserve source number without disguising the anomaly');
assert.ok(suspectNo2Row.quality_observations.includes('negative_no2_value_suspect'));
assert.ok(auditSnapshot(validSyntheticSnapshots[1], { now }).warnings.includes('negative_no2_value_suspect'));

const highButNonnegative = normalizeSnapshots([validSyntheticSnapshots[0]], { now }).rows
  .find((row) => row.measured_at === '2026-11-19T12:45:00.000Z');
assert.equal(highButNonnegative.no2, 999);
assert.ok(highButNonnegative.quality_observations.includes('no2_unit_unverified'));
assert.ok(!highButNonnegative.quality_observations.includes('negative_no2_value_suspect'),
  'unknown gas units forbid arbitrary ppb threshold classification');
assert.equal(highButNonnegative.qa_status, AURASSURE_PROVENANCE_CONTRACT.qa.defaultStatus);
assert.equal(highButNonnegative.provenance_status.storage_timezone, 'UTC instant');
assert.equal(highButNonnegative.provenance_status.display_timezone, 'America/Sao_Paulo');

const coverage = summarizeCoverage(normalized.rows, {
  stationId: 46560,
  fromSeconds: provenanceFixtureWindow.from_time,
  uptoSeconds: provenanceFixtureWindow.upto_time,
  periodSeconds: 900,
});
assert.deepEqual(coverage, {
  stationId: 46560,
  expectedSlots: 4,
  observedSlots: 3,
  missingSlots: 1,
  cadenceGaps: 1,
  coveragePercent: 75,
  status: 'partial',
});
assert.equal(summarizeCoverage([], {
  stationId: 46561,
  fromSeconds: provenanceFixtureWindow.from_time,
  uptoSeconds: provenanceFixtureWindow.upto_time,
  periodSeconds: 900,
}).status, 'no_measurements');

const goodReconciliation = reconcileMeasurements(validSyntheticSnapshots, normalized.rows, { now });
assert.equal(goodReconciliation.ok, true);
assert.deepEqual(goodReconciliation.errors, []);
assert.deepEqual(goodReconciliation.counts, { snapshots: 2, normalizedExpected: 3, normalizedActual: 3 });
assert.equal(goodReconciliation.linkedCounts.snapshotsVerified, 2);
assert.equal(goodReconciliation.linkedCounts.uniqueMatches, 3);

for (const [input, expected] of [
  [{}, 'parameter_absent'], [{ aqi: null }, 'parameter_null'], [{ aqi: {} }, 'empty_object'],
  [{ aqi: { metadata: true } }, 'field_absent'], [{ aqi: { value: null } }, 'explicit_null'],
  [{ aqi: { value: 0 } }, 'numeric_zero'], [{ aqi: { value: 1.5 } }, 'numeric'],
  [{ aqi: { value: '0' } }, 'numeric_string'], [{ aqi: { value: '' } }, 'invalid_value_type'],
  [{ aqi: { value: false } }, 'invalid_value_type'], [{ aqi: [] }, 'invalid_parameter_type'],
]) assert.equal(classifyProviderField(input, 'aqi', 'value'), expected);

function syntheticCase(paramValues) {
  const snapshot = cloneSnapshot(validSyntheticSnapshots[0]);
  snapshot.response_json.data = [snapshot.response_json.data[0]];
  snapshot.response_json.data[0].parameter_values = paramValues;
  snapshot.response_text = JSON.stringify(snapshot.response_json);
  snapshot.response_sha256 = createHash('sha256').update(snapshot.response_text).digest('hex');
  return snapshot;
}
const shapeSnapshot = syntheticCase({ 'pm2.5': { avg: 0 }, pm10: { avg: 1 }, aqi: {} });
const shapeRows = normalizeSnapshots([shapeSnapshot], { now }).rows;
assert.equal(shapeRows[0].pm25, 0);
assert.equal(shapeRows[0].provider_aqi, null);
const shapeResult = reconcileMeasurements([shapeSnapshot], shapeRows, { now });
assert.equal(shapeResult.ok, true);
assert.deepEqual(shapeResult.linkedCounts.shapes, { pm25: { numeric_zero: 1 }, aqi: { empty_object: 1 } });
for (const [value, shape] of [[undefined, 'parameter_absent'], [null, 'parameter_null'], [{ value: null }, 'explicit_null'], [{ note: 'synthetic' }, 'field_absent'], [{ value: '0' }, 'numeric_string']]) {
  const params = { 'pm2.5': { avg: 0 }, pm10: { avg: 1 } };
  if (value !== undefined) params.aqi = value;
  const snapshot = syntheticCase(params);
  const rows = normalizeSnapshots([snapshot], { now }).rows;
  const result = reconcileMeasurements([snapshot], rows, { now });
  assert.equal(result.ok, true, shape);
  assert.equal(result.linkedCounts.shapes.aqi[shape], 1);
  assert.equal(rows[0].provider_aqi, shape === 'numeric_string' ? 0 : null);
}
const wrongZero = structuredClone(shapeRows);
wrongZero[0].pm25 = null;
assert.ok(reconcileMeasurements([shapeSnapshot], wrongZero, { now }).errors.includes('linked_pm25_mismatch'));
const falseZero = structuredClone(shapeRows);
falseZero[0].pm25 = false;
assert.ok(reconcileMeasurements([shapeSnapshot], falseZero, { now }).errors.includes('linked_pm25_mismatch'));
const missingField = structuredClone(shapeRows);
delete missingField[0].provider_aqi;
assert.ok(reconcileMeasurements([shapeSnapshot], missingField, { now }).errors.includes('linked_aqi_field_missing'));
const ambiguous = cloneSnapshot(shapeSnapshot);
ambiguous.response_json.data.push(structuredClone(ambiguous.response_json.data[0]));
ambiguous.response_text = JSON.stringify(ambiguous.response_json);
ambiguous.response_sha256 = createHash('sha256').update(ambiguous.response_text).digest('hex');
assert.ok(inspectLinkedSources([ambiguous], shapeRows, { now }).errors.includes('ambiguous_linked_source_match'));
assert.ok(inspectLinkedSources([shapeSnapshot, shapeSnapshot], shapeRows, { now }).errors.includes('duplicate_snapshot_id'));
const linkedBadHash = cloneSnapshot(shapeSnapshot);
linkedBadHash.response_sha256 = '0'.repeat(64);
assert.ok(inspectLinkedSources([linkedBadHash], shapeRows, { now }).errors.includes('raw_response_sha256_mismatch'));
const linkedBadMirror = cloneSnapshot(shapeSnapshot);
linkedBadMirror.response_json.data[0].parameter_values.aqi = { value: 42 };
assert.ok(inspectLinkedSources([linkedBadMirror], shapeRows, { now }).errors.includes('raw_json_mirror_mismatch'));
for (const invalidValue of [false, [], {}, 'not-a-number']) {
  const invalid = syntheticCase({ 'pm2.5': { avg: 1 }, aqi: { value: invalidValue } });
  assert.ok(inspectLinkedSources([invalid], [{ ...shapeRows[0], source_snapshot_id: invalid.id }], { now }).errors.includes('source_aqi_invalid_type'));
}

const altered = structuredClone(normalized.rows);
altered[1].pm25 += 1;
const badValueReconciliation = reconcileMeasurements(validSyntheticSnapshots, altered, { now });
assert.equal(badValueReconciliation.ok, false);
assert.ok(badValueReconciliation.errors.includes('normalized_pm25_mismatch'));

const badReference = structuredClone(normalized.rows);
badReference[1].source_snapshot_id = validSyntheticSnapshots[0].id;
const badReferenceReconciliation = reconcileMeasurements(validSyntheticSnapshots, badReference, { now });
assert.ok(badReferenceReconciliation.errors.includes('source_snapshot_id_mismatch'));

const duplicateNormalized = [...normalized.rows, structuredClone(normalized.rows[0])];
assert.ok(reconcileMeasurements(validSyntheticSnapshots, duplicateNormalized, { now }).errors.includes('duplicate_normalized_primary_key'));

const badHash = cloneSnapshot(validSyntheticSnapshots[0]);
badHash.response_sha256 = '0'.repeat(64);
assert.ok(auditSnapshot(badHash, { now }).errors.includes('raw_response_sha256_mismatch'));

const badRequestMeta = cloneSnapshot(validSyntheticSnapshots[0]);
badRequestMeta.request_meta.parameters = ['no_such_parameter'];
assert.ok(auditSnapshot(badRequestMeta, { now }).errors.includes('requested_parameter_metadata_invalid'));

const stationsSnapshot = cloneSnapshot(validSyntheticSnapshots[0]);
stationsSnapshot.operation = 'stations';
stationsSnapshot.request_meta = { operation: 'stations' };
stationsSnapshot.response_json = { provider_station_catalog: [{ id: 46560, label: 'synthetic' }] };
stationsSnapshot.response_text = JSON.stringify(stationsSnapshot.response_json);
stationsSnapshot.response_sha256 = createHash('sha256').update(stationsSnapshot.response_text).digest('hex');
assert.deepEqual(normalizeSnapshots([stationsSnapshot], { now }).rows, [], 'station discovery snapshot is checked but never normalized as a reading');

const badMirror = cloneSnapshot(validSyntheticSnapshots[0]);
badMirror.response_json.data[0].parameter_values.no2.avg = '9999';
assert.ok(auditSnapshot(badMirror, { now }).errors.includes('raw_json_mirror_mismatch'));

const unitInValue = cloneSnapshot(validSyntheticSnapshots[0]);
unitInValue.response_json.data[0].parameter_values.no2.avg = '35 ppb';
unitInValue.response_text = JSON.stringify(unitInValue.response_json);
unitInValue.response_sha256 = createHash('sha256').update(unitInValue.response_text).digest('hex');
assert.ok(auditSnapshot(unitInValue, { now }).errors.includes('provider_numeric_value_invalid'),
  'units must stay metadata, never be silently parsed from a measurement value');

const conflictingDuplicates = cloneSnapshot(validSyntheticSnapshots[0]);
conflictingDuplicates.response_json.data.push(structuredClone(conflictingDuplicates.response_json.data[0]));
conflictingDuplicates.response_json.data.at(-1).parameter_values.no2.avg = '999';
conflictingDuplicates.response_text = JSON.stringify(conflictingDuplicates.response_json);
conflictingDuplicates.response_sha256 = createHash('sha256').update(conflictingDuplicates.response_text).digest('hex');
assert.ok(auditSnapshot(conflictingDuplicates, { now }).errors.includes('conflicting_duplicate_within_snapshot'));

const future = cloneSnapshot(validSyntheticSnapshots[0]);
future.response_json.data[0].time = Math.floor(now / 1000) + 301;
future.response_text = JSON.stringify(future.response_json);
future.response_sha256 = createHash('sha256').update(future.response_text).digest('hex');
assert.ok(auditSnapshot(future, { now }).warnings.includes('measurement_future_over_5m'));

const offGrid = cloneSnapshot(validSyntheticSnapshots[0]);
offGrid.response_json.data[0].time += 1;
offGrid.response_text = JSON.stringify(offGrid.response_json);
offGrid.response_sha256 = createHash('sha256').update(offGrid.response_text).digest('hex');
assert.ok(auditSnapshot(offGrid, { now }).warnings.includes('measurement_off_period_grid'));

assert.equal(Date.parse('2026-11-19T09:00:00.000-03:00'), Date.parse('2026-11-19T12:00:00.000Z'));
assert.deepEqual(AURASSURE_PROVENANCE_CONTRACT.calibration, {
  status: 'not_documented', deviceModel: null, firmware: null, calibrationReference: null,
});
assert.equal(AURASSURE_PROVENANCE_CONTRACT.units.gases.no2, 'unverified');
assert.equal(AURASSURE_PROVENANCE_CONTRACT.qa.publicationAllowed, false);

const temporaryDirectory = await mkdtemp(join(tmpdir(), 'semear-aurassure-provenance-'));
try {
  const inputPath = join(temporaryDirectory, 'synthetic-export.json');
  await writeFile(inputPath, JSON.stringify({
    snapshots: validSyntheticSnapshots,
    measurements: normalized.rows,
    coverage_windows: [{
      station_id: provenanceFixtureWindow.station_id,
      from_time: provenanceFixtureWindow.from_time,
      upto_time: provenanceFixtureWindow.upto_time,
      aggregation_period_seconds: 900,
    }],
  }));
  const cli = spawnSync(process.execPath, [
    'scripts/aurassure-provenance-audit.mjs', inputPath, '--now', new Date(now).toISOString(),
  ], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  const cliSummary = JSON.parse(cli.stdout);
  assert.equal(cliSummary.ok, true);
  assert.equal(cliSummary.linkedCounts.snapshotsVerified, 2);
  assert.equal(cliSummary.linkedCounts.uniqueMatches, 3);
  assert.equal(cliSummary.linkedCounts.shapes.aqi.empty_object, 1);
  assert.deepEqual(cliSummary.coverage[0], coverage);
  assert.ok(!cli.stdout.includes('UNCONFIRMED_VENDOR_UNIT'), 'CLI must not print source payload values');
  assert.ok(!cli.stdout.includes(validSyntheticSnapshots[0].id), 'CLI must not print source identifiers');

  const broken = JSON.parse(await readFile(inputPath, 'utf8'));
  broken.measurements[0].source_snapshot_id = '00000000-0000-4000-8000-000000000000';
  await writeFile(inputPath, JSON.stringify(broken));
  const rejectedCli = spawnSync(process.execPath, ['scripts/aurassure-provenance-audit.mjs', inputPath], { encoding: 'utf8' });
  assert.equal(rejectedCli.status, 1);
  assert.ok(JSON.parse(rejectedCli.stdout).errors.includes('source_snapshot_id_mismatch'));
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

console.log('Aurassure Sprint 02 provenance contract: synthetic fixture and offline CLI checks passed.');
