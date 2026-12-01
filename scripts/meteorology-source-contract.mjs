import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function parseCemadenJsonp(raw) {
  const match = raw.match(/^\s*estacoes\((\[[\s\S]*\])\);?\s*$/);
  if (!match) throw new Error('CEMADEN response is not the expected estacoes([...]) JSONP document.');
  const parsed = JSON.parse(match[1]);
  if (!Array.isArray(parsed) || parsed.length !== 1 || !Array.isArray(parsed[0]?.estacao)) {
    throw new Error('CEMADEN response root does not match the observed snapshot contract.');
  }
  return parsed;
}

export function selectCemadenVoltaRedonda(root) {
  const stations = root[0].estacao.filter((station) => station.codibge === 3306305);
  const expectedCodes = ['330630501A', '330630502A'];
  assert.deepEqual(stations.map((station) => station.codestacao).sort(), expectedCodes);
  for (const station of stations) {
    assert.equal(station.cidade, 'VOLTA REDONDA');
    assert.equal(station.uf, 'RJ');
    assert.equal(station.sigla, 'CEMADEN');
    assert.equal(station.tipoestacao, 'Pluviométrica');
    assert.ok(station.acumulado === null || (typeof station.acumulado === 'number' && Number.isFinite(station.acumulado)));
  }
  return stations;
}

export function assertRegularSeries(records, expectedSeconds = 900) {
  if (!Array.isArray(records) || records.length < 2) throw new Error('A regular series requires at least two records.');
  const seenRows = new Set();
  let previous = null;
  for (let index = 0; index < records.length; index += 1) {
    const row = records[index];
    if (!Number.isSafeInteger(row.source_row) || seenRows.has(row.source_row)) throw new Error('Source row numbers must be unique integers.');
    if (index > 0 && row.source_row !== records[index - 1].source_row + 1) throw new Error('Source row sequence contains a missing or reordered source row.');
    seenRows.add(row.source_row);
    if (typeof row.measured_at_utc !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.measured_at_utc)) {
      throw new Error('Timestamp must preserve the source GMT instant as an ISO UTC value.');
    }
    const current = Date.parse(row.measured_at_utc);
    if (!Number.isFinite(current)) throw new Error('Timestamp is invalid.');
    if (previous !== null && current - previous !== expectedSeconds * 1000) throw new Error('Series contains a duplicate, reversal, or temporal gap.');
    previous = current;
    for (const field of ['rainfall_column_b_mm_raw', 'level_column_c_m_raw', 'rainfall_correction_column_d_mm_raw', 'level_correction_column_e_m_raw']) {
      if (row[field] !== null && row[field] !== '' && (typeof row[field] !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(row[field]))) {
        throw new Error(`Raw numeric cell ${field} must remain a decimal string or empty.`);
      }
    }
  }
  return { rows: records.length, first: records[0].measured_at_utc, last: records.at(-1).measured_at_utc };
}

