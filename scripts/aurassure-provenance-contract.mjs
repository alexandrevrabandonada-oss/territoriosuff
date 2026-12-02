import { createHash } from 'node:crypto';

export const AURASSURE_PROVENANCE_CONTRACT = Object.freeze({
  sourceSystem: 'AURASSURE_UFF',
  rawResponse: Object.freeze({
    encoding: 'UTF-8 exact response bytes represented by response_text',
    hash: 'lowercase SHA-256 of response_text UTF-8 bytes',
    parsedMirror: 'response_json must equal JSON.parse(response_text)',
  }),
  normalized: Object.freeze({
    measuredAt: 'UTC instant derived from provider Unix epoch seconds; localize only for display',
    fetchedAt: 'UTC instant from private snapshot fetched_at',
    aggregationPeriodsSeconds: Object.freeze([900, 3600, 86400]),
    uniqueness: Object.freeze(['station_id', 'measured_at', 'aggregation_period_seconds']),
    sourceFields: Object.freeze(['source_snapshot_id', 'source_fetched_at', 'provider_values']),
  }),
  units: Object.freeze({
    providerNative: 'preserved without conversion',
    resolution: 'unverified until manufacturer/API documentation and review reference exist',
    gases: Object.freeze({ no2: 'unverified', so2: 'unverified', co: 'unverified', o3: 'unverified' }),
  }),
  calibration: Object.freeze({
    status: 'not_documented',
    deviceModel: null,
    firmware: null,
    calibrationReference: null,
  }),
  qa: Object.freeze({
    defaultStatus: 'pending_units_calibration_and_methodology',
    publicationAllowed: false,
    missingFlags: Object.freeze(['missing_pm25', 'missing_pm10', 'provider_aqi_missing', 'provider_pm1_missing']),
    reviewFlags: Object.freeze(['units_unverified', 'calibration_not_documented', 'methodology_unverified']),
  }),
});

const STATION_IDS = new Set([46560, 46561, 46562]);
const PERIODS = new Set(AURASSURE_PROVENANCE_CONTRACT.normalized.aggregationPeriodsSeconds);
const PARAMETER_MAP = Object.freeze({
  'pm1.0': 'pm1',
  'pm2.5': 'pm25',
  pm10: 'pm10',
  no2: 'no2',
  so2: 'so2',
  co: 'co',
  o3: 'o3',
  co2: 'co2',
  temp: 'temperature',
  humid: 'humidity',
  tvoc: 'tvoc',
});

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function keyOf(row) {
  const parsed = Date.parse(row.measured_at);
  const instant = Number.isFinite(parsed) ? new Date(parsed).toISOString() : String(row.measured_at);
  return `${row.station_id}/${instant}/${Number(row.aggregation_period_seconds)}`;
}

function sameNumeric(left, right) {
  if (left === null || left === undefined) return right === null || right === undefined;
  if (right === null || right === undefined) return false;
  const valid = (value) => (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));
  return valid(left) && valid(right) && Number(left) === Number(right);
}

/** Classify JSON shape separately from normalization; never treats zero as missing. */
export function classifyProviderField(parameters, parameter, field) {
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) return 'invalid_parameters';
  if (!Object.hasOwn(parameters, parameter)) return 'parameter_absent';
  const metric = parameters[parameter];
  if (metric === null) return 'parameter_null';
  if (typeof metric !== 'object' || Array.isArray(metric)) return 'invalid_parameter_type';
  if (Object.keys(metric).length === 0) return 'empty_object';
  if (!Object.hasOwn(metric, field)) return 'field_absent';
  const value = metric[field];
  if (value === null) return 'explicit_null';
  if (typeof value === 'number' && Number.isFinite(value)) return value === 0 ? 'numeric_zero' : 'numeric';
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return 'numeric_string';
  return 'invalid_value_type';
}

