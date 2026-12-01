import { createHash } from 'node:crypto';

const stationId = 46560;
const fromSeconds = Date.parse('2026-11-19T12:00:00.000Z') / 1000;
const uptoSeconds = fromSeconds + 3600;

function reading(timeSeconds, values) {
  return { thing_id: stationId, time: timeSeconds, parameter_values: values };
}

function values({ pm25 = '4.2', pm10 = '8.4', no2 = '35.0', aqi = '12' } = {}) {
  return {
    'pm1.0': { avg: '2.1', default_unit: 'µg/m³' },
    'pm2.5': pm25 === null ? {} : { avg: pm25, default_unit: 'µg/m³' },
    pm10: pm10 === null ? {} : { avg: pm10, default_unit: 'µg/m³' },
    no2: no2 === null ? {} : { avg: no2, default_unit: 'UNCONFIRMED_VENDOR_UNIT' },
    aqi: aqi === null ? {} : { value: aqi },
  };
}

function snapshot(id, fetchedAt, data) {
  const responseJson = { status: 'success', data };
  const responseText = JSON.stringify(responseJson);
  const requestMeta = {
    operation: 'readings',
    data_type: 'aggregate',
    aggregation_period: 900,
    parameters: ['pm1.0', 'pm2.5', 'pm10', 'no2', 'aqi'],
    parameter_attributes: ['value', 'avg'],
    things: [stationId],
    from_time: fromSeconds,
    upto_time: uptoSeconds,
  };
  return {
    id,
    fetched_at: fetchedAt,
    source_system: 'AURASSURE_UFF',
    operation: 'readings',
    request_meta: requestMeta,
    response_json: responseJson,
    response_text: responseText,
    response_sha256: createHash('sha256').update(responseText, 'utf8').digest('hex'),
    validation_status: 'pending_schema_and_metrology_review',
  };
}

const t0 = fromSeconds;

export const provenanceFixtureWindow = Object.freeze({
  station_id: stationId,
  from_time: fromSeconds,
  upto_time: uptoSeconds,
  aggregation_period_seconds: 900,
});

export const validSyntheticSnapshots = Object.freeze([
  snapshot('00000000-0000-4000-8000-000000000001', '2026-11-19T13:00:00.000Z', [
    reading(t0, values()),
    reading(t0 + 900, values({ pm25: '4.5', pm10: '9.1', no2: '38.0' })),
    reading(t0 + 2700, values({ pm25: '5.1', pm10: '12.0', no2: '999.0' })),
  ]),
  snapshot('00000000-0000-4000-8000-000000000002', '2026-11-19T13:10:00.000Z', [
    reading(t0 + 900, values({ pm25: '4.8', pm10: null, no2: '41.0', aqi: null })),
    reading(t0 + 2700, values({ pm25: '5.2', pm10: '12.3', no2: '-0.5' })),
  ]),
]);

export function cloneSnapshot(snapshotValue) {
  return structuredClone(snapshotValue);
}
