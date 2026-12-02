import fs from "node:fs";
import path from "node:path";

const metaPath = path.join(process.cwd(), "dist", "build-meta.json");
if (fs.existsSync(metaPath)) {
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  globalThis.__SEMEAR_BUILD_ID__ = meta.buildId;
  globalThis.__SEMEAR_RELEASE_LABEL__ = meta.releaseLabel;
  globalThis.__SEMEAR_BUILD_TIME__ = meta.builtAt;
}
