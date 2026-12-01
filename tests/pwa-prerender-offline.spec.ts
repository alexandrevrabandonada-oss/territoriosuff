import { expect, test, type Route } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type StatusFixture = {
  station_id: number;
  station_name: string;
  neighborhood: string;
  source_label: string;
  last_measured_at: string;
  last_capture_at: string;
  last_checked_at: string;
  readings_last_24h: number;
  coverage_24h_percent: number;
  collection_status: "receiving";
  release_status: "measurements_pending_technical_review";
};

function statusFixture(stationId: number): StatusFixture {
  const station = stationId === 46560
    ? { station_name: "UFF", neighborhood: "Vila Santa Cecília" }
    : stationId === 46561
      ? { station_name: "IFRJ", neighborhood: "Nossa Senhora das Graças" }
      : { station_name: "CRIAAD", neighborhood: "Vila Mury" };
  const measuredAt = new Date(Date.now() - 15 * 60_000).toISOString();
  return {
    station_id: stationId,
    ...station,
    source_label: "Aurassure (fixture sintética)",
    last_measured_at: measuredAt,
    last_capture_at: measuredAt,
    last_checked_at: new Date().toISOString(),
    readings_last_24h: 90,
    coverage_24h_percent: 93.75,
    collection_status: "receiving",
    release_status: "measurements_pending_technical_review"
  };
}

async function installSyntheticNetworkGuard(route: Route, unexpectedOrigins: string[]) {
  const request = route.request();
  const url = new URL(request.url());
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    await route.continue();
    return;
  }

  if (url.hostname.endsWith(".supabase.co") || url.hostname === "sprint03-supabase.invalid") {
    if (request.method() !== "GET" && request.method() !== "HEAD" && request.method() !== "OPTIONS") {
      unexpectedOrigins.push(`${request.method()} ${url.origin}`);
      await route.abort("blockedbyclient");
      return;
    }
    if (request.method() === "OPTIONS") {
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
    const statuses = [statusFixture(46560), statusFixture(46561), statusFixture(46562)];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: url.pathname.endsWith("/aurassure_public_station_status")
        ? JSON.stringify(statuses)
        : "[]"
    });
    return;
  }

  if (url.hostname.endsWith("tile.openstreetmap.org")) {
    await route.fulfill({ status: 503, contentType: "image/png", body: "" });
    return;
  }

  unexpectedOrigins.push(`${request.method()} ${url.origin}`);
  await route.abort("blockedbyclient");
}

function titleFromHtml(html: string) {
  return html.match(/<title>(.*?)<\/title>/i)?.[1] ?? "";
}

const routes = [
  { path: "/", title: "SEMEAR UFF | Transparência pública ambiental" },
  { path: "/mapa", title: "Mapa de referências Aurassure | SEMEAR" },
  { path: "/mapa/", title: "Mapa de referências Aurassure | SEMEAR" },
  { path: "/dados", title: "Leituras SEMEAR UFF e Aurassure | SEMEAR" },
  { path: "/dados/", title: "Leituras SEMEAR UFF e Aurassure | SEMEAR" },
  { path: "/relatorios", title: "Relatórios e boletins | SEMEAR" },
  { path: "/relatorios/", title: "Relatórios e boletins | SEMEAR" }
] as const;