/** Check the precise linked snapshot; never select among ambiguous matches. */
export function inspectLinkedSources(snapshots, measurements, { now = Date.now() } = {}) {
  const errors = [];
  const warnings = [];
  const shapes = { pm25: {}, aqi: {} };
  const byId = new Map();
  let snapshotsVerified = 0, uniqueMatches = 0;
  for (const snapshot of snapshots) {
    if (byId.has(snapshot.id)) errors.push('duplicate_snapshot_id');
    byId.set(snapshot.id, snapshot);
    const audit = auditSnapshot(snapshot, { now });
    if (audit.errors.length === 0) snapshotsVerified++;
    else errors.push(...audit.errors);
  }
  for (const row of measurements) {
    const snapshot = byId.get(row.source_snapshot_id);
    if (!snapshot || !Array.isArray(snapshot.response_json?.data)) { errors.push('linked_snapshot_missing'); continue; }
    const epoch = Date.parse(row.measured_at) / 1000;
    const matches = snapshot.response_json.data.filter((item) => Number(item?.thing_id) === Number(row.station_id) && Number(item?.time) === epoch);
    if (matches.length !== 1) { errors.push(matches.length ? 'ambiguous_linked_source_match' : 'linked_source_row_missing'); continue; }
    uniqueMatches++;
    const values = matches[0].parameter_values;
    for (const [label, param, field, normalized] of [['pm25', 'pm2.5', 'avg', 'pm25'], ['aqi', 'aqi', 'value', 'provider_aqi']]) {
      const kind = classifyProviderField(values, param, field);
      shapes[label][kind] = (shapes[label][kind] ?? 0) + 1;
      if (kind.startsWith('invalid_')) { errors.push(`source_${label}_invalid_type`); continue; }
      if (kind === 'numeric_string') warnings.push(`source_${label}_numeric_string`);
      const raw = ['numeric', 'numeric_zero', 'numeric_string'].includes(kind) ? values[param][field] : null;
      if (!Object.hasOwn(row, normalized)) errors.push(`linked_${label}_field_missing`);
      else if (!sameNumeric(row[normalized], raw)) errors.push(`linked_${label}_mismatch`);
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], counts: { snapshots: snapshots.length, snapshotsVerified, measurements: measurements.length, uniqueMatches, shapes } };
}

function toTimestamp(value, label, errors) {
  const epoch = Date.parse(value);
  if (!Number.isFinite(epoch)) errors.push(`${label}_invalid`);
  return epoch;
}

function readNumeric(value, label, flags, qualityObservations) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') {
    flags.push(`invalid_${label}`);
    return null;
  }
  const textValue = typeof value === 'string' ? value.trim() : value;
  if (textValue === '') return null;
  const number = typeof textValue === 'number' ? textValue : Number(textValue);
  if (!Number.isFinite(number)) {
    flags.push(`invalid_${label}`);
    return null;
  }
  if (number < 0 && ['pm1', 'pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'co2', 'tvoc'].includes(label)) {
    qualityObservations.push(`negative_${label}_value_suspect`);
  }
  return number;
}

function valueAt(parameters, name, field, flags, qualityObservations, target) {
  const raw = parameters?.[name]?.[field];
  return readNumeric(raw, target, flags, qualityObservations);
}

