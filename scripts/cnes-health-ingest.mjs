#!/usr/bin/env node
/**
 * Ingestão oficial e reproduzível da estrutura assistencial CNES (Ministério da Saúde)
 * para Volta Redonda (IBGE 3306305 / 330630) via API Dados Abertos do SUS.
 *
 * Produz exclusivamente dados institucionais agregados de estabelecimentos de saúde
 * (sem microdados pessoais ou telefones individuais).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outPath = path.join(repoRoot, "public/data/saude/volta-redonda-cnes-estrutura.json");

const TIPO_UNIDADE_LABEL = {
  1: "Posto de Saúde",
  2: "Centro de Saúde / Unidade Básica (UBS/UBSF)",
  4: "Policlínica",
  5: "Hospital Geral",
  7: "Hospital Especializado",
  15: "Unidade Mista",
  20: "Pronto Socorro Geral",
  21: "Pronto Socorro Especializado",
  22: "Consultório Isolado",
  36: "Clínica / Centro de Especialidade",
  39: "Unidade de Apoio Diagnose e Terapia (SADT)",
  40: "Unidade Móvel Terrestre",
  42: "Unidade Móvel de Nível Pré-Hospitalar (SAMU)",
  43: "Farmácia",
  50: "Unidade de Vigilância em Saúde",
  68: "Secretaria de Saúde",
  70: "Centro de Atenção Psicossocial (CAPS)",
  73: "Pronto Atendimento (UPA)",
};

function normNeighborhood(raw) {
  if (!raw || typeof raw !== "string") return "NÃO INFORMADO";
  return raw.trim().toUpperCase().replace(/\s+/g, " ") || "NÃO INFORMADO";
}

async function fetchCnesPage(offset, limit = 20) {
  const url = `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330630&limit=${limit}&offset=${offset}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "SEMEAR/3.3" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`CNES API HTTP ${res.status} at offset=${offset}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const json = JSON.parse(buf.toString("utf8"));
  return {
    items: Array.isArray(json.estabelecimentos) ? json.estabelecimentos : [],
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    bytes: buf.length,
  };
}

(async () => {
  const all = [];
  const pageHashes = [];
  const limit = 20;
  for (let offset = 0; offset < 4000; offset += limit) {
    const page = await fetchCnesPage(offset, limit);
    pageHashes.push({ offset, count: page.items.length, sha256: page.sha256, bytes: page.bytes });
    all.push(...page.items);
    if (page.items.length < limit) break;
  }

  const byType = new Map();
  const byNeighborhood = new Map();
  let susCount = 0;
  let hospitalCount = 0;
  let ubsCount = 0;
  let upaUrgencyCount = 0;
  let georeferencedCount = 0;

  const keyPublicFacilities = [];

  for (const e of all) {
    const tipoCode = Number(e.codigo_tipo_unidade ?? 0);
    const tipoLabel = TIPO_UNIDADE_LABEL[tipoCode] || `Outro tipo CNES (${tipoCode})`;
    const razao = String(e.nome_razao_social || "").toUpperCase();
    const isSus = Boolean(
      e.estabelecimento_faz_atendimento_ambulatorial_sus === "SIM" ||
      e.estabelecimento_possui_atendimento_hospitalar === 1 ||
      razao.includes("SECRETARIA MUNICIPAL DE SAUDE") ||
      razao.includes("MUNICIPIO DE VOLTA REDONDA") ||
      razao.includes("PREFEITURA")
    );
    if (isSus) susCount += 1;
    if (tipoCode === 5 || tipoCode === 7) hospitalCount += 1;
    if (tipoCode === 1 || tipoCode === 2) ubsCount += 1;
    if (tipoCode === 20 || tipoCode === 21 || tipoCode === 73) upaUrgencyCount += 1;

    const lat = Number(e.latitude_estabelecimento_decimo_grau);
    const lon = Number(e.longitude_estabelecimento_decimo_grau);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) > 1 && Math.abs(lon) > 1;
    if (hasCoords) georeferencedCount += 1;

    const nb = normNeighborhood(e.bairro_estabelecimento);
    const prevType = byType.get(tipoCode) || { code: tipoCode, label: tipoLabel, total: 0, susOrPublic: 0 };
    prevType.total += 1;
    if (isSus) prevType.susOrPublic += 1;
    byType.set(tipoCode, prevType);

    const prevNb = byNeighborhood.get(nb) || { neighborhood: nb, totalFacilities: 0, susOrPublic: 0, ubsOrPosto: 0, hospitalOrUrgency: 0 };
    prevNb.totalFacilities += 1;
    if (isSus) prevNb.susOrPublic += 1;
    if (tipoCode === 1 || tipoCode === 2) prevNb.ubsOrPosto += 1;
    if (tipoCode === 5 || tipoCode === 7 || tipoCode === 20 || tipoCode === 21 || tipoCode === 73) prevNb.hospitalOrUrgency += 1;
    byNeighborhood.set(nb, prevNb);

    if (isSus && (tipoCode === 5 || tipoCode === 7 || tipoCode === 20 || tipoCode === 21 || tipoCode === 73 || tipoCode === 2)) {
      keyPublicFacilities.push({
        cnes: String(e.codigo_cnes),
        name: String(e.nome_fantasia || e.nome_razao_social || "Unidade SUS").trim(),
        typeCode: tipoCode,
        typeLabel: tipoLabel,
        neighborhood: nb,
        management: e.tipo_gestao || null,
        latitude: hasCoords ? Number(lat.toFixed(6)) : null,
        longitude: hasCoords ? Number(lon.toFixed(6)) : null,
      });
    }
  }

  const payload = {
    schemaVersion: 1,
    municipality: { name: "Volta Redonda", uf: "RJ", ibgeCode7: "3306305", ibgeCode6: "330630" },
    extractedAt: new Date().toISOString(),
    source: {
      name: "Ministério da Saúde — API Dados Abertos CNES",
      endpoint: "https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330630",
      pagesFetched: pageHashes.length,
      pageHashes,
    },
    limitations: [
      "O CNES registra estabelecimentos cadastrados (públicos e privados); a presença física de unidade não equivale a capacidade de leitos ocupados ou acesso efetivo.",
      "Nomes de bairros no CNES seguem digitação administrativa do cadastro e podem divergir da malha oficial de 58 bairros do Censo IBGE 2022.",
      "Coordenadas geográficas são opcionais no CNES e podem estar ausentes ou aproximadas em parte dos cadastros.",
    ],
    summary: {
      totalFacilities: all.length,
      susOrPublicEstimated: susCount,
      ubsOrPostoCount: ubsCount,
      hospitalCount,
      upaOrProntoSocorroCount: upaUrgencyCount,
      georeferencedCount,
    },
    byType: [...byType.values()].sort((a, b) => b.total - a.total),
    byNeighborhood: [...byNeighborhood.values()].sort((a, b) => b.susOrPublic - a.susOrPublic || b.totalFacilities - a.totalFacilities),
    keyPublicFacilities: keyPublicFacilities.sort((a, b) => a.typeCode - b.typeCode || a.name.localeCompare(b.name, "pt-BR")),
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  const outSha = crypto.createHash("sha256").update(fs.readFileSync(outPath)).digest("hex");
  console.log(JSON.stringify({
    saved: path.relative(repoRoot, outPath),
    totalFacilities: all.length,
    susOrPublicEstimated: susCount,
    ubsOrPostoCount: ubsCount,
    hospitalCount,
    upaOrProntoSocorroCount: upaUrgencyCount,
    keyPublicFacilities: keyPublicFacilities.length,
    sha256: outSha,
  }, null, 2));
})();
