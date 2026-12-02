export const DAILY_EVIDENCE = 'https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205161521';
export const COMPLETE_PAIR_EVIDENCE = 'https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205303726';
export const MMA_METHOD = 'https://arquivos.lcqar.ufsc.br/br-airquality-report/chpt02/sec02_4.html';
export const DAILY_WINDOW = Object.freeze({ timezone: 'America/Sao_Paulo', start: '2026-11-19T03:00:00Z', endExclusive: '2026-11-26T03:00:00Z', intervalSeconds: 900, slotsPerDay: 96, hoursPerDay: 24 });
export const DAILY_ROWS = [
  { date: '2026-11-19', staging: [94,43,96], preliminary: [94,43,96], hours: [24,11,24], pairs: [43,94,43], all: 43, allHours: 11, allMaxGap: 53 },
  { date: '2026-11-20', staging: [96,31,72], preliminary: [96,28,72], hours: [24,7,19], pairs: [28,72,7], all: 7, allHours: 2, allMaxGap: 72 },
  { date: '2026-11-21', staging: [86,78,27], preliminary: [86,78,24], hours: [23,23,6], pairs: [78,21,13], all: 13, allHours: 6, allMaxGap: 75 },
  ...['2026-11-22','2026-11-23','2026-11-24','2026-11-25'].map((date) => ({ date, staging: [96,96,96], preliminary: [96,96,96], hours: [24,24,24], pairs: [96,96,96], all: 96, allHours: 24, allMaxGap: 0 })),
] as const;

export const COMPARISONS = [
  { id: 'uff-ifrj', label: 'UFF e IFRJ', pairIndex: 0 },
  { id: 'uff-criaad', label: 'UFF e CRIAAD', pairIndex: 1 },
  { id: 'ifrj-criaad', label: 'IFRJ e CRIAAD', pairIndex: 2 },
  { id: 'all', label: 'Três estações', pairIndex: null },
] as const;
export type ComparisonId = typeof COMPARISONS[number]['id'];
// Ordered as COMPARISONS; hours 3/4 includes 4/4. Values are temporal presence only.
const PAIR_DETAIL = [
  { hours: [11,7,23,24,24,24,24], complete: [10,7,16,24,24,24,24], atLeast3: [11,7,19,24,24,24,24], gap: [53,68,10,0,0,0,0] },
  { hours: [24,19,6,24,24,24,24], complete: [22,17,5,24,24,24,24], atLeast3: [24,18,5,24,24,24,24], gap: [2,17,75,0,0,0,0] },
  { hours: [11,2,6,24,24,24,24], complete: [10,1,0,24,24,24,24], atLeast3: [11,2,3,24,24,24,24], gap: [53,72,75,0,0,0,0] },
  { hours: [11,2,6,24,24,24,24], complete: [10,1,0,24,24,24,24], atLeast3: [11,2,3,24,24,24,24], gap: [53,72,75,0,0,0,0] },
] as const;
const INDIVIDUAL_HOUR_DETAIL = [
  { complete: [22,24,21,24,24,24,24], atLeast3: [24,24,21,24,24,24,24] },
  { complete: [10,7,16,24,24,24,24], atLeast3: [11,7,19,24,24,24,24] },
  { complete: [24,17,6,24,24,24,24], atLeast3: [24,18,6,24,24,24,24] },
] as const;
export function dailyComparison(id: ComparisonId) {
  const selected = COMPARISONS.find((item) => item.id === id);
  if (!selected) throw new Error('unknown_comparison');
  const detail = PAIR_DETAIL[selected.pairIndex ?? 3];
  return DAILY_ROWS.map((row, day) => ({ ...row, selectedSlots: selected.pairIndex === null ? row.all : row.pairs[selected.pairIndex], selectedHours: detail.hours[day], selectedCompleteHours: detail.complete[day], selectedAtLeast3: detail.atLeast3[day], selectedMaxGap: detail.gap[day], individualCompleteHours: INDIVIDUAL_HOUR_DETAIL.map((x) => x.complete[day]), individualAtLeast3: INDIVIDUAL_HOUR_DETAIL.map((x) => x.atLeast3[day]) }));
}

/** Local audit primitive. Input window must be a single civil day or a partial part of it, with UTC boundaries. */
export function calculateIntersection(rows: readonly { stationId: number; epochSeconds: number; pm25: number | null; pm10: number | null }[], stationIds: readonly number[], from: number, until: number, utcOffsetSeconds: number) {
  const step = 900;
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(until) || !Number.isInteger(utcOffsetSeconds) || from >= until || from % step || until % step || until - from > 86400 || Math.floor((from + utcOffsetSeconds) / 86400) !== Math.floor((until - 1 + utcOffsetSeconds) / 86400)) throw new Error('invalid_civil_day_window');
  if (stationIds.length < 2 || new Set(stationIds).size !== stationIds.length || stationIds.some((id) => !Number.isInteger(id))) throw new Error('invalid_station_selection');
  const selected = new Set(stationIds), slots = new Map<number, Set<number>>(), keys = new Set<string>();
  for (const row of rows) {
    if (!selected.has(row.stationId) || row.epochSeconds < from || row.epochSeconds >= until) continue;
    if (!Number.isSafeInteger(row.epochSeconds) || row.epochSeconds % step) throw new Error('invalid_slot_timestamp');
    const key = `${row.stationId}/${row.epochSeconds}`;
    if (keys.has(key)) throw new Error('duplicate_station_slot');
    keys.add(key);
    for (const value of [row.pm25, row.pm10]) if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error('invalid_value');
    if (row.pm25 === null || row.pm10 === null) continue;
    const stationSet = slots.get(row.epochSeconds) ?? new Set<number>();
    stationSet.add(row.stationId); slots.set(row.epochSeconds, stationSet);
  }
  let simultaneous = 0, currentGap = 0, maxGap = 0;
  const hours = new Map<number, { expected: number; observed: number }>();
  for (let time = from; time < until; time += step) {
    const hour = Math.floor((time + utcOffsetSeconds) / 3600), record = hours.get(hour) ?? { expected: 0, observed: 0 };
    record.expected++;
    if (slots.get(time)?.size === selected.size) { simultaneous++; currentGap = 0; record.observed++; }
    else { currentGap++; maxGap = Math.max(maxGap, currentGap); }
    hours.set(hour, record);
  }
  const completeWindows = [...hours.values()].filter((hour) => hour.expected === 4);
  return { expectedSlots: (until - from) / step, simultaneousSlots: simultaneous, hoursWithSlot: [...hours.values()].filter((hour) => hour.observed > 0).length, fullHourWindows: completeWindows.length, partialHourWindows: hours.size - completeWindows.length, hoursPartiallyObserved: completeWindows.filter((hour) => hour.observed > 0 && hour.observed < 4).length, hoursAtLeast3: completeWindows.filter((hour) => hour.observed >= 3).length, hoursComplete: completeWindows.filter((hour) => hour.observed === 4).length, maxGapSlots: maxGap, maxGapMinutes: maxGap * 15 };
}