export function auditSnapshot(snapshot, { now = Date.now() } = {}) {
  const errors = [];
  const warnings = [];
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { errors: ['snapshot_invalid'], warnings, rawRows: [] };
  }
  if (typeof snapshot.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(snapshot.id)) {
    errors.push('snapshot_id_invalid');
  }
  if (snapshot.source_system !== AURASSURE_PROVENANCE_CONTRACT.sourceSystem) errors.push('source_system_mismatch');
  if (!['readings', 'stations'].includes(snapshot.operation)) errors.push('snapshot_operation_invalid');
  if (typeof snapshot.response_text !== 'string') errors.push('raw_response_missing');
  if (typeof snapshot.response_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(snapshot.response_sha256)) {
    errors.push('sha256_format_invalid');
  } else if (typeof snapshot.response_text === 'string') {
    const actual = createHash('sha256').update(snapshot.response_text, 'utf8').digest('hex');
    if (actual !== snapshot.response_sha256) errors.push('raw_response_sha256_mismatch');
  }

  let parsed;
  try {
    parsed = JSON.parse(snapshot.response_text);
  } catch {
    errors.push('raw_response_json_invalid');
  }
  if (parsed !== undefined && snapshot.response_json !== undefined &&
      JSON.stringify(stable(parsed)) !== JSON.stringify(stable(snapshot.response_json))) {
    errors.push('raw_json_mirror_mismatch');
  }
  if (snapshot.response_json === undefined || snapshot.response_json === null) errors.push('parsed_json_mirror_missing');
  const meta = snapshot.request_meta;
  if (snapshot.operation === 'stations') {
    if (!meta || meta.operation !== 'stations') errors.push('request_metadata_contract_invalid');
  } else {
    if (snapshot.response_json?.status !== 'success' || !Array.isArray(snapshot.response_json?.data)) {
      errors.push('provider_payload_contract_invalid');
    }
    if (!meta || meta.operation !== 'readings' || meta.data_type !== 'aggregate' || !PERIODS.has(Number(meta.aggregation_period))) {
      errors.push('request_metadata_contract_invalid');
    }
    if (!Array.isArray(meta?.things) || meta.things.length < 1 || meta.things.length > 3 ||
        new Set(meta.things.map(Number)).size !== meta.things.length || !meta.things.every((id) => STATION_IDS.has(Number(id)))) {
      errors.push('requested_station_metadata_invalid');
    }
    if (!Array.isArray(meta?.parameters) || meta.parameters.length < 1 ||
        meta.parameters.some((parameter) => typeof parameter !== 'string' || (!(parameter in PARAMETER_MAP) && parameter !== 'aqi'))) {
      errors.push('requested_parameter_metadata_invalid');
    }
  }
  const fetchedAtMs = toTimestamp(snapshot.fetched_at, 'fetched_at', errors);
  if (Number.isFinite(fetchedAtMs) && fetchedAtMs > now + 300_000) warnings.push('snapshot_fetched_at_future_over_5m');
  const from = Number(meta?.from_time);
  const upto = Number(meta?.upto_time);
  if (snapshot.operation === 'readings' && (!Number.isSafeInteger(from) || !Number.isSafeInteger(upto) || upto <= from)) {
    errors.push('request_window_invalid');
  }

  const rawRows = [];
  const seenInSnapshot = new Map();
  for (const item of snapshot.operation === 'readings' && Array.isArray(snapshot.response_json?.data) ? snapshot.response_json.data : []) {
    const stationId = Number(item?.thing_id);
    const timeSeconds = Number(item?.time);
    if (!STATION_IDS.has(stationId)) {
      errors.push('unknown_station_id');
      continue;
    }
    if (!Number.isSafeInteger(timeSeconds) || timeSeconds < 0) {
      errors.push('provider_epoch_seconds_invalid');
      continue;
    }
    if (Array.isArray(meta?.things) && !meta.things.map(Number).includes(stationId)) errors.push('station_outside_request');
    if ((Number.isSafeInteger(from) && timeSeconds < from) || (Number.isSafeInteger(upto) && timeSeconds > upto)) {
      // The provider's inclusive/exclusive boundary convention is not documented; surface, do not reject.
      warnings.push('measurement_outside_request_window');
    }
    if (timeSeconds * 1000 > now + 300_000) warnings.push('measurement_future_over_5m');
    if (PERIODS.has(Number(meta?.aggregation_period)) && timeSeconds % Number(meta.aggregation_period) !== 0) {
      warnings.push('measurement_off_period_grid');
    }
    if (!item.parameter_values || typeof item.parameter_values !== 'object' || Array.isArray(item.parameter_values)) {
      errors.push('parameter_values_invalid');
      continue;
    }
    for (const [providerParameter, normalizedName] of Object.entries(PARAMETER_MAP)) {
      const sourceMetric = item.parameter_values[providerParameter];
      const sourceValue = providerParameter === 'aqi' ? sourceMetric?.value : sourceMetric?.avg;
      if (sourceValue === null || sourceValue === undefined || sourceValue === '') continue;
      if (typeof sourceValue !== 'number' && typeof sourceValue !== 'string') {
        errors.push('provider_numeric_value_invalid');
        continue;
      }
      const parsedValue = typeof sourceValue === 'string' ? Number(sourceValue.trim()) : sourceValue;
      if ((typeof sourceValue === 'string' && sourceValue.trim() === '') || !Number.isFinite(parsedValue)) {
        errors.push('provider_numeric_value_invalid');
      } else if (parsedValue < 0 && normalizedName !== 'temperature' && normalizedName !== 'humidity') {
        warnings.push(normalizedName === 'no2' ? 'negative_no2_value_suspect' : 'negative_pollutant_value_suspect');
      }
    }
    const row = {
      station_id: stationId,
      measured_at: new Date(timeSeconds * 1000).toISOString(),
      aggregation_period_seconds: Number(meta?.aggregation_period),
      provider_values: item.parameter_values,
      source_snapshot_id: snapshot.id,
      source_fetched_at: snapshot.fetched_at,
    };
    const key = keyOf(row);
    if (seenInSnapshot.has(key)) {
      const prior = seenInSnapshot.get(key);
      if (JSON.stringify(stable(prior.provider_values)) !== JSON.stringify(stable(row.provider_values))) {
        errors.push('conflicting_duplicate_within_snapshot');
      } else {
        warnings.push('identical_duplicate_within_snapshot');
      }
      continue;
    }
    seenInSnapshot.set(key, row);
    rawRows.push(row);
  }

  return {
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
    rawRows,
    metadata: {
      snapshotCount: 1,
      rawRowCount: snapshot.response_json?.data?.length ?? 0,
      uniqueRowCount: rawRows.length,
      unitsStatus: 'unverified_provider_native_values_preserved',
      calibrationStatus: 'not_documented',
      qaStatus: AURASSURE_PROVENANCE_CONTRACT.qa.defaultStatus,
    },
  };
}

