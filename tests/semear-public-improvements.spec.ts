import { expect, test, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const mockOrigin = "https://sprintmacro-supabase.invalid";
const report = {
  id: "report-1", slug: "monitoramento", title: "Síntese de poluição", kind: "relatorio", type: "relatorio",
  status: "published", featured: true, year: 2025, tags: ["território"], published_at: "2025-12-01",
  pdf_asset_id: "report-pdf", pdf_url: null, cover_url: null,
};
const readingTime = new Date(Date.now() - 3600_000).toISOString();
const approved = (station: string, pm: number | null) => ({
  station_id: Number(station), measured_at: readingTime, published_at: readingTime, averaging_period_seconds: 900,
  pm25_ug_m3: pm, pm10_ug_m3: null, source_response_sha256: "a".repeat(64),
});

async function installFixtures(context: BrowserContext, baseURL: string, many = false) {
  const reportRequests: string[] = [];
  const seriesQueries: URL[] = [];
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.origin !== mockOrigin) return route.abort();
    const params = url.searchParams;
    if (url.pathname === "/public.pdf") return route.fulfill({ status: 200, body: "preview fixture", contentType: "text/plain" });
    if (url.pathname.endsWith("/acervo_items") && params.has("slug")) {
      return route.fulfill({ json: {
        id: "acervo-1", slug: "artigo", title: "Artigo público", type: "artigo_cientifico", status: "published", publish_at: null,
        media: [{ type: "image/png", title: "Mapa do estudo", url: mockOrigin + "/public.svg" }],
      } });
    }
    if (url.pathname === "/public.svg") {
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40"/></svg>' });
    }
    if (url.pathname.endsWith("/reports")) {
      reportRequests.push("reports");
      if (params.has("slug")) return route.fulfill({ json: params.get("slug") === "eq.indisponivel"
        ? { ...report, slug: "indisponivel", pdf_asset_id: null, pdf_url: "https://user:pass@private.invalid/" } : report });
      const select = params.get("select");
      expect(select?.split(",")).not.toContain("*");
      expect(select?.split(",")).not.toContain("pdf_asset_id");
      return route.fulfill({ json: many ? Array.from({ length: 120 }, (_, i) => ({ ...report, id: "r" + i, slug: "r" + i, featured: false, title: "Documento " + i })) : [report] });
    }
    if (url.pathname.endsWith("/media_assets")) {
      reportRequests.push("asset");
      return route.fulfill({ json: [{ id: "report-pdf", public_url: mockOrigin + "/public.pdf" }] });
    }
    if (url.pathname.endsWith("/aurassure_public_measurements")) {
      seriesQueries.push(url);
      const station = params.get("station_id")?.replace("eq.", "") ?? "";
      expect(params.get("averaging_period_seconds")).toBe("eq.900");
      expect(params.get("published_at")).toBe("not.is.null");
      return route.fulfill({ json: [approved(station, station === "46560" ? 0 : 20)] });
    }
    return route.fulfill({ json: [] });
  });
  return { reportRequests, seriesQueries };
}

for (const width of [320, 390, 1440]) {
  test("catálogo e navegação por teclado em " + width + " px", async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const data = await installFixtures(context, baseURL!);
    await page.goto("/relatorios");
    const reportLink = page.getByRole("link", { name: report.title });
    await expect(reportLink).toBeVisible();
    expect(data.reportRequests).toEqual(["reports"]);
    await expect(page.locator("a button")).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Ir para o conteúdo principal" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    await page.getByRole("searchbox", { name: "Busca" }).fill("poluicao");
    await expect(reportLink).toBeVisible();
    await expect(page.getByRole("link", { name: "Histórico oficial do INEA" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(v => v.id)).toEqual([]);
  });
}

test("visualizador mantém foco, volta ao disparador e oferece alternativa externa", async ({ page, context, baseURL }) => {
  await installFixtures(context, baseURL!);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/relatorios/monitoramento");
  await expect(page.getByText("Período e cobertura das observações")).toBeVisible();
  await expect(page.getByText("01/12/2025")).toBeVisible();
  const open = page.getByRole("button", { name: "Abrir PDF", exact: true });
  await open.focus();
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Visualizador de PDF do relatório" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Fechar visualizador/ })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("link", { name: "Abrir em nova aba" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.goto("/relatorios/indisponivel");
  await expect(page.getByText("Arquivo PDF indisponível", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Abrir PDF", exact: true })).toBeDisabled();
  await expect(page.locator('a[href*="private.invalid"]')).toHaveCount(0);
});

test("séries complementares comparáveis, zeros reais, lacunas e exportação", async ({ page, context, baseURL }) => {
  const data = await installFixtures(context, baseURL!);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/dados");
  const summary = page.getByText(/Tabela de medições/);
  await expect(summary).toBeVisible();
  await summary.click();
  const table = page.getByRole("table");
  await expect(table.getByRole("cell", { name: "0", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: /Comparar com outra estação/ }).selectOption("46561");
  await expect(page.getByText("IFRJ: 20 · 1 valores disponíveis.")).toBeVisible();
  expect(data.seriesQueries.length).toBe(2);
  expect(data.seriesQueries[0].searchParams.getAll("measured_at")).toEqual(data.seriesQueries[1].searchParams.getAll("measured_at"));
  await page.getByRole("button", { name: "PM10", exact: true }).click();
  await expect(table.getByRole("cell", { name: "—", exact: true })).toBeVisible();
  await expect(page.getByText("IFRJ: — · 0 valores disponíveis.")).toBeVisible();
  expect(data.seriesQueries.length).toBe(2);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV aprovado" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toContain("46560");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString("utf8")).toContain('"900","0",""');
});

test("catálogo limita o DOM inicial e libera mais resultados sem refazer consulta", async ({ page, context, baseURL }) => {
  const data = await installFixtures(context, baseURL!, true);
  await page.goto("/relatorios");
  await expect(page.getByText("24 de 120 documentos no recorte")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Documento \d+$/ })).toHaveCount(24);
  await page.getByRole("button", { name: "Mostrar mais 24 documentos" }).click();
  await expect(page.getByText("48 de 120 documentos no recorte")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Documento \d+$/ })).toHaveCount(48);
  expect(data.reportRequests).toEqual(["reports"]);
});

test("mídia do Acervo isola o foco e restaura o botão ao fechar", async ({ page, context, baseURL }) => {
  await installFixtures(context, baseURL!);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/acervo/item/artigo");
  const open = page.getByRole("button", { name: /Mapa do estudo/ });
  await open.focus();
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Visualizador de Mídia do Acervo" });
  await expect(dialog.getByRole("button", { name: /Fechar visualizador/ })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("link", { name: "Abrir em nova aba" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("cabeçalho fixo não encobre o filtro focado com texto ampliado", async ({ page, context, baseURL }) => {
  await installFixtures(context, baseURL!);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/relatorios");
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  const field = page.getByRole("searchbox", { name: "Busca" });
  await field.evaluate(element => element.scrollIntoView({ block: "start", behavior: "instant" }));
  await field.focus();
  await expect(field).toBeFocused();
  expect(await field.evaluate(element => {
    const r = element.getBoundingClientRect();
    const target = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    return element === target;
  })).toBeTruthy();
});
