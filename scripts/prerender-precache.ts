import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export type PrecacheRevision = { url: string; revision: string };

/**
 * Keep Workbox's injected revisions aligned with the final prerendered HTML.
 * The Vite PWA plugin runs before prerendering, so its initial index.html hash
 * otherwise describes the empty Vite shell rather than the document shipped.
 */
export function synchronizeHtmlPrecacheRevisions(workerSource: string, revisions: readonly PrecacheRevision[]) {
  let updated = workerSource;
  for (const { url, revision } of revisions) {
    if (!url || !revision) throw new Error("Precache HTML revisions require a URL and revision.");
    const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const entry = new RegExp(`\\{"revision":"[^"]+","url":"${escapedUrl}"\\}`, "g");
    const matches = [...updated.matchAll(entry)];
    if (matches.length !== 1) {
      throw new Error(`Expected exactly one Workbox precache entry for ${url}; found ${matches.length}.`);
    }
    updated = updated.replace(entry, `{"revision":"${revision}","url":"${url}"}`);
  }
  return updated;
}

export async function synchronizePrerenderedHtmlPrecache(distDir: string, routes: readonly string[]) {
  const revisionEntries: PrecacheRevision[] = [];
  const urlFiles = new Map<string, string>([["index.html", "index.html"], ["/", "index.html"]]);

  for (const route of routes) {
    if (route === "/") continue;
    const relativeFile = path.join(route.slice(1), "index.html");
    urlFiles.set(route, relativeFile);
    urlFiles.set(`${route}/`, relativeFile);
  }

  for (const [url, relativeFile] of urlFiles) {
    const bytes = await fs.readFile(path.join(distDir, relativeFile));
    revisionEntries.push({ url, revision: createHash("md5").update(bytes).digest("hex") });
  }

  const workerPath = path.join(distDir, "sw.js");
  const workerSource = await fs.readFile(workerPath, "utf8");
  const synchronized = synchronizeHtmlPrecacheRevisions(workerSource, revisionEntries);
  await fs.writeFile(workerPath, synchronized, "utf8");

  return revisionEntries;
}
