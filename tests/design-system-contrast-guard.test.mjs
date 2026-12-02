import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "src");

const VALID_SHADES = new Set([
  "50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"
]);
const COLOR_RE =
  /\b(?:text|bg|border|ring|from|to|via|fill|stroke)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(\d{2,3})\b/g;

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(tsx?|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("no non-existent Tailwind shades appear anywhere in src/", () => {
  const hits = [];
  for (const file of walk(SRC)) {
    const rel = path.relative(SRC, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      COLOR_RE.lastIndex = 0;
      let match;
      while ((match = COLOR_RE.exec(line)) !== null) {
        if (!VALID_SHADES.has(match[2])) {
          hits.push(`${rel}:${idx + 1} -> ${match[0]}`);
        }
      }
    });
  }
  assert.deepEqual(hits, [], `Invalid Tailwind color shades found:\n${hits.join("\n")}`);
});

test("AirAtlasMap enforces unified high-contrast light surface without legacy dark hex backgrounds", () => {
  const mapSource = fs.readFileSync(path.join(SRC, "components/air/AirAtlasMap.tsx"), "utf8");
  assert.doesNotMatch(mapSource, /#0b2234|#061420|#0c283d/i);
  assert.match(mapSource, /bg-white/);
  assert.match(mapSource, /Dentro da referência/);
});

test("main.tsx imports design-tokens.css after index.css and defines .ui-btn", () => {
  const mainTsx = fs.readFileSync(path.join(SRC, "main.tsx"), "utf8");
  const idxPos = mainTsx.indexOf('./index.css"');
  const tokensPos = mainTsx.indexOf('./styles/design-tokens.css"');
  assert.ok(idxPos >= 0 && tokensPos > idxPos, "design-tokens.css must be imported after index.css in main.tsx");

  const tokensCss = fs.readFileSync(path.join(SRC, "styles/design-tokens.css"), "utf8");
  assert.match(tokensCss, /\.ui-btn\s*\{/);
  assert.match(tokensCss, /\.atlas-tab\s*\{/);
});
