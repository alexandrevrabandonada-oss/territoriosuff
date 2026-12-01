import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { verifyNasaPowerHourly } from '../scripts/nasa-power-hourly-contract.mjs';
import { verifyEcmwfHourly } from '../scripts/ecmwf-hourly-contract.mjs';
import {
  analyzeParticulateAssociationSensitivity,
  calculateHourlyParticulateCrosswalk,
  compareWeatherModelsOnSharedHours,
  normalizeEcmwfHours,
  normalizeNasaPowerHours,
  selectSharedMeteorologySamples,
} from '../scripts/meteorology-particulate-crosswalk.mjs';

const nasaStem = 'data/meteorologia/nasa-power/nasa-power-20261119-20261126-geosit';
const ecmwfStem = 'data/meteorologia/open-meteo/open-meteo-ecmwf-ifs-20261119-20261126';
const window = {
  requestStart: '20261119',
  requestEnd: '20261126',
  gridStartUtc: '2026-11-19T00:00:00Z',
  gridEndExclusive: '2026-11-27T00:00:00Z',
  expectedSources: ['GEOSIT', 'POWER'],
};
const targetWindow = { start: '2026-11-19T03:00:00Z', endExclusive: '2026-11-26T03:00:00Z' };

async function readSource(stem) {
  return {
    raw: await readFile(`${stem}.raw.json`),
    metadata: JSON.parse(await readFile(`${stem}.metadata.json`, 'utf8')),
  };
}

function changedJson(raw, metadata, change) {
  const value = JSON.parse(raw.toString('utf8'));
  change(value);
  const bytes = Buffer.from(JSON.stringify(value));
  return { bytes, metadata: { ...metadata, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } };
}

test('NASA POWER preserves exact GEOS-IT response and target-hour availability', async () => {
  const { raw, metadata } = await readSource(nasaStem);
  const result = verifyNasaPowerHourly(raw, metadata, window);
  assert.equal(result.sha256, '5f4ecd99fff91d84545ae7ab702ff13b25eafc9f67882cc9fe588af781499a4b');
  assert.equal(result.bytes, 18881);
  assert.equal(result.slots, 192);
  assert.deepEqual(result.sourceNames, ['GEOSIT', 'POWER']);
  const parsed = JSON.parse(raw.toString('utf8'));
  const rows = normalizeNasaPowerHours(parsed, targetWindow);
  assert.equal(rows.length, 168);
  const complete = rows.filter((row) => Object.values(row).slice(1).every((value) => typeof value === 'number'));
  assert.equal(complete.length, 141);
  assert.equal(rows.filter((row) => row.temperature === null).length, 27);
  assert.deepEqual(rows.filter((row) => row.temperature === null).map((row) => row.hourUtc), rows.slice(-27).map((row) => row.hourUtc));
  assert.equal(rows.filter((row) => row.temperature === null)[0].hourUtc, '2026-11-25T00:00:00.000Z');
  assert.equal(result.counts.T2M.unit, 'C');
  assert.equal(result.counts.RH2M.unit, '%');
  assert.equal(result.counts.WS10M.unit, 'm/s');
  assert.equal(result.counts.WD10M.unit, 'Degrees');
  assert.equal(result.counts.PRECTOTCORR.unit, 'mm/hour');
});
test('NASA verifier fails closed on changed source, unit, or non-UTC response', async () => {
  const { raw, metadata } = await readSource(nasaStem);
  const source = changedJson(raw, metadata, (doc) => { doc.header.sources = ['MERRA2', 'POWER']; });
  assert.throws(() => verifyNasaPowerHourly(source.bytes, source.metadata, window), /source_mismatch/);
  const units = changedJson(raw, metadata, (doc) => { doc.parameters.RH2M.units = 'fraction'; });
  assert.throws(() => verifyNasaPowerHourly(units.bytes, units.metadata, window), /unit_mismatch_RH2M/);
  const timezone = changedJson(raw, metadata, (doc) => { doc.header.time_standard = 'LST'; });
  assert.throws(() => verifyNasaPowerHourly(timezone.bytes, timezone.metadata, window), /utc_required/);
});

