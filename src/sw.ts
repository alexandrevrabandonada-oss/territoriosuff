/// <reference lib="webworker" />

import { precacheAndRoute, cleanupOutdatedCaches, matchPrecache } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

type WorkboxManifestEntry = string | { url: string; revision: string | null };
type SemearPushPayload = {
  title?: string;
  body?: string;
  icon?: string;
  badge?: string;
  data?: { url?: string } & Record<string, unknown>;
  tag?: string;
};
type SemearNotificationOptions = NotificationOptions & {
  vibrate?: number[];
};

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST?: WorkboxManifestEntry[];
};

function isWindowClient(client: Client): client is WindowClient {
  return "focus" in client;
}

function getSafeNotificationUrl(rawUrl: unknown): URL {
  try {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) {
      return new URL("/", self.location.origin);
    }
    const targetUrl = new URL(rawUrl, self.location.origin);
    if (targetUrl.origin !== self.location.origin) {
      return new URL("/", self.location.origin);
    }
    return targetUrl;
  } catch {
    return new URL("/", self.location.origin);
  }
}

const RETRACTED_BULLETINS = new Set([
  '/boletins/2026-10-29-aurassure.html',
  '/boletins/2026-10-30-aurassure.html',
]);

// This route must precede Workbox precache and the navigation fallback.
registerRoute(
  ({ url, request }) => request.method === 'GET' && url.origin === self.location.origin && RETRACTED_BULLETINS.has(url.pathname),
  async ({ request }) => {
    try {
      return await fetch(request, { cache: 'no-store' });
    } catch {
      return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Boletim em revisão</title><main><h1>Boletim em revisão metodológica</h1><p>Sem conexão. Consulte o aviso atualizado quando a conexão retornar.</p></main></html>', {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
  }
);

async function purgeRetractedBulletins() {
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const url = new URL(request.url);
      if (url.origin === self.location.origin && RETRACTED_BULLETINS.has(url.pathname)) {
        await cache.delete(request);
      }
    }
  }
}

// Clean up old caches
cleanupOutdatedCaches();

// Precache resources compiled by Vite (self.__WB_MANIFEST is injected at build time)
precacheAndRoute(self.__WB_MANIFEST || []);

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Sem conexão | SEMEAR</title>
  </head>
  <body>
    <main>
      <h1>Você está sem conexão</h1>
      <p>Esta página ainda não foi salva para uso offline. As páginas abaixo podem estar disponíveis neste dispositivo.</p>
      <nav aria-label="Páginas SEMEAR disponíveis offline">
        <ul>
          <li><a href="/">Início</a></li>
          <li><a href="/mapa">Mapa e lista das estações</a></li>
          <li><a href="/dados">Leituras preliminares</a></li>
          <li><a href="/relatorios">Relatórios</a></li>
        </ul>
      </nav>
    </main>
  </body>
