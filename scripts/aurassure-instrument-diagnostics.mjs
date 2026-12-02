import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** One station, variable, configuration and unit. UTC slots, synthetic or authorized offline input. */
export function diagnoseInstrumentSeries({ period = 900, runLength = 4, regimeWindow = 4, regimeDelta, stepDelta, upperBound, rows }) {
  if (!Number.isSafeInteger(period) || period < 1 ||
      !Number.isSafeInteger(runLength) || runLength < 2 ||
      !Number.isSafeInteger(regimeWindow) || regimeWindow < 2 || regimeWindow > 96 ||
      [regimeDelta, stepDelta].some(n => n !== undefined && (!Number.isFinite(n) || n <= 0)) ||
      (upperBound !== undefined && (!Number.isFinite(upperBound) || upperBound <= 0)) ||
      !Array.isArray(rows)) throw Error('invalid_series_configuration');
  const flags = [];
  let previous, run = [];
  const emit = (kind, start, end, slots) => flags.push({ kind, from: start, through: end, slots });
  function flush() {
    if (run.length >= runLength) {
      const first = run[0], last = run.at(-1);
      const kind = first.value === 0 ? 'persistent_zero' :
        first.value === upperBound ? 'upper_bound_plateau' : 'constant_plateau';
      emit(kind, first.epochSeconds, last.epochSeconds, run.length);
    }
    run = [];
  }
  let segment = [];
  function scanSegment() {
    if (regimeDelta !== undefined) {
      let nextEligible = regimeWindow;
      for (let i = regimeWindow; i + regimeWindow <= segment.length; i++) {
        if (i < nextEligible) continue;
        const before = segment.slice(i - regimeWindow, i).map(r => r.value);
        const after = segment.slice(i, i + regimeWindow).map(r => r.value);
        if (Math.abs(median(after) - median(before)) >= regimeDelta &&
            (Math.min(...after) > Math.max(...before) || Math.min(...before) > Math.max(...after))) {
          emit('median_regime_candidate', segment[i - regimeWindow].epochSeconds, segment[i + regimeWindow - 1].epochSeconds, 2 * regimeWindow);
          nextEligible = i + regimeWindow;
        }
      }
    }
    segment = [];
  }
  for (const row of rows) {
    const { epochSeconds: ts, value } = row ?? {};
    if (!Number.isSafeInteger(ts) || ts < 0 || ts % period ||
        (previous && ts <= previous.epochSeconds) ||
        (value !== null && !Number.isFinite(value))) throw Error('invalid_or_unordered_series_row');
    const distance = previous ? (ts - previous.epochSeconds) / period : 0;
    if (distance > 1) {
      emit('missing_slots', previous.epochSeconds + period, ts - period, distance - 1);
      flush();
      scanSegment();
    }
    if (value === null) {
      emit('value_unavailable', ts, ts, 1);
      flush();
      scanSegment();
    } else {
      if (run.length && run.at(-1).value !== value) flush();
      run.push(row);
      segment.push(row);
      if (distance === 1 && previous.value !== null && stepDelta !== undefined && Math.abs(value - previous.value) >= stepDelta) {
        emit('abrupt_step', previous.epochSeconds, ts, 2);
      }
      if (upperBound !== undefined && value > upperBound) emit('above_declared_bound', ts, ts, 1);
    }
    previous = row;
  }
  flush();
  scanSegment();
  return { purpose: 'exploratory_review_only', rows: rows.length, period, flags };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = diagnoseInstrumentSeries(JSON.parse(readFileSync(process.argv[2], 'utf8')));
    console.log(JSON.stringify(result, null, 2));
  } catch {
    console.error('Diagnóstico interrompido: confira o arquivo e o contrato de uma série por configuração.');
    process.exitCode = 1;
  }
}
