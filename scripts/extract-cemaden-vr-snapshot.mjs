import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCemadenJsonp, selectCemadenVoltaRedonda } from './meteorology-source-contract.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = path.join(repoRoot, 'data/meteorologia/cemaden');
const rawPath = path.join(directory, 'cemaden-311-24-raw.jsonp');
const metadataPath = path.join(directory, 'cemaden-311-24-metadata.json');
const outputPath = path.join(directory, 'volta-redonda-20261126.snapshot.json');
const raw = fs.readFileSync(rawPath, 'utf8');
const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
const root = parseCemadenJsonp(raw);
const stations = selectCemadenVoltaRedonda(root);

const snapshot = {
  schema: 'semear.cemaden-public-rain-snapshot.v1',
  source: {
    endpoint: metadata.source,
    retrieved_at_utc: metadata.retrieved_at_utc,
    updated_at_utc: root[0].atualizado,
    raw_file: path.basename(rawPath),
    raw_sha256: metadata.sha256,
    raw_bytes: metadata.bytes,
    measurement: 'accumulated rainfall shown by the CEMADEN public map',
    measurement_window_hours: 24,
    unit: 'mm',
    time_basis: 'UTC as given by the source update timestamp',
    station_altitude: 'Not supplied in this feed.',
    interpretation: 'Current map snapshot only; not a historical 19–25 November time series.',
    station_status_interpretation: 'Numeric status is preserved as delivered and is not mapped to an operational meaning here.',
    missing_value_interpretation: 'null remains unavailable in the source response and is not converted to zero.',
  },
  stations,
};

fs.writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
console.log(`CEMADEN Volta Redonda snapshot written: ${stations.length} stations; source SHA-256 ${metadata.sha256}`);
