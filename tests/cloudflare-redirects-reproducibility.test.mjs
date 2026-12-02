import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { buildCloudflareRedirectsContent } from "../scripts/generate-cloudflare-redirects.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("every public static route in App.tsx is covered by siteMetadata.ts and generated _redirects", () => {
  const appSource = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
  const metadataSource = fs.readFileSync(path.join(ROOT, "src/content/siteMetadata.ts"), "utf8");

  const routeMatches = [...appSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
  const staticPathsInApp = routeMatches.filter(
    (p) => p !== "/" && p !== "*" && p !== "/*" && !p.includes("/:") && !p.startsWith("/admin")
  );

  const staticMetadataPaths = [
    ...metadataSource.matchAll(/\{\s*path:\s*"([^"]+)"/g)
  ].map((m) => m[1]);

  for (const appPath of staticPathsInApp) {
    assert.ok(
      staticMetadataPaths.includes(appPath),
      `Route ${appPath} in App.tsx must exist in STATIC_ROUTE_METADATA for _seo and _redirects generation`
    );
  }

  const getStaticFileName = (p) => (p === "/" ? "home" : p.slice(1).replace(/\//g, "--"));
  const generated = buildCloudflareRedirectsContent(
    staticMetadataPaths.map((p) => ({ path: p })),
    getStaticFileName
  );

  const lines = generated.trim().split("\n");
  assert.ok(!lines.some((line) => line.startsWith("/* ")), "_redirects must never define a global /* fallback so 404.html stays active");
  for (const citizenArea of ["/ambiente", "/territorios", "/saude", "/conhecimento", "/participacao", "/mapa", "/investigacao"]) {
    assert.ok(
      generated.includes(`${citizenArea} /_seo/${getStaticFileName(citizenArea)} 200`),
      `Generated _redirects must map ${citizenArea} cleanly`
    );
    assert.ok(
      generated.includes(`${citizenArea}/ /_seo/${getStaticFileName(citizenArea)} 200`),
      `Generated _redirects must map ${citizenArea}/ cleanly`
    );
  }
});