test('ECMWF IFS response validates independently with its own point, units and complete target grid', async () => {
  const { raw, metadata } = await readSource(ecmwfStem);
  const result = verifyEcmwfHourly(raw, metadata, targetWindow);
  assert.equal(result.sha256, '2041e6a2f60dbcd7d84e44c4ee19484c4a9ff6083ebd92775a8e19486d3be0ac');
  assert.equal(result.gridSlots, 192);
  assert.equal(result.targetSlots, 168);
  assert.equal(result.targetCompleteHours, 168);
  assert.deepEqual(result.missingByVariable, {
    temperature_2m: 0,
    relative_humidity_2m: 0,
    wind_speed_10m: 0,
    wind_direction_10m: 0,
    precipitation: 0,
  });
  const rows = normalizeEcmwfHours(JSON.parse(raw.toString('utf8')), targetWindow);
  assert.equal(rows.length, 168);
  assert.equal(rows[0].hourUtc, '2026-11-19T03:00:00.000Z');
  assert.equal(rows.at(-1).hourUtc, '2026-11-26T02:00:00.000Z');
});

test('ECMWF verifier rejects altered units and malformed wind values', async () => {
  const { raw } = await readSource(ecmwfStem);
  const units = changedJson(raw, { http_status: 200, model: 'ecmwf_ifs', timezone: 'GMT' }, (doc) => { doc.hourly_units.wind_speed_10m = 'km/h'; });
  assert.throws(() => verifyEcmwfHourly(units.bytes, { ...units.metadata, http_status: 200, model: 'ecmwf_ifs', timezone: 'GMT' }, targetWindow), /hourly_units_or_shape_mismatch/);
  const badWind = changedJson(raw, { http_status: 200, model: 'ecmwf_ifs', timezone: 'GMT' }, (doc) => { doc.hourly.wind_direction_10m[0] = 361; });
  assert.throws(() => verifyEcmwfHourly(badWind.bytes, { ...badWind.metadata, http_status: 200, model: 'ecmwf_ifs', timezone: 'GMT' }, targetWindow), /range_error_wind_direction_10m/);
});

test('crosswalk keeps zeros, excludes incomplete buckets, and never fills missing station hours', () => {
  const hours = Array.from({ length: 6 }, (_, hour) => `2026-11-19T0${hour}:00:00Z`);
  const weatherRows = hours.map((hourUtc, index) => ({
    hourUtc,
    temperature: 20 + index,
    relativeHumidity: 80 - index * 5,
    windSpeed: 1 + index,
    windDirection: [0, 90, 180, 270, 10, 350][index],
    precipitation: index === 1 ? null : index,
  }));
  const pmHourlyRows = [
    { stationId: 46560, hourUtc: hours[0], sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 1, pm25Mean900: 0, qaStatuses: ['pending_units_calibration_and_methodology'] },
    { stationId: 46560, hourUtc: hours[1], sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: 2, qaStatuses: ['pending_units_calibration_and_methodology'] },
    { stationId: 46560, hourUtc: hours[2], sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: 4, qaStatuses: ['pending_units_calibration_and_methodology'] },
    { stationId: 46560, hourUtc: hours[3], sourceRows: 3, period900Rows: 3, pm25Values900: 3, pm25Zero900: 0, pm25Mean900: 6, qaStatuses: ['pending_units_calibration_and_methodology'] },
    { stationId: 46560, hourUtc: hours[4], sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: 8, qaStatuses: ['pending_units_calibration_and_methodology'] },
  ];
  const result = calculateHourlyParticulateCrosswalk({ pmHourlyRows, weatherRows, weatherSource: 'synthetic fixture', windowStart: hours[0], windowEndExclusive: hours[0].replace('00:00:00Z', '06:00:00Z') });
  const station = result.stations[46560];
  assert.equal(station.completeFourValuePm25Buckets, 4);
  assert.equal(station.partialOrUnexpectedBuckets, 1);
  assert.equal(station.missingHourLabels, 1);
  assert.equal(station.zeroQuarterHourValues, 1);
  assert.equal(station.matchedCompleteWeatherHours, 3);
  assert.equal(station.pearsonDescriptiveOnly.temperature.r, 1);
  assert.equal(result.weather.source, 'synthetic fixture');
  assert.equal(result.stations[46561].missingHourLabels, 6);
  assert.match(result.alignment, /not documented/);
});

