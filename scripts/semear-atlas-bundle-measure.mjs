import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const dist = resolve(process.argv[2] ?? 'dist');
const assets = resolve(dist, 'assets');
const chunks = (await readdir(assets)).filter((name) => /^DemographicAtlas-.*\.js$/.test(name));
if (chunks.length !== 1) throw new Error(`Expected one Atlas chunk, found ${chunks.length}`);
const files = [
  ['geometry', resolve('src/data/volta-redonda-bairros-2022.json')],
  ['indicators', resolve('src/data/volta-redonda-atlas-integrado-2022.json')],
  ['component-source', resolve('src/components/DemographicAtlas.tsx')],
  ['atlas-chunk', resolve(assets, chunks[0])],
];
const measurements = [];
for (const [name, path] of files) {
  const data = await readFile(path);
  measurements.push({ name, raw: data.length, gzip: gzipSync(data, { level: 9 }).length,
    brotli: brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length });
}
const serviceWorker = await readFile(resolve(dist, 'sw.js'), 'utf8');
console.log(JSON.stringify({ chunk: chunks[0], precached: serviceWorker.includes(chunks[0]), measurements }, null, 2));
