import { createHash } from 'node:crypto';

const UNITS = Object.freeze({
  temperature_2m: '°C',
  relative_humidity_2m: '%',
  wind_speed_10m: 'm/s',
  wind_direction_10m: '°',
  precipitation: 'mm',
});

function dateRange(start, endExclusive) {
  const first = Date.parse(start);
  const last = Date.parse(endExclusive);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first || (last - first) % 3600000 !== 0) {
    throw new Error('invalid_expected_grid');
  }
  return Array.from({ length: (last - first) / 3600000 }, (_, index) => new Date(first + index * 3600000).toISOString().slice(0, 16));
}
export function verifyEcmwfHourly(raw, metadata, options = {}) {
  if (!Buffer.isBuffer(raw)) throw new Error('raw_bytes_required');
  const sha256 = createHash('sha256').update(raw).digest('hex');
  if (sha256 !== metadata.sha256 || raw.length !== metadata.bytes) throw new Error('raw_integrity_mismatch');
  const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  if (metadata.http_status !== 200 || metadata.model !== 'ecmwf_ifs') throw new Error('ecmwf_model_or_status_mismatch');
  if (parsed.timezone !== 'GMT' || parsed.utc_offset_seconds !== 0 || metadata.timezone !== 'GMT') throw new Error('utc_required');
  const targetStart = options.targetStart ?? '2026-11-19T03:00:00Z';
  const targetEnd = options.targetEndExclusive ?? '2026-11-26T03:00:00Z';
  const gridStart = options.gridStart ?? '2026-11-19T00:00:00Z';
  const gridEnd = options.gridEndExclusive ?? '2026-11-27T00:00:00Z';
  const expected = dateRange(gridStart, gridEnd);
  const hourly = parsed.hourly;
  const units = parsed.hourly_units;
  if (!hourly || !Array.isArray(hourly.time) || JSON.stringify(Object.fromEntries(Object.keys(UNITS).map((key) => [key, units?.[key]]))) !== JSON.stringify(UNITS)) {
    throw new Error('hourly_units_or_shape_mismatch');
  }
  if (hourly.time.length !== expected.length || hourly.time.some((value, index) => value !== expected[index])) throw new Error('time_grid_mismatch');
  for (const key of Object.keys(UNITS)) {
    const values = hourly[key];
    if (!Array.isArray(values) || values.length !== expected.length) throw new Error(`parameter_shape_mismatch_${key}`);
    for (const value of values) {
      if (value === null) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`invalid_value_${key}`);
      if ((key === 'relative_humidity_2m' && (value < 0 || value > 100)) ||
          (key === 'wind_direction_10m' && (value < 0 || value > 360)) ||
          (['wind_speed_10m', 'precipitation'].includes(key) && value < 0)) throw new Error(`range_error_${key}`);
    }
  }
  const start = Date.parse(targetStart);
  const end = Date.parse(targetEnd);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || (end - start) % 3600000 !== 0) throw new Error('invalid_target_window');
  const targetIndexes = hourly.time.map((time, index) => ({ time: `${time}:00Z`, index }))
    .filter(({ time }) => time >= targetStart && time < targetEnd);
  const missingByVariable = {};
  for (const key of Object.keys(UNITS)) missingByVariable[key] = targetIndexes.filter(({ index }) => hourly[key][index] === null).length;
  const completeHours = targetIndexes.filter(({ index }) => Object.keys(UNITS).every((key) => hourly[key][index] !== null)).length;
  return {
    sha256,
    bytes: raw.length,
    gridSlots: expected.length,
    targetSlots: targetIndexes.length,
    targetCompleteHours: completeHours,
    targetMissingHours: targetIndexes.length - completeHours,
    missingByVariable,
    point: { latitude: parsed.latitude, longitude: parsed.longitude, elevation_m: parsed.elevation },
    units: UNITS,
    source: 'Open-Meteo Historical Weather API / ECMWF IFS 9 km reanalysis; not a local instrumental observation',
  };
}
