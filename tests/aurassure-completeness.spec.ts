import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('auditoria agregada distingue cobertura, indisponibilidade e zeros', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin || !['GET', 'HEAD'].includes(request.method())) return route.abort();
    return route.continue();
  });
  await page.goto('/qualidade-ar/uff');
  const table = page.getByRole('table', { name: 'Contagem agregada por estação e variável — janela auditada' });
  await expect(table).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(37);
  await expect(table.getByRole('row', { name: /^CRIAAD PM2,5 / })).toContainText('16');
  await expect(table.getByRole('row', { name: /^IFRJ AQI / })).toContainText('53');
  await expect(table.getByRole('row', { name: /^UFF PM1 / })).toContainText('Não aplicável');
  await expect(table.getByRole('row', { name: /^UFF PM2,5 / })).toContainText('Não apurado');
  await expect(page.getByText(/AQI e gases aparecem somente como contagens/)).toBeVisible();
  await expect(page.getByText(/não se conclui falha nem ausência de poluição/)).toBeVisible();
  const region = page.getByRole('region', { name: 'Tabela de completude por estação e variável' });
  await region.focus();
  await expect(region).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('compara pares e exporta somente agregados com denominadores', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).origin !== origin || !['GET', 'HEAD'].includes(route.request().method())) return route.abort();
    return route.continue();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/qualidade-ar/uff');
  await expect(page.getByRole('status').filter({ hasText: '447 de 672' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Contagens diárias por estação e seleção' });
  await expect(table.getByRole('row', { name: /2026-11-21/ })).toContainText('75 intervalos (1125 min)');
  await page.getByLabel('Estações para simultaneidade').selectOption('uff-ifrj');
  await expect(table.getByRole('row', { name: /2026-11-20/ })).toContainText('28 / 96');
  await expect(table.getByRole('row', { name: /2026-11-20/ })).toContainText('68 intervalos (1020 min)');
  await expect(table.getByRole('row', { name: /2026-11-20/ })).toContainText('7 / 0 / 7 / 7 de 24');
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar cobertura agregada CSV' }).click();
  const download = await waiting;
  const content = new TextDecoder('utf-8', { fatal: true }).decode(await readFile((await download.path())!));
  expect(content).toContain('"slots_esperados","slots_simultaneos_pm25_pm10"');
  expect(content).toContain('"2026-11-20","America/Sao_Paulo","2026-11-20T03:00:00Z","2026-11-21T03:00:00.000Z","UFF e IFRJ","96","28","24","7","0","7","7","simulacao_nao","68","1020"');
  expect(content.trim().split(/\r?\n/)).toHaveLength(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
