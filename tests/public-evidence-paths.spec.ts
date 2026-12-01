import { expect, test } from "@playwright/test";

test("financiamento e documentação podem ser localizados sem consultar fontes privadas", async ({ page, baseURL }, info) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/transparencia");
    const evidence = page.getByRole("region", { name: "Do financiamento às entregas" });
    await expect(evidence).toContainText("emenda parlamentar");
    await expect(evidence.getByRole("link", { name: /Consultar a FEC/ })).toHaveAttribute("href", /^https:\/\/conveniar\.somosfec\.org\.br\//);
    const reports = evidence.getByRole("link", { name: "Relatórios e boletins" });
    await reports.focus();
    await expect(reports).toBeFocused();
    await expect(reports).toHaveAttribute("href", "/relatorios");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await evidence.screenshot({ path: info.outputPath(`financiamento-${width}.png`) });
  }
  await page.goto("/qualidade-ar/inea/analises");
  await expect(page.getByRole("link", { name: "Metodologia e arquivos históricos" })).toHaveAttribute("href", "/qualidade-ar/inea/metodologia#baixar-dados");
  await expect(page.getByRole("navigation", { name: "Fontes para conferir as análises" }).getByRole("link", { name: "Acervo científico" })).toHaveAttribute("href", "/acervo");
});
