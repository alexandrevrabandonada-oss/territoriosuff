/**
 * Motor reproduzível de atualização incremental de fontes (SEMEAR 4.0).
 * Separa coleta, validação científica e publicação; nunca substitui uma base íntegra
 * por outra incompleta, corrompida ou com quebra de schema.
 */

export interface CandidateSnapshotInput {
  datasetId: string;
  sha256: string;
  recordCount: number;
  extractedAt: string;
  payload: unknown;
}

export interface AutomationDecision {
  datasetId: string;
  action: "no_change" | "stage_candidate_for_review" | "preserve_baseline_reject_candidate";
  changed: boolean;
  baselinePreserved: boolean;
  anomalies: string[];
  previousSha256: string | null;
  candidateSha256: string | null;
}

export function evaluateCandidateDatasetUpdate(params: {
  datasetId: string;
  baseline: { sha256: string; recordCount: number } | null;
  candidate: CandidateSnapshotInput | null;
  fetchError?: string | null;
  validateSchema: (payload: unknown) => string[];
  minRecordRetentionRatio?: number;
}): AutomationDecision {
  const { datasetId, baseline, candidate, fetchError, validateSchema, minRecordRetentionRatio = 0.9 } = params;
  const anomalies: string[] = [];

  if (fetchError) {
    anomalies.push(`Interrupção ou falha na coleta oficial: ${fetchError}`);
    return {
      datasetId,
      action: "preserve_baseline_reject_candidate",
      changed: false,
      baselinePreserved: true,
      anomalies,
      previousSha256: baseline?.sha256 ?? null,
      candidateSha256: null,
    };
  }

  if (!candidate) {
    anomalies.push("Candidato ausente ou vazio.");
    return {
      datasetId,
      action: "preserve_baseline_reject_candidate",
      changed: false,
      baselinePreserved: true,
      anomalies,
      previousSha256: baseline?.sha256 ?? null,
      candidateSha256: null,
    };
  }

  const schemaErrors = validateSchema(candidate.payload);
  if (schemaErrors.length > 0) {
    anomalies.push(...schemaErrors.map((e) => `Quebra de schema: ${e}`));
  }

  if (candidate.recordCount <= 0) {
    anomalies.push("Candidato com 0 registros (resultado incompleto).");
  } else if (baseline && baseline.recordCount > 0 && candidate.recordCount < baseline.recordCount * minRecordRetentionRatio) {
    anomalies.push(
      `Queda anômala de registros (${candidate.recordCount} vs baseline ${baseline.recordCount}; mínimo exigido ${(minRecordRetentionRatio * 100).toFixed(0)}%).`
    );
  }

  if (anomalies.length > 0) {
    return {
      datasetId,
      action: "preserve_baseline_reject_candidate",
      changed: false,
      baselinePreserved: true,
      anomalies,
      previousSha256: baseline?.sha256 ?? null,
      candidateSha256: candidate.sha256,
    };
  }

  if (baseline && baseline.sha256 === candidate.sha256) {
    return {
      datasetId,
      action: "no_change",
      changed: false,
      baselinePreserved: true,
      anomalies: [],
      previousSha256: baseline.sha256,
      candidateSha256: candidate.sha256,
    };
  }

  return {
    datasetId,
    action: "stage_candidate_for_review",
    changed: true,
    baselinePreserved: true,
    anomalies: [],
    previousSha256: baseline?.sha256 ?? null,
    candidateSha256: candidate.sha256,
  };
}
