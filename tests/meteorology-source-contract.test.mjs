import test from 'node:test';
import assert from 'node:assert/strict';
import { assertRegularSeries, parseCemadenJsonp, selectCemadenVoltaRedonda } from '../scripts/meteorology-source-contract.mjs';

test('verifies preserved INMET, INEA and CEMADEN sources and target-window limits', async () => {
  const { verifyFiles } = await import('../scripts/meteorology-source-contract.mjs');
  assert.equal(typeof verifyFiles, 'function');
  const result = verifyFiles();
  assert.equal(result.inmet.recentQueries.every((entry) => entry.httpStatus === 204 && entry.records === 0), true);
  assert.equal(result.inea.rows, 18406);
  assert.equal(result.inea.targetRows, 0);
  assert.equal(result.inea.stepSeconds, 900);
  assert.equal(result.cemaden.stations, 2);
  assert.equal(result.cemaden.windowHours, 24);
});

test('rejects plain JSON instead of silently accepting a changed CEMADEN wrapper', () => {
  assert.throws(() => parseCemadenJsonp('[{"estacao":[]}]'), /JSONP/);
  assert.throws(() => parseCemadenJsonp('estacoes({"estacao":[]})'), /JSON/);
});

test('rejects duplicated, missing or mismatched Volta Redonda station identities', () => {
  const valid = { cidade: 'VOLTA REDONDA', codibge: 3306305, uf: 'RJ', sigla: 'CEMADEN', tipoestacao: 'Pluviométrica', codestacao: '330630501A', acumulado: 0 };
  assert.throws(() => selectCemadenVoltaRedonda([{ estacao: [valid] }]), /deepStrictEqual|Expected values/);
  assert.throws(() => selectCemadenVoltaRedonda([{ estacao: [valid, { ...valid, codestacao: '330630502A', codibge: 3300000 }] }]), /Expected values|deepStrictEqual/);
});

test('keeps CEMADEN zero distinct from explicit unavailable null', () => {
  const zero = { cidade: 'VOLTA REDONDA', codibge: 3306305, uf: 'RJ', sigla: 'CEMADEN', tipoestacao: 'Pluviométrica', codestacao: '330630501A', acumulado: 0 };
  const missing = { ...zero, codestacao: '330630502A', acumulado: null };
  const selected = selectCemadenVoltaRedonda([{ estacao: [zero, missing] }]);
  assert.equal(selected[0].acumulado, 0);
  assert.equal(selected[1].acumulado, null);
  assert.notEqual(selected[0].acumulado, selected[1].acumulado);
});

test('requires stable 15-minute cadence and source row identity for INEA exports', () => {
  const base = [
    { source_row: 3, measured_at_utc: '2026-01-01T00:00:00.000Z', rainfall_column_b_mm_raw: '0', level_column_c_m_raw: '0.52', rainfall_correction_column_d_mm_raw: '0', level_correction_column_e_m_raw: '0.52' },
    { source_row: 4, measured_at_utc: '2026-01-01T00:15:00.000Z', rainfall_column_b_mm_raw: '0.2', level_column_c_m_raw: '0.52', rainfall_correction_column_d_mm_raw: '0.2', level_correction_column_e_m_raw: '0.52' },
  ];
  assert.deepEqual(assertRegularSeries(base), { rows: 2, first: base[0].measured_at_utc, last: base[1].measured_at_utc });
  assert.throws(() => assertRegularSeries([base[0], { ...base[1], measured_at_utc: base[0].measured_at_utc }]), /gap/);
  assert.throws(() => assertRegularSeries([base[0], { ...base[1], source_row: 3 }]), /unique/);
  assert.throws(() => assertRegularSeries([base[0], { ...base[1], rainfall_column_b_mm_raw: 'NaN' }]), /decimal string/);
});
