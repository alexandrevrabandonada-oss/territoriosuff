import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_PORTAL_CONTEXT,
  buildContextualHref,
  evaluateContextCompatibility,
  normalizeCanonicalIndicator,
  normalizeCanonicalNeighborhood,
  normalizeCanonicalPeriod,
  normalizeCanonicalStation,
  resolveContextSync,
  sanitizePortalContext
} from "../src/lib/portalContextContract.ts";

test("canonical validators normalize valid inputs and reject invalid values", () => {
  assert.equal(normalizeCanonicalNeighborhood("retiro"), "Retiro");
  assert.equal(normalizeCanonicalNeighborhood("Nossa Senhora das Graças"), "N. S. das Graças");
  assert.equal(normalizeCanonicalNeighborhood("Vila Santa Cecilia"), "Vila Santa Cecília");
  assert.equal(normalizeCanonicalNeighborhood("Bairro Inventado <script>"), null);

  assert.equal(normalizeCanonicalStation("70"), "70");
  assert.equal(normalizeCanonicalStation("VR - Belmonte"), "69");
  assert.equal(normalizeCanonicalStation("46561"), "46561");
  assert.equal(normalizeCanonicalStation("99999"), null);

  assert.equal(normalizeCanonicalIndicator("20"), "pm25");
  assert.equal(normalizeCanonicalIndicator("PM2.5"), "pm25");
  assert.equal(normalizeCanonicalIndicator("18"), "pm10");
  assert.equal(normalizeCanonicalIndicator("desconhecido"), null);

  assert.equal(normalizeCanonicalPeriod("2025"), "2025");
  assert.equal(normalizeCanonicalPeriod("2020-2026"), "2020-2026");
  assert.equal(normalizeCanonicalPeriod("2025-07"), "2025-07");
  assert.equal(normalizeCanonicalPeriod("1999"), null);
  assert.equal(normalizeCanonicalPeriod("2025-2020"), null);

  const cleaned = sanitizePortalContext({
    bairro: "retiro",
    estacao: "invalid",
    indicador: "pm2.5",
    periodo: "2024"
  });
  assert.deepEqual(cleaned, {
    municipio: "Volta Redonda",
    bairro: "Retiro",
    estacao: null,
    indicador: "pm25",
    periodo: "2024",
    tema: null,
    estudo: null
  });
});

test("URL takes precedence over localStorage and missing URL params reset context on Back navigation", () => {
  const stored = { bairro: "Conforto", estacao: "71", tema: "ar" };

  // Initial mount without params -> hydrates valid localStorage
  const initialHydrated = resolveContextSync({
    searchParams: new URLSearchParams(""),
    storedRaw: stored,
    isInitialMount: true,
    navigationType: "POP",
    previousSearch: ""
  });
  assert.equal(initialHydrated.bairro, "Conforto");
  assert.equal(initialHydrated.estacao, "71");

  // Initial mount WITH URL params -> URL wins cleanly without keeping unrelated stored station
  const urlWins = resolveContextSync({
    searchParams: new URLSearchParams("bairro=Retiro"),
    storedRaw: stored,
    isInitialMount: true,
    navigationType: "POP",
    previousSearch: ""
  });
  assert.equal(urlWins.bairro, "Retiro");
  assert.equal(urlWins.estacao, null);

  // User presses Back (POP) to a clean URL with no context params -> stale filters MUST clear
  const afterBack = resolveContextSync({
    searchParams: new URLSearchParams("aba=perfil"),
    storedRaw: stored,
    isInitialMount: false,
    navigationType: "POP",
    previousSearch: "bairro=Retiro&aba=perfil"
  });
  assert.deepEqual(afterBack, DEFAULT_PORTAL_CONTEXT);
});

test("buildContextualHref preserves #hash fragments and prevents silent UFF station leakage into INEA routes", () => {
  const state = {
    ...DEFAULT_PORTAL_CONTEXT,
    bairro: "N. S. das Graças",
    estacao: "46561",
    tema: "ar"
  };

  const hrefWithHash = buildContextualHref("/territorios?aba=perfil#secao-cnes", {
    ...DEFAULT_PORTAL_CONTEXT,
    bairro: "Retiro",
    tema: "territorio"
  });
  assert.equal(hrefWithHash, "/territorios?aba=perfil&bairro=Retiro&tema=territorio#secao-cnes");

  // UFF station must NOT be injected into INEA route unless explicitly targeting aba=uff
  const ineaHref = buildContextualHref("/qualidade-ar/inea", state);
  assert.ok(!ineaHref.includes("estacao=46561"), "UFF station must not leak into INEA URL");

  const uffHref = buildContextualHref("/ambiente?aba=uff", state);
  assert.ok(uffHref.includes("estacao=46561"), "UFF station should remain on UFF tab");
});

test("evaluateContextCompatibility detects PM2.5 < 2021, UFF station in INEA scope, and bairro without fixed station", () => {
  const pm25Early = evaluateContextCompatibility(
    { ...DEFAULT_PORTAL_CONTEXT, indicador: "pm25", periodo: "2020", estacao: "70" },
    "/ambiente",
    "series"
  );
  assert.ok(pm25Early.some((n) => n.id === "pm25-before-2021"));

  const uffMismatch = evaluateContextCompatibility(
    { ...DEFAULT_PORTAL_CONTEXT, estacao: "46560" },
    "/ambiente",
    "mapa"
  );
  assert.ok(uffMismatch.some((n) => n.id === "uff-station-in-inea-scope"));

  const uffAllowedInUffTab = evaluateContextCompatibility(
    { ...DEFAULT_PORTAL_CONTEXT, estacao: "46560" },
    "/ambiente",
    "uff"
  );
  assert.ok(!uffAllowedInUffTab.some((n) => n.id === "uff-station-in-inea-scope"));

  const bairroNoStation = evaluateContextCompatibility(
    { ...DEFAULT_PORTAL_CONTEXT, bairro: "Aterrado" },
    "/ambiente",
    "mapa"
  );
  assert.ok(bairroNoStation.some((n) => n.id === "bairro-without-fixed-inea-station"));
});
