import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [320, 1440]) {
  test(`reading preferences persist and reset at ${width}px`, async ({ page, context, baseURL }) => {
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort()
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Ir para o conteúdo principal" })).toBeFocused();
    await expect(page.locator("#root")).toHaveAttribute("data-hydrated", "true");
    const panel = page.locator(".accessibility-preferences");
    await panel.locator("summary").focus();
    await page.keyboard.press("Enter");
    const size = panel.getByRole("combobox");
    for (const value of [125, 150, 200]) {
      await size.selectOption(String(value));
      await expect(page.locator("html")).toHaveCSS("font-size", `${value * 0.16}px`);
    }
    await panel.getByRole("checkbox").check();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.keyboard.press("Tab");
    await expect(page.locator("#root")).toHaveAttribute("data-hydrated", "true");
    await panel.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(size).toHaveValue("200");
    await expect(panel.getByRole("checkbox")).toBeChecked();
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("ampliacao.png") });
    const axe = await new AxeBuilder({ page }).include(".accessibility-preferences")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(axe.violations.map(violation => violation.id)).toEqual([]);
    await panel.getByRole("button", { name: "Restaurar padrões" }).click();
    await expect(size).toHaveValue("100");
    await expect(panel.getByRole("checkbox")).not.toBeChecked();
    await page.emulateMedia({ forcedColors: "active", contrast: "more" });
    await panel.locator("summary").focus();
    await page.keyboard.press("Tab");
    await expect(size).toBeFocused();
    await expect(page.locator("html")).toHaveCSS("--a11y-selected-width", "2px");
  });
}
