import { expect, test, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

type PublicStatus = {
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

const syntheticHost = process.env.SPRINT03_SYNTHETIC_SUPABASE_HOST ?? "sprint03-supabase.invalid";

function makeStatus(stationId: number, overrides: Partial<PublicStatus> = {}): PublicStatus {
  const measured = new Date(Date.now() - 20 * 60_000).toISOString();
  return {
    station_id: stationId,
    station_name: stationId === 46560 ? "UFF" : stationId === 46561 ? "IFRJ" : "CRIAAD",
    neighborhood: stationId === 46560 ? "Vila Santa Cecília" : stationId === 46561 ? "Nossa Senhora das Graças" : "Vila Mury",
    source_label: "Aurassure (fixture sintética)",
    last_measured_at: measured,
    last_capture_at: measured,
    last_checked_at: new Date(Date.now() - 60_000).toISOString(),
    readings_last_24h: 90,
    coverage_24h_percent: 93.75,
    collection_status: "receiving",
    release_status: "measurements_pending_technical_review",
    ...overrides
  };
}

async function installSyntheticReadOnlyApi(page: Page, statuses: PublicStatus[], options: { failStatusRequest?: boolean } = {}) {
  const apiCalls: string[] = [];
  const forbiddenHosts: string[] = [];
  const tileFailures: string[] = [];

  await page.route("**/*", async (route: Route) => {
    const url = new URL(route.request().url());
    if (["127.0.0.1", "localhost"].includes(url.hostname)) {
      await route.continue();
      return;
    }

    if (url.hostname === syntheticHost && url.pathname.startsWith("/rest/v1/")) {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-allow-headers": "*" } });
        return;
      }
      if (url.pathname.endsWith("/aurassure_public_station_status")) {
        apiCalls.push(url.pathname);
        if (options.failStatusRequest) {
          await route.abort("failed");
          return;
        }
        await route.fulfill({ status: 200, json: statuses });
        return;
      }
      if (url.pathname.endsWith("/aurassure_public_measurements")) {
        apiCalls.push(url.pathname);
        await route.fulfill({ status: 200, json: [] });
        return;
      }
    }

    if (url.hostname.endsWith("tile.openstreetmap.org")) {
      tileFailures.push(url.hostname);
      await route.fulfill({ status: 503, contentType: "image/png", body: "" });
      return;
    }

    forbiddenHosts.push(url.origin);
    await route.abort();
  });

  return { apiCalls, forbiddenHosts, tileFailures };
}

test.describe("Mapa de referências UFF/Aurassure @smoke", () => {
  for (const width of [360, 390]) {
    test(`três estações, seleção, horários e fallback de tiles em ${width}px`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      const statuses = [
        makeStatus(46560),
        makeStatus(46561, { collection_status: "stale", last_measured_at: new Date(Date.now() - 2 * 60 * 60_000).toISOString() }),
        makeStatus(46562, { collection_status: "no_measurements", last_measured_at: null, last_capture_at: null, readings_last_24h: null, coverage_24h_percent: null })
      ];
      const backend = await installSyntheticReadOnlyApi(page, statuses);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/mapa", { waitUntil: "domcontentloaded" });

      const stationGroup = page.getByRole("group", { name: "Selecionar estação do mapa Aurassure" });
      await expect(stationGroup.getByRole("button")).toHaveCount(3);
      const uffButton = stationGroup.getByRole("button", { name: /UFF · Vila Santa Cecília/i });
      const ifrjButton = stationGroup.getByRole("button", { name: /IFRJ · Nossa Senhora das Graças/i });
      const criaadButton = stationGroup.getByRole("button", { name: /CRIAAD · Vila Mury/i });
      await expect(uffButton).toContainText("Recebendo medições");
      await expect(uffButton).toContainText("há 20 min");
      await expect(ifrjButton).toContainText("Medições atrasadas");
      await expect(criaadButton).toContainText("Sem medições");
      await expect(page.getByText(/Dados operacionais são preliminares/i)).toBeVisible();

      await ifrjButton.click();
      await expect(ifrjButton).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText("Rua Antônio Barreiros, 212, Nossa Senhora das Graças, Volta Redonda — RJ").first()).toBeVisible();
      await expect(page.getByRole("link", { name: "Abrir histórico da estação" })).toHaveAttribute("href", "/qualidade-ar/uff?station=46561#historico");

      await criaadButton.click();
      await expect(criaadButton).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByText(/Ainda não há uma coordenada pública verificável/i)).toBeVisible();
      await expect(page.getByText("Av. Pará, 282, Vila Mury, Volta Redonda — RJ").first()).toBeVisible();

      await page.getByRole("button", { name: "Carregar mapa interativo" }).click();
      await expect(page.getByRole("region", { name: "Mapa interativo das referências institucionais UFF e IFRJ" })).toBeVisible();
      await expect(page.getByText(/serviço cartográfico externo não carregou/i)).toBeVisible();
      await expect(page.locator("#mapa-lista")).toContainText("CRIAAD · Vila Mury");
      await expect(page.locator("#mapa-lista")).toContainText("Rua Antônio Barreiros");

      const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
      expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
      expect(backend.apiCalls.some((path) => path.endsWith("aurassure_public_station_status"))).toBe(true);
      expect(backend.forbiddenHosts).toEqual([]);
      expect(backend.tileFailures.length).toBeGreaterThan(0);
      expect(pageErrors).toEqual([]);

      const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(accessibility.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(", ")).join(" | ")}`)).toEqual([]);
    });
  }

  test("sem dados mantém endereços, estados indisponíveis e lista sem depender do mapa", async ({ page }) => {
    const backend = await installSyntheticReadOnlyApi(page, []);
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/mapa", { waitUntil: "domcontentloaded" });

    const stationGroup = page.getByRole("group", { name: "Selecionar estação do mapa Aurassure" });
    await expect(stationGroup.getByRole("button")).toHaveCount(3);
    await expect(stationGroup).toContainText("Aguardando confirmação");
    await expect(stationGroup).toContainText("Sem medição disponível");
    await expect(page.locator("#mapa-lista li")).toHaveCount(3);
    await expect(page.locator("#mapa-lista")).toContainText("Av. dos Trabalhadores, 420");
    await expect(page.locator("#mapa-lista")).toContainText("Rua Antônio Barreiros, 212");
    await expect(page.locator("#mapa-lista")).toContainText("Av. Pará, 282");
    expect(backend.forbiddenHosts).toEqual([]);
  });

  test("timestamp futuro é sinalizado como inconsistente", async ({ page }) => {
    const future = new Date(Date.now() + 10 * 60_000).toISOString();
    const backend = await installSyntheticReadOnlyApi(page, [
      makeStatus(46560, { last_measured_at: future, last_capture_at: future })
    ]);
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/mapa", { waitUntil: "domcontentloaded" });

    const uff = page.getByRole("group", { name: "Selecionar estação do mapa Aurassure" })
      .getByRole("button", { name: /UFF · Vila Santa Cecília/i });
    await expect(uff).toContainText("Horário inconsistente");
    await expect(uff).toContainText("Horário futuro/inconsistente");
    await expect(uff).not.toContainText(/há -/);
    expect(backend.forbiddenHosts).toEqual([]);
  });

  test("falha de rede da API preserva a lista e explica a indisponibilidade", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const backend = await installSyntheticReadOnlyApi(page, [], { failStatusRequest: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/mapa", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("alert")).toContainText("Não foi possível consultar a disponibilidade das estações.");
    await expect(page.locator("#mapa-lista li")).toHaveCount(3);
    await expect(page.locator("#mapa-lista")).toContainText("Av. dos Trabalhadores, 420");
    await expect(page.locator("#mapa-lista")).toContainText("Rua Antônio Barreiros, 212");
    await expect(page.locator("#mapa-lista")).toContainText("Av. Pará, 282");
    expect(backend.apiCalls.some((path) => path.endsWith("aurassure_public_station_status"))).toBe(true);
    expect(backend.forbiddenHosts).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("atalho de teclado tem foco visível e lista permanece acessível offline", async ({ page, context }) => {
    const backend = await installSyntheticReadOnlyApi(page, [makeStatus(46560), makeStatus(46561), makeStatus(46562)]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/mapa", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("link", { name: "Pular para a lista de estações" })).toBeVisible();
    await page.keyboard.press("Tab");
    const portalSkip = page.locator(":focus-visible");
    await expect(portalSkip).toHaveText("Ir para o conteúdo principal");
    const portalFocusVisible = await portalSkip.evaluate((element) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      return style.visibility === "visible" && style.display !== "none" && (style.outlineStyle !== "none" || style.boxShadow !== "none") && bounds.width > 0 && bounds.height > 0;
    });
    expect(portalFocusVisible).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus-visible")).toHaveText("Ir para a navegação");
    const mapSkip = page.getByRole("link", { name: "Pular para a lista de estações" });
    let mapSkipReached = false;
    for (let index = 0; index < 32 && !mapSkipReached; index += 1) {
      await page.keyboard.press("Tab");
      mapSkipReached = await mapSkip.evaluate((element) => document.activeElement === element);
    }
    expect(mapSkipReached).toBe(true);
    const focused = page.locator(":focus-visible");
    await expect(focused).toHaveText("Pular para a lista de estações");
    const mapFocusVisible = await focused.evaluate((element) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      return style.visibility === "visible" && style.display !== "none" && (style.outlineStyle !== "none" || style.boxShadow !== "none") && bounds.width > 0 && bounds.height > 0;
    });
    expect(mapFocusVisible).toBe(true);

    await context.setOffline(true);
    await page.getByRole("button", { name: /IFRJ · Nossa Senhora das Graças/i }).click();
    await page.getByRole("button", { name: "Carregar mapa interativo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sem conexão: os tiles do mapa" })).toBeVisible();
    await expect(page.locator("#mapa-lista li")).toHaveCount(3);
    expect(backend.forbiddenHosts).toEqual([]);
  });
});