</html>`;

function normalizeNavigationPath(pathname: string) {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized || '/';
}

async function handleNavigation({ request, url }: { request: Request; url: URL }) {
  const normalizedPath = normalizeNavigationPath(url.pathname);
  const candidates = normalizedPath === '/'
    ? ['/', '/index.html']
    : [url.pathname, normalizedPath, `${normalizedPath}/`];

  // Network-First for HTML navigation so returning PWA visitors receive fresh deploys immediately
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const networkResponse = await fetch(new Request(request, { cache: 'no-cache' }), {
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (networkResponse && networkResponse.ok) {
      return networkResponse;
    }
  } catch {
    clearTimeout(timeoutId);
  }

  for (const candidate of candidates) {
    const cachedDocument = await matchPrecache(candidate);
    if (cachedDocument) return cachedDocument;
  }

  return new Response(OFFLINE_FALLBACK_HTML, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

// Resolve a requested route to its own cached document. Never hydrate one
// route from the Home HTML; unknown offline routes get a script-free fallback.
registerRoute(new NavigationRoute(handleNavigation, {
  denylist: [/^\/api(?:\/|$)/, /^\/\.well-known(?:\/|$)/, /^\/reports\/internal(?:\/|$)/]
}));

// Never cache any internal reports path in the Service Worker.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/reports/internal/"),
  new NetworkOnly()
);

// 1. API requests are dynamic/public-interest data and must not be cached by the SW.
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/api/"),
  new NetworkOnly()
);

// Versioned Atlas geography loads only when the related layer is requested.
// Once read online, CacheFirst makes the same year/edition available offline.
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    url.pathname.startsWith("/data/geografia/") &&
    /\.(?:json|geojson)$/.test(url.pathname),
  new CacheFirst({
    cacheName: "atlas-geography-v1",
    plugins: [
      new ExpirationPlugin({ maxEntries: 12, maxAgeSeconds: 365 * 24 * 60 * 60 }),
      new CacheableResponsePlugin({ statuses: [200] }),
    ],
  })
);

// 2. Lazy chunks and route CSS: versioned runtime cache so stale deploy chunks are never served across releases.
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    url.pathname.startsWith("/assets/") &&
    (url.pathname.endsWith(".js") || url.pathname.endsWith(".css")),
  new StaleWhileRevalidate({
    cacheName: "app-assets-runtime-v2",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 180,
        maxAgeSeconds: 14 * 24 * 60 * 60
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200]
      })
    ]
  })
);

// 3. PDF runtime: CacheFirst
registerRoute(
  /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/(?:reports|transparency)\/.*\.pdf$/,
  new CacheFirst({
    cacheName: 'pdf-runtime',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// 4. Thumb/Cover runtime: StaleWhileRevalidate
registerRoute(
  /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/(?:acervo|reports|transparency)\/.*(?:thumb|cover).*\.(?:png|jpg|jpeg|webp|svg)$/,
  new StaleWhileRevalidate({
    cacheName: 'thumb-runtime',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 14 * 24 * 60 * 60, // 14 days
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// 5. Acervo images: CacheFirst
registerRoute(
  /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/acervo\/.*(?:\.png|\.jpg|\.jpeg|\.webp|\.svg)$/,
  new CacheFirst({
    cacheName: 'acervo-images',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// 6. Acervo PDFs: NetworkFirst
registerRoute(
  /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/acervo\/.*\.pdf$/,
  new NetworkFirst({
    cacheName: 'acervo-pdfs',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 14 * 24 * 60 * 60, // 14 days
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// Self-claim and skip waiting so updates take effect immediately
self.addEventListener('install', () => {
  self.skipWaiting();
});

async function cleanupLegacyRuntimeCaches() {
  for (const name of await caches.keys()) {
    if (name === "app-assets-runtime" || name === "workbox-runtime" || name.startsWith("semear-legacy")) {
      await caches.delete(name);
    }
  }
}

self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(
    Promise.all([purgeRetractedBulletins(), cleanupLegacyRuntimeCaches()]).then(() => self.clients.claim())
  );
});

// Push notifications listeners
self.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;
  try {
    const payload = event.data.json() as SemearPushPayload;
    const title = payload.title || 'Alerta SEMEAR';
    const options: SemearNotificationOptions = {
      body: payload.body || '',
      icon: payload.icon || '/icons/icon-192.png',
      badge: payload.badge || '/icons/icon-192.png',
      data: payload.data || {},
      vibrate: [200, 100, 200],
      tag: payload.tag || 'semear-alert',
      requireInteraction: true
    };
    event.waitUntil(
      self.registration.showNotification(title, options)
    );
  } catch (err) {
    console.error('Erro ao processar notificação push:', err);
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification('Alerta SEMEAR', {
        body: text,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        requireInteraction: true
      })
    );
  }
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl = getSafeNotificationUrl(event.notification.data?.url);
  
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Check if there is already a window open with this exact URL path
      for (const client of clientList) {
        const clientUrl = new URL(client.url, self.location.href);
        if (clientUrl.pathname === targetUrl.pathname && isWindowClient(client)) {
          if (client.url !== targetUrl.href) {
            client.navigate(targetUrl.href);
          }
          return client.focus();
        }
      }
      // If there is any open window, navigate and focus it
      if (clientList.length > 0) {
        const client = clientList[0];
        if (isWindowClient(client)) {
          client.focus();
          return client.navigate(targetUrl.href);
        }
      }
      // Otherwise open a new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl.href);
      }
    })
  );
});
