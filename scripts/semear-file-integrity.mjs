import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, lstat, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

async function paths(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await paths(target));
    else if (entry.isFile()) files.push(target);
    else throw new Error("Unexpected filesystem entry: " + target);
  }
  return files;
}

async function inventory(root) {
  const targets = await paths(root);
  const files = [];
  for (let offset = 0; offset < targets.length; offset += 32) {
    const batch = await Promise.all(targets.slice(offset, offset + 32).map(async target => {
      const { size: bytes } = await lstat(target);
      const hash = createHash("sha256");
      if (bytes < 1024 * 1024) hash.update(await readFile(target));
      else for await (const chunk of createReadStream(target)) hash.update(chunk);
      return { path: path.relative(root, target).split(path.sep).join("/"), bytes, sha256: hash.digest("hex") };
    }));
    files.push(...batch);
  }
  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

const [mode, directory, manifest] = process.argv.slice(2);
if (!["create", "verify"].includes(mode) || !directory || !manifest) {
  throw new Error("Usage: node semear-file-integrity.mjs create|verify DIRECTORY MANIFEST");
}
const root = path.resolve(directory);
const destination = path.resolve(manifest);
const relative = path.relative(root, destination);
if (!relative || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative))) {
  throw new Error("Manifest must be outside the inventoried directory");
}
const result = { version: 1, files: await inventory(root) };
if (mode === "create") {
  await writeFile(destination, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
} else {
  const expected = JSON.parse(await readFile(destination, "utf8"));
  if (JSON.stringify(expected) !== JSON.stringify(result)) throw new Error("Inventory differs from the manifest");
}
console.log(JSON.stringify({ mode, files: result.files.length }));
