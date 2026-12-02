#!/usr/bin/env node
/**
 * Rotina reproduzível e não-destrutiva de auditoria/atualização incremental das fontes (SEMEAR 4.0).
 * Execução estritamente manual/sob demanda (nunca ativa cron produtivo nem deploy automático).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { evaluateCandidateDatasetUpdate } from "../src/lib/dataAutomationEngine.ts";
import { buildUnifiedGovernanceOverview } from "../src/lib/unifiedScientificGovernance.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function inspectFile(relPath) {
  const full = path.join(repoRoot, relPath);
  if (!fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  return { sha256: crypto.createHash("sha256").update(buf).digest("hex"), bytes: buf.length, text: buf.toString("utf8") };
}

const sihRaw = inspectFile("public/data/saude/volta-redonda-saude-coletiva.json");
const cnesRaw = inspectFile("public/data/saude/volta-redonda-cnes-estrutura.json");
const atlasRaw = inspectFile("src/data/volta-redonda-atlas-integrado-2022.json");
const airRaw = inspectFile("src/data/air/attention-episodes-2020-2026.ts");

const sih = sihRaw ? JSON.parse(sihRaw.text) : null;
const cnes = cnesRaw ? JSON.parse(cnesRaw.text) : null;
const atlas = atlasRaw ? JSON.parse(atlasRaw.text) : null;

const snapshots = {
  "sih-sus-volta-redonda": sih
    ? { datasetId: "sih-sus-volta-redonda", version: sih.latestSihProcessMonth || "2026-09", sha256: sihRaw.sha256, extractedAt: sih.extractedAt, recordCount: sih.monthlySeries?.length ?? 0, operationalStatus: "available" }
    : null,
  "cnes-estrutura-volta-redonda": cnes
    ? { datasetId: "cnes-estrutura-volta-redonda", version: `v${cnes.schemaVersion}`, sha256: cnesRaw.sha256, extractedAt: cnes.extractedAt, recordCount: cnes.summary?.totalFacilities ?? 0, operationalStatus: "available" }
    : null,
  "inea-qualidade-ar-vr": airRaw
    ? { datasetId: "inea-qualidade-ar-vr", version: "2020-2026", sha256: airRaw.sha256, extractedAt: "2026-11-30T00:00:00Z", recordCount: 3, operationalStatus: "available" }
    : null,
  "ibge-atlas-bairros-2022": atlas
    ? { datasetId: "ibge-atlas-bairros-2022", version: "Censo-2022", sha256: atlasRaw.sha256, extractedAt: atlas.createdAt || "2026-11-01T00:00:00Z", recordCount: atlas.neighborhoods?.length ?? 0, operationalStatus: "available" }
    : null,
};

const governance = buildUnifiedGovernanceOverview(snapshots);
const checks = [
  evaluateCandidateDatasetUpdate({
    datasetId: "sih-sus-volta-redonda",
    baseline: sihRaw ? { sha256: sihRaw.sha256, recordCount: sih?.monthlySeries?.length ?? 0 } : null,
    candidate: sihRaw ? { datasetId: "sih-sus-volta-redonda", sha256: sihRaw.sha256, recordCount: sih?.monthlySeries?.length ?? 0, extractedAt: sih?.extractedAt ?? "", payload: sih } : null,
    validateSchema: (p) => {
      const errs = [];
      if (!p || typeof p !== "object") return ["payload inválido"];
      if (!Array.isArray(p.monthlySeries)) errs.push("monthlySeries ausente");
      if (!p.coverageSummary || p.coverageSummary.missingCalendarMonths?.length !== 0) errs.push("lacunas calendário detectadas");
      return errs;
    },
  }),
  evaluateCandidateDatasetUpdate({
    datasetId: "cnes-estrutura-volta-redonda",
    baseline: cnesRaw ? { sha256: cnesRaw.sha256, recordCount: cnes?.summary?.totalFacilities ?? 0 } : null,
    candidate: cnesRaw ? { datasetId: "cnes-estrutura-volta-redonda", sha256: cnesRaw.sha256, recordCount: cnes?.summary?.totalFacilities ?? 0, extractedAt: cnes?.extractedAt ?? "", payload: cnes } : null,
    validateSchema: (p) => {
      const errs = [];
      if (!p || typeof p !== "object") return ["payload inválido"];
      if (!p.byLegalNature || typeof p.summary?.publicAdministrationCount !== "number") errs.push("classificação CONCLA ausente");
      return errs;
    },
  }),
];

console.log(JSON.stringify({ governanceCounts: governance.counts, indicatorCatalogCount: governance.indicatorCatalogCount, checks }, null, 2));
