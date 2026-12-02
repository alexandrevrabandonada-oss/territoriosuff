import assert from "node:assert/strict";
import test from "node:test";
import { synchronizeHtmlPrecacheRevisions } from "../scripts/prerender-precache";

test("Workbox revisions follow final HTML entries and leave non-HTML assets unchanged", () => {
  const source = [
    '{"revision":"stale-index","url":"index.html"}',
    '{"revision":"build-id","url":"/"}',
    '{"revision":"build-id","url":"/mapa"}',
    '{"revision":"build-id","url":"/mapa/"}',
    '{"revision":"asset-hash","url":"/assets/app.js"}',
  ].join(",");

  const updated = synchronizeHtmlPrecacheRevisions(source, [
    { url: "index.html", revision: "html-md5" },
    { url: "/", revision: "html-md5" },
    { url: "/mapa", revision: "mapa-md5" },
    { url: "/mapa/", revision: "mapa-md5" },
  ]);

  assert.match(updated, /"revision":"html-md5","url":"index\.html"/);
  assert.match(updated, /"revision":"html-md5","url":"\/"/);
  assert.match(updated, /"revision":"mapa-md5","url":"\/mapa"/);
  assert.match(updated, /"revision":"mapa-md5","url":"\/mapa\/"/);
  assert.match(updated, /"revision":"asset-hash","url":"\/assets\/app\.js"/);
});

test("missing or duplicate Workbox HTML entries fail closed", () => {
  assert.throws(
    () => synchronizeHtmlPrecacheRevisions('{"revision":"x","url":"/"}', [{ url: "/mapa", revision: "y" }]),
    /Expected exactly one Workbox precache entry for \/mapa; found 0\./,
  );
  assert.throws(
    () => synchronizeHtmlPrecacheRevisions('{"revision":"x","url":"/"},{"revision":"y","url":"/"}', [{ url: "/", revision: "z" }]),
    /Expected exactly one Workbox precache entry for \/; found 2\./,
  );
  assert.throws(() => synchronizeHtmlPrecacheRevisions("[]", [{ url: "", revision: "x" }]), /require a URL and revision/);
});
