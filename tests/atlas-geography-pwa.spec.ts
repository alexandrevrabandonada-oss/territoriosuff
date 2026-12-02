import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { captureBlobDownloads, latestBlobDownload } from "./helpers/blob-download";

test.use({ serviceWorkers: "allow", acceptDownloads: true });

test("exportação FCU gera CSV UTF-8 filtrado e conserva campos ausentes", async ({ page }) => {
  await captureBlobDownloads(page);
  await page.goto("/mapa");
  await page.getByRole("button", { name: "Explorar Favelas e Comunidades Urbanas" }).click();
  await expect(page.getByRole("table", { name: "Tabela de população por FCU" }).getByRole("row")).toHaveCount(148);
  await page.getByLabel("Filtrar comunidade ou código IBGE").fill("33063050020");
  await expect(page.getByRole("table", { name: "Tabela de população por FCU" }).getByRole("row")).toHaveCount(2);
  await page.getByRole("button", { name: "Exportar FCU filtradas (CSV)" }).click();
  const captured = await latestBlobDownload(page);
  expect(captured.filename).toBe("volta-redonda-fcu-ibge-2022.csv");
  expect(captured.href).toMatch(/^blob:/);
  expect(captured.mimeType).toBe("text/csv;charset=utf-8");
  const content = captured.text.replace(/^\uFEFF/, "");
  const lines = content.trim().split(/\r?\n/);
  expect(lines).toHaveLength(2);
  expect(lines[0]).toContain("codigo_fcu");
  expect(lines[1]).toContain("33063050020");
  expect(lines[1]).toContain("IBGE Censo 2022");
  await page.getByLabel("Vínculo com setores censitários").selectOption("nao_setorizada");
  await page.getByLabel("Filtrar comunidade ou código IBGE").fill("33063050102");
  await expect(page.getByRole("row", { name: /Avenida Beira Rio IV.*Não setorizada.*Sem vínculo divulgado.*Não divulgado/ })).toBeVisible();
  await page.getByRole("button", { name: "Exportar FCU filtradas (CSV)" }).click();
  const missingCsv = (await latestBlobDownload(page)).text.replace(/^\uFEFF/, "");
  const missingCells = Array.from(missingCsv.trim().split(/\r?\n/)[1].matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), (match) => match[1].replace(/""/g, '"'));
  expect(missingCells).toHaveLength(7);
  expect(missingCells[3]).toBe("nao_setorizada");
  expect(missingCells[4]).toBe("");
  expect(missingCells[5]).toBe("");
});

