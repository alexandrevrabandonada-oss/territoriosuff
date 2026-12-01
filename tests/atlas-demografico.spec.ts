import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { captureBlobDownloads, latestBlobDownload } from "./helpers/blob-download";

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin || !["GET", "HEAD"].includes(request.method())) {
      await route.abort();
      return;
    }
    await route.continue();
  });
});

test("atlas temático filtra bairros e mantém a tabela acessível", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mapa");
  await expect(page.getByRole("heading", { name: "Atlas socioambiental de Volta Redonda" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "58 de 58 bairros" })).toBeVisible();
  await page.getByLabel("Filtrar bairro").fill("acude");
  await expect(page.getByRole("status").filter({ hasText: "1 de 58 bairros" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Açude.*3306305002.*8\.346/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("atlas mantém os 31 setores sem bairro em tabela territorial separada", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/mapa");
  await page.getByLabel("Área do Atlas").selectOption("sector");
  await expect(page.getByRole("status").filter({ hasText: /739 setores exibidos; \d+ com valor disponível para este indicador; 31 setores sem código de bairro/ })).toBeVisible();
  const unassigned = page.getByRole("table", { name: "Agregados por setor sem código de bairro" });
  await expect(unassigned).toBeVisible();
  await expect(unassigned.getByRole("row")).toHaveCount(32);
  await expect(unassigned.getByRole("cell", { name: "Sem código de bairro" }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("atlas exporta somente as áreas filtradas com denominadores", async ({ page }) => {
  await captureBlobDownloads(page);
  await page.goto("/mapa");
  await page.getByLabel("Indicador", { exact: true }).selectOption("sewer-network");
  await page.getByLabel("Filtrar bairro").fill("acude");
  await page.getByRole("button", { name: "Exportar CSV filtrado" }).click();
  const download = await latestBlobDownload(page);
  expect(download.filename).toBe("volta-redonda-atlas-neighborhood-sewer-network.csv");
  expect(download.mimeType).toBe("text/csv;charset=utf-8");
  expect(download.href).toMatch(/^blob:/);
  const lines = download.text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const cells = (line: string) => Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), (match) => match[1].replace(/""/g, '"'));
  const headers = cells(lines[0]);
  expect(headers).toEqual(["area_tipo", "codigo", "nome", "codigo_bairro", "indicador", "valor", "numerador", "denominador", "unidade", "fonte"]);
  const rows = lines.slice(1).map((line) => Object.fromEntries(cells(line).map((value, index) => [headers[index], value])));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ codigo: "3306305002", nome: "Açude", numerador: "2812", denominador: "2988", unidade: "percent" });
  expect(Number(rows[0].valor)).toBeCloseTo(2812 / 2988 * 100, 8);
});

test("nomes oficiais, comparação e denominadores permanecem coerentes", async ({ page }) => {
  const atlas = JSON.parse(await readFile("src/data/volta-redonda-atlas-integrado-2022.json", "utf8")) as { neighborhoods: { code: string; name: string }[] };
  const geometry = JSON.parse(await readFile("src/data/volta-redonda-bairros-2022.json", "utf8")) as { features: { properties: { code: string; name: string } }[] };
  await page.goto("/mapa");
  const table = page.getByRole("table", { name: "Indicadores por bairro" });
  await expect(table.getByRole("row")).toHaveCount(59);
  const names = new Map(geometry.features.map((feature) => [feature.properties.code, feature.properties.name]));
  for (const row of atlas.neighborhoods) {
    expect(row.name).toBe(names.get(row.code));
    await expect(table.getByRole("row").filter({ hasText: row.code })).toContainText(row.name);
  }
  await page.getByLabel("Indicador", { exact: true }).selectOption("water-network");
  await page.getByRole("combobox", { name: "Área A", exact: true }).selectOption("3306305001");
  await page.getByRole("combobox", { name: "Área B", exact: true }).selectOption("3306305002");
  await expect(table.getByRole("row").filter({ hasText: "3306305001" })).toContainText("2.295 de 2.295");
  await expect(table.getByRole("row").filter({ hasText: "3306305002" })).toContainText("2.954 de 3.007");
  await expect(page.getByRole("region", { name: "Comparar duas áreas" })).toContainText("100%");
  await expect(page.getByRole("region", { name: "Comparar duas áreas" })).toContainText("98,2%");
  const compare = page.getByRole("region", { name: "Comparar duas áreas" });
  await expect(compare).toContainText("1,8 pontos percentuais");
  await expect(compare).toContainText("2.954 de 3.007");
  await page.getByRole("combobox", { name: "Área A", exact: true }).selectOption("3306305002");
  await page.getByRole("combobox", { name: "Área B", exact: true }).selectOption("3306305001");
  await expect(compare).toContainText("-1,8 pontos percentuais");
  await page.getByLabel("Outro indicador para as mesmas áreas").selectOption("population");
  const secondary = page.getByRole("region", { name: "Segundo indicador" });
  await expect(secondary).toContainText("População residente");
  await expect(secondary).toContainText("Área A · Açude");
  await expect(secondary).toContainText("8.346");
  await expect(secondary).toContainText("Agregados básicos do IBGE");
  await page.getByLabel("Outro indicador para as mesmas áreas").selectOption("");
  await expect(secondary).toHaveCount(0);
});

test("zero e valor indisponível não são confundidos", async ({ page }) => {
  await page.goto("/mapa");
  await page.getByLabel("Área do Atlas").selectOption("sector");
  await page.getByLabel("Indicador", { exact: true }).selectOption("sewer-connected");
  await page.getByLabel("Filtrar setor, código ou bairro").fill("330630505000003");
  await expect(page.getByRole("row").filter({ hasText: "330630505000003" })).toContainText("0%");
  await page.getByLabel("Indicador", { exact: true }).selectOption("water-network");
  await page.getByLabel("Filtrar setor, código ou bairro").fill("330630505000065");
  await expect(page.getByRole("row").filter({ hasText: "330630505000065" })).toContainText("Sem dado disponível no agregado");
  // The aggregate stores suppressed and absent source values as null; it does not preserve their individual reason.
});

test("controles do Atlas são operáveis por teclado em tela móvel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mapa");
  const filter = page.getByLabel("Filtrar bairro");
  await filter.focus();
  await expect(filter).toBeFocused();
  await page.keyboard.type("Açude");
  await expect(page.getByRole("status").filter({ hasText: "1 de 58 bairros" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Exportar CSV filtrado" })).toBeFocused();
  const results = await new AxeBuilder({ page }).include('[aria-labelledby="atlas-titulo"]').analyze();
  expect(results.violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
