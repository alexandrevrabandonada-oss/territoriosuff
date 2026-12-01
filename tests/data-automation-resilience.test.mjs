import test from "node:test";
import assert from "node:assert/strict";

import { evaluateCandidateDatasetUpdate } from "../src/lib/dataAutomationEngine.ts";
import { buildUnifiedGovernanceOverview } from "../src/lib/unifiedScientificGovernance.ts";

test("automação de fontes preserva base íntegra diante de interrupção de rede, quebra de schema e queda anômala de registros", () => {
  const baseline = { sha256: "a".repeat(64), recordCount: 81 };
  const validSchema = (p) => (p && Array.isArray(p.rows) ? [] : ["campo rows ausente"]);

  // 1. Interrupção de rede
  const netFail = evaluateCandidateDatasetUpdate({
    datasetId: "sih-sus-volta-redonda",
    baseline,
    candidate: null,
    fetchError: "ETIMEDOUT 189.28.139.31:443",
    validateSchema: validSchema,
  });
  assert.equal(netFail.action, "preserve_baseline_reject_candidate");
  assert.equal(netFail.baselinePreserved, true);

  // 2. Quebra de schema
  const schemaFail = evaluateCandidateDatasetUpdate({
    datasetId: "sih-sus-volta-redonda",
    baseline,
    candidate: { datasetId: "sih-sus-volta-redonda", sha256: "b".repeat(64), recordCount: 81, extractedAt: "2026-12-01T00:00:00Z", payload: { broken: true } },
    validateSchema: validSchema,
  });
  assert.equal(schemaFail.action, "preserve_baseline_reject_candidate");
  assert.ok(schemaFail.anomalies.some((a) => /Quebra de schema/.test(a)));

  // 3. Resultado incompleto (queda de 81 para 50 meses)
  const incompleteFail = evaluateCandidateDatasetUpdate({
    datasetId: "sih-sus-volta-redonda",
    baseline,
    candidate: { datasetId: "sih-sus-volta-redonda", sha256: "c".repeat(64), recordCount: 50, extractedAt: "2026-12-01T00:00:00Z", payload: { rows: [] } },
    validateSchema: validSchema,
  });
  assert.equal(incompleteFail.action, "preserve_baseline_reject_candidate");
  assert.ok(incompleteFail.anomalies.some((a) => /Queda anômala/.test(a)));

  // 4. Candidato íntegro e válido vai para stage de revisão (nunca sobrescreve automaticamente)
  const okCand = evaluateCandidateDatasetUpdate({
    datasetId: "sih-sus-volta-redonda",
    baseline,
    candidate: { datasetId: "sih-sus-volta-redonda", sha256: "d".repeat(64), recordCount: 82, extractedAt: "2026-12-01T00:00:00Z", payload: { rows: [1] } },
    validateSchema: validSchema,
  });
  assert.equal(okCand.action, "stage_candidate_for_review");
  assert.equal(okCand.changed, true);
});

test("governança unificada identifica fontes atualizadas, desatualizadas e indisponíveis", () => {
  const overview = buildUnifiedGovernanceOverview(
    {
      "sih-sus-volta-redonda": { datasetId: "sih-sus-volta-redonda", version: "2026-09", sha256: "a".repeat(64), extractedAt: "2026-12-01T00:00:00Z", recordCount: 81, operationalStatus: "available" },
      "cnes-estrutura-volta-redonda": { datasetId: "cnes-estrutura-volta-redonda", version: "v2", sha256: "b".repeat(64), extractedAt: "2025-01-01T00:00:00Z", recordCount: 1227, operationalStatus: "available" },
      "inea-qualidade-ar-vr": null,
      "ibge-atlas-bairros-2022": { datasetId: "ibge-atlas-bairros-2022", version: "2022", sha256: "c".repeat(64), extractedAt: "2026-11-01T00:00:00Z", recordCount: 58, operationalStatus: "available" },
    },
    "2026-12-01T12:00:00Z"
  );
  assert.equal(overview.counts.updated, 2);
  assert.equal(overview.counts.stale, 1);
  assert.equal(overview.counts.unavailable, 1);
});
