import { expect, test, type BrowserContext } from "@playwright/test";

const api = new URL(process.env.SEMEAR_TEST_SUPABASE_ORIGIN ?? "https://sprint05-supabase.invalid").origin;
const storageKey = "sb-" + new URL(api).hostname.split(".")[0] + "-auth-token";
const pagePath = "/transparencia";
const fec = 'a[href^="https://conveniar.somosfec.org.br/PortalTransparencia/"]';
const row = (month: string, label: string, extra = {}) => ({
  id: month, month_key: month, month_label: label, status: "published",
  published_at: "2026-07-01T00:00:00Z", public_version_confirmed: true,
  activities_review_confirmed: true, privacy_review_confirmed: true,
  measurement_kind: "individual_listenings", territorial_coverage_state: "reported",
  actions_count: 4, hearings_count: 36, individual_listenings_count: 36,
  territorial_coverage_pct: 96.7, executive_summary: "Fechamento sintético aprovado",
  ...extra,
});
const approved = [
  row("2026-04", "Abril de 2026"), row("2026-05", "Maio de 2026"),
  row("2026-06", "Junho de 2026", { actions_count: 0, individual_listenings_count: 0, hearings_count: null }),
];
const hostile = [
  row("2026-07", "RASCUNHO JULHO", { status: "draft", executive_summary: "DRAFT-NEVER-RENDER" }),
  row("2026-08", "RASCUNHO AGOSTO", { privacy_review_confirmed: false }),
  row("2026-03", "ARQUIVADO MARÇO", { status: "archived" }),
];

async function fixture(context: BrowserContext, baseURL: string, mode: "ready" | "empty" | "error" | "timeout" = "ready", admin = false, conversationsFail = false) {
  let calls = 0;
  let adminToken = false;
  const account = { id: "00000000-0000-4000-8000-000000000042", aud: "authenticated", role: "authenticated", app_metadata: { role: "admin" }, user_metadata: {} };
  if (admin) await context.addInitScript(({ account, storageKey }) => {
    const jwt = [btoa(JSON.stringify({ alg: "HS256" })), btoa(JSON.stringify({ sub: account.id, exp: 2147483647 })), "synthetic"].join(".");
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: jwt, refresh_token: "synthetic", expires_at: 2147483647, token_type: "bearer", user: account,
    }));
  }, { account, storageKey });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL).origin) return route.continue();
    if (url.origin !== api) return route.abort();
    if (url.pathname === "/rest/v1/transparency_live_reports") {
      calls++;
      adminToken ||= (route.request().headers().authorization ?? "").split(".").length === 3;
      expect(url.searchParams.get("status")).toBe("eq.published");
      const columns = url.searchParams.get("select")?.split(",") ?? [];
      expect(columns).toContain("privacy_review_confirmed");
      expect(columns).not.toContain("*");
      expect(columns).not.toContain("reviewed_by");
      expect(columns).not.toContain("payload");
      if (mode === "error") return route.fulfill({ status: 503, json: { message: "fixture private diagnostic" } });
      if (mode === "timeout") {
        await new Promise((resolve) => setTimeout(resolve, 11_000));
        return route.abort().catch(() => {});
      }
      return route.fulfill({ json: mode === "empty" ? [] : [...approved, ...hostile] });
    }
    if (url.pathname === "/auth/v1/user") return route.fulfill({ json: account });
    if (url.pathname === "/rest/v1/rpc/is_admin") return route.fulfill({ json: admin });
    if (conversationsFail && url.pathname === "/rest/v1/conversations") return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });
  return { calls: () => calls, adminToken: () => adminToken };
}

for (const width of [360, 390, 1440]) {
  test(`canonical reports without draft flash at ${width}px`, async ({ page, context, baseURL }) => {
    const mock = await fixture(context, baseURL!, "ready", width === 390);
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(pagePath);
    expect(await response?.text()).toContain("Carregando fechamentos");
    expect(await response?.text()).not.toContain("DRAFT-NEVER-RENDER");
    await expect(page.getByText("Mês mais recente", { exact: true })).toBeVisible();
    const latest = page.getByText("Mês mais recente", { exact: true }).locator("..");
    await expect(latest).toContainText("Junho de 2026");
    for (const label of ["Abril de 2026", "Maio de 2026", "Junho de 2026"]) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(page.locator("body")).not.toContainText(/RASCUNHO|ARQUIVADO MARÇO|DRAFT-NEVER-RENDER|Setembro de 2026/);
    await expect(page.getByText("Não calculável", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("0 ação(ões) no mês, com variação de -4 frente ao ciclo anterior.", { exact: true })).toBeVisible();
    await expect(page.locator(fec)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(mock.calls()).toBeGreaterThan(0);
    if (width === 390) expect(mock.adminToken()).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const mode of ["empty", "error", "timeout"] as const) {
  test(`reports ${mode}, financial transparency remains available`, async ({ page, context, baseURL }) => {
    await fixture(context, baseURL!, mode);
    await page.goto(pagePath);
    await expect(page.getByRole("status").filter({ hasText: mode === "empty"
      ? "Nenhum fechamento aprovado disponível" : "Não foi possível consultar os fechamentos" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Mês mais recente", { exact: true })).toHaveCount(0);
    await expect(page.locator(fec)).toBeVisible();
    await expect(page.locator("body")).not.toContainText("fixture private diagnostic");
  });
}

test("a conversations failure does not hide approved monthly reports", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!, "ready", false, true);
  await page.goto(pagePath);
  await expect(page.getByText("Não foi possível consultar as publicações de conversas.")).toBeVisible();
  await expect(page.getByText("Mês mais recente", { exact: true })).toBeVisible();
  await expect(page.locator(fec)).toBeVisible();
});

test.describe("PWA transparency", () => {
  test.use({ serviceWorkers: "allow" });
  test("offline reload uses the shell; reconnect fetches current authority", async ({ page, context, baseURL }) => {
    const mock = await fixture(context, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pagePath);
    await expect(page.getByText("Mês mais recente", { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const before = mock.calls();
    await context.setOffline(true);
    await expect(page.getByText("Mês mais recente", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Não foi possível consultar os fechamentos", { exact: true })).toBeVisible();
    await expect(page.getByText("Junho de 2026", { exact: true })).toHaveCount(0);
    await expect(page.locator(fec)).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText("Mês mais recente", { exact: true })).toBeVisible();
    expect(mock.calls()).toBeGreaterThan(before);
    expect(errors).toEqual([]);
  });
});
