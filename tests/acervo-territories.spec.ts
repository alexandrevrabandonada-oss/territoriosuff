import { expect, test } from "@playwright/test";

const api = "https://sprint09-supabase.invalid";
for (const linked of [true, false]) {
  test(linked ? "shows only published explicit territory links" : "omits unrelated territory links", async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: 360, height: 880 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    let stationQueries = 0;
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL) return route.continue();
      if (url.origin !== api) return route.abort();
      if (url.pathname.endsWith("/acervo_items") && url.searchParams.has("slug")) {
        return route.fulfill({ json: { id: "item-id", slug: "estudo", title: "Estudo público", type: "artigo_cientifico", status: "published", publish_at: null } });
      }
      if (url.pathname.endsWith("/climate_corridor_links")) {
        if (url.searchParams.get("item_kind") === "eq.station") {
          stationQueries++;
          expect(url.searchParams.get("corridor_id")).toBe("in.(c1)");
          return route.fulfill({ json: [
            { corridor_id: "c1", item_kind: "station", item_ref: "46560" },
            { corridor_id: "c1", item_kind: "station", item_ref: "unknown" },
            { corridor_id: "c2", item_kind: "station", item_ref: "46561" },
          ] });
        }
        expect(url.searchParams.get("item_ref")).toBe("eq.estudo");
        expect(url.searchParams.get("climate_corridors.editorial_status")).toBe("eq.published");
        return route.fulfill({ json: [
          { corridor_id: "c2", item_kind: "acervo", item_ref: "estudo", climate_corridors: { title: "Arquivado oculto", editorial_status: "archived" } },
          ...(linked ? [{ corridor_id: "c1", item_kind: "acervo", item_ref: "estudo", climate_corridors: { title: "Corredor público", editorial_status: "published" } }] : []),
        ] });
      }
      return route.fulfill({ json: [] });
    });
    const result = page.waitForResponse(response => response.url().includes("/climate_corridor_links") && response.url().includes("item_kind=eq.acervo"));
    await page.goto("/acervo/item/estudo");
    await result;
    await expect(page.getByRole("heading", { name: "Estudo público" })).toBeVisible();
    if (linked) {
      await expect(page.getByRole("heading", { name: "Corredor público" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Consultar dados preliminares da estação UFF" }))
        .toHaveAttribute("href", "/qualidade-ar/uff?station=46560#historico");
      await expect(page.getByText(/não indica que a pesquisa utilizou/)).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { name: "Territórios e dados ambientais" })).toHaveCount(0);
    }
    await expect(page.getByText("Arquivado oculto")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /estação IFRJ/ })).toHaveCount(0);
    expect(stationQueries).toBe(linked ? 1 : 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    expect(errors).toEqual([]);
  });
}
