import { expect, test } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

test('2.8 retira os boletins legados sem apagar outros caches', async ({ page, context }) => {
  const roots = [path.resolve(process.env.SEMEAR_PWA_BUILD_A!), path.resolve(process.env.SEMEAR_PWA_BUILD_B!)];
  const paths = ['/boletins/2026-10-29-aurassure.html', '/boletins/2026-10-30-aurassure.html'];
  let version = 0;
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      let file = path.resolve(roots[version], relative);
      if (!file.startsWith(roots[version] + path.sep)) { response.writeHead(403).end(); return; }
      try { if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html'); }
      catch { if (path.extname(relative)) throw new Error('not found'); file = path.join(roots[version], 'index.html'); }
      const mime: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(await readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await page.goto(origin + '/mapa');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const old = await page.evaluate(async (paths) => {
      const results = await Promise.all(paths.map(async (p) => (await (await fetch(p)).text()).length));
      const cache = await caches.open('editorial-migration-test');
      await cache.put(paths[0] + '?__WB_REVISION__=legacy', new Response('legacy bulletin'));
      await cache.put(paths[1] + '?other=1', new Response('legacy bulletin'));
      await cache.put('/unrelated-check', new Response('preserve'));
      return results;
    }, paths);
    expect(old.every((length) => length > 500)).toBeTruthy();
    await page.evaluate(() => { (window as Window & { changed?: boolean }).changed = false; navigator.serviceWorker.addEventListener('controllerchange', () => { (window as Window & { changed?: boolean }).changed = true; }); });
    version = 1;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
    await page.waitForFunction(() => (window as Window & { changed?: boolean }).changed === true, { timeout: 30000 });
    await expect.poll(() => page.evaluate(async (paths) => {
      let count = 0;
      for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) if (paths.includes(new URL(request.url).pathname)) count++;
      return count;
    }, paths), { timeout: 15000 }).toBe(0);
    const remaining = await page.evaluate(async (paths) => {
      const matches: string[] = [];
      for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) if (paths.includes(new URL(request.url).pathname)) matches.push(request.url);
      return { matches, unrelated: await (await caches.open('editorial-migration-test')).match('/unrelated-check').then((r) => r?.text()) };
    }, paths);
    expect(remaining.matches).toEqual([]);
    expect(remaining.unrelated).toBe('preserve');
    for (const p of paths) for (const query of ['', '?source=check']) {
      const response = await page.goto(origin + p + query);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: 'Aviso de revisão metodológica' })).toBeVisible();
    }
    await context.setOffline(true);
    for (const p of paths) {
      const response = await page.goto(origin + p + '?offline=1');
      expect(response?.status()).toBe(503);
      await expect(page.getByRole('heading', { name: 'Boletim em revisão metodológica' })).toBeVisible();
    }
    const home = await page.goto(origin + '/');
    expect(home?.status()).toBe(200);
    const atlas = await page.goto(origin + '/mapa');
    expect(atlas?.status()).toBe(200);
    await context.setOffline(false);
    await page.goto(origin + paths[0]);
    await expect(page.getByRole('heading', { name: 'Aviso de revisão metodológica' })).toBeVisible();
  } finally {
    await context.setOffline(false).catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
