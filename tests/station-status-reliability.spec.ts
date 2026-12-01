import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

type StationFixture = {
  station_id: number;
  station_name: string;
  neighborhood: string;
  source_label: string;
  last_measured_at: string | null;
  last_capture_at: string | null;
  last_checked_at: string;
  readings_last_24h: number | null;
  coverage_24h_percent: number | null;
  collection_status: "receiving" | "coverage_degraded" | "stale" | "no_measurements";
  release_status: "measurements_pending_technical_review";
};

type MeasurementFixture = {
  station_id: number;
  measured_at: string;
  averaging_period_seconds: number;
  pm25_ug_m3: number | null;
  pm10_ug_m3: number | null;
  temperature_c: number | null;
  relative_humidity_pct: number | null;
  published_at: string | null;
  source_response_sha256: string;
  reviewer_reference: string | null;
  unit_validation_reference: string | null;
  methodology_reference: string | null;
};

const syntheticHost = "rc1-supabase.invalid";
const screenshotDir = process.env.SEMEAR_SCREENSHOT_DIR;
const testClock = Date.now();

function station(id: number, name: string, neighborhood: string, overrides: Partial<StationFixture> = {}): StationFixture {
  const measuredAt = new Date(testClock - 15 * 60_000).toISOString();
  return {
    station_id: id,
    station_name: name,
    neighborhood,
    source_label: "Aurassure (fixture sintética)",
    last_measured_at: measuredAt,
    last_capture_at: measuredAt,
    last_checked_at: new Date(testClock - 60_000).toISOString(),
    readings_last_24h: 90,
    coverage_24h_percent: 93.75,
    collection_status: "receiving",
    release_status: "measurements_pending_technical_review",
    ...overrides
  };
}

function statusFixtures(): StationFixture[] {
  const recent = new Date(testClock - 15 * 60_000).toISOString();
  const stale = new Date(testClock - 121 * 60_000).toISOString();
  const future = new Date(testClock + 6 * 60_000).toISOString();
  return [
    station(46560, "UFF", "Vila Santa Cecília", { last_measured_at: recent, last_capture_at: recent, coverage_24h_percent: 95.8 }),
    station(46561, "IFRJ", "Nossa Senhora das Graças", { last_measured_at: stale, last_capture_at: stale, readings_last_24h: 50, coverage_24h_percent: 52.1 }),
    station(46562, "CRIAAD", "Vila Mury", { last_measured_at: future, last_capture_at: future, coverage_24h_percent: 97.9 })
  ];
}

function measurementFixtures(): MeasurementFixture[] {
  const values = [8.5, null, 9.0, 9.5];
  return values.map((pm25, index) => ({
    station_id: 46560,
    measured_at: new Date(testClock - (60 - index * 15) * 60_000).toISOString(),
    averaging_period_seconds: 900,
    pm25_ug_m3: pm25,
    pm10_ug_m3: pm25 === null ? null : pm25 * 1.8,
    temperature_c: null,
    relative_humidity_pct: null,
    published_at: null,
    source_response_sha256: "a".repeat(64),
    reviewer_reference: "fixture-sintetica",
    unit_validation_reference: "fixture-sintetica",
    methodology_reference: "fixture-sintetica"
  }));
}

async function installSyntheticBackend(
  page: Page,
  options: {
    stations?: StationFixture[];
    measurements?: MeasurementFixture[];
    shouldFailStatus?: () => boolean;
  } = {}
) {
  const unexpectedHosts: string[] = [];
  const requests: Array<{ path: string; query: string }> = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
      await route.continue();
      return;
    }

    if (url.hostname === syntheticHost && url.pathname.startsWith("/rest/v1/")) {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "GET, HEAD, OPTIONS",
            "access-control-allow-headers": "*"
          }
        });
        return;
      }

      if (url.pathname.endsWith("/aurassure_public_station_status")) {
        requests.push({ path: url.pathname, query: url.search });
        if (options.shouldFailStatus?.()) {
          await route.fulfill({ status: 503, json: { message: "falha sintética de rede" } });
          return;
        }
        await route.fulfill({ status: 200, json: options.stations ?? statusFixtures() });
        return;
      }

      if (url.pathname.endsWith("/aurassure_public_measurements")) {
        requests.push({ path: url.pathname, query: url.search });
        await route.fulfill({ status: 200, json: options.measurements ?? measurementFixtures() });
        return;
      }

      if (route.request().method() === "GET" && ["/rest/v1/events", "/rest/v1/reports"].includes(url.pathname)) {
        requests.push({ path: url.pathname, query: url.search });
        await route.fulfill({ status: 200, json: [] });
        return;
      }
    }

    unexpectedHosts.push(`${url.origin}${url.pathname}`);
    await route.abort();
  });

  return { unexpectedHosts, requests };
}

