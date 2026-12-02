import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

test('dois builds reais: atualização do SW, Atlas offline e retorno online', async ({ page, context }) => {
  const dirA = process.env.SEMEAR_PWA_BUILD_A;
  const dirB = process.env.SEMEAR_PWA_BUILD_B;
  expect(dirA, 'SEMEAR_PWA_BUILD_A é obrigatório').toBeTruthy();
  expect(dirB, 'SEMEAR_PWA_BUILD_B é obrigatório').toBeTruthy();
  const roots = [path.resolve(dirA!), path.resolve(dirB!)];
  expect(roots[0]).not.toBe(roots[1]);
  const workers = await Promise.all(roots.map((root) => readFile(path.join(root, 'sw.js'))));
  const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
  const documents = await Promise.all(roots.map((root) => readFile(path.join(root, 'mapa', 'index.html'))));
  expect(sha(workers[0]), 'os dois builds devem conter versões reais diferentes do SW').not.toBe(sha(workers[1]));
  for (const root of roots) {
    await stat(path.join(root, 'mapa', 'index.html'));
    await stat(path.join(root, 'manifest.webmanifest'));
  }
  let version = 0;
  const mime: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
  const server = createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method ?? '')) { response.writeHead(405).end(); return; }
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let file = path.resolve(roots[version], relative);
      if (!file.startsWith(`${roots[version]}${path.sep}`)) { response.writeHead(403).end(); return; }
      try {
        const info = await stat(file);
        if (info.isDirectory()) file = path.join(file, 'index.html');
      } catch (error) {
        if (path.extname(relative) || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        const seoFile = path.join(roots[version], '_seo', `${relative.replace(/\/+$/, '').replace(/\//g, '--')}.html`);
        try { await stat(seoFile); file = seoFile; }
        catch { file = path.join(roots[version], 'index.html'); }
      }
      const bytes = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : bytes);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && /Minified React error #(?:418|422|423|425)/.test(message.text())) errors.push(message.text()); });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/mapa`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Lista acessível das estações' })).toBeVisible();
    const second = await context.newPage();
    await second.goto(`${origin}/mapa`, { waitUntil: 'domcontentloaded' });
    await second.waitForFunction(() => Boolean(navigator.serviceWorker.controller), { timeout: 20_000 });
    await page.evaluate(() => { (window as Window & { swChanged?: boolean }).swChanged = false; navigator.serviceWorker.addEventListener('controllerchange', () => { (window as Window & { swChanged?: boolean }).swChanged = true; }); });
    version = 1;
    await page.evaluate(async () => { const registration = await navigator.serviceWorker.getRegistration(); if (!registration) throw new Error('SW não registrado'); await registration.update(); });
    await page.waitForFunction(() => (window as Window & { swChanged?: boolean }).swChanged === true, { timeout: 30_000 });
    await context.setOffline(true);
    const response = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    expect(response?.fromServiceWorker()).toBe(true);
    const offlineHash = sha(await response!.body());
    console.log(JSON.stringify({ oldDocument: sha(documents[0]), newDocument: sha(documents[1]), servedOffline: offlineHash }));
    expect(offlineHash, 'a primeira recarga offline deve servir o documento da nova versão').toBe(sha(documents[1]));
    await expect(page.getByRole('heading', { name: 'Atlas socioambiental de Volta Redonda' })).toBeVisible();
    await page.getByLabel('Filtrar bairro').fill('acude');
    await expect(page.getByRole('row', { name: /Açude.*3306305002/ })).toBeVisible();
    const secondResponse = await second.reload({ waitUntil: 'domcontentloaded' });
    expect(secondResponse?.status()).toBe(200);
    expect(sha(await secondResponse!.body())).toBe(sha(documents[1]));
    await expect(second.getByRole('heading', { name: 'Atlas socioambiental de Volta Redonda' })).toBeVisible();
    const homeResponse = await second.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
    expect(homeResponse?.fromServiceWorker()).toBe(true);
    const homeHash = sha(await homeResponse!.body());
    expect(homeHash).toBe(sha(await readFile(path.join(roots[1], 'index.html'))));
    console.log(JSON.stringify({ homeServedOffline: homeHash }));
    await context.setOffline(false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Atlas socioambiental de Volta Redonda' })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.setOffline(false).catch(() => {});
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