test('crosswalk rejects duplicate hours, outside-window timestamps, and malformed counts', () => {
  const hour = '2026-11-19T00:00:00Z';
  const base = { stationId: 46560, hourUtc: hour, sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: 3, qaStatuses: [] };
  const weather = [{ hourUtc: hour, temperature: 20, relativeHumidity: 50, windSpeed: 1, windDirection: 0, precipitation: 0 }];
  const args = { weatherRows: weather, weatherSource: 'synthetic fixture', windowStart: hour, windowEndExclusive: '2026-11-19T01:00:00Z' };
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [base, base] }), /duplicate_particulate_hour/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [{ ...base, pm25Zero900: 5 }] }), /inconsistent_counts/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, weatherRows: [...weather, weather[0]], pmHourlyRows: [base] }), /duplicate_weather_hour/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [{ ...base, hourUtc: '2026-11-19T01:00:00Z' }] }), /outside_window/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [{ ...base, hourUtc: '2026-11-19T00:00:00' }] }), /timestamp_must_be_utc/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [{ ...base, pm25Mean900: undefined }] }), /invalid_pm25_mean_900/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [base], weatherRows: [{ ...weather[0], hourUtc: '2026-11-19T00:00:00.000Z' }, weather[0]] }), /duplicate_weather_hour/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [{ ...base, sourceRows: 0 }] }), /empty_particulate_hour_must_be_omitted/);
  assert.throws(() => calculateHourlyParticulateCrosswalk({ ...args, pmHourlyRows: [base], weatherRows: [{ ...weather[0], relativeHumidity: 101 }] }), /weather_range_error_relativeHumidity/);
});

test('shared-hour selector requires complete PM buckets at all stations and both model series', () => {
  const hours = Array.from({ length: 6 }, (_, i) => `2026-11-19T0${i}:00:00Z`);
  const weatherSeries = ['NASA GEOS-IT', 'ECMWF IFS'].map((source) => ({
    source,
    rows: hours.map((hourUtc) => ({ hourUtc, temperature: 20, relativeHumidity: 70, windSpeed: 1, windDirection: 359, precipitation: 0 })),
  }));
  weatherSeries[0].rows[5].temperature = null;
  const pmHourlyRows = [46560, 46561, 46562].flatMap((stationId) => hours.flatMap((hourUtc, index) => {
    if ((stationId === 46562 && index === 4) || (stationId === 46561 && index === 5)) return [];
    return [{ stationId, hourUtc, sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: index + 1, conflictingPm25Slots: 0 }];
  }));
  const selected = selectSharedMeteorologySamples({
    pmHourlyRows,
    weatherSeries,
    windowStart: hours[0],
    windowEndExclusive: '2026-11-19T06:00:00Z',
  });
  assert.equal(selected.perStation[46560].length, 5);
  assert.equal(selected.allStations.length, 4);
  assert.equal(selected.longestAllStationRun.hours, 4);
  assert.equal(selected.longestAllStationRun.start, '2026-11-19T00:00:00.000Z');
  assert.equal(selected.longestAllStationRun.endExclusive, '2026-11-19T04:00:00.000Z');
  assert.throws(() => selectSharedMeteorologySamples({
    pmHourlyRows: [{ ...pmHourlyRows[0], pm25Zero900: 5 }], weatherSeries,
    windowStart: hours[0], windowEndExclusive: '2026-11-19T06:00:00Z',
  }), /inconsistent_particulate_counts/);
  assert.throws(() => selectSharedMeteorologySamples({
    pmHourlyRows: [{ ...pmHourlyRows[0], hourUtc: '2026-11-19T06:00:00Z' }], weatherSeries,
    windowStart: hours[0], windowEndExclusive: '2026-11-19T06:00:00Z',
  }), /particulate_timestamp_outside_window/);
  assert.throws(() => selectSharedMeteorologySamples({
    pmHourlyRows, weatherSeries, stationIds: [46560, 46560],
    windowStart: hours[0], windowEndExclusive: '2026-11-19T06:00:00Z',
  }), /station_ids_invalid/);
});

