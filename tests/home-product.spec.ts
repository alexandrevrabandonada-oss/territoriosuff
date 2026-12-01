import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

for (const width of [320, 360, 390, 430, 1440]) {
  test(`marca e indicadores na primeira visita a ${width}px`, async ({ page, baseURL }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const origin = new URL(baseURL!).origin;
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route("**/rest/v1/aurassure_public_station_status?*", (route) => {
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET, OPTIONS",
      };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      return route.fulfill({
        json: [
          { station_id: 46560, coverage_24h_percent: 0, collection_status: "receiving", last_measured_at: "2026-11-20T12:00:00Z" },
          { station_id: 46561, coverage_24h_percent: "101", collection_status: "receiving" },
        ],
        headers,
      });
    });
    await page.goto("/");
    const logo = page.locator("header .site-semear-logo");
    await expect(logo).toHaveAttribute("src", "/brand/semear-logo-oficial-256.png");
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const bytes = await (await page.request.get("/brand/semear-logo-oficial-256.png")).body();
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("2eb8aaae0d3d57057b7bff3dbdebb30f49faa1db326dd516284d60fa2529ed21");
    const stations = page.getByRole("list", { name: "Indicadores das três estações" });
    await expect(stations.getByRole("listitem")).toHaveCount(3);
    await expect(stations.getByText("Cobertura provisória: 0%", { exact: true })).toBeVisible();
    await expect(stations.getByText("Cobertura provisória: indisponível", { exact: true })).toHaveCount(2);
    await expect(stations.getByRole("link", { name: "Histórico e dados de IFRJ" })).toHaveAttribute("href", "/qualidade-ar/uff?station=46561#historico");
    await expect(page.getByRole("link", { name: "Atlas socioambiental" })).toHaveAttribute("href", "/mapa#atlas-titulo");
    await expect(page.getByText("Qualidade do ar atual indisponível.")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("semear-favorite-station-v1"))).toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const heading = await page.locator("#quick-air-title").boundingBox();
    const header = await page.locator("#site-navigation").boundingBox();
    expect(heading!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    await page.screenshot({ path: info.outputPath(`home-${width}.png`) });
    await page.evaluate(() => scrollTo(0, 500));
    await expect.poll(async () => Math.abs((await page.locator("#site-navigation").boundingBox())!.y)).toBeLessThan(2);
    await page.getByText("Personalizar estação favorita").click();
    await page.getByLabel("Sua estação favorita (opcional)").selectOption("46561");
    await expect(stations.getByText("Favorita", { exact: true })).toBeVisible();
    await expect(stations.getByRole("listitem")).toHaveCount(3);
  });
}
