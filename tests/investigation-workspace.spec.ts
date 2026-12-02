import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const sourceBytes = Buffer.from("synthetic source artifact for SEMEAR investigation tests", "utf8");
const sourceHash = createHash("sha256").update(sourceBytes).digest("hex");

test.describe("Scientific investigation workspace @smoke @a11y", () => {
  test("keeps a local-only draft, verifies source bytes, and distinguishes incompatible series", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const externalApiRequests: string[] = [];
    const consoleErrors: string[] = [];
    page.on("request", (request) => {
      if (/supabase\.co/i.test(request.url())) externalApiRequests.push(request.url());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    await page.goto("/investigacao");
    await expect(page).toHaveTitle(/Caderno de investigação científica/);
    await expect(page.getByText(/não há consulta de dados, escrita em API, Supabase ou publicação/i)).toBeVisible();
    await page.getByRole("button", { name: "Criar investigação" }).click();
    await page.getByLabel("Título").fill("Investigação de teste local");
    await page.getByLabel("Pergunta investigável").fill("Quais metadados podem ser comparados?");

    await fillEvidence(page, {
      statement: "Registro sintético favorável, sem observação ambiental real.",
      polarity: "Evidência favorável",
      variable: "temperature",
      unit: "°C",
      method: "synthetic-hourly-observation",
      interval: "60",
      start: "2026-01-01",
      end: "2026-01-31",
      observedCount: "0",
      denominator: "744",
      denominatorDefinition: "Expected hourly windows in the declared month",
      timestampBasis: "Intervalo UTC verificado",
    });
    const addButton = page.getByRole("button", { name: "Adicionar ficha" });
    await addButton.click();
    await page.getByLabel("Conferir hash com arquivo local").setInputFiles({
      name: "synthetic-source.txt",
      mimeType: "text/plain",
      buffer: sourceBytes,
    });
    await expect(page.getByRole("status").filter({ hasText: /SHA-256 declarado coincide/ })).toBeVisible();
    await expect(page.getByText(/0 observação\(ões\).*cobertura 0%/)).toBeVisible();

    await fillEvidence(page, {
      statement: "Registro sintético de contexto com incompatibilidade proposital.",
      polarity: "Contexto",
      variable: "temperature",
      unit: "K",
      method: "synthetic-model-output",
      interval: "60",
      start: "2026-01-01",
      end: "2026-01-31",
      observedCount: "24",
      denominator: "744",
      denominatorDefinition: "Expected hourly windows in the declared month",
      timestampBasis: "Rótulo temporal apenas",
    });
    await addButton.click();
    await page.getByLabel("Conferir hash com arquivo local").nth(1).setInputFiles({
      name: "synthetic-source.txt",
      mimeType: "text/plain",
      buffer: sourceBytes,
    });
    await expect(page.getByText("Não comparar estas séries como equivalentes.")).toBeVisible();
    await expect(page.getByText(/As unidades diferem; não há conversão automática/).first()).toBeVisible();
    await expect(page.getByText(/equivalência temporal em janelas UTC não foi comprovada/).first()).toBeVisible();
    const populatedHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(populatedHorizontalOverflow).toBe(false);
    const populatedAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(populatedAxe.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.length }))).toEqual([]);

    await page.getByRole("button", { name: "Exportar rascunho JSON" }).click();
    const exportField = page.getByLabel("JSON do rascunho");
    const exported = JSON.parse(await exportField.inputValue()) as { publicationAuthorized: boolean; reviewStatus: string; exportKind: string };
    expect(exported.exportKind).toBe("local-investigation-draft");
    expect(exported.publicationAuthorized).toBe(false);
    expect(exported.reviewStatus).toBe("pending-human-review");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
    await page.getByRole("button", { name: "Copiar JSON" }).click();
    await expect(page.getByRole("status").filter({ hasText: /JSON copiado/ })).toBeVisible();
    const copiedJson = await page.evaluate(() => navigator.clipboard.readText());
    expect(JSON.parse(copiedJson)).toMatchObject({ exportKind: "local-investigation-draft", publicationAuthorized: false });

    await page.getByRole("button", { name: "Exportar Markdown" }).click();
    const mdField = page.getByLabel("Markdown do rascunho");
    const mdValue = await mdField.inputValue();
    expect(mdValue).toContain("RASCUNHO LOCAL — publicação não autorizada");
    expect(mdValue).toContain("Investigação de teste local");
    await page.getByRole("button", { name: "Copiar Markdown" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Markdown copiado/ })).toBeVisible();

    await page.getByText("Importar rascunho JSON local").click();
    await page.getByLabel("Arquivo JSON de rascunho").setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from("{bad", "utf8"),
    });
    await expect(page.getByRole("status").filter({ hasText: /não é um JSON válido/ })).toBeVisible();
    await page.getByLabel("Arquivo JSON de rascunho").setInputFiles({
      name: "draft-roundtrip.json",
      mimeType: "application/json",
      buffer: Buffer.from(copiedJson, "utf8"),
    });
    await expect(page.getByRole("status").filter({ hasText: /importado com 2 ficha/ })).toBeVisible();

    await expect(page.getByRole("region", { name: "Referência de fontes públicas monitoradas" })).toBeVisible();
    await expect(page.getByText("ibge-municipio-3306305")).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    const desktopAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(desktopAxe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))).toEqual([]);

    const storedDrafts = await page.evaluate(() => localStorage.getItem("semear-investigation-drafts-v1"));
    expect(storedDrafts).toContain("Investigação de teste local");
    expect(storedDrafts).not.toContain("synthetic source artifact for SEMEAR investigation tests");
    expect(externalApiRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("offers an accessible empty state on a narrow viewport", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/investigacao");
    await expect(page.getByRole("heading", { name: "Caderno de investigação" })).toBeVisible();
    await expect(page.getByText("Ainda não há investigações locais.")).toBeVisible();
    const createButton = page.getByRole("button", { name: "Criar investigação" });
    await expect(createButton).toBeVisible();
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(horizontalOverflow).toBe(false);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(axe.violations.map((violation) => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.length }))).toEqual([]);
    await createButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Pergunta investigável")).toBeVisible();
  });
});

async function fillEvidence(page: import("@playwright/test").Page, values: {
  statement: string;
  polarity: string;
  variable: string;
  unit: string;
  method: string;
  interval: string;
  start: string;
  end: string;
  observedCount: string;
  denominator: string;
  denominatorDefinition: string;
  timestampBasis: string;
}) {
  await page.getByLabel("Observação documentada").fill(values.statement);
  await page.getByLabel("Relação com a hipótese").selectOption({ label: values.polarity });
  await page.getByLabel("Identificador da fonte").fill("synthetic-source");
  await page.getByLabel("URL pública da fonte").fill("https://example.org/synthetic-source");
  await page.getByLabel("SHA-256 dos bytes originais").fill(sourceHash);
  await page.getByLabel("Variável").fill(values.variable);
  await page.getByLabel("Unidade").fill(values.unit);
  await page.getByLabel("Método de aquisição/transformação").fill(values.method);
  await page.getByLabel("Base temporal").selectOption({ label: values.timestampBasis });
  await page.getByLabel("Intervalo (minutos)").fill(values.interval);
  await page.getByLabel("Início do período (UTC)").fill(values.start);
  await page.getByLabel("Fim do período (UTC)").fill(values.end);
  await page.getByLabel("Observações presentes").fill(values.observedCount);
  await page.getByLabel("Denominador (deixe vazio se desconhecido)").fill(values.denominator);
  await page.getByLabel("Definição do denominador ou motivo da ausência").fill(values.denominatorDefinition);
}
