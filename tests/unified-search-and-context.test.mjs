import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

test("unifiedSearch source covers 58 neighborhoods, natural synonyms, and exposes zero private files", () => {
  const source = fs.readFileSync(path.join(ROOT, "src/lib/unifiedSearch.ts"), "utf8");
  assert.match(source, /volta-redonda-atlas-integrado-2022\.json/);
  assert.match(source, /poluicao/);
  assert.match(source, /hospital/);
  assert.match(source, /asma/);
  assert.match(source, /saneamento/);
  assert.doesNotMatch(source, /reports\/internal|supabase_service|private_notes/i);

  const atlas = JSON.parse(
    fs.readFileSync(path.join(ROOT, "src/data/volta-redonda-atlas-integrado-2022.json"), "utf8")
  );
  assert.equal(atlas.neighborhoods.length, 58, "Atlas must preserve all 58 neighborhoods");
});

test("PortalContext supports URL query serialization and preserves municipal scope", () => {
  const source = fs.readFileSync(path.join(ROOT, "src/contexts/PortalContext.tsx"), "utf8");
  for (const param of ["bairro", "estacao", "indicador", "periodo", "tema"]) {
    assert.ok(source.includes(`"${param}"`), `PortalContext must support ?${param}=`);
  }
  assert.match(source, /buildContextualHref/);
  assert.match(source, /clearContext/);
});

test("App.tsx exposes 6-area citizen routes while preserving all legacy URLs", () => {
  const app = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
  const requiredRoutes = [
    'path="/"',
    'path="/ambiente"',
    'path="/territorios"',
    'path="/saude"',
    'path="/conhecimento"',
    'path="/participacao"',
    'path="/dados"',
    'path="/mapa"',
    'path="/qualidade-ar/inea"',
    'path="/qualidade-ar/inea/analises"',
    'path="/relatorios"',
    'path="/acervo"',
    'path="/conversar"',
    'path="/agenda"',
    'path="/investigacao"',
    'path="/transparencia"',
    'path="/buscar"'
  ];
  for (const route of requiredRoutes) {
    assert.ok(app.includes(route), `App.tsx must preserve route ${route}`);
  }
});

test("Design tokens enforce WCAG Focus Not Obscured scroll-margin-top", () => {
  const css = fs.readFileSync(path.join(ROOT, "src/styles/design-tokens.css"), "utf8");
  assert.match(css, /scroll-margin-top:\s*var\(--semear-header-offset\)/);
});
