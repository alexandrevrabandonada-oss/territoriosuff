import fs from "node:fs";
import path from "node:path";

export const CLOUDFLARE_DYNAMIC_APP_SHELL_PREFIXES = [
  "/admin",
  "/conhecimento/*",
  "/estudos/*",
  "/qualidade-ar/inea/estacoes/*",
  "/agenda/*",
  "/conversar/*",
  "/acervo/*",
  "/dossies/*",
  "/blog/*",
  "/relatorios/*",
  "/admin/*"
];

/**
 * Generates deterministic Cloudflare Pages `_redirects` rules from the
 * repository's canonical route metadata table so public deploys never depend
 * on manual staging edits, while preserving real 404.html for unknown paths.
 */
export function buildCloudflareRedirectsContent(staticRoutes, getStaticFileName) {
  const seen = new Set();
  const lines = [];

  const pushRule = (source, target) => {
    const key = `${source} ${target} 200`;
    if (seen.has(key)) return;
    seen.add(key);
    lines.push(key);
  };

  for (const route of staticRoutes) {
    if (!route?.path || route.path === "/") continue;
    const cleanPath = route.path.replace(/\/+$/, "");
    if (!cleanPath || cleanPath === "/") continue;
    const seoTarget = `/_seo/${getStaticFileName(cleanPath)}`;
    pushRule(cleanPath, seoTarget);
    pushRule(`${cleanPath}/`, seoTarget);
  }

  for (const prefix of CLOUDFLARE_DYNAMIC_APP_SHELL_PREFIXES) {
    const cleanPrefix = prefix.replace(/\/+$/, "");
    pushRule(cleanPrefix, "/app-shell");
    pushRule(`${cleanPrefix}/`, "/app-shell");
  }

  return `${lines.join("\n")}\n`;
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  const distDir = path.resolve(process.argv[2] || "dist");
  console.log(`buildCloudflareRedirectsContent ready for target: ${distDir}`);
}