test('paired model differences use circular wind direction and report calmness separately', () => {
  const hours = Array.from({ length: 4 }, (_, i) => `2026-11-19T0${i}:00:00Z`);
  const makeRows = (which) => hours.map((hourUtc, i) => ({
    hourUtc,
    temperature: 20 + (which === 'right' ? 2 : 0) + i,
    relativeHumidity: 80 - i,
    windSpeed: [1, which === 'left' ? 0.2 : 1, 1, 0.4][i],
    windDirection: (which === 'left' ? [359, 0, 10, 180] : [1, 180, 12, 182])[i],
    precipitation: i / 10,
  }));
  const comparison = compareWeatherModelsOnSharedHours({
    leftRows: makeRows('left'),
    rightRows: makeRows('right'),
    leftSource: 'NASA POWER GEOS-IT',
    rightSource: 'Open-Meteo ECMWF IFS',
    hours,
  });
  assert.equal(comparison.n, 4);
  assert.equal(comparison.variables.temperature.biasRightMinusLeft, 2);
  assert.match(comparison.variables.precipitation.interpretation, /not harmonized/);
  assert.equal(comparison.calmness['0.5'].leftCalmHours, 2);
  assert.equal(comparison.calmness['0.5'].rightCalmHours, 1);
  assert.equal(comparison.calmness['0.5'].pairedNonCalmDirectionHours, 2);
  assert.ok(Math.abs(comparison.calmness['0.5'].meanSignedAngularDifferenceRightMinusLeftDegrees - 2) < 0.01);
  assert.equal(comparison.calmness['1'].pairedNonCalmDirectionHours, 2);
  assert.throws(() => compareWeatherModelsOnSharedHours({
    leftRows: makeRows('left'), rightRows: makeRows('right'), leftSource: '', rightSource: 'ECMWF IFS', hours,
  }), /comparison_sources_required/);
});

test('association sensitivity fixes symmetric offsets and reports approximate effective sample size', () => {
  const hours = Array.from({ length: 6 }, (_, i) => `2026-11-19T0${i}:00:00Z`);
  const pmHourlyRows = hours.map((hourUtc, i) => ({ stationId: 46560, hourUtc, sourceRows: 4, period900Rows: 4, pm25Values900: 4, pm25Zero900: 0, pm25Mean900: i + 1, conflictingPm25Slots: 0 }));
  const weatherSeries = [{
    source: 'ECMWF IFS',
    rows: hours.map((hourUtc, i) => ({ hourUtc, temperature: 10 + i, relativeHumidity: 80 - i, windSpeed: 1, windDirection: i * 30, precipitation: 0 })),
  }];
  const result = analyzeParticulateAssociationSensitivity({
    stationId: 46560,
    pmHourlyRows,
    weatherSeries,
    sampleSets: { shared80: hours.slice(1, 5) },
  });
  assert.equal(result.sources['ECMWF IFS'].shared80['0'].n, 4);
  assert.equal(result.sources['ECMWF IFS'].shared80['-1'].n, 4);
  assert.equal(result.sources['ECMWF IFS'].shared80['1'].n, 4);
  assert.equal(result.sources['ECMWF IFS'].shared80['0'].fields.temperature.r, 1);
  assert.ok(result.sources['ECMWF IFS'].shared80['0'].fields.temperature.approximateEffectiveN <= 4);
  assert.match(result.alignmentMethod, /not a lag search/);
  assert.throws(() => analyzeParticulateAssociationSensitivity({
    stationId: 46560,
    pmHourlyRows,
    weatherSeries,
    sampleSets: { shared80: hours.slice(1, 5) },
    alignmentOffsetsHours: [0],
  }), /predeclared_symmetric/);
  assert.throws(() => analyzeParticulateAssociationSensitivity({
    stationId: 46560,
    pmHourlyRows: [{ ...pmHourlyRows[0], conflictingPm25Slots: -1 }],
    weatherSeries,
    sampleSets: { shared80: hours.slice(1, 5) },
  }), /invalid_particulate_count_conflictingPm25Slots/);
  assert.throws(() => analyzeParticulateAssociationSensitivity({
    stationId: 46560,
    pmHourlyRows,
    weatherSeries,
    sampleSets: { repeated: [hours[1], hours[1]] },
  }), /duplicate_sample_hour/);
});
