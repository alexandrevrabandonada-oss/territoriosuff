import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { verifyNasaPowerHourly } from '../scripts/nasa-power-hourly-contract.mjs';
const root = 'data/meteorologia/nasa-power/nasa-power-20251119-20251121';
const raw = await readFile(`${root}.raw.json`);
const metadata = JSON.parse(await readFile(`${root}.metadata.json`, 'utf8'));
const result = verifyNasaPowerHourly(raw, metadata);
assert.equal(result.sha256, '74451f3c3830f1901b9011aa11b75fae21c2f8431ae6c896efc7e205271edbec');
assert.equal(result.slots, 72);
for (const item of Object.values(result.counts)) assert.deepEqual([item.available,item.missing], [72,0]);
assert.throws(() => verifyNasaPowerHourly(Buffer.concat([raw, Buffer.from(' ')]), metadata), /raw_integrity_mismatch/);
function modified(change) {
  const doc = JSON.parse(raw.toString('utf8')); change(doc);
  const bytes = Buffer.from(JSON.stringify(doc));
  return [bytes, { ...metadata, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }];
}
assert.throws(() => verifyNasaPowerHourly(...modified((doc) => { doc.header.time_standard = 'LST'; })), /utc_required/);
assert.throws(() => verifyNasaPowerHourly(...modified((doc) => { delete doc.properties.parameter.T2M['2025111900']; })), /time_grid_mismatch/);
assert.throws(() => verifyNasaPowerHourly(...modified((doc) => { doc.properties.parameter.RH2M['2025111900'] = 101; })), /range_error/);
const withMissing = verifyNasaPowerHourly(...modified((doc) => { doc.properties.parameter.T2M['2025111900'] = doc.header.fill_value; }));
assert.deepEqual([withMissing.counts.T2M.available, withMissing.counts.T2M.missing], [71,1]);
console.log('NASA POWER raw integrity, UTC grid and range contract: PASS');