export function verifyFiles() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const data = path.join(root, 'data/meteorologia');
  const inmetDir = path.join(data, 'inmet');
  const ineaDir = path.join(data, 'inea');
  const cemadenDir = path.join(data, 'cemaden');

  const inmetMeta = JSON.parse(fs.readFileSync(path.join(inmetDir, 'estacoes-catalogo.metadata.json'), 'utf8'));
  const inmetRaw = fs.readFileSync(path.join(inmetDir, 'estacoes-catalogo.raw.json'));
  assert.equal(sha256(inmetRaw), inmetMeta.sha256);
  const catalog = JSON.parse(inmetRaw);
  for (const expected of inmetMeta.selected_stations) {
    const matches = catalog.filter((station) => station.CD_ESTACAO === expected.CD_ESTACAO);
    assert.equal(matches.length, 1, `INMET catalog must contain exactly one ${expected.CD_ESTACAO}.`);
    assert.equal(matches[0].CD_SITUACAO, 'Operante');
    assert.equal(matches[0].VL_LATITUDE, expected.VL_LATITUDE);
    assert.equal(matches[0].VL_LONGITUDE, expected.VL_LONGITUDE);
    assert.equal(matches[0].VL_ALTITUDE, expected.VL_ALTITUDE);
  }

  const inmetResponses = [];
  for (const code of ['A626', 'A609', 'A611']) {
    const stem = `${code}-20261119-20261126`;
    const response = fs.readFileSync(path.join(inmetDir, `${stem}.raw.json`));
    const meta = JSON.parse(fs.readFileSync(path.join(inmetDir, `${stem}.metadata.json`), 'utf8'));
    assert.equal(meta.http_status, 204);
    assert.equal(response.length, 0);
    assert.equal(sha256(response), meta.sha256);
    assert.equal(meta.bytes, 0);
    inmetResponses.push({ station: code, httpStatus: meta.http_status, records: meta.parsed_rows, responseSha256: meta.sha256 });
  }

  const ineaMeta = JSON.parse(fs.readFileSync(path.join(ineaDir, 'Fazenda_Escola_UBM-2026-derived.metadata.json'), 'utf8'));
  const sourcePath = path.join(ineaDir, ineaMeta.source_file);
  const inventoryPath = path.join(ineaDir, ineaMeta.inventory_file);
  assert.equal(sha256(fs.readFileSync(sourcePath)), ineaMeta.source_sha256);
  assert.equal(sha256(fs.readFileSync(inventoryPath)), ineaMeta.inventory_sha256);
  const derivedPath = path.join(ineaDir, ineaMeta.derived_file);
  const derivedBytes = fs.readFileSync(derivedPath);
  assert.equal(sha256(derivedBytes), ineaMeta.derived_sha256);
  const records = derivedBytes.toString('utf8').trimEnd().split(/\r?\n/).map((line) => JSON.parse(line));
  assert.equal(records.length, ineaMeta.rows);
  const interval = assertRegularSeries(records, ineaMeta.expected_interval_seconds);
  assert.equal(interval.first, ineaMeta.first_timestamp_utc);
  assert.equal(interval.last, ineaMeta.last_timestamp_utc);
  assert.equal(ineaMeta.station.municipality, 'Barra Mansa');
  assert.equal(ineaMeta.station.altitude_m, null);
  assert.equal(ineaMeta.inventory_direct_volta_redonda_rows, 0);
  const targetStart = Date.parse('2026-11-19T03:00:00.000Z');
  const targetEnd = Date.parse('2026-11-26T03:00:00.000Z');
  const targetRows = records.filter((row) => {
    const time = Date.parse(row.measured_at_utc);
    return time >= targetStart && time < targetEnd;
  });
  assert.equal(targetRows.length, 0);
  assert.equal(targetRows.length, ineaMeta.target_window_records);
  assert.ok(records.some((row) => row.rainfall_column_b_mm_raw === '0'), 'Zeros must remain numeric zero strings, not missing values.');
  assert.equal(records.filter((row) => row.rainfall_column_b_mm_raw === null || row.rainfall_column_b_mm_raw === '').length, ineaMeta.rainfall_empty_values);
  assert.equal(records.filter((row) => row.rainfall_column_b_mm_raw === '0').length, ineaMeta.rainfall_zero_values);
  assert.ok(records.some((row) => row.rainfall_classification_raw === 'Invalidado'));
  assert.ok(records.some((row) => row.level_classification_raw === 'Suspeito'));
  const rainfallClassCounts = Object.fromEntries([...new Set(records.map((row) => row.rainfall_classification_raw ?? '(empty)'))].map((label) => [label, records.filter((row) => (row.rainfall_classification_raw ?? '(empty)') === label).length]));
  const levelClassCounts = Object.fromEntries([...new Set(records.map((row) => row.level_classification_raw ?? '(empty)'))].map((label) => [label, records.filter((row) => (row.level_classification_raw ?? '(empty)') === label).length]));
  assert.deepEqual(rainfallClassCounts, ineaMeta.rainfall_classification_counts);
  assert.deepEqual(levelClassCounts, ineaMeta.level_classification_counts);

  const cemadenMeta = JSON.parse(fs.readFileSync(path.join(cemadenDir, 'cemaden-311-24-metadata.json'), 'utf8'));
  const cemadenRawBytes = fs.readFileSync(path.join(cemadenDir, 'cemaden-311-24-raw.jsonp'));
  assert.equal(sha256(cemadenRawBytes), cemadenMeta.sha256);
  const rootObject = parseCemadenJsonp(cemadenRawBytes.toString('utf8'));
  const stations = selectCemadenVoltaRedonda(rootObject);
  const snapshot = JSON.parse(fs.readFileSync(path.join(cemadenDir, 'volta-redonda-20261126.snapshot.json'), 'utf8'));
  assert.equal(snapshot.schema, 'semear.cemaden-public-rain-snapshot.v1');
  assert.equal(snapshot.source.raw_sha256, cemadenMeta.sha256);
  assert.equal(snapshot.source.raw_bytes, cemadenMeta.bytes);
  assert.equal(snapshot.source.measurement_window_hours, 24);
  assert.equal(snapshot.source.unit, 'mm');
  assert.equal(snapshot.source.updated_at_utc, rootObject[0].atualizado);
  assert.equal(snapshot.source.station_altitude, 'Not supplied in this feed.');
  assert.deepEqual(snapshot.stations, stations);
  assert.equal(snapshot.stations.find((station) => station.codestacao === '330630501A').acumulado, 50.4);
  assert.equal(snapshot.stations.find((station) => station.codestacao === '330630502A').acumulado, null);
  assert.equal(snapshot.source.interpretation.includes('not a historical'), true);

  return {
    inmet: { catalogSha256: inmetMeta.sha256, selectedStations: inmetMeta.selected_stations.length, recentQueries: inmetResponses },
    inea: { rawSha256: ineaMeta.source_sha256, derivedSha256: ineaMeta.derived_sha256, rows: records.length, first: interval.first, last: interval.last, targetRows: targetRows.length, stepSeconds: ineaMeta.expected_interval_seconds },
    cemaden: { rawSha256: cemadenMeta.sha256, updatedAtUtc: rootObject[0].atualizado, stations: stations.length, windowHours: snapshot.source.measurement_window_hours },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(verifyFiles(), null, 2));
}
