import assert from 'node:assert/strict';
import { AUDIT_STATIONS, AUDIT_WINDOW, auditCell, VARIABLES } from '../src/lib/aurassure/completeness.ts';
import { instrumentCapability, interpretHistoricalFlags } from '../src/lib/aurassure/instrumentCapabilities.ts';

assert.equal((Date.parse(AUDIT_WINDOW.endUtcExclusive) - Date.parse(AUDIT_WINDOW.startUtc)) / (AUDIT_WINDOW.intervalSeconds * 1000), 672);
assert.equal(AUDIT_STATIONS.length, 3);
assert.equal(VARIABLES.length, 12);
let missingIntervals = 0;
for (const station of AUDIT_STATIONS) {
  missingIntervals += auditCell(station, 'PM2,5').missingIntervals;
  for (const variable of VARIABLES) {
    const cell = auditCell(station, variable);
    if (variable === 'PM1') {
      assert.equal(cell.capability, 'not_applicable');
      assert.equal(cell.expected, null);
      assert.equal(cell.filled, null);
      assert.equal(cell.unavailableWithinPresent, null);
    } else {
      assert.equal(cell.present + cell.missingIntervals, cell.expected);
      assert.equal(cell.filled + cell.unavailableWithinPresent, cell.present);
      assert(cell.filled >= 0 && cell.unavailableWithinPresent >= 0);
    }
  }
}
assert.equal(missingIntervals, 241);
assert.equal(AUDIT_STATIONS.reduce((sum, s) => sum + auditCell(s, 'AQI').unavailableWithinPresent, 0), 100);
assert.equal(auditCell(AUDIT_STATIONS[2], 'PM2,5').zeros, 16);
assert.equal(auditCell(AUDIT_STATIONS[2], 'PM10').zeros, 0);
assert.equal(auditCell(AUDIT_STATIONS[0], 'PM2,5').zeros, null);
assert.equal(auditCell(AUDIT_STATIONS[2], 'AQI').zeros, null);
for (const station of AUDIT_STATIONS) assert.equal(instrumentCapability(station.id, 'PM1'), 'not_applicable');
assert.equal(instrumentCapability(99999, 'PM1'), 'unknown');
assert.equal(instrumentCapability(46560, 'Variável não documentada'), 'unknown');
assert.equal(auditCell({ ...AUDIT_STATIONS[0], id: 99999 }, 'PM2,5').expected, null);
const flags = ['provider_pm1_missing', 'missing_pm25', 'provider_aqi_missing'];
assert.deepEqual(interpretHistoricalFlags(46562, flags, null).map(x => x.interpretation), ['not_applicable', 'unchanged', 'unchanged']);
assert.deepEqual(flags, ['provider_pm1_missing', 'missing_pm25', 'provider_aqi_missing']);
assert.equal(interpretHistoricalFlags(99999, ['provider_pm1_missing'], null)[0].interpretation, 'unresolved');
assert.equal(interpretHistoricalFlags(46562, ['provider_pm1_missing'], 0)[0].interpretation, 'contradictory_value_review');
console.log('Aurassure aggregate completeness: PASS');