test.describe("PWA — documentos prerenderizados e hidratação offline", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ serviceWorkers: "allow" });

  for (const width of [360, 390]) {
    test(`mantém documentos, hidratação e lista acessível online/offline/online em ${width}px`, async ({ page, context }) => {
      test.setTimeout(120_000);
      const pageErrors: string[] = [];
      const unexpectedOrigins: string[] = [];
      let phase = "online";
      page.on("pageerror", (error) => pageErrors.push(`${phase}: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error" && /Minified React error #(?:418|422|423|425)/.test(message.text())) {
          pageErrors.push(`${phase}: ${message.text()}`);
        }
      });
      await context.route("**/*", (route) => installSyntheticNetworkGuard(route, unexpectedOrigins));
      await page.setViewportSize({ width, height: 844 });

      for (const route of routes) {
        phase = `online ${route.path}`;
        const onlineResponse = await page.goto(route.path, { waitUntil: "domcontentloaded" });
        expect(onlineResponse?.status(), `${route.path} online status`).toBe(200);
        expect(titleFromHtml(await onlineResponse!.text()), `${route.path} prerender title`).toBe(route.title);
        await expect(page).toHaveTitle(route.title);
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 15_000 });
        await page.locator("#root").waitFor({ state: "attached" });
        await page.waitForFunction(() => document.getElementById("root")?.dataset.hydrated === "true");

        if (route.path.startsWith("/mapa")) {
          await expect(page.locator("#mapa-lista li")).toHaveCount(3);
          await expect(page.locator("#mapa-lista")).toContainText("Av. dos Trabalhadores, 420");
          await expect(page.locator("#mapa-lista")).toContainText("Rua Antônio Barreiros, 212");
          await expect(page.locator("#mapa-lista")).toContainText("Av. Pará, 282");
          await expect(page.locator("#mapa-lista")).toContainText("Recebendo medições");
          await expect(page.locator("#mapa-lista")).toContainText("O histórico oficial do INEA é apresentado separadamente");
          await expect(page.getByText(/preliminar/i).first()).toBeVisible();
          await expect(page.getByRole("link", { name: "Consultar histórico INEA" })).toBeVisible();
          await page.getByRole("button", { name: /CRIAAD/ }).click();
          await expect(page.locator("#mapa-titulo")).toContainText("CRIAAD");
          await expect(page.getByText(/Ainda não há uma coordenada pública verificável/)).toBeVisible();
        }

        phase = `offline ${route.path}`;
        await context.setOffline(true);
        const offlineResponse = await page.reload({ waitUntil: "domcontentloaded", timeout: 20_000 });
        expect(offlineResponse?.status(), `${route.path} offline reload status`).toBe(200);
        const offlineHtml = await offlineResponse!.text();
        expect(titleFromHtml(offlineHtml), `${route.path} offline document title`).toBe(route.title);
        await expect(page).toHaveTitle(route.title);
        await page.waitForFunction(() => document.getElementById("root")?.dataset.hydrated === "true");
        await expect(page.getByRole("status").filter({ hasText: "Conexão indisponível" }).first()).toBeVisible();
        if (route.path.startsWith("/mapa")) {
          await expect(page.locator("#mapa-lista li")).toHaveCount(3);
          await expect(page.locator("#mapa-lista")).toContainText("UFF");
          await expect(page.locator("#mapa-lista")).toContainText("IFRJ");
          await expect(page.locator("#mapa-lista")).toContainText("CRIAAD");
          await expect(page.locator("#mapa-lista")).toContainText("Consulta salva");
        }

        phase = `online recovery ${route.path}`;
        await context.setOffline(false);
        const recoveredResponse = await page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
        expect(recoveredResponse?.status(), `${route.path} online recovery status`).toBe(200);
        expect(titleFromHtml(await recoveredResponse!.text()), `${route.path} recovered document title`).toBe(route.title);
        await expect(page).toHaveTitle(route.title);
        await page.waitForFunction(() => document.getElementById("root")?.dataset.hydrated === "true");
      }

      phase = "uncached-route-offline-fallback";
      await context.setOffline(true);
      const fallbackResponse = await page.goto("/offline-route-not-in-precache", { waitUntil: "domcontentloaded", timeout: 15_000 });
      expect(fallbackResponse?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Você está sem conexão" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Páginas SEMEAR disponíveis offline" })).toContainText("Mapa e lista das estações");
      await context.setOffline(false);

      phase = "client-route-navigation";
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.getElementById("root")?.dataset.hydrated === "true");
      await page.getByRole("button", { name: "Abrir menu" }).click();
      const mobileNavigation = page.getByRole("navigation", { name: "Navegação móvel" });
      await mobileNavigation.getByRole("link", { name: "Dados" }).click();
      await expect(page).toHaveURL(/\/dados$/);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.getByRole("button", { name: "Abrir menu" }).click();
      await mobileNavigation.getByRole("link", { name: "Mapa" }).click();
      await expect(page).toHaveURL(/\/mapa$/);
      await expect(page.getByRole("heading", { name: "Mapa das três estações" })).toBeVisible();
      await page.getByRole("button", { name: "Abrir menu" }).click();
      await mobileNavigation.getByRole("link", { name: "Relatórios" }).click();
      await expect(page).toHaveURL(/\/relatorios$/);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();

      expect(pageErrors).toEqual([]);
      expect(unexpectedOrigins).toEqual([]);
    });
  }

  test("instala uma nova versão do Service Worker sem misturar o documento prerenderizado", async ({ page, context }) => {
    test.setTimeout(60_000);
    const distRoot = process.env.SEMEAR_PWA_TEST_DIST;
    expect(distRoot, "Set SEMEAR_PWA_TEST_DIST to the isolated Pages dist used by this test").toBeTruthy();
    const swPath = path.join(distRoot!, "sw.js");
    const originalWorker = await readFile(swPath);
    const originalSource = originalWorker.toString("utf8");
    let changedRouteRevisions = 0;
    const updatedSource = originalSource.replace(
      /"revision":"([^"]+)","url":"(\/(?:mapa|mapa\/|dados|dados\/|relatorios|relatorios\/))"/g,
      (_entry, revision: string, routePath: string) => {
        changedRouteRevisions += 1;
        return `"revision":"${revision}-playwright-update","url":"${routePath}"`;
      }
    );
    expect(changedRouteRevisions).toBeGreaterThanOrEqual(6);

    const pageErrors: string[] = [];
    const unexpectedOrigins: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && /Minified React error #(?:418|422|423|425)/.test(message.text())) pageErrors.push(message.text());
    });

    await context.route("**/*", (route) => installSyntheticNetworkGuard(route, unexpectedOrigins));

    try {
      await page.setViewportSize({ width: 390, height: 844 });
      const initialResponse = await page.goto("/mapa", { waitUntil: "domcontentloaded" });
      expect(initialResponse?.status()).toBe(200);
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 15_000 });
      await expect(page.locator("#mapa-lista li")).toHaveCount(3);

      await page.evaluate(() => {
        const win = window as Window & { __semearSwUpdates?: number };
        win.__semearSwUpdates = 0;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          win.__semearSwUpdates = (win.__semearSwUpdates ?? 0) + 1;
        });
      });

      // Wrangler Pages serves this exact directory, so update the served Worker
      // bytes rather than intercepting a browser request that SW updates bypass.
      await writeFile(swPath, `${updatedSource}\n/* playwright worker update fixture */\n`);
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) throw new Error("Service Worker registration not found");
        await registration.update();
      });
      await page.waitForFunction(() => (window as Window & { __semearSwUpdates?: number }).__semearSwUpdates === 1, { timeout: 20_000 });

      const revisionKeys = await page.evaluate(async () => {
        const cacheNames = await caches.keys();
        const precacheName = cacheNames.find((name) => name.startsWith("workbox-precache-v2"));
        if (!precacheName) return [];
        const cache = await caches.open(precacheName);
        return (await cache.keys())
          .filter((request) => /\/(?:mapa|dados|relatorios)\/?$/.test(new URL(request.url).pathname))
          .map((request) => request.url);
      });
      expect(revisionKeys.some((url) => url.includes("__WB_REVISION__") && url.includes("playwright-update"))).toBe(true);

      await context.setOffline(true);
      const offlineResponse = await page.reload({ waitUntil: "domcontentloaded", timeout: 20_000 });
      expect(offlineResponse?.status()).toBe(200);
      expect(titleFromHtml(await offlineResponse!.text())).toBe("Mapa de referências Aurassure | SEMEAR");
      await expect(page.locator("#mapa-lista li")).toHaveCount(3);
      await context.setOffline(false);

      expect(pageErrors).toEqual([]);
      expect(unexpectedOrigins).toEqual([]);
    } finally {
      await writeFile(swPath, originalWorker);
    }
  });
});