export function normalizeSnapshots(snapshots, { now = Date.now() } = {}) {
  const errors = [];
  const warnings = [];
  const candidates = [];
  for (const snapshot of snapshots) {
    const audit = auditSnapshot(snapshot, { now });
    errors.push(...audit.errors);
    warnings.push(...audit.warnings);
    candidates.push(...audit.rawRows);
  }
  if (errors.length) return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], rows: [] };

  const selected = new Map();
  for (const candidate of candidates) {
    const key = keyOf(candidate);
    const prior = selected.get(key);
    if (!prior || Date.parse(candidate.source_fetched_at) > Date.parse(prior.source_fetched_at) ||
        (Date.parse(candidate.source_fetched_at) === Date.parse(prior.source_fetched_at) && candidate.source_snapshot_id > prior.source_snapshot_id)) {
      if (prior) warnings.push('duplicate_key_across_snapshots_resolved_by_latest_snapshot');
      selected.set(key, candidate);
    } else if (prior) {
      warnings.push('duplicate_key_across_snapshots_resolved_by_latest_snapshot');
    }
  }

  const rows = [...selected.values()].map((candidate) => {
    const values = candidate.provider_values;
    const flags = [];
    const qualityObservations = [
      'units_unverified',
      'calibration_not_documented',
      'methodology_unverified',
      'no2_unit_unverified',
    ];
    const row = {
      ...candidate,
      pm1: valueAt(values, 'pm1.0', 'avg', flags, qualityObservations, 'pm1'),
      pm25: valueAt(values, 'pm2.5', 'avg', flags, qualityObservations, 'pm25'),
      pm10: valueAt(values, 'pm10', 'avg', flags, qualityObservations, 'pm10'),
      no2: valueAt(values, 'no2', 'avg', flags, qualityObservations, 'no2'),
      so2: valueAt(values, 'so2', 'avg', flags, qualityObservations, 'so2'),
      co: valueAt(values, 'co', 'avg', flags, qualityObservations, 'co'),
      o3: valueAt(values, 'o3', 'avg', flags, qualityObservations, 'o3'),
      co2: valueAt(values, 'co2', 'avg', flags, qualityObservations, 'co2'),
      temperature: valueAt(values, 'temp', 'avg', flags, qualityObservations, 'temperature'),
      humidity: valueAt(values, 'humid', 'avg', flags, qualityObservations, 'humidity'),
      tvoc: valueAt(values, 'tvoc', 'avg', flags, qualityObservations, 'tvoc'),
      provider_aqi: valueAt(values, 'aqi', 'value', flags, qualityObservations, 'provider_aqi'),
    };
    if (row.pm25 === null) flags.push('missing_pm25');
    if (row.pm10 === null) flags.push('missing_pm10');
    if (row.provider_aqi === null) flags.push('provider_aqi_missing');
    if (row.pm1 === null) flags.push('provider_pm1_missing');
    if (row.no2 === null) qualityObservations.push('no2_missing');
    return {
      ...row,
      qa_status: AURASSURE_PROVENANCE_CONTRACT.qa.defaultStatus,
      qa_flags: [...new Set(flags)],
      quality_observations: [...new Set(qualityObservations)],
      provenance_status: {
        unit_status: 'unverified_provider_native_values_preserved',
        calibration_status: AURASSURE_PROVENANCE_CONTRACT.calibration.status,
        methodology_status: 'unverified',
        storage_timezone: 'UTC instant',
        display_timezone: 'America/Sao_Paulo',
        publication_allowed: false,
      },
    };
  });
  return { errors: [], warnings: [...new Set(warnings)], rows };
}

