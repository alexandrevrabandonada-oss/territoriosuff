import assert from 'node:assert/strict';
import { calculateIntersection, COMPARISONS, dailyComparison, DAILY_ROWS } from '../src/lib/aurassure/dailyCoverage.ts';

assert.equal(DAILY_ROWS.length, 7);
assert.equal(dailyComparison('all').reduce((sum, row) => sum + row.selectedSlots, 0), 447);
assert.deepEqual(dailyComparison('all').map((row) => row.selectedMaxGap), [53,72,75,0,0,0,0]);
assert.deepEqual(dailyComparison('ifrj-criaad').map((row) => row.selectedSlots), [43,7,13,96,96,96,96]);
assert.deepEqual(dailyComparison('uff-ifrj').map((row) => row.selectedMaxGap), [53,68,10,0,0,0,0]);
assert.deepEqual(dailyComparison('uff-criaad').map((row) => row.selectedMaxGap), [2,17,75,0,0,0,0]);
for (const id of COMPARISONS.map((item) => item.id)) for (const row of dailyComparison(id)) {
  assert(row.selectedCompleteHours <= row.selectedAtLeast3 && row.selectedAtLeast3 <= row.selectedHours && row.selectedHours <= 24);
  assert(row.selectedHours - row.selectedCompleteHours >= 0);
}
assert.equal(dailyComparison('uff-ifrj').filter((row) => row.selectedAtLeast3 >= 16).length, 5);
assert.equal(dailyComparison('uff-criaad').filter((row) => row.selectedAtLeast3 >= 16).length, 6);
assert.equal(dailyComparison('all').filter((row) => row.selectedAtLeast3 >= 16).length, 4);
assert.equal(COMPARISONS.length, 4);
assert.throws(() => dailyComparison('invalid'), /unknown_comparison/);

const from = Date.parse('2026-11-19T03:00:00Z') / 1000, until = from + 3600;
const row = (stationId, index, pm25, pm10) => ({ stationId, epochSeconds: from + index * 900, pm25, pm10 });
const data = [row(1,0,0,1),row(2,0,2,3),row(1,1,null,1),row(2,1,0,0),row(1,2,1,2),row(2,2,3,4),row(1,3,1,2)];
assert.deepEqual(calculateIntersection(data,[1,2],from,until,-10800), { expectedSlots:4, simultaneousSlots:2, hoursWithSlot:1, fullHourWindows:1, partialHourWindows:0, hoursPartiallyObserved:1, hoursAtLeast3:0, hoursComplete:0, maxGapSlots:1, maxGapMinutes:15 });
assert.deepEqual(calculateIntersection([],[1,2],from,until,-10800), { expectedSlots:4, simultaneousSlots:0, hoursWithSlot:0, fullHourWindows:1, partialHourWindows:0, hoursPartiallyObserved:0, hoursAtLeast3:0, hoursComplete:0, maxGapSlots:4, maxGapMinutes:60 });
assert.deepEqual(calculateIntersection([row(1,4,1,1),row(2,4,1,1)],[1,2],from,until,-10800), { expectedSlots:4, simultaneousSlots:0, hoursWithSlot:0, fullHourWindows:1, partialHourWindows:0, hoursPartiallyObserved:0, hoursAtLeast3:0, hoursComplete:0, maxGapSlots:4, maxGapMinutes:60 });
const partial = calculateIntersection([row(1,0,0,0),row(2,0,0,0),row(1,1,0,0),row(2,1,0,0),row(1,2,0,0),row(2,2,0,0)],[1,2],from,from+2700,-10800);
assert.equal(partial.partialHourWindows, 1);
assert.equal(partial.hoursAtLeast3, 0, 'a partial hour must not be counted as a complete hour window');
assert.throws(() => calculateIntersection([...data,row(1,0,0,1)],[1,2],from,until,-10800), /duplicate_station_slot/);
assert.throws(() => calculateIntersection([row(1,0,NaN,1)],[1,2],from,until,-10800), /invalid_value/);
assert.throws(() => calculateIntersection([row(1,0,1,1)],[1,1],from,until,-10800), /invalid_station_selection/);
assert.throws(() => calculateIntersection([], [1,2], from+1, until,-10800), /invalid_civil_day_window/);
assert.throws(() => calculateIntersection([], [1,2], from, from+90000,-10800), /invalid_civil_day_window/);
assert.throws(() => calculateIntersection([], [1,2], from+85500, from+87300,-10800), /invalid_civil_day_window/);
console.log('Aurassure daily coverage and intersections: PASS');
