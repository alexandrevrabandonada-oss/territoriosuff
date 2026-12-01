import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1440]) {
  for (const size of [100, 200]) {
    test(`Radar at ${width}px and ${size}% distinguishes unavailable data from zero`, async ({ page, context, baseURL }) => {
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL!).origin) return route.abort();
        if (url.pathname === "/api/air/inea/summary") {
          return route.fulfill({ json: { totalStations: 0, totalMeasurements: 0, timeRange: {} } });
        }
        if (url.pathname.startsWith("/api/air/inea/")) return route.fulfill({ status: 503, json: {} });
        return route.continue();
      });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/qualidade-ar/inea", { waitUntil: "domcontentloaded" });
      await page.keyboard.press("Tab");
      await expect(page.locator("#root")).toHaveAttribute("data-hydrated", "true");
      const preferences = page.locator(".accessibility-preferences");
      await preferences.locator("summary").focus();
      await page.keyboard.press("Enter");
      await preferences.getByRole("combobox").selectOption(String(size));
      await preferences.locator("summary").focus();
      await page.keyboard.press("Enter");
      const tabs = page.getByRole("tablist", { name: "Modos de análise" });
      const overview = tabs.getByRole("tab").first();
      await expect(page.getByText(/0 estações e 0 medições/)).toBeVisible();
      await expect(page.getByText("Últimas leituras indisponíveis.")).toBeVisible();
      await expect(page.getByText(/Blocos indisponíveis nesta consulta/)).toBeVisible();
      expect(await tabs.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      const axe = await new AxeBuilder({ page }).include(".inea-radar-page")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(axe.violations.map(violation => violation.id)).toEqual([]);
      await overview.focus();
      await page.keyboard.press("ArrowRight");
      const map = tabs.getByRole("tab", { name: /Mapa/ });
      await expect(map).toBeFocused();
      await expect(map).toHaveAttribute("aria-selected", "true");
      await expect.poll(() => map.evaluate(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return element.contains(hit) ? "visível" : `(${left}, ${top}) ${hit?.tagName ?? "fora da janela"} ${hit?.className ?? ""}`;
      })).toBe("visível");
      await expect(page.getByRole("tabpanel", { name: /Mapa/ })).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Compartilhar visão" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("tabpanel", { name: /Mapa/ })).toBeFocused();
    });
  }
}

