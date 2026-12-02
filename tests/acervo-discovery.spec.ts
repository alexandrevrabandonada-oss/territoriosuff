import { expect, test, type BrowserContext } from "@playwright/test";

const api = new URL(process.env.SEMEAR_TEST_SUPABASE_ORIGIN ?? "https://sprint06-supabase.invalid").origin;
const storageKey = "sb-" + new URL(api).hostname.split(".")[0] + "-auth-token";
const listPath = "/acervo/artigos";
const featured = {
  id: "206", slug: "atmosfera-urbana", title: "Poluição atmosférica", type: "artigo_cientifico",
  authors: "João da Silva", summary: "Medições de qualidade do ar", source_name: "Revista Ciência",
  source_url: "https://biblioteca.invalid/artigo", doi: "D.O.I.: 10.1234/ar(2)", year: 2024,
  tags: ["Atenção"], source_type: "academic_journal", featured: true, status: "published",
  publish_at: null, published_at: "2024-01-01T00:00:00Z",
};
const rows = [
  ...Array.from({ length: 205 }, (_, n) => ({
    ...featured, id: String(n), slug: "estudo-" + n, title: "Estudo " + n, authors: null, year: null,
    source_name: null, source_url: null, tags: [], doi: n === 0 ? "ISSN 1234-5678" : "Não tem",
    summary: null, featured: false,
  })),
  featured,
];
const hidden = [
  { ...rows[0], id: "draft", title: "OCULTO RASCUNHO", status: "draft" },
  { ...rows[1], id: "archived", title: "OCULTO ARQUIVO", status: "archived" },
  { ...rows[2], id: "future", title: "OCULTO FUTURO", publish_at: "2099-01-01T00:00:00Z" },
  { ...rows[3], id: "demo", title: "OCULTO DEMONSTRAÇÃO", demo: true },
];
type Mode = "normal" | "partial" | "empty" | "error" | "delayed";

async function fixture(context: BrowserContext, base: string, mode: Mode = "normal", admin = false) {
  const offsets: number[] = [];
  let sawAdmin = false;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  if (admin) {
    await context.addInitScript((storageKey) => {
      const user = { id: "00000000-0000-4000-8000-000000000042", aud: "authenticated", role: "authenticated", app_metadata: { role: "admin" }, user_metadata: {} };
      const token = [btoa(JSON.stringify({ alg: "HS256" })), btoa(JSON.stringify({ sub: user.id, exp: 2147483647 })), "synthetic"].join(".");
      localStorage.setItem(storageKey, JSON.stringify({
        user, access_token: token, refresh_token: "synthetic", expires_at: 2147483647, token_type: "bearer",
      }));
    }, storageKey);
  }
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.origin !== api) return route.abort();
    if (url.pathname === "/rest/v1/acervo_items") {
      const slug = url.searchParams.get("slug");
      if (slug) {
        if (slug === "eq.atmosfera-urbana") return route.fulfill({ json: { ...featured, content_md: "## Metodologia sintética\nConteúdo público preservado." } });
        if (slug === "eq.estudo-0") return route.fulfill({ json: { ...rows[0], source_url: "https://user:pass@privada.invalid/" } });
        return route.fulfill({ json: hidden[0] });
      }
      if (!url.searchParams.has("type")) return route.fulfill({ json: [] });
      expect(url.searchParams.get("status")).toBe("eq.published");
      expect(url.searchParams.get("or")).toMatch(/publish_at.is.null,publish_at.lte./);
      expect(url.searchParams.get("order")).toBe("published_at.desc.nullslast,id.asc");
      expect(url.searchParams.get("select")?.split(",")).toContain("doi");
      expect(url.searchParams.get("select")?.split(",")).not.toContain("meta");
      sawAdmin ||= (route.request().headers().authorization ?? "").split(".").length === 3;
      const offset = Number(url.searchParams.get("offset") ?? 0);
      offsets.push(offset);
      if (mode === "delayed") await pending;
      if (mode === "error") return route.fulfill({ status: 503, json: { message: "diagnóstico privado" } });
      if (mode === "empty") return route.fulfill({ json: [] });
      const raw = [...hidden, ...rows];
      const start = mode === "partial" && offset === 100 ? 99 : offset;
      return route.fulfill({ json: raw.slice(start, start + 100) });
    }
    if (url.pathname.endsWith("/is_admin")) return route.fulfill({ json: admin });
    return route.fulfill({ json: [] });
  });
  return { offsets, sawAdmin: () => sawAdmin, release };
}