export function reconcileMeasurements(snapshots, measurements, options = {}) {
  const normalized = normalizeSnapshots(snapshots, options);
  const linked = inspectLinkedSources(snapshots, measurements, options);
  const errors = [...normalized.errors, ...linked.errors];
  const warnings = [...normalized.warnings, ...linked.warnings];
  const expected = new Map(normalized.rows.map((row) => [keyOf(row), row]));
  const actual = new Map();
  for (const row of measurements) {
    const key = keyOf(row);
    if (actual.has(key)) errors.push('duplicate_normalized_primary_key');
    actual.set(key, row);
  }
  for (const [key, row] of expected) {
    const found = actual.get(key);
    if (!found) {
      errors.push('normalized_row_missing');
      continue;
    }
    for (const field of [
      'pm1', 'pm25', 'pm10', 'no2', 'so2', 'co', 'o3', 'co2', 'temperature', 'humidity', 'tvoc', 'provider_aqi',
    ]) {
      if (!Object.hasOwn(found, field)) errors.push(`normalized_${field}_field_missing`);
      else if (!sameNumeric(found[field], row[field])) errors.push(`normalized_${field}_mismatch`);
    }
    if (found.source_snapshot_id !== row.source_snapshot_id) errors.push('source_snapshot_id_mismatch');
    if (Date.parse(found.source_fetched_at) !== Date.parse(row.source_fetched_at)) errors.push('source_fetched_at_mismatch');
    if (JSON.stringify(stable(found.provider_values)) !== JSON.stringify(stable(row.provider_values))) errors.push('provider_values_mismatch');
    if (found.qa_status !== row.qa_status) errors.push('qa_status_mismatch');
    if (JSON.stringify([...(found.qa_flags ?? [])].sort()) !== JSON.stringify([...row.qa_flags].sort())) errors.push('qa_flags_mismatch');
  }
  for (const key of actual.keys()) if (!expected.has(key)) errors.push('unexpected_normalized_row');
  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
    counts: { snapshots: snapshots.length, normalizedExpected: expected.size, normalizedActual: measurements.length },
    linkedCounts: linked.counts,
    rows: normalized.rows,
  };
}

export function summarizeCoverage(rows, { stationId, fromSeconds, uptoSeconds, periodSeconds = 900 }) {
  if (!Number.isInteger(stationId) || !Number.isSafeInteger(fromSeconds) || !Number.isSafeInteger(uptoSeconds) ||
      uptoSeconds <= fromSeconds || !PERIODS.has(periodSeconds)) throw new Error('invalid_coverage_window');
  const first = Math.ceil(fromSeconds / periodSeconds) * periodSeconds;
  const expectedSlots = Math.max(0, Math.ceil((uptoSeconds - first) / periodSeconds));
  const stationRows = rows.filter((row) => row.station_id === stationId && row.aggregation_period_seconds === periodSeconds);
  const uniqueSlots = new Set(stationRows.map((row) => Math.floor(Date.parse(row.measured_at) / 1000)));
  const inWindow = [...uniqueSlots].filter((time) => time >= fromSeconds && time < uptoSeconds);
  const gridSlots = inWindow.filter((time) => time % periodSeconds === 0);
  const sorted = [...gridSlots].sort((a, b) => a - b);
  let cadenceGaps = 0;
  for (let index = 1; index < sorted.length; index++) {
    cadenceGaps += Math.max(0, Math.round((sorted[index] - sorted[index - 1]) / periodSeconds) - 1);
  }
  const observed = gridSlots.length;
  return {
    stationId,
    expectedSlots,
    observedSlots: observed,
    missingSlots: Math.max(0, expectedSlots - observed),
    cadenceGaps,
    coveragePercent: expectedSlots ? Number((observed * 100 / expectedSlots).toFixed(2)) : null,
    status: observed === 0 ? 'no_measurements' : observed < expectedSlots ? 'partial' : 'complete',
  };
}

export function sanitizedAuditSummary(result) {
  return {
    ok: result.ok,
    counts: result.counts,
    linkedCounts: result.linkedCounts,
    errors: result.errors,
    warnings: result.warnings,
    unitStatus: 'unverified; provider-native values preserved',
    calibrationStatus: 'not documented',
    methodologyStatus: 'unverified',
  };
}
