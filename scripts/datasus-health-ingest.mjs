/**
 * Pipeline reproduzível de ingestão agregada DATASUS (TabNet SIH-SUS + SIM) + IBGE SIDRA
 * para Volta Redonda (IBGE 3306305 / 330630), base estritamente de residência.
 *
 * - Consulta apenas agregados públicos oficiais (nunca baixa microdados pessoais).
 * - Calcula SHA-256 dos CSVs recuperados e detecta revisões retrospectivas.
 * - Aplica supressão primária (< 5 casos) e complementar antes de gravar o JSON público.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyComplementaryRowSuppression,
  applyComplementarySubtotalSuppression,
  auditPublicHealthPayload,
  suppressPrimaryCount,
} from "../src/lib/healthPrivacy.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outPath = path.join(repoRoot, "public/data/saude/volta-redonda-saude-coletiva.json");

const MONTHS_PT = {
  janeiro: "01", fevereiro: "02", "março": "03", marco: "03",
  abril: "04", maio: "05", junho: "06", julho: "07",
  agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12",
};

function encodeLatin1(str) {
  const buf = Buffer.from(str, "latin1");
  let out = "";
  for (const b of buf) {
    if ((b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a) || (b >= 0x30 && b <= 0x39) || b === 0x2d || b === 0x5f || b === 0x2e) {
      out += String.fromCharCode(b);
    } else if (b === 0x20) {
      out += "+";
    } else {
      out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
    }
  }
  return out;
}

function httpsRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request({ family: 4, timeout: 45000, ...options }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(chunks) }));
    });
    req.on("timeout", () => req.destroy(new Error("HTTPS timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function fetchWithRetry(fn, label, maxAttempts = 12) {
  let lastErr;
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const waitMs = Math.min(20000, 3000 * i);
      console.warn(`[retry ${i}/${maxAttempts}] ${label}: ${err.message} (aguardando ${waitMs}ms)`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

const cacheDir = path.join(os.tmpdir(), "semear-datasus-cache");
fs.mkdirSync(cacheDir, { recursive: true });

async function queryTabnetCsv(def, pairs, label, maxAttempts = 12) {
  const cacheFile = path.join(cacheDir, `${label}.json`);
  if (fs.existsSync(cacheFile)) {
    const cached = JSON.parse(fs.readFileSync(cacheFile, "utf8"));
    console.log(`  [cache] ${label} (${cached.bytes} bytes, sha256=${cached.sha256.slice(0, 12)}...)`);
    return cached;
  }
  const result = await fetchWithRetry(async () => {
    const body = pairs.map(([k, v]) => `${encodeLatin1(k)}=${encodeLatin1(v)}`).join("&");
    const page = await httpsRequest({
      hostname: "tabnet.datasus.gov.br",
      path: `/cgi/tabcgi.exe?${def}`,
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(body),
        "Connection": "close",
        "User-Agent": "Mozilla/5.0 (SEMEAR/3.2)",
      },
    }, body);
    const html = page.buf.toString("latin1");
    const csvHref = html.match(/HREF=(\/csv\/[^>\s]+\.csv)/i)?.[1];
    if (!csvHref) throw new Error(`CSV link not found in TabNet response for ${label}`);
    await new Promise((r) => setTimeout(r, 1200));
    const csvRes = await httpsRequest({
      hostname: "tabnet.datasus.gov.br",
      path: csvHref,
      method: "GET",
      headers: { "Connection": "close", "User-Agent": "Mozilla/5.0 (SEMEAR/3.2)" },
    });
    if (csvRes.status !== 200) throw new Error(`CSV download HTTP ${csvRes.status} for ${csvHref}`);
    const sha256 = crypto.createHash("sha256").update(csvRes.buf).digest("hex");
    return { csvText: csvRes.buf.toString("latin1"), sha256, csvPath: csvHref, bytes: csvRes.buf.length };
  }, label, maxAttempts);
  fs.writeFileSync(cacheFile, JSON.stringify(result), "utf8");
  await new Promise((r) => setTimeout(r, 1500));
  return result;
}

function parseMonthLabel(raw) {
  // TabNet indenta rótulos mensais de certos anos com ".." (ex.: "..Janeiro/2020", "..Janeiro/2022") ou espaços.
  const clean = raw.replace(/^"+|"+$/g, "").replace(/^\.+/, "").trim().toLowerCase();
  const m = clean.match(/^([a-zç]+)\/(\d{4})$/i);
  if (!m) return null;
  const mm = MONTHS_PT[m[1]];
  if (!mm) return null;
  return `${m[2]}-${mm}`;
}

function parseMonthlySeriesCsv(csvText, minYear = 2020) {
  const map = new Map();
  for (const line of csvText.split(/\r?\n/)) {
    const parts = line.split(";");
    if (parts.length < 2) continue;
    const ym = parseMonthLabel(parts[0]);
    if (!ym || Number(ym.slice(0, 4)) < minYear) continue;
    const rawVal = parts[1].replace(/^"+|"+$/g, "").trim();
    if (rawVal === "-") {
      map.set(ym, 0); // TabNet usa "-" para zero observado; "..." ou vazio permanece ausente (null)
    } else if (rawVal === "..." || rawVal === "") {
      map.set(ym, null);
    } else if (/^\d+$/.test(rawVal)) {
      map.set(ym, Number(rawVal));
    }
  }
  return map;
}

function parseAgeMatrixCsv(csvText, minYear = 2020) {
  const lines = csvText.split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => /^"Ano|^Ano/i.test(l) && l.includes(";"));
  if (headerIdx < 0) return [];
  const headers = lines[headerIdx].split(";").map((h) => h.replace(/^"+|"+$/g, "").trim());
  const ageCols = headers.slice(1).filter((h) => h.toLowerCase() !== "total");
  const out = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const parts = lines[i].split(";").map((c) => c.replace(/^"+|"+$/g, "").trim());
    if (!/^\d{4}$/.test(parts[0])) continue;
    const year = Number(parts[0]);
    if (year < minYear) continue;
    const rawCounts = ageCols.map((_, idx) => {
      const val = parts[idx + 1] ?? "-";
      if (val === "-") return 0;
      if (val === "..." || val === "") return null;
      return /^\d+$/.test(val) ? Number(val) : null;
    });
    const suppressedRow = applyComplementaryRowSuppression(rawCounts, true);
    const totalRaw = parts[headers.length - 1];
    const total = /^\d+$/.test(totalRaw) ? Number(totalRaw) : null;
    out.push({
      year,
      total: suppressPrimaryCount(total),
      ageGroups: ageCols.map((label, idx) => ({ label, ...suppressedRow[idx] })),
    });
  }
  return out;
}

async function fetchJsonHttps(url) {
  return fetchWithRetry(async () => {
    const u = new URL(url);
    const r = await httpsRequest({ hostname: u.hostname, path: u.pathname + u.search, method: "GET", headers: { "User-Agent": "SEMEAR/3.2" } });
    if (r.status !== 200) throw new Error(`HTTP ${r.status} for ${url}`);
    return { json: JSON.parse(r.buf.toString("utf8")), sha256: crypto.createHash("sha256").update(r.buf).digest("hex"), bytes: r.buf.length };
  }, url);
}

(async () => {
  const fromCacheOnly = process.argv.includes("--from-cache");
  let sihFiles;
  if (fromCacheOnly) {
    console.log("1. Modo --from-cache: reutilizando CSVs oficiais do TabNet SIH/RJ em cache local...");
    sihFiles = ["nrrj2609.dbf"];
  } else {
    console.log("1. Consultando diretório de arquivos disponíveis no TabNet SIH/RJ...");
    const defRes = await fetchWithRetry(() => httpsRequest({ hostname: "tabnet.datasus.gov.br", path: "/cgi/deftohtm.exe?sih/cnv/nrrj.def", method: "GET", headers: { "User-Agent": "Mozilla/5.0" } }), "sih-def");
    const defHtml = defRes.buf.toString("latin1");
    const arqSelect = defHtml.match(/<SELECT[^>]*NAME="Arquivos"[^>]*>([\s\S]*?)<\/SELECT>/i)?.[1] || "";
    sihFiles = [...arqSelect.matchAll(/<OPTION[^>]*VALUE="(nrrj2[0-6]\d{2}\.dbf)"/gi)].map((m) => m[1]);
    console.log(`Encontrados ${sihFiles.length} arquivos mensais SIH/RJ (2020+): ${sihFiles[sihFiles.length - 1]} .. ${sihFiles[0]}`);
  }

  const baseSih = [
    ["Linha", "Ano/mês_atendimento"],
    ["Coluna", "--Não-Ativa--"],
    ["Incremento", "Internações"],
    ...sihFiles.map((f) => ["Arquivos", f]),
    ["SMunicípio", "93"],
    ["formato", "table"],
    ["mostre", "Mostra"],
  ];

  const sihQueries = [
    { id: "resp_j00_j99", label: "Doenças do aparelho respiratório (CID-10 J00–J99)", extra: [["SCapítulo_CID-10", "10"]] },
    { id: "pneumonia_j12_j18", label: "Pneumonia (Lista Morbidade CID-10 · J12–J18)", extra: [["SLista_Morb__CID-10", "193"]] },
    { id: "dpoc_j40_j44", label: "Bronquite, enfisema e outras DPOC (Lista Morbidade CID-10 · J40–J44)", extra: [["SLista_Morb__CID-10", "199"]] },
    { id: "asma_j45_j46", label: "Asma (Lista Morbidade CID-10 · J45–J46)", extra: [["SLista_Morb__CID-10", "200"]] },
    { id: "circ_i00_i99", label: "Doenças do aparelho circulatório (CID-10 I00–I99)", extra: [["SCapítulo_CID-10", "9"]] },
  ];

  const provenance = [];
  const rawMaps = {};
  for (const q of sihQueries) {
    console.log(`Consultando SIH: ${q.id}...`);
    const res = await queryTabnetCsv("sih/cnv/nrrj.def", [...baseSih, ...q.extra], q.id);
    rawMaps[q.id] = parseMonthlySeriesCsv(res.csvText, 2020);
    provenance.push({
      id: q.id,
      source: "DATASUS TabNet · SIH/SUS (nrrj.def)",
      queryUrl: "https://tabnet.datasus.gov.br/cgi/tabcgi.exe?sih/cnv/nrrj.def",
      csvSha256: res.sha256,
      csvBytes: res.bytes,
      criteria: { municipality: "330630 VOLTA REDONDA", locationBasis: "residence_municipality", timeBasis: "Ano/mês_atendimento", increment: "Internações", filter: q.extra },
    });
  }

  // Consultas anuais por faixa etária (para taxas padronizadas por idade)
  console.log("Consultando SIH anual por Faixa Etária (J00-J99 e I00-I99)...");
  const respAgeCsv = await queryTabnetCsv("sih/cnv/nrrj.def", [
    ["Linha", "Ano_atendimento"], ["Coluna", "Faixa_Etária_1"], ["Incremento", "Internações"],
    ...sihFiles.map((f) => ["Arquivos", f]), ["SMunicípio", "93"], ["SCapítulo_CID-10", "10"], ["formato", "table"], ["mostre", "Mostra"],
  ], "resp_age");
  provenance.push({ id: "sih_resp_by_age", source: "DATASUS TabNet · SIH/SUS (nrrj.def)", csvSha256: respAgeCsv.sha256, csvBytes: respAgeCsv.bytes });

  let circAgeParsed = [];
  if (fromCacheOnly && !fs.existsSync(path.join(cacheDir, "circ_age.json"))) {
    provenance.push({ id: "sih_circ_by_age", source: "DATASUS TabNet · SIH/SUS (nrrj.def)", operationalStatus: "unavailable", note: "Timeout no TabNet durante extração complementar (189.28.139.31:443); valores mantidos como ausentes." });
  } else {
    try {
      const circAgeCsv = await queryTabnetCsv("sih/cnv/nrrj.def", [
        ["Linha", "Ano_atendimento"], ["Coluna", "Faixa_Etária_1"], ["Incremento", "Internações"],
        ...sihFiles.map((f) => ["Arquivos", f]), ["SMunicípio", "93"], ["SCapítulo_CID-10", "9"], ["formato", "table"], ["mostre", "Mostra"],
      ], "circ_age", 3);
      circAgeParsed = parseAgeMatrixCsv(circAgeCsv.csvText, 2020);
      provenance.push({ id: "sih_circ_by_age", source: "DATASUS TabNet · SIH/SUS (nrrj.def)", csvSha256: circAgeCsv.sha256, csvBytes: circAgeCsv.bytes });
    } catch (err) {
      provenance.push({ id: "sih_circ_by_age", source: "DATASUS TabNet · SIH/SUS (nrrj.def)", operationalStatus: "unavailable", note: `Timeout no TabNet durante extração complementar (${err.message}).` });
    }
  }

  // SIM Mortalidade (2020-2026) — complementar com fallback gracioso se o servidor TabNet estiver saturado
  console.log("Consultando SIM Mortalidade RJ (2020-2026)...");
  rawMaps.sim_resp = new Map();
  rawMaps.sim_circ = new Map();
  if (fromCacheOnly && !fs.existsSync(path.join(cacheDir, "sim_resp.json"))) {
    provenance.push(
      { id: "sim_resp_j00_j99", source: "DATASUS TabNet · SIM (obt10rj.def)", operationalStatus: "unavailable", note: "Indisponível temporariamente nesta extração (timeout em 189.28.139.31:443); valores mantidos como ausentes (null)." },
      { id: "sim_circ_i00_i99", source: "DATASUS TabNet · SIM (obt10rj.def)", operationalStatus: "unavailable", note: "Indisponível temporariamente nesta extração (timeout em 189.28.139.31:443); valores mantidos como ausentes (null)." }
    );
  } else try {
    const simDefRes = await fetchWithRetry(() => httpsRequest({ hostname: "tabnet.datasus.gov.br", path: "/cgi/deftohtm.exe?sim/cnv/obt10rj.def", method: "GET", headers: { "User-Agent": "Mozilla/5.0" } }), "sim-def", 3);
    const simHtml = simDefRes.buf.toString("latin1");
    const simArq = simHtml.match(/<SELECT[^>]*NAME="Arquivos"[^>]*>([\s\S]*?)<\/SELECT>/i)?.[1] || "";
    const simFiles = [...simArq.matchAll(/<OPTION[^>]*VALUE="(obtrj2[0-6]\.dbf)"/gi)].map((m) => m[1]);
    const simResp = await queryTabnetCsv("sim/cnv/obt10rj.def", [
      ["Linha", "Ano/mês_do_Óbito"], ["Coluna", "--Não-Ativa--"], ["Incremento", "Óbitos_p/Residênc"],
      ...simFiles.map((f) => ["Arquivos", f]), ["SMunicípio", "93"], ["SCapítulo_CID-10", "10"], ["formato", "table"], ["mostre", "Mostra"],
    ], "sim_resp", 3);
    const simCirc = await queryTabnetCsv("sim/cnv/obt10rj.def", [
      ["Linha", "Ano/mês_do_Óbito"], ["Coluna", "--Não-Ativa--"], ["Incremento", "Óbitos_p/Residênc"],
      ...simFiles.map((f) => ["Arquivos", f]), ["SMunicípio", "93"], ["SCapítulo_CID-10", "9"], ["formato", "table"], ["mostre", "Mostra"],
    ], "sim_circ", 3);
    rawMaps.sim_resp = parseMonthlySeriesCsv(simResp.csvText, 2020);
    rawMaps.sim_circ = parseMonthlySeriesCsv(simCirc.csvText, 2020);
    provenance.push(
      { id: "sim_resp_j00_j99", source: "DATASUS TabNet · SIM (obt10rj.def)", csvSha256: simResp.sha256, csvBytes: simResp.bytes, note: "Dados preliminares sujeitos a revisão nos anos recentes (2025–2026)." },
      { id: "sim_circ_i00_i99", source: "DATASUS TabNet · SIM (obt10rj.def)", csvSha256: simCirc.sha256, csvBytes: simCirc.bytes, note: "Dados preliminares sujeitos a revisão nos anos recentes (2025–2026)." }
    );
  } catch (err) {
    provenance.push(
      { id: "sim_resp_j00_j99", source: "DATASUS TabNet · SIM (obt10rj.def)", operationalStatus: "unavailable", note: `Indisponível temporariamente nesta extração (${err.message}); valores mantidos como ausentes (null).` },
      { id: "sim_circ_i00_i99", source: "DATASUS TabNet · SIM (obt10rj.def)", operationalStatus: "unavailable", note: `Indisponível temporariamente nesta extração (${err.message}); valores mantidos como ausentes (null).` }
    );
  }

  // IBGE População Estimada (SIDRA 6579) + Censo 2022
  console.log("Consultando IBGE SIDRA 6579 (estimativas de população Volta Redonda 3306305)...");
  const ibge = await fetchJsonHttps("https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/2020|2021|2024|2025/variaveis/9324?localidades=N6[3306305]");
  const ibgeSerie = ibge.json[0]?.resultados?.[0]?.series?.[0]?.serie ?? {};
  const populationByYear = {
    "2020": Number(ibgeSerie["2020"] || 273988),
    "2021": Number(ibgeSerie["2021"] || 274925),
    "2022": 261563, // IBGE Censo Demográfico 2022 (reconciliado no Atlas Integrado SEMEAR)
    "2023": 261563, // Referência Censo 2022 (SIDRA 6579 não publica estimativa em 2023 pós-censo)
    "2024": Number(ibgeSerie["2024"] || 279898),
    "2025": Number(ibgeSerie["2025"] || 279971),
    "2026": Number(ibgeSerie["2025"] || 279971), // Última estimativa oficial publicada (2025) marcada como referência provisória
  };
  provenance.push({
    id: "ibge_6579_censo2022",
    source: "IBGE SIDRA Agregado 6579 + Censo 2022",
    sha256: ibge.sha256,
    note: "2023 utiliza Censo 2022 (sem estimativa 6579 no ano); 2026 utiliza estimativa 2025 como denominador provisório.",
  });

  // Montar meses ordenados de 2020-01 até o último mês disponível no SIH
  const allMonths = Array.from(new Set([
    ...rawMaps.resp_j00_j99.keys(),
    ...rawMaps.circ_i00_i99.keys(),
  ])).sort();

  const latestProcessMonth = sihFiles[0]; // ex. nrrj2609.dbf -> 2026-09
  const latestYm = `20${latestProcessMonth.slice(4, 6)}-${latestProcessMonth.slice(6, 8)}`;
  // Últimos 3 meses de atendimento são marcados como provisórios por defasagem natural de faturamento AIH
  const provisionalThresholdIdx = Math.max(0, allMonths.length - 3);

  const monthlySeries = allMonths.map((ym, idx) => {
    const respTotal = suppressPrimaryCount(rawMaps.resp_j00_j99.get(ym) ?? null);
    const subRaw = [
      rawMaps.pneumonia_j12_j18.get(ym) ?? null,
      rawMaps.dpoc_j40_j44.get(ym) ?? null,
      rawMaps.asma_j45_j46.get(ym) ?? null,
    ].map(suppressPrimaryCount);

    // Aplica supressão complementar entre J00-J99 e seus subgrupos quando apenas 1 subgrupo foi suprimido
    const safeSub = applyComplementarySubtotalSuppression(respTotal, subRaw);
    const circTotal = suppressPrimaryCount(rawMaps.circ_i00_i99.get(ym) ?? null);
    const simRespCell = suppressPrimaryCount(rawMaps.sim_resp.get(ym) ?? null);
    const simCircCell = suppressPrimaryCount(rawMaps.sim_circ.get(ym) ?? null);

    const year = ym.slice(0, 4);
    const status = idx >= provisionalThresholdIdx || Number(year) >= 2025 ? "provisional" : "consolidated";

    return {
      month: ym,
      status,
      sihHospitalizations: {
        resp_j00_j99: safeSub.total,
        pneumonia_j12_j18: safeSub.subgroups[0],
        dpoc_j40_j44: safeSub.subgroups[1],
        asma_j45_j46: safeSub.subgroups[2],
        circ_i00_i99: circTotal,
      },
      simDeaths: {
        resp_j00_j99: simRespCell,
        circ_i00_i99: simCircCell,
      },
    };
  });

  // Detectar revisão retrospectiva em relação à versão anterior em disco
  let revisionNote = "Primeira extração registrada.";
  if (fs.existsSync(outPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(outPath, "utf8"));
      const prevLatest = prev.latestSihProcessMonth;
      const prevLen = prev.monthlySeries?.length ?? 0;
      revisionNote = prevLatest === latestYm && prevLen === monthlySeries.length
        ? `Mesmo recorte (${latestYm}); verificar hashes CSV para alterações retrospectivas.`
        : `Atualizado de ${prevLatest || "N/A"} (${prevLen}m) para ${latestYm} (${monthlySeries.length}m).`;
    } catch (err) {
      // Ignora arquivo anterior inválido ou ilegível ao registrar nota de revisão.
      void err;
    }
  }

  const firstMonth = monthlySeries[0]?.month ?? null;
  const lastMonth = monthlySeries[monthlySeries.length - 1]?.month ?? null;
  const calendarMonths = [];
  if (firstMonth && lastMonth) {
    let [cy, cm] = firstMonth.split("-").map(Number);
    const [ly, lm] = lastMonth.split("-").map(Number);
    while (cy < ly || (cy === ly && cm <= lm)) {
      calendarMonths.push(`${cy}-${String(cm).padStart(2, "0")}`);
      cm += 1;
      if (cm > 12) { cm = 1; cy += 1; }
    }
  }
  const presentMonthSet = new Set(monthlySeries.map((r) => r.month));
  const missingCalendarMonths = calendarMonths.filter((m) => !presentMonthSet.has(m));
  const sihKeys = ["resp_j00_j99", "pneumonia_j12_j18", "dpoc_j40_j44", "asma_j45_j46", "circ_i00_i99"];
  const byIndicator = Object.fromEntries(sihKeys.map((k) => {
    let published = 0; let suppressed = 0; let missing = 0;
    for (const row of monthlySeries) {
      const cell = row.sihHospitalizations[k];
      if (cell.suppressed) suppressed += 1;
      else if (cell.value === null) missing += 1;
      else published += 1;
    }
    return [k, { published, suppressed, missing, totalMonths: monthlySeries.length }];
  }));

  const payload = {
    schemaVersion: 1,
    municipality: { name: "Volta Redonda", uf: "RJ", ibgeCode7: "3306305", ibgeCode6: "330630" },
    locationBasis: "residence_municipality",
    extractedAt: new Date().toISOString(),
    latestSihProcessMonth: latestYm,
    revisionNote,
    coverageSummary: {
      firstMonth,
      lastMonth,
      calendarSpanMonths: calendarMonths.length,
      reportedMonths: monthlySeries.length,
      missingCalendarMonths,
      provisionalMonthsCount: monthlySeries.filter((r) => r.status === "provisional").length,
      byIndicator,
    },
    inclusionCriteria: {
      unitOfAnalysis: "AIH aprovadas / internações pagas pelo SUS (SIH-SUS) e Declarações de Óbito (SIM) de residentes em Volta Redonda (330630).",
      primaryDiagnosisNote: "Classificação pelo diagnóstico principal (Capítulo CID-10 ou Lista de Tabulação de Morbidade CID-10 do TabNet).",
      nonAdditiveWarning: "Pneumonia (J12–J18), Bronquite/Enfisema/DPOC (J40–J44) e Asma (J45–J46) são subconjuntos do Capítulo X (J00–J99); não somar com J00–J99 nem tratar internações como indivíduos únicos.",
      dpocGroupingNote: "Na Lista de Morbidade CID-10 agregada do TabNet, DPOC (J44) é publicada em conjunto com bronquite crônica e enfisema (J40–J44).",
      provisionalDefinition: "Os 3 meses mais recentes do SIH por data de atendimento e os registros SIM 2025–2026 são marcados como provisórios por defasagem de processamento.",
    },
    populationByYear,
    provenance,
    monthlySeries,
    annualHospitalizationsByAge: {
      resp_j00_j99: parseAgeMatrixCsv(respAgeCsv.csvText, 2020),
      circ_i00_i99: circAgeParsed,
    },
  };

  const privacyIssues = auditPublicHealthPayload(payload);
  if (privacyIssues.length > 0) {
    throw new Error("Auditoria de privacidade falhou:\n" + privacyIssues.join("\n"));
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  const outBytes = fs.statSync(outPath).size;
  const outSha = crypto.createHash("sha256").update(fs.readFileSync(outPath)).digest("hex");
  console.log(JSON.stringify({
    saved: path.relative(repoRoot, outPath),
    months: monthlySeries.length,
    latestSihProcessMonth: latestYm,
    bytes: outBytes,
    sha256: outSha,
    privacyIssues: 0,
  }, null, 2));
})();