for (const width of [360, 390, 1440]) {
  test("busca bibliográfica e paginação em " + width + " px", async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const mock = await fixture(context, baseURL!, "normal", width === 390);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(listPath);
    await expect(page.getByRole("heading", { name: "Artigos científicos", exact: true })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "206 de 206 publicações" })).toBeVisible();
    expect(mock.offsets).toEqual([0, 100, 200]);
    if (width === 390) expect(mock.sawAdmin()).toBe(true);
    await expect(page.getByText(/OCULTO/)).toHaveCount(0);
    await expect(page.locator("article a button, article a a")).toHaveCount(0);
    const search = page.getByRole("searchbox", { name: "Busca" });
    await search.focus();
    await expect(search).toBeFocused();
    await page.keyboard.type("poluicao joao ciencia atencao 2024 10.1234");
    await expect(page.getByRole("status").filter({ hasText: "1 de 206 publicações" })).toBeVisible();
    await page.getByRole("combobox", { name: "Tag", exact: true }).selectOption("Atenção");
    await page.getByRole("combobox", { name: "Ano", exact: true }).selectOption("2024");
    await page.getByRole("combobox", { name: "Fonte", exact: true }).selectOption("academic_journal");
    await page.getByRole("checkbox", { name: "Apenas destaques" }).check();
    await expect(page.getByRole("link", { name: "10.1234/ar(2)" })).toHaveAttribute("href", "https://doi.org/10.1234/ar(2)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360 || width === 1440) await page.screenshot({ path: test.info().outputPath("acervo.png"), fullPage: true });
    await page.getByRole("link", { name: "Poluição atmosférica" }).click();
    await expect(page.getByRole("heading", { name: "Poluição atmosférica" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Revista Ciência" })).toHaveAttribute("href", featured.source_url);
    await expect(page.getByText("Conteúdo público preservado.")).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const [mode, message] of [
  ["partial", "Resultados parciais"], ["empty", "Nenhum item publicado"], ["error", "Não foi possível carregar"],
] as const) {
  test("estado da coleção: " + mode, async ({ page, context, baseURL }) => {
    const mock = await fixture(context, baseURL!, mode);
    await page.goto(listPath);
    await expect(page.getByText(message, { exact: false }).first()).toBeVisible();
    if (mode === "partial") {
      expect(mock.offsets).toEqual([0, 100]);
      await expect(page.getByText(/^\d+ de \d+ itens recebidos$/)).toBeVisible();
    }
    if (mode !== "empty") await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
    await expect(page.getByText("diagnóstico privado")).toHaveCount(0);
  });
}

test("estado de carregamento sem contagem antecipada", async ({ page, context, baseURL }) => {
  const mock = await fixture(context, baseURL!, "delayed");
  try {
    await page.goto(listPath, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("status").filter({ hasText: "Carregando publicações" })).toBeVisible();
    await expect(page.getByText(/Nenhum item publicado|d+ de d+ publicações/)).toHaveCount(0);
  } finally {
    mock.release();
  }
  await expect(page.getByText("206 de 206 publicações")).toBeVisible();
});

test("referência informada, lacunas e origem imprópria no detalhe", async ({ page, context, baseURL }) => {
  await fixture(context, baseURL!);
  await page.goto("/acervo/item/estudo-0");
  await expect(page.getByText("Referência informada: ISSN 1234-5678")).toBeVisible();
  for (const label of ["Autoria não informada", "Ano não informado", "Fonte não informada"]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.locator('[href*="privada.invalid"], [href*="doi.org"]')).toHaveCount(0);
  await page.goto("/acervo/item/oculto");
  await expect(page.getByText(/Item não encontrado/)).toBeVisible();
});

test.describe("PWA do acervo", () => {
  test.use({ serviceWorkers: "allow" });
  test("perde conexão, recarrega sem conteúdo editorial e recupera online", async ({ page, context, baseURL }) => {
    await fixture(context, baseURL!);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(listPath);
    await expect(page.getByText("206 de 206 publicações")).toBeVisible();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    const registration = await page.evaluate(async () => {
      const worker = await navigator.serviceWorker.ready;
      await worker.update();
      return { active: worker.active?.state, waiting: Boolean(worker.waiting) };
    });
    expect(registration).toEqual({ active: "activated", waiting: false });
    await context.setOffline(true);
    await expect(page.getByText(/Acervo indisponível offline/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Poluição atmosférica" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText(/Você está sem conexão|Acervo indisponível offline/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Poluição atmosférica" })).toHaveCount(0);
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByText("206 de 206 publicações")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