test("Radar synchronizes maps and text controls and paginates IQAr including gaps", async ({ page, context, baseURL }) => {
  const items = Array.from({ length: 26 }, (_, index) => ({
    measured_at: new Date(Date.UTC(2024, 0, index + 1)).toISOString(),
    air_quality_index: index === 1 ? null : index
  }));
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname.endsWith("/inea/latest")) {
      return route.fulfill({ json: { stations: [{
        station: { id: "72", name: "Estação de controle" }, measured_at: items[0].measured_at, measurements: []
      }] } });
    }
    if (url.pathname.endsWith("/inea/timeseries")) {
      return route.fulfill({ json: { items, total: 26, limit: 26, truncated: false } });
    }
    if (url.pathname.startsWith("/api/air/inea/")) return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/qualidade-ar/inea?modo=mapa", { waitUntil: "domcontentloaded" });
  await page.keyboard.press("Tab");
  const station = page.getByLabel("Selecionar estação do INEA");
  await expect(station).toBeVisible();
  const names = await station.locator("option").allTextContents();
  await station.selectOption({ label: names[1] });
  const selectedMarker = page.locator(".custom-map-marker [title]").filter({ visible: true }).and(page.locator('[style*="width: 32px"]'));
  await expect(selectedMarker).toHaveAttribute("title", new RegExp(names[1]));
  await page.locator(".custom-map-marker [title]").and(page.locator('[style*="width: 24px"]')).first().click();
  await expect(station.locator("option:checked")).not.toHaveText(names[1]);

  await page.getByRole("tab", { name: /Território/ }).click();
  await page.getByLabel("Recorte territorial").selectOption("setores");
  const sector = page.getByLabel("Selecionar território na lista");
  await sector.selectOption("330630505000001");
  await expect(page.getByText("330630505000001 · Aterrado", { exact: true }).locator("xpath=self::dd")).toBeVisible();
  await expect(page.locator(".ibge-territory-330630505000001")).toHaveAttribute("stroke-width", "4");
  await page.locator(".ibge-territory-330630505000002").dispatchEvent("click");
  await expect(sector).toHaveValue("330630505000002");
  await expect(page.locator(".ibge-territory-330630505000002")).toHaveAttribute("stroke-width", "4");


  await page.getByRole("tab", { name: /Tempo/ }).click();
  const summary = page.getByText("Ler resumo do gráfico de IQA", { exact: true });
  await summary.click();
  const chartSummary = page.locator("details").filter({ has: summary });
  await expect(chartSummary.locator("dl > div")).toHaveText([
    "Intervalos exibidos26", "Valores indisponíveis1", "Mínimo do recorte0", "Máximo do recorte25"
  ]);
  const tableControl = page.getByText("Consultar valores do gráfico em tabela", { exact: true });
  await tableControl.click();
  const table = page.getByRole("table", { name: "Valores do recorte selecionado" });
  await expect(table.getByRole("cell", { name: "0", exact: true })).toBeVisible();
  await expect(table.getByRole("cell", { name: "—", exact: true })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(26);
  await page.getByRole("button", { name: "Próxima", exact: true }).click();
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("cell", { name: "25", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Anterior", exact: true }).click();
  await expect(table.getByRole("row")).toHaveCount(26);
});

test("Atlas opens the official profiles and exports the filtered neighborhood at 320px", async ({ page, context, baseURL }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname.startsWith("/api/air/inea/")) return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/qualidade-ar/inea?modo=territorio");
  await page.keyboard.press("Tab");
  const atlas = page.getByRole("region", { name: "Atlas territorial de Volta Redonda" });
  const preferences = page.locator(".accessibility-preferences");
  await preferences.locator("summary").click();
  await preferences.getByRole("combobox").selectOption("200");
  await preferences.locator("summary").click();
  await atlas.getByLabel("Buscar por nome de bairro ou código").fill("santa cecilia");
  const selector = atlas.getByLabel("Selecionar território na lista");
  await expect(selector.locator("option")).toHaveCount(2);
  await selector.selectOption({ label: "Vila Santa Cecília" });
  await expect(atlas.getByText("Crianças de 0 a 4 anos")).toBeVisible();
  await expect(atlas.locator("dt", { hasText: "Pessoas de 60 anos ou mais" }).locator("xpath=following-sibling::dd[1]")).toHaveText(/^\d/);
  expect(await atlas.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  const arrival = page.waitForEvent("download");
  await atlas.getByRole("button", { name: "Exportar recorte CSV" }).click();
  const download = await arrival;
  expect(download.suggestedFilename()).toBe("volta-redonda-bairros-censo-2022.csv");
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv.trim().split(/\r?\n/)).toHaveLength(2);
  expect(csv).toMatch(/Vila Santa Cecília;\d+;\d+;\d+;\d+;\d+;\d+/);
});

test("Atlas compares structural indicators and exports both territories", async ({ page, context, baseURL }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname.startsWith("/api/air/inea/")) return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/qualidade-ar/inea?modo=territorio");
  await page.keyboard.press("Tab");
  const atlas = page.getByRole("region", { name: "Atlas territorial de Volta Redonda" });
  const preferences = page.locator(".accessibility-preferences");
  await preferences.locator("summary").click();
  await preferences.getByRole("combobox").selectOption("200");
  await preferences.locator("summary").click();
  const selection = atlas.getByLabel("Selecionar território na lista");
  await selection.selectOption("3306305001");
  const conditions = atlas.getByRole("region", { name: "Condições de vida e serviços" });
  await conditions.getByLabel("Comparar com outro território").selectOption("3306305003");
  const literacy = conditions.getByRole("heading", { name: "Alfabetização aos 15 anos ou mais" }).locator("..");
  await expect(literacy.locator("dt")).toHaveText(["Aterrado", "Aero Clube"]);
  await expect(literacy.locator("dd").first()).toContainText("%");
  await conditions.locator("summary").click();
  await expect(conditions.getByText(/cadastros municipais ativos e públicos/)).toBeVisible();
  expect(await atlas.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  const result = await new AxeBuilder({ page }).include("[aria-labelledby='territorial-atlas-title']")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(result.violations.map(violation => violation.id)).toEqual([]);
  const pending = page.waitForEvent("download");
  await atlas.getByRole("button", { name: "Exportar comparação CSV" }).click();
  const download = await pending;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv.trim().split(/\r?\n/)).toHaveLength(3);
  expect(csv).toContain("literacy_universo");
  expect(csv).toContain("3306305001;Aterrado;");
  expect(csv).toContain("3306305003;Aero Clube;");
});

test("Atlas filters municipal directories and orders individual indicators", async ({ page, context, baseURL }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseURL!).origin) return route.abort();
    if (url.pathname.startsWith("/api/air/inea/")) return route.fulfill({ status: 503, json: {} });
    return route.continue();
  });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/qualidade-ar/inea?modo=territorio");
  await page.keyboard.press("Tab");
  const atlas = page.getByRole("region", { name: "Atlas territorial de Volta Redonda" });
  const directory = atlas.getByRole("region", { name: "Diretórios de equipamentos" });
  const category = directory.getByLabel("Categoria de equipamento");
  await category.selectOption("assistance");
  await expect(directory.getByText(/37 registros no recorte/)).toBeVisible();
  await expect(directory.getByText(/CRAS Açude/).first()).toBeVisible();
  await category.selectOption("education");
  await expect(directory.getByText(/105 registros no recorte/)).toBeVisible();
  const event = page.waitForEvent("download");
  await directory.getByRole("button", { name: "Exportar diretório CSV" }).click();
  const stream = await (await event).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv.trim().split(/\r?\n/)).toHaveLength(106);
  expect(csv).toContain("Vila Santa Cecília");
  await atlas.getByLabel("Ordenar territórios por indicador").selectOption("sewer");
  await atlas.getByLabel("Sentido da ordem").selectOption("asc");
  const first = atlas.getByLabel("Selecionar território na lista").locator("option").nth(1);
  await expect(first).toContainText(/%$/);
  const smallest = await first.textContent();
  await atlas.getByLabel("Sentido da ordem").selectOption("desc");
  await expect(first).not.toHaveText(smallest ?? "");
  const results = await new AxeBuilder({ page }).include("#territorial-services-title, section[aria-labelledby='territorial-services-title']")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.map(v => v.id)).toEqual([]);
});
