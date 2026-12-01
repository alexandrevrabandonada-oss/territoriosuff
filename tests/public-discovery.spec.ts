import { expect, test } from "@playwright/test";

const api = "https://sprint17-supabase.invalid";
const publicRow = { id: "1", slug: "ar", title: "Estudo sobre ar", type: "artigo_cientifico", status: "published", publish_at: null };
const searchTables = new Set(["acervo_items", "blog_posts", "reports", "acervo_collections", "events", "expenses"]);

test("unifica fontes públicas, mantém falhas parciais e não repete consultas ao trocar filtro", async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 880 });
  await context.addInitScript(() => localStorage.setItem("sb-sprint17-supabase-auth-token", JSON.stringify({
    access_token: "synthetic-admin-must-not-be-used", refresh_token: "synthetic", expires_at: 2147483647,
    user: { id: "synthetic-admin", role: "authenticated" },
  })));
  let failedBlog = true;
  const seen: string[] = [];
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.origin !== api) return route.abort();
    const table = url.pathname.split("/").at(-1) ?? "";
    if (!searchTables.has(table)) return route.fulfill({ json: [] });
    expect(route.request().headers().authorization ?? "").not.toContain("synthetic-admin");
    seen.push(table);
    if (table === "blog_posts" && failedBlog) return route.fulfill({ status: 503, json: {} });
    if (table === "acervo_items") {
      expect(url.searchParams.get("status")).toBe("eq.published");
      return route.fulfill({ json: [publicRow,
        { ...publicRow, id: "2", slug: "noticia-ar", title: "Notícia sobre ar", type: "noticia" },
        { ...publicRow, id: "3", title: "Oculto rascunho", status: "draft" }] });
    }
    if (table === "acervo_collections") {
      expect(url.searchParams.get("editorial_status")).toBe("eq.published");
      return route.fulfill({ json: [{ ...publicRow, title: "Território publicado", editorial_status: "published" }] });
    }
    if (table === "reports") return route.fulfill({ json: [{ ...publicRow, title: "Relatório público" }] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/buscar?q=ar");
  await expect(page.getByRole("link", { name: publicRow.title })).toBeVisible();
  await expect(page.getByText("Artigo científico", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Notícia sobre ar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Território publicado" })).toHaveAttribute("href", "/dossies/ar");
  await expect(page.getByRole("link", { name: "Relatório público" })).toBeVisible();
  await expect(page.getByText("Oculto rascunho")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: /Resultados parciais.*Blog/ })).toBeVisible();
  expect(seen).toHaveLength(6);
  await page.getByRole("button", { name: "Relatórios", exact: true }).click();
  await expect(page.getByRole("link", { name: "Relatório público" })).toBeVisible();
  await expect(page.getByRole("link", { name: publicRow.title })).toHaveCount(0);
  expect(seen).toHaveLength(6);
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  failedBlog = false;
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByRole("status").filter({ hasText: /4 resultado/ })).toBeVisible();
  expect(seen).toHaveLength(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("catálogo textual continua disponível quando a capa falha", async ({ page, context, baseURL }) => {
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.origin !== api) return route.abort();
    if (url.pathname.endsWith("/reports")) return route.fulfill({ json: [
      { ...publicRow, title: "Relatório sem capa", kind: "relatorio", featured: true, cover_asset_id: "cover-id" },
    ] });
    if (url.pathname.endsWith("/media_assets")) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: [] });
  });
  await page.goto("/relatorios");
  await expect(page.getByRole("link", { name: "Relatório sem capa" })).toBeVisible();
  await expect(page.getByText("Não foi possível consultar os relatórios.")).toHaveCount(0);
});

test("troca de estação desabilita exportação antiga e sinaliza falha de consulta", async ({ page, context, baseURL }) => {
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.origin !== api) return route.abort();
    if (url.pathname.endsWith("/aurassure_public_measurements")) {
      if (url.searchParams.get("station_id") === "eq.46561") return route.fulfill({ status: 503, json: {} });
      const time = new Date(Date.now() - 1800_000).toISOString();
      return route.fulfill({ json: [{ station_id: 46560, measured_at: time, published_at: time, averaging_period_seconds: 900, pm25_ug_m3: 10, source_response_sha256: "a".repeat(64) }] });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dados");
  const csv = page.getByRole("button", { name: "Exportar CSV aprovado" });
  await expect(csv).toBeEnabled();
  await page.getByRole("button", { name: /IFRJ/ }).click();
  await expect(csv).toBeDisabled();
  await expect(page.getByText("Consulta indisponível", { exact: true })).toBeVisible();
  await expect(page.getByText("Contagem indisponível.")).toBeVisible();
});
