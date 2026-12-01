import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { diagnoseInstrumentSeries } from '../scripts/aurassure-instrument-diagnostics.mjs';

const grid = values => values.map((value, i) => ({ value, epochSeconds: i * 900 }));
const kinds = (values, options) => diagnoseInstrumentSeries({ rows: grid(values), ...options }).flags.map(f => f.kind);

test('separates zeros, plateaus and a documented upper range', () => {
  assert.deepEqual(kinds([0,0,0,0,3,3,3,3,9,9,9,9,10], { upperBound: 9 }),
    ['persistent_zero', 'constant_plateau', 'upper_bound_plateau', 'above_declared_bound']);
  assert.deepEqual(kinds([9,9,9,9]), ['constant_plateau']);
});

test('null and missing slots break a run and never become zero', () => {
  const rows = grid([0, 0, null, 0, 0, 0, 0]).filter(r => r.epochSeconds !== 4500);
  assert.deepEqual(diagnoseInstrumentSeries({ rows }).flags,
    [{ kind: 'value_unavailable', from: 1800, through: 1800, slots: 1 },
      { kind: 'missing_slots', from: 4500, through: 4500, slots: 1 }]);
});

test('detects an adjacent step and sustained separated windows only with explicit thresholds', () => {
  assert.deepEqual(kinds([1,2,1,2,8,9,8,9], { regimeDelta: 5, stepDelta: 5 }),
    ['abrupt_step', 'median_regime_candidate']);
  assert.deepEqual(kinds([1,2,1,2,8,9,8,9]), []);
  assert.deepEqual(kinds([1,2,1,2,null,8,9,8,9], { regimeDelta: 5, stepDelta: 5 }), ['value_unavailable']);
});

test('rejects ambiguous, unordered, off-grid and untyped input', () => {
  const point = { epochSeconds: 900, value: 2 };
  for (const rows of [[point, point], [point, { ...point, epochSeconds: 0 }], [{ ...point, epochSeconds: 901 }], [{ ...point, value: '0' }]]) {
    assert.throws(() => diagnoseInstrumentSeries({ rows }), /invalid_or_unordered/);
  }
  assert.throws(() => diagnoseInstrumentSeries({ rows: [], regimeDelta: 0 }), /invalid_series_configuration/);
});

test('CLI keeps the original intact and fails closed on invalid data', () => {
  const dir = mkdtempSync(join(tmpdir(), 'semear-instrument-'));
  const input = join(dir, 'sample.json');
  const cli = fileURLToPath(new URL('../scripts/aurassure-instrument-diagnostics.mjs', import.meta.url));
  try {
    const sample = JSON.stringify({ rows: grid([0, 0, 0, 0]) });
    writeFileSync(input, sample);
    const run = () => spawnSync(process.execPath, [cli, input], { encoding: 'utf8' });
    const ok = run();
    assert.equal(ok.status, 0);
    assert.equal(JSON.parse(ok.stdout).flags[0].kind, 'persistent_zero');
    assert.equal(readFileSync(input, 'utf8'), sample);
    writeFileSync(input, '{"rows":[{"epochSeconds":1,"value":"0"}]}');
    const bad = run();
    assert.equal(bad.status, 1);
    assert.equal(bad.stdout, '');
  } finally {
    rmSync(input, { force: true });
    rmdirSync(dir);
  }
});
