const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const [sourceDir, artifactDir] = process.argv.slice(2);
if (!sourceDir || !artifactDir) throw new Error("Usage: node semear-recovery-build.cjs SOURCE ARTIFACT");
const cwd = path.resolve(sourceDir);
const assets = path.resolve(artifactDir, "assets");
const project = "ojedgswernwbzrcfomqq";
const origin = "https://" + project + ".supabase.co";
const keys = new Set();
for (const file of fs.readdirSync(assets).filter(name => name.endsWith(".js"))) {
  const text = fs.readFileSync(path.join(assets, file), "utf8");
  if (!text.includes(origin)) continue;
  for (const key of text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
    const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url"));
    if (claims.role !== "anon" || claims.ref !== project) throw new Error("Unexpected bundled key");
    keys.add(key);
  }
}
if (keys.size !== 1) throw new Error("Expected one public anonymous key");
const env = { ...process.env, VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: [...keys][0] };
for (const name of Object.keys(env)) {
  if (/SENTRY.*(?:TOKEN|AUTH)|SERVICE_ROLE|SUPABASE_DB|CLOUDFLARE_API/i.test(name)) delete env[name];
}
for (const args of [
  ["node_modules/vite/bin/vite.js", "build"],
  ["node_modules/tsx/dist/cli.mjs", "--tsconfig", "tsconfig.app.json", "scripts/prerender-routes.tsx"],
]) {
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
