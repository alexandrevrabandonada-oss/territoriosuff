import { createHash } from 'node:crypto';

const DEFAULT_WINDOW = Object.freeze({
  requestStart: '20251119',
  requestEnd: '20251121',
  gridStartUtc: '2025-11-19T00:00:00Z',
  gridEndExclusive: '2025-11-22T00:00:00Z',
});

export function verifyNasaPowerHourly(raw, metadata, options = {}) {
  if (!Buffer.isBuffer(raw)) throw new Error('raw_bytes_required');
  const sha256 = createHash('sha256').update(raw).digest('hex');
  if (sha256 !== metadata.sha256 || raw.length !== metadata.bytes) throw new Error('raw_integrity_mismatch');
  const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  const window = { ...DEFAULT_WINDOW, ...options };
  if (parsed.header?.time_standard !== 'UTC' || (metadata.standard ?? metadata.time_standard) !== 'UTC') throw new Error('utc_required');
  if (parsed.header?.start !== window.requestStart || parsed.header?.end !== window.requestEnd) throw new Error('window_mismatch');
  if (!Array.isArray(parsed.header?.sources) || (options.expectedSources && JSON.stringify(parsed.header.sources) !== JSON.stringify(options.expectedSources))) {
    throw new Error('source_mismatch');
  }
  const coordinates = parsed.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates[0] !== -44.1 || coordinates[1] !== -22.52) throw new Error('requested_point_mismatch');
  const expectedUnits = { T2M: 'C', RH2M: '%', WS10M: 'm/s', WD10M: 'Degrees', PRECTOTCORR: 'mm/hour' };
  const expected = [];
  const start = Date.parse(window.gridStartUtc);
  const end = Date.parse(window.gridEndExclusive);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || (end - start) % 3600000 !== 0) throw new Error('invalid_expected_grid');
  for (let time = start; time < end; time += 3600000) expected.push(new Date(time).toISOString().replace(/[-:T]/g, '').slice(0, 10));
  const counts = {};
  const missingFieldsByHour = [];
  for (const [name, unit] of Object.entries(expectedUnits)) {
    if (parsed.parameters?.[name]?.units !== unit) throw new Error(`unit_mismatch_${name}`);
    const values = parsed.properties?.parameter?.[name];
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error(`parameter_missing_${name}`);
    const keys = Object.keys(values).sort();
    if (keys.length !== expected.length || keys.some((key, i) => key !== expected[i])) throw new Error(`time_grid_mismatch_${name}`);
    let available = 0, missing = 0;
    for (const value of Object.values(values)) {
      if (value === parsed.header.fill_value || value === null) { missing++; continue; }
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`invalid_value_${name}`);
      if ((name === 'RH2M' && (value < 0 || value > 100)) || (name === 'WD10M' && (value < 0 || value > 360)) || (['WS10M','PRECTOTCORR'].includes(name) && value < 0)) throw new Error(`range_error_${name}`);
      available++;
    }
    counts[name] = { available, missing, unit };
  }
  let completeSlots = 0;
  for (const hour of expected) {
    const missing = Object.keys(expectedUnits).filter((name) => {
      const value = parsed.properties.parameter[name][hour];
      return value === parsed.header.fill_value || value === null;
    });
    if (missing.length === 0) completeSlots += 1;
    else missingFieldsByHour.push({ hour, fields: missing });
  }
  return {
    sha256,
    bytes: raw.length,
    slots: expected.length,
    counts,
    completeSlots,
    incompleteSlots: expected.length - completeSlots,
    missingFieldsByHour,
    sourceNames: parsed.header.sources,
    source: `NASA POWER / ${parsed.header.sources.join('+')} meteorological reanalysis; not local instrumental observations`,
  };
}
