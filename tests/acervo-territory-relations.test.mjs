import assert from "node:assert/strict";
import test from "node:test";
import { publicAcervoTerritoryRelations as relate } from "../src/lib/acervoTerritoryRelations.ts";
const published = { corridor_id: "c1", item_kind: "acervo", item_ref: "estudo", climate_corridors: { title: "Corredor público", editorial_status: "published" } };
const station = { corridor_id: "c1", item_kind: "station", item_ref: "46560" };

test("published link with exact station yields context", () => {
  assert.deepEqual(relate("estudo", [published], [station]), [{ id: "c1", title: "Corredor público", stations: [{ id: 46560, name: "UFF" }] }]);
});
test("archived, draft and missing corridor states stay hidden, even in an admin response", () => {
  const candidates = ["archived", "draft", null].map(editorial_status => ({ ...published, climate_corridors: { ...published.climate_corridors, editorial_status } }));
  assert.deepEqual(relate("estudo", candidates, [station]), []);
});
test("another article or kind cannot provide an article link", () => {
  assert.deepEqual(relate("outro", [published, { ...published, item_kind: "blog", item_ref: "outro" }], [station]), []);
});
test("wrong corridor, unknown stations and non-station edges are ignored", () => {
  assert.deepEqual(relate("estudo", [published], [
    { ...station, corridor_id: "c2" }, { ...station, item_ref: "046560" }, { ...station, item_kind: "blog" }, null,
  ])[0].stations, []);
});
test("duplicated explicit station links yield one link", () => {
  assert.equal(relate("estudo", [published, published], [station, station])[0].stations.length, 1);
});
