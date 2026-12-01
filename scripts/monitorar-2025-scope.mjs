import { createReadStream, createWriteStream } from "node:fs";
import { once } from "node:events";
import { createInterface } from "node:readline";

const [path, out] = process.argv.slice(2);
if (!path || !out) throw Error("Informe o CSV MonitorAr e um caminho novo para a extração RJ.");
const reader = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
const file = createWriteStream(out, { flags: "wx", encoding: "utf8" });
await once(file, "open");
let header = true;
let lines = 0;
let rj = 0;
let voltaRedonda = 0;
const sites = new Map();
for await (const line of reader) {
  if (header) {
    if (!line.startsWith("no_fonte_dados,dh_medicao,") || !line.endsWith("id_municipio,no_municipio,sg_uf")) {
      throw Error("Cabeçalho MonitorAr inesperado.");
    }
    if (!file.write(line + "\n")) await once(file, "drain");
    header = false;
    continue;
  }
  if (!line) continue;
  lines++;
  const end = /,"(\d{7})","([^"]+)","RJ"\s*$/.exec(line);
  if (!end) continue;
  rj++;
  sites.set(end[2], (sites.get(end[2]) ?? 0) + 1);
  if (end[1] === "3306305") {
    voltaRedonda++;
    if (!file.write(line + "\n")) await once(file, "drain");
  }
}
const finish = once(file, "finish");
file.end();
await finish;
console.log(JSON.stringify({ lines, rj, voltaRedonda, rjMunicipalities: Object.fromEntries([...sites].sort()) }, null, 2));
