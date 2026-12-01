import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const base = new URL("../public/data/geografia/", import.meta.url);
const read = file => readFileSync(new URL(file, base));
const bytes = read("volta-redonda-diretorios.json");
const data = JSON.parse(bytes);
const manifest = JSON.parse(read("volta-redonda-diretorios.manifest.json"));
const sectors = new Set(JSON.parse(read("volta-redonda-setores-2022.geojson")).features.map(f => f.id));

test("municipal directories contain traceable institutional entries only", () => {
  assert.equal(createHash("sha256").update(bytes).digest("hex"), manifest.outputSha256);
  assert.equal(data.education.length, 105);
  assert.equal(new Set(data.education.map(row => row.url)).size, 105);
  assert.deepEqual(Object.fromEntries(["CRAS","CREAS","Centro POP"].map(k => [k,data.assistance.filter(r => r.category === k).length])),
    { CRAS:35, CREAS:1, "Centro POP":1 });
  assert.match(data.assistance.find(r => r.category === "Centro POP").address, /Geraldo di biase/i);
  for (const row of [...data.education, ...data.assistance]) {
    assert.equal(row.federalId, null);
    assert.ok(!/@|\(\d{2}\)|\b\d{4,5}-\d{4}\b/.test(row.address ?? ""));
    assert.equal(row.coordinates != null, row.sector != null);
    assert.ok(!row.sector || sectors.has(row.sector));
    if (row.coordinates) assert.equal(row.locationQuality, "cnefe_endereco_historico_2022");
  }
});
