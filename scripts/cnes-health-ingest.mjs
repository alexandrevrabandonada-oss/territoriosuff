#!/usr/bin/env node
/**
 * Ingestão científica revisada (SEMEAR 3.4) da estrutura assistencial CNES (Ministério da Saúde)
 * para Volta Redonda (IBGE 3306305 / 330630) via API Dados Abertos do SUS.
 *
 * Distingue rigorosamente:
 * - Natureza jurídica CONCLA/IBGE (1xxx Administração Pública, 2xxx Empresarial Privada, 3xxx Sem Fins Lucrativos, 4xxx Pessoa Física)
 * - Situação cadastral (ativo vs desabilitado via codigo_motivo_desabilitacao_estabelecimento)
 * - Atendimento ao SUS (ambulatorial SUS, hospitalar, público vs privado/filantrópico conveniado vs privado não-SUS)
 * - Tipo de estabelecimento (separando explicitamente consultórios isolados tipo 22 da rede assistencial coletiva)
 * - Serviços de suporte declarados (centro cirúrgico, obstétrico, neonatal, apoio diagnóstico)
 * - Limitações de georreferenciamento e correspondência nominal com os 58 bairros oficiais do Censo IBGE 2022
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const outPath = path.join(repoRoot, "public/data/saude/volta-redonda-cnes-estrutura.json");
const atlasPath = path.join(repoRoot, "src/data/volta-redonda-atlas-integrado-2022.json");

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
  84: "Central de Abastecimento / Rede de Frio",
};

function normText(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function classifyLegalNature(codeRaw) {
  const code = String(codeRaw || "").trim();
  if (code.startsWith("1")) return "public_administration";
  if (code.startsWith("2")) return "private_for_profit";
  if (code.startsWith("3")) return "non_profit_philanthropic";
  if (code.startsWith("4")) return "individual_professional";
  return "unspecified";
}

async function fetchCnesPage(offset, limit = 20) {
  const url = `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330630&limit=${limit}&offset=${offset}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "SEMEAR/3.4" },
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
  const atlas = JSON.parse(fs.readFileSync(atlasPath, "utf8"));
  const ibgeNeighborhoodSet = new Set((atlas.neighborhoods || []).map((n) => normText(n.name)));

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
  const byLegalNature = {
    public_administration: 0,
    private_for_profit: 0,
    non_profit_philanthropic: 0,
    individual_professional: 0,
    unspecified: 0,
  };

  let activeCount = 0;
  let disabledCount = 0;
  let susAmbulatoryDeclaredCount = 0;
  let hospitalCareFlagCount = 0;
  let publicWithSusCount = 0;
  let privateOrNonProfitWithSusCount = 0;
  let privateNonSusCount = 0;
  let isolatedClinicCount = 0;
  let ubsCount = 0;
  let hospitalCount = 0;
  let upaUrgencyCount = 0;
  let georeferencedCount = 0;
  let exactIbgeNeighborhoodMatchCount = 0;
  let surgicalCenterCount = 0;
  let obstetricCenterCount = 0;
  let neonatalCenterCount = 0;
  let supportServiceCount = 0;

  const keyPublicFacilities = [];

  for (const e of all) {
    const tipoCode = Number(e.codigo_tipo_unidade ?? 0);
    const tipoLabel = TIPO_UNIDADE_LABEL[tipoCode] || `Outro tipo CNES (${tipoCode})`;
    const legalCategory = classifyLegalNature(e.descricao_natureza_juridica_estabelecimento);
    byLegalNature[legalCategory] += 1;

    const isDisabled = e.codigo_motivo_desabilitacao_estabelecimento !== null && e.codigo_motivo_desabilitacao_estabelecimento !== undefined && String(e.codigo_motivo_desabilitacao_estabelecimento).trim() !== "";
    if (isDisabled) disabledCount += 1;
    else activeCount += 1;

    const susAmb = e.estabelecimento_faz_atendimento_ambulatorial_sus === "SIM";
    const hospFlag = Number(e.estabelecimento_possui_atendimento_hospitalar) === 1;
    const isPublic = legalCategory === "public_administration";

    if (susAmb) susAmbulatoryDeclaredCount += 1;
    if (hospFlag) hospitalCareFlagCount += 1;
    if (isPublic) publicWithSusCount += 1;
    else if (susAmb || hospFlag) privateOrNonProfitWithSusCount += 1;
    else privateNonSusCount += 1;

    if (tipoCode === 22) isolatedClinicCount += 1;
    if (tipoCode === 1 || tipoCode === 2) ubsCount += 1;
    if (tipoCode === 5 || tipoCode === 7) hospitalCount += 1;
    if (tipoCode === 20 || tipoCode === 21 || tipoCode === 73) upaUrgencyCount += 1;

    if (Number(e.estabelecimento_possui_centro_cirurgico) === 1) surgicalCenterCount += 1;
    if (Number(e.estabelecimento_possui_centro_obstetrico) === 1) obstetricCenterCount += 1;
    if (Number(e.estabelecimento_possui_centro_neonatal) === 1) neonatalCenterCount += 1;
    if (Number(e.estabelecimento_possui_servico_apoio) === 1) supportServiceCount += 1;

    const lat = Number(e.latitude_estabelecimento_decimo_grau);
    const lon = Number(e.longitude_estabelecimento_decimo_grau);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) > 1 && Math.abs(lon) > 1;
    if (hasCoords) georeferencedCount += 1;

    const nbNorm = normText(e.bairro_estabelecimento) || "NAO INFORMADO";
    const matchesIbge = ibgeNeighborhoodSet.has(nbNorm);
    if (matchesIbge) exactIbgeNeighborhoodMatchCount += 1;

    const prevType = byType.get(tipoCode) || {
      code: tipoCode,
      label: tipoLabel,
      total: 0,
      active: 0,
      publicAdmin: 0,
      susAmbulatoryDeclared: 0,
      hospitalCareFlag: 0,
    };
    prevType.total += 1;
    if (!isDisabled) prevType.active += 1;
    if (isPublic) prevType.publicAdmin += 1;
    if (susAmb) prevType.susAmbulatoryDeclared += 1;
    if (hospFlag) prevType.hospitalCareFlag += 1;
    byType.set(tipoCode, prevType);

    const prevNb = byNeighborhood.get(nbNorm) || {
      neighborhood: nbNorm,
      matchesIbge2022Name: matchesIbge,
      totalFacilities: 0,
      isolatedClinics: 0,
      publicAdmin: 0,
      susAmbulatoryDeclared: 0,
      ubsOrPosto: 0,
      hospitalOrUrgency: 0,
    };
    prevNb.totalFacilities += 1;
    if (tipoCode === 22) prevNb.isolatedClinics += 1;
    if (isPublic) prevNb.publicAdmin += 1;
    if (susAmb) prevNb.susAmbulatoryDeclared += 1;
    if (tipoCode === 1 || tipoCode === 2) prevNb.ubsOrPosto += 1;
    if (tipoCode === 5 || tipoCode === 7 || tipoCode === 20 || tipoCode === 21 || tipoCode === 73) prevNb.hospitalOrUrgency += 1;
    byNeighborhood.set(nbNorm, prevNb);

    if ((isPublic || susAmb || hospFlag) && (tipoCode === 5 || tipoCode === 7 || tipoCode === 20 || tipoCode === 21 || tipoCode === 73 || tipoCode === 2)) {
      keyPublicFacilities.push({
        cnes: String(e.codigo_cnes),
        name: String(e.nome_fantasia || e.nome_razao_social || "Unidade de Saúde").trim(),
        typeCode: tipoCode,
        typeLabel: tipoLabel,
        legalNatureCode: e.descricao_natureza_juridica_estabelecimento || null,
        legalCategory,
        status: isDisabled ? "disabled" : "active",
        susAmbulatoryDeclared: susAmb,
        hospitalCareFlag: hospFlag,
        neighborhood: nbNorm,
        matchesIbge2022Name: matchesIbge,
        management: e.tipo_gestao || null,
        latitude: hasCoords ? Number(lat.toFixed(6)) : null,
        longitude: hasCoords ? Number(lon.toFixed(6)) : null,
        updatedAt: e.data_atualizacao || null,
      });
    }
  }

  const total = all.length || 1;
  const payload = {
    schemaVersion: 2,
    municipality: { name: "Volta Redonda", uf: "RJ", ibgeCode7: "3306305", ibgeCode6: "330630" },
    extractedAt: new Date().toISOString(),
    source: {
      name: "Ministério da Saúde — API Dados Abertos CNES",
      endpoint: "https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330630",
      pagesFetched: pageHashes.length,
      pageHashes,
    },
    methodologyNote:
      "Classificação revisada (SEMEAR 3.4): distingue natureza jurídica CONCLA/IBGE (1xxx pública, 2xxx empresarial privada, 3xxx sem fins lucrativos, 4xxx pessoa física), situação cadastral (ativo vs desabilitado), atendimento SUS ambulatorial/hospitalar declarado e separa explicitamente consultórios isolados (tipo 22) da rede assistencial coletiva. A contagem de estabelecimentos NÃO mede capacidade instalada de leitos nem acesso efetivo.",
    limitations: [
      "A quantidade de estabelecimentos cadastrados no CNES não mede capacidade assistencial efetiva, número de leitos operacionais, taxa de ocupação, equipe médica ou tempo de espera.",
      `Consultórios isolados (tipo 22) correspondem a ${isolatedClinicCount} de ${all.length} registros (${((isolatedClinicCount / total) * 100).toFixed(1)}%) e predominantemente representam consultórios privados individuais sem vínculo SUS.`,
      `Correspondência territorial nominal com os 58 bairros oficiais do Censo IBGE 2022: ${exactIbgeNeighborhoodMatchCount}/${all.length} (${((exactIbgeNeighborhoodMatchCount / total) * 100).toFixed(1)}%) coincidem exatamente; demais registros apresentam abreviações, grafias divergentes ou bairro não informado.`,
      `Georreferenciamento: ${georeferencedCount}/${all.length} (${((georeferencedCount / total) * 100).toFixed(1)}%) possuem coordenadas numéricas no cadastro, sujeitas a imprecisão cadastral.`,
      "Quantitativo detalhado de leitos SUS/não-SUS por especialidade não consta no endpoint /cnes/estabelecimentos; requer integração complementar futura de tabela de leitos CNES.",
    ],
    summary: {
      totalFacilities: all.length,
      activeFacilities: activeCount,
      disabledFacilities: disabledCount,
      // Compatibilidade com leitores 3.3 + novos campos revisados 3.4
      susOrPublicEstimated: publicWithSusCount + privateOrNonProfitWithSusCount,
      publicAdministrationCount: publicWithSusCount,
      privateOrNonProfitWithSusCount,
      privateNonSusCount,
      susAmbulatoryDeclaredCount,
      hospitalCareFlagCount,
      isolatedClinicCount,
      nonIsolatedFacilitiesCount: all.length - isolatedClinicCount,
      ubsOrPostoCount: ubsCount,
      hospitalCount,
      upaOrProntoSocorroCount: upaUrgencyCount,
      georeferencedCount,
      georeferencedPct: Number(((georeferencedCount / total) * 100).toFixed(1)),
      exactIbgeNeighborhoodMatchCount,
      exactIbgeNeighborhoodMatchPct: Number(((exactIbgeNeighborhoodMatchCount / total) * 100).toFixed(1)),
    },
    serviceIndicators: {
      surgicalCenterCount,
      obstetricCenterCount,
      neonatalCenterCount,
      supportServiceCount,
      bedCountStatus: "unavailable_in_estabelecimentos_endpoint",
    },
    byLegalNature,
    byType: [...byType.values()].sort((a, b) => b.total - a.total),
    byNeighborhood: [...byNeighborhood.values()].sort((a, b) => b.publicAdmin - a.publicAdmin || b.susAmbulatoryDeclared - a.susAmbulatoryDeclared || b.totalFacilities - a.totalFacilities),
    keyPublicFacilities: keyPublicFacilities.sort((a, b) => a.typeCode - b.typeCode || a.name.localeCompare(b.name, "pt-BR")),
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  const outSha = crypto.createHash("sha256").update(fs.readFileSync(outPath)).digest("hex");
  console.log(JSON.stringify({
    saved: path.relative(repoRoot, outPath),
    summary: payload.summary,
    byLegalNature: payload.byLegalNature,
    serviceIndicators: payload.serviceIndicators,
    sha256: outSha,
  }, null, 2));
})();
