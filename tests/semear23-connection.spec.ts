import { expect, test } from "@playwright/test";

for (const width of [320, 360, 390, 430]) {
  test(`connection feedback keeps the content stationary at ${width}px`, async ({ context, page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({ width, height: 844 });
    const second = await context.newPage();
    await Promise.all([page.goto("/dados"), second.goto("/mapa")]);
    // A prerendered main is visible before the connection listeners mount.
    for (const tab of [page, second]) {
      await tab.keyboard.press("Shift");
      await expect(tab.locator("#root")).toHaveAttribute("data-hydrated", "true");
      await expect.poll(() => tab.evaluate(() => Array.from(document.styleSheets).some(
        (sheet) => sheet.href?.includes("/assets/") && Boolean(sheet.cssRules.length),
      ))).toBe(true);
    }
    const main = page.locator("#main-content");
    await expect(main).toBeVisible();
    const y = await main.evaluate((node) => node.getBoundingClientRect().top);
    await context.setOffline(true);
    for (const tab of [page, second]) {
      await expect(tab.getByRole("status").filter({ hasText: "Sem conexão." })).toBeVisible();
    }
    expect(await main.evaluate((node) => node.getBoundingClientRect().top)).toBe(y);
    await context.setOffline(false);
    for (const tab of [page, second]) {
      await expect(tab.getByRole("status").filter({ hasText: "Conexão restabelecida." })).toBeVisible();
    }
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Ir para o conteúdo principal" })).toBeFocused();
    expect(await main.evaluate((node) => node.getBoundingClientRect().top)).toBe(y);
  });
}