function cachedStatusFixture() {
  return {
    savedAt: "2026-11-19T14:00:00.000Z",
    stations: [station(46560, "UFF", "Vila Santa Cecília")]
  };
}

test.describe("Confiabilidade da rede Aurassure @smoke", () => {
  for (const width of [360, 390]) {
    test(`atual, atrasada, relógio inconsistente, lacunas, filtros e CSV em ${width}px`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      const backend = await installSyntheticBackend(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/dados", { waitUntil: "domcontentloaded" });

      await expect(page.getByRole("heading", { name: /O ar do território, observado por três estações/i })).toBeVisible();
      const stations = page.locator('[aria-label="Selecionar estação da rede UFF"] button');
      await expect(stations).toHaveCount(3);
      await expect(page.getByRole("button", { name: /UFF.*Vila Santa Cecília/i })).toContainText("Recebendo medições");
      await expect(page.getByRole("button", { name: /UFF.*Vila Santa Cecília/i })).toContainText("há 15 min");
      await expect(page.getByRole("button", { name: /IFRJ.*Nossa Senhora das Graças/i })).toContainText("Medições atrasadas");
      await expect(page.getByRole("button", { name: /IFRJ.*Nossa Senhora das Graças/i })).toContainText("há 2 h 1 min");
      await expect(page.getByRole("button", { name: /CRIAAD.*Vila Mury/i })).toContainText("Horário inconsistente");
      await expect(page.getByText(/Cobertura operacional provisória · 24h/)).toHaveCount(3);
      await expect(page.getByRole("button", { name: /IFRJ.*Nossa Senhora das Graças/i })).toHaveAttribute("aria-pressed", "false");

      await page.getByRole("button", { name: /IFRJ.*Nossa Senhora das Graças/i }).click();
      await expect(page.getByRole("button", { name: /IFRJ.*Nossa Senhora das Graças/i })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: /UFF.*Vila Santa Cecília/i }).click();
      await expect(page.getByRole("button", { name: /UFF.*Vila Santa Cecília/i })).toHaveAttribute("aria-pressed", "true");

      const chart = page.getByRole("img", { name: /Série temporal aprovada de PM2,5/ });
      await expect(chart).toBeVisible();
      await expect(chart.locator("path")).toHaveCount(2);
      const pm10 = page.getByRole("button", { name: "PM10" });
      await pm10.click();
      await expect(pm10).toHaveAttribute("aria-pressed", "true");
      const sevenDays = page.getByRole("button", { name: "7 dias" });
      await sevenDays.click();
      await expect(sevenDays).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => backend.requests.filter((item) => item.path.endsWith("aurassure_public_measurements")).length).toBeGreaterThan(1);
      const lastMeasurementRequest = backend.requests.filter((item) => item.path.endsWith("aurassure_public_measurements")).at(-1);
      expect(lastMeasurementRequest?.query).toContain("station_id=eq.46560");
      expect(lastMeasurementRequest?.query).toContain("measured_at=gte.");

      await page.evaluate(() => {
        const originalCreateObjectURL = URL.createObjectURL.bind(URL);
        (window as typeof window & { __semearCsvExport?: Promise<string> }).__semearCsvExport = undefined;
        URL.createObjectURL = ((blob: Blob) => {
          if (blob.type.startsWith("text/csv")) {
            (window as typeof window & { __semearCsvExport?: Promise<string> }).__semearCsvExport = blob.text();
          }
          return originalCreateObjectURL(blob);
        }) as typeof URL.createObjectURL;
      });
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Exportar CSV aprovado" }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("semear-uff-aurassure-aprovado-46560-7d.csv");
      const csv = await page.evaluate(async () => {
        const pending = (window as typeof window & { __semearCsvExport?: Promise<string> }).__semearCsvExport;
        return pending ? await pending : null;
      });
      expect(csv).not.toBeNull();
      const csvContent = csv ?? "";
      expect(csvContent).toContain('"estacao","medido_em_utc"');
      expect(csvContent).toContain('"46560"');
      expect(csvContent).toContain('""');

      const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
      expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
      expect(backend.requests.some((item) => item.path.endsWith("aurassure_public_station_status"))).toBe(true);
      expect(backend.unexpectedHosts).toEqual([]);
      expect(errors).toEqual([]);
      if (screenshotDir) {
        await page.screenshot({ path: join(screenshotDir, `aurassure-${width}.png`), fullPage: false });
      }
    });
  }

  test("ausência de leituras mantém valores indisponíveis, nunca zero", async ({ page }) => {
    const noMeasurements = [
      station(46560, "UFF", "Vila Santa Cecília", { last_measured_at: null, last_capture_at: null, readings_last_24h: null, coverage_24h_percent: null, collection_status: "no_measurements" }),
      station(46561, "IFRJ", "Nossa Senhora das Graças", { last_measured_at: null, last_capture_at: null, readings_last_24h: null, coverage_24h_percent: null, collection_status: "no_measurements" }),
      station(46562, "CRIAAD", "Vila Mury", { last_measured_at: null, last_capture_at: null, readings_last_24h: null, coverage_24h_percent: null, collection_status: "no_measurements" })
    ];
    const backend = await installSyntheticBackend(page, { stations: noMeasurements, measurements: [] });
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/dados", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /UFF.*Vila Santa Cecília/i })).toContainText("Sem medições");
    await expect(page.getByText("Cobertura operacional provisória · 24h")).toHaveCount(3);
    await expect(page.locator('[aria-label="Selecionar estação da rede UFF"]')).not.toContainText("0%");
    await expect(page.locator('[aria-label="Selecionar estação da rede UFF"]')).not.toContainText("0 de 96");
    await expect(page.getByText("Sem medição disponível").first()).toBeVisible();
    await expect(page.getByText(/Ainda não há uma série aprovada para este recorte/)).toBeVisible();
    expect(backend.unexpectedHosts).toEqual([]);
  });

  test("cache salvo durante falha de rede é identificado e volta a dados atuais na recuperação", async ({ page, context }) => {
    let unavailable = true;
    const backend = await installSyntheticBackend(page, { shouldFailStatus: () => unavailable });
    await page.addInitScript((cache) => localStorage.setItem("semear-station-status-v1", JSON.stringify(cache)), cachedStatusFixture());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const stationSelect = page.getByLabel("Sua estação favorita");
    const card = page.getByRole("region", { name: "Acompanhe o ar da sua cidade" }).first();
    await expect(stationSelect).toBeVisible();
    await expect(card).toContainText("Consulta salva");
    await expect(card).toContainText("Consulta salva em 19/11/2026");
    await expect(card).toContainText("Pode estar desatualizada");
    await expect(card).toContainText("Qualidade do ar atual indisponível");

    await context.setOffline(true);
    await expect(card).toContainText("Consulta salva");
    unavailable = false;
    await context.setOffline(false);
    await expect.poll(async () => (await backend.requests.filter((item) => item.path.endsWith("aurassure_public_station_status")).length)).toBeGreaterThan(1);
    await expect(card).toContainText("Recebendo medições");
    await expect(card).not.toContainText("Consulta salva em");
    await expect(card).toContainText("Qualidade do ar atual indisponível");
    expect(backend.unexpectedHosts).toEqual([]);

    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, "aurassure-network-recovered.png"), fullPage: false });
    }
  });
});
