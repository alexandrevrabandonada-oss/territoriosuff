const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const guard = path.resolve(__dirname, "../scripts/semear-release-guard.cjs");

function md5(content) {
  return crypto.createHash("md5").update(content).digest("hex");
}

function resolvePython() {
  if (process.env.SEMEAR_PYTHON && fs.existsSync(process.env.SEMEAR_PYTHON)) {
    return process.env.SEMEAR_PYTHON;
  }
  const venvPy = path.resolve(__dirname, "../../semear24-atlas-venv/Scripts/python.exe");
  if (fs.existsSync(venvPy)) {
    return venvPy;
  }
  return "python";
}

function writePrerenderedHtml(filePath, routePath, label) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const html = `<!doctype html><html lang="pt-BR"><body><div id="root" data-prerendered="true" data-prerendered-path="${routePath}"><main><h1>${label}</h1></main></div></body></html>`;
  fs.writeFileSync(filePath, html, "utf8");
  return html;
}

function createFixture(baseDir) {
  const distDir = path.join(baseDir, "dist");
  const stageDir = path.join(baseDir, "stage");
  const prevDir = path.join(baseDir, "previous");
  fs.mkdirSync(distDir, { recursive: true });
  fs.mkdirSync(stageDir, { recursive: true });
  fs.mkdirSync(prevDir, { recursive: true });

  const shellHtml = `<!doctype html><html lang="pt-BR"><body><div id="root"></div></body></html>`;
  const homeHtml = writePrerenderedHtml(path.join(distDir, "index.html"), "/", "SEMEAR Home v2");
  const prevHomeHtml = writePrerenderedHtml(path.join(prevDir, "index.html"), "/", "SEMEAR Home v1");

  const routes = ["dados", "relatorios", "transparencia", "mapa"];
  for (const route of routes) {
    writePrerenderedHtml(path.join(distDir, route, "index.html"), `/${route}`, `SEMEAR ${route}`);
  }

  fs.cpSync(distDir, stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, "app-shell.html"), shellHtml, "utf8");

  const homeRev = md5(homeHtml);
  const prevHomeRev = md5(prevHomeHtml);
  const routeEntries = routes.flatMap((route) => {
    const rev = md5(fs.readFileSync(path.join(stageDir, route, "index.html"), "utf8"));
    return [
      { revision: rev, url: `/${route}` },
      { revision: rev, url: `/${route}/` }
    ];
  });

  const stageManifest = [
    { revision: homeRev, url: "index.html" },
    { revision: homeRev, url: "/" },
    ...routeEntries
  ];
  const prevManifest = [
    { revision: prevHomeRev, url: "index.html" },
    { revision: prevHomeRev, url: "/" }
  ];

  fs.writeFileSync(path.join(stageDir, "sw.js"), `self.__WB_MANIFEST=${JSON.stringify(stageManifest)};`, "utf8");
  fs.writeFileSync(path.join(prevDir, "sw.js"), `self.__WB_MANIFEST=${JSON.stringify(prevManifest)};`, "utf8");

  return { distDir, stageDir, prevDir, prevHomeRev };
}

function runGuard(stageDir, distDir, prevDir) {
  return spawnSync(process.execPath, [guard, stageDir, distDir, prevDir], {
    encoding: "utf8",
    env: {
      ...process.env,
      SEMEAR_PYTHON: resolvePython()
    }
  });
}

test("valid stage passes; replacing home, stale precache revision, or unauthorized report fails", () => {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), "semear-guard-"));
  try {
    const { distDir, stageDir, prevDir, prevHomeRev } = createFixture(baseDir);

    const passRun = runGuard(stageDir, distDir, prevDir);
    assert.equal(passRun.status, 0, passRun.stderr || passRun.stdout);

    // 1. Replacing prerendered home with empty app-shell must fail
    fs.copyFileSync(path.join(stageDir, "app-shell.html"), path.join(stageDir, "index.html"));
    let failRun = runGuard(stageDir, distDir, prevDir);
    assert.notEqual(failRun.status, 0);
    assert.match(failRun.stderr, /home differs/);
    fs.copyFileSync(path.join(distDir, "index.html"), path.join(stageDir, "index.html"));

    // 2. Stale index.html precache revision must fail
    const swPath = path.join(stageDir, "sw.js");
    const originalSw = fs.readFileSync(swPath, "utf8");
    const badIndexSw = originalSw.replace(/(\{"revision":")[^"]+(","url":"index\.html"\})/, "$1bad$2");
    fs.writeFileSync(swPath, badIndexSw, "utf8");
    failRun = runGuard(stageDir, distDir, prevDir);
    assert.notEqual(failRun.status, 0);
    assert.match(failRun.stderr, /index precache revision mismatch/);

    // 3. Home changed without changing "/" precache revision must fail
    const staleSlashSw = originalSw.replace(/(\{"revision":")[^"]+(","url":"\/"\})/, (_, a, b) => a + prevHomeRev + b);
    fs.writeFileSync(swPath, staleSlashSw, "utf8");
    failRun = runGuard(stageDir, distDir, prevDir);
    assert.notEqual(failRun.status, 0);
    assert.match(failRun.stderr, /home changed without changing slash/);
    fs.writeFileSync(swPath, originalSw, "utf8");

    // 4. Unauthorized internal report inside staging must fail documentary gate
    fs.mkdirSync(path.join(stageDir, "reports"), { recursive: true });
    fs.writeFileSync(path.join(stageDir, "reports", "internal-leak.md"), "# leak", "utf8");
    failRun = runGuard(stageDir, distDir, prevDir);
    assert.notEqual(failRun.status, 0);
    assert.match(failRun.stderr, /documentary guard failed/);
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
});