test("FCU e SGB só transferem dados sob demanda e mantêm tabelas disponíveis offline", async ({ page, context }) => {
  // External egress is blocked by the isolated browser runner. Avoid routing
  // requests here: page.route disables the browser cache and can interfere
  // with Service Worker responses from Cache Storage.
  const geoRequests: string[] = [];
  const geoResponses: Array<{ url: string; status: number; fromWorker: boolean }> = [];
  page.on("request", (request) => {
    if (request.url().includes("/data/geografia/")) geoRequests.push(request.url());
  });
  page.on("response", (response) => {
    if (response.url().includes("/data/geografia/")) geoResponses.push({ url: response.url(), status: response.status(), fromWorker: response.fromServiceWorker() });
  });

  await page.goto("/mapa");
  await expect(page.getByRole("heading", { name: "Atlas socioambiental de Volta Redonda" })).toBeVisible();
  expect(geoRequests).toHaveLength(0);

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error("Service Worker did not take control")), 10000);
        navigator.serviceWorker.addEventListener("controllerchange", () => { window.clearTimeout(timer); resolve(); }, { once: true });
      });
    }
  });
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await page.getByRole("button", { name: "Explorar Favelas e Comunidades Urbanas" }).click();
  await expect(page.getByRole("heading", { name: "Favelas e Comunidades Urbanas · IBGE" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: /147 polígonos: 59 setorizados e 88 não setorizados.*101 setores e 34\.617 residentes/ })).toBeVisible();
  await expect(page.getByRole("table", { name: "Tabela de população por FCU" }).getByRole("row")).toHaveCount(148);
  expect(geoRequests.some((url) => url.includes("volta-redonda-fcu-2022-20260410.geojson?rev=cf19320108f7"))).toBe(true);
  expect(geoRequests.some((url) => url.includes("volta-redonda-sgb-suscetibilidade-2017.json"))).toBe(false);

  await page.getByText("Suscetibilidade do terreno · SGB 2017", { exact: true }).click();
  await expect(page.getByText("Área do recorte:", { exact: false }).first()).toBeVisible();
  await expect.poll(() => geoRequests.some((url) => url.includes("volta-redonda-sgb-suscetibilidade-2017.json?rev=faa9813b0d1e"))).toBe(true);
  expect(geoResponses.filter((response) => response.status !== 200)).toEqual([]);
  expect(geoResponses.filter((response) => response.url.includes("/data/geografia/")).every((response) => response.fromWorker)).toBe(true);

  const layersAreCached = await page.evaluate(async () => {
    if (!(await caches.keys()).includes("atlas-geography-v1")) return false;
    const cache = await caches.open("atlas-geography-v1");
    const paths = (await cache.keys()).map((request) => new URL(request.url).pathname);
    return paths.some((path) => path.endsWith("volta-redonda-fcu-2022-20260410.geojson")) &&
      paths.some((path) => path.endsWith("volta-redonda-sgb-suscetibilidade-2017.json"));
  });
  expect(layersAreCached).toBe(true);

  const mapBundleIsPrecaching = await page.evaluate(async () => {
    for (const cacheName of await caches.keys()) {
      if (!cacheName.startsWith("workbox-precache-")) continue;
      const cache = await caches.open(cacheName);
      const urls = (await cache.keys()).map((request) => new URL(request.url).pathname);
      if (urls.some((url) => /\/assets\/vendor-maps-[^/]+\.js$/.test(url))) return true;
    }
    return false;
  });
  expect(mapBundleIsPrecaching).toBe(true);

  // Remove the browser's HTTP cache so the offline reload proves that Workbox
  // retained the Atlas module and the lazy layer data, rather than relying on
  // an incidental disk-cache response from the online session.
  const cdpSession = await context.newCDPSession(page);
  await cdpSession.send("Network.enable");
  await cdpSession.send("Network.clearBrowserCache");
  await cdpSession.detach();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Atlas socioambiental de Volta Redonda" })).toBeVisible();
  await page.getByRole("button", { name: "Explorar Favelas e Comunidades Urbanas" }).click();
  await expect(page.getByRole("table", { name: "Tabela de população por FCU" }).getByRole("row")).toHaveCount(148);
  await page.getByText("Suscetibilidade do terreno · SGB 2017", { exact: true }).click();
  await expect(page.getByText("Área do recorte:", { exact: false }).first()).toBeVisible();
  await expect(page.locator("#atlas-fcu-panel").getByRole("alert")).toHaveCount(0);
  await expect(page.locator("details").filter({ hasText: "Suscetibilidade do terreno · SGB 2017" }).getByRole("alert")).toHaveCount(0);

  const secondPage = await context.newPage();
  await secondPage.goto("/mapa");
  await expect(secondPage.getByRole("heading", { name: "Atlas socioambiental de Volta Redonda" })).toBeVisible();
  await secondPage.getByRole("button", { name: "Explorar Favelas e Comunidades Urbanas" }).click();
  await expect(secondPage.getByRole("table", { name: "Tabela de população por FCU" }).getByRole("row")).toHaveCount(148);
  await context.setOffline(false);
  await secondPage.reload();
  await expect(secondPage.getByRole("heading", { name: "Atlas socioambiental de Volta Redonda" })).toBeVisible();
});

test("camada FCU é operável por teclado, responsiva e acessível", async ({ page, baseURL }, testInfo) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin !== origin) return route.abort();
    return route.continue();
  });
  await page.goto("/mapa");
  const toggle = page.getByRole("button", { name: "Explorar Favelas e Comunidades Urbanas" });
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  const panel = page.locator("#atlas-fcu-panel");
  await expect(panel.getByRole("table", { name: "Tabela de população por FCU" })).toBeVisible();

  for (const width of [320, 360, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: testInfo.outputPath(`atlas-fcu-${width}.png`), fullPage: true });
    }
  }
  const { violations } = await new AxeBuilder({ page }).include("#atlas-fcu-panel").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations).toEqual([]);
});
