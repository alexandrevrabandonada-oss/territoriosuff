export type EvidencePolarity = "supports" | "challenges" | "context";
export type TimestampBasis = "utc-window" | "label-only" | "local-time" | "unknown";
export type StatementEpistemicKind = "fact" | "hypothesis" | "interpretation";
export type EvidenceSourceQuality = "high" | "moderate" | "limited" | "unverified";

export interface InvestigationClaim {
  id: string;
  kind: StatementEpistemicKind;
  text: string;
  evidenceIds: string[];
  uncertainty: string;
  alternativeExplanations?: string;
}

export interface ClaimTraceabilityRow {
  claim: InvestigationClaim;
  linkedCount: number;
  supportsCount: number;
  challengesCount: number;
  verifiedHashCount: number;
  hasContradiction: boolean;
  unsupported: boolean;
  qualityBreakdown: Record<EvidenceSourceQuality, number>;
  hasGaps: boolean;
  gapNotes: string[];
}

export interface InvestigationEvidence {
  id: string;
  polarity: EvidencePolarity;
  statement: string;
  sourceId: string;
  sourceUrl: string;
  sourceSha256: string;
  sourceHashVerifiedAt: string | null;
  sourceQuality?: EvidenceSourceQuality;
  sourceQualityNote?: string;
  variable: string;
  unit: string;
  method: string;
  timestampBasis: TimestampBasis;
  samplingIntervalMinutes: number;
  periodStart: string;
  periodEnd: string;
  observedCount: number;
  denominator: number | null;
  denominatorDefinition: string;
}

export interface InvestigationDraft {
  schemaVersion: 1;
  id: string;
  title: string;
  question: string;
  hypothesis: string;
  synthesisNote?: string;
  createdAt: string;
  updatedAt: string;
  status: "draft";
  evidence: InvestigationEvidence[];
  claims?: InvestigationClaim[];
}

export interface TriageCriterion {
  id: string;
  label: string;
  complete: boolean;
  detail: string;
}

export interface SeriesComparison {
  comparable: boolean;
  reasons: string[];
  overlap: { start: string; end: string } | null;
}

export const INVESTIGATION_STORAGE_KEY = "semear-investigation-drafts-v1";
export const MAX_IMPORT_BYTES = 512 * 1024;
export const MAX_EVIDENCE_ITEMS = 100;

const SHA256 = /^[a-f\d]{64}$/i;
const POLARITIES = new Set<EvidencePolarity>(["supports", "challenges", "context"]);
const TIMESTAMP_BASES = new Set<TimestampBasis>(["utc-window", "label-only", "local-time", "unknown"]);
const EPISTEMIC_KINDS = new Set<StatementEpistemicKind>(["fact", "hypothesis", "interpretation"]);
const SOURCE_QUALITIES = new Set<EvidenceSourceQuality>(["high", "moderate", "limited", "unverified"]);
export const MAX_CLAIM_ITEMS = 50;
const INTERNAL_REF_PATTERN = /(?:^|\/)(?:reports\/internal|\.env(?:\.|$)|\.git(?:\/|$)|\.wrangler(?:\/|$))/i;
const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function isSafeHttpUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== "string" || !rawUrl.trim() || rawUrl.length > 2048) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    if (INTERNAL_REF_PATTERN.test(parsed.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

function hasForbiddenKeys(record: Record<string, unknown>): boolean {
  return Object.keys(record).some((key) => FORBIDDEN_OBJECT_KEYS.has(key));
}

function sanitizeEvidenceRecord(entry: Record<string, unknown>): InvestigationEvidence {
  const sourceQuality = SOURCE_QUALITIES.has(entry.sourceQuality as EvidenceSourceQuality)
    ? (entry.sourceQuality as EvidenceSourceQuality)
    : undefined;
  const sourceQualityNote = typeof entry.sourceQualityNote === "string" && entry.sourceQualityNote.trim()
    ? entry.sourceQualityNote.trim().slice(0, 300)
    : undefined;
  return {
    id: String(entry.id ?? "").trim().slice(0, 120),
    polarity: entry.polarity as EvidencePolarity,
    statement: String(entry.statement ?? "").trim().slice(0, 1000),
    sourceId: String(entry.sourceId ?? "").trim().slice(0, 120),
    sourceUrl: String(entry.sourceUrl ?? "").trim().slice(0, 2048),
    sourceSha256: String(entry.sourceSha256 ?? "").trim().toLowerCase(),
    sourceHashVerifiedAt: null,
    ...(sourceQuality ? { sourceQuality } : {}),
    ...(sourceQualityNote ? { sourceQualityNote } : {}),
    variable: String(entry.variable ?? "").trim().slice(0, 120),
    unit: String(entry.unit ?? "").trim().slice(0, 60),
    method: String(entry.method ?? "").trim().slice(0, 240),
    timestampBasis: entry.timestampBasis as TimestampBasis,
    samplingIntervalMinutes: Number(entry.samplingIntervalMinutes),
    periodStart: String(entry.periodStart ?? "").trim(),
    periodEnd: String(entry.periodEnd ?? "").trim(),
    observedCount: Number(entry.observedCount),
    denominator: entry.denominator === null ? null : Number(entry.denominator),
    denominatorDefinition: String(entry.denominatorDefinition ?? "").trim().slice(0, 300),
  };
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateEvidence(item: InvestigationEvidence, options: { requireVerifiedHash?: boolean } = {}): string[] {
  const issues: string[] = [];
  if (!item || typeof item !== "object") return ["A ficha de evidência é inválida."];
  if (!POLARITIES.has(item.polarity)) issues.push("A relação da evidência não foi informada.");
  if (typeof item.statement !== "string" || !item.statement.trim()) issues.push("Descreva a observação sem concluir causalidade.");
  if (typeof item.sourceId !== "string" || !item.sourceId.trim()) issues.push("Informe o identificador da fonte.");
  if (!isSafeHttpUrl(item.sourceUrl)) {
    issues.push("A referência precisa ser uma URL HTTP ou HTTPS pública, sem credenciais ou caminhos internos.");
  }
  if (!SHA256.test(item.sourceSha256)) issues.push("Informe um SHA-256 de 64 caracteres.");
  if (options.requireVerifiedHash !== false && (!item.sourceHashVerifiedAt || Number.isNaN(Date.parse(item.sourceHashVerifiedAt)))) {
    issues.push("O hash só é considerado comparado após conferência dos bytes selecionados; isso não autentica a origem do arquivo.");
  }
  if (typeof item.variable !== "string" || !item.variable.trim() || typeof item.unit !== "string" || !item.unit.trim() || typeof item.method !== "string" || !item.method.trim()) {
    issues.push("Variável, unidade e método são necessários para comparar séries.");
  }
  if (!TIMESTAMP_BASES.has(item.timestampBasis)) issues.push("Informe como os timestamps foram interpretados.");
  if (!Number.isInteger(item.samplingIntervalMinutes) || item.samplingIntervalMinutes <= 0) issues.push("O intervalo amostral deve ser um número positivo de minutos.");
  if (!validDate(item.periodStart) || !validDate(item.periodEnd) || item.periodStart > item.periodEnd) issues.push("O período precisa conter datas válidas em ordem crescente.");
  if (!Number.isInteger(item.observedCount) || item.observedCount < 0) issues.push("A contagem observada deve ser zero ou um inteiro positivo.");
  if (item.denominator !== null && (!Number.isInteger(item.denominator) || item.denominator <= 0)) issues.push("O denominador deve ser positivo ou permanecer explicitamente ausente.");
  if (item.denominator !== null && item.observedCount > item.denominator) issues.push("A contagem observada não pode exceder o denominador declarado.");
  if (typeof item.denominatorDefinition !== "string" || !item.denominatorDefinition.trim()) {
    issues.push(item.denominator === null
      ? "Explique por que o denominador está ausente."
      : "Descreva o que o denominador representa.");
  }
  return issues;
}

export function coverageFraction(item: InvestigationEvidence): number | null {
  if (item.denominator === null || !Number.isInteger(item.denominator) || item.denominator <= 0) return null;
  if (!Number.isInteger(item.observedCount) || item.observedCount < 0 || item.observedCount > item.denominator) return null;
  return item.observedCount / item.denominator;
}

export async function sha256Hex(bytes: BufferSource): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifySourceBytes(bytes: BufferSource, expectedSha256: string): Promise<boolean> {
  if (!SHA256.test(expectedSha256)) return false;
  return (await sha256Hex(bytes)).toLowerCase() === expectedSha256.toLowerCase();
}

export function compareEvidenceSeries(items: InvestigationEvidence[]): SeriesComparison {
  if (items.length < 2) return { comparable: false, reasons: ["São necessárias ao menos duas séries descritas."], overlap: null };
  const reasons = new Set<string>();
  const first = items[0];
  if (items.some((item) => item.variable.trim().toLowerCase() !== first.variable.trim().toLowerCase())) reasons.add("As variáveis diferem.");
  if (items.some((item) => item.unit.trim().toLowerCase() !== first.unit.trim().toLowerCase())) reasons.add("As unidades diferem; não há conversão automática.");
  if (items.some((item) => item.method.trim().toLowerCase() !== first.method.trim().toLowerCase())) reasons.add("Os métodos declarados diferem.");
  if (items.some((item) => item.samplingIntervalMinutes !== first.samplingIntervalMinutes)) reasons.add("A resolução temporal difere.");
  if (items.some((item) => item.timestampBasis !== "utc-window")) reasons.add("A equivalência temporal em janelas UTC não foi comprovada para todas as séries.");
  if (items.some((item) => item.denominator === null || !item.denominatorDefinition.trim())) reasons.add("Há série sem denominador verificável.");
  if (items.some((item) => item.denominatorDefinition.trim().toLowerCase() !== first.denominatorDefinition.trim().toLowerCase())) reasons.add("As definições dos denominadores diferem.");
  if (items.some((item) => !validDate(item.periodStart) || !validDate(item.periodEnd))) reasons.add("Há período inválido ou ausente.");

  const start = items.reduce((latest, item) => item.periodStart > latest ? item.periodStart : latest, first.periodStart);
  const end = items.reduce((earliest, item) => item.periodEnd < earliest ? item.periodEnd : earliest, first.periodEnd);
  if (start > end) reasons.add("Os períodos não se sobrepõem.");
  return { comparable: reasons.size === 0, reasons: [...reasons], overlap: start <= end ? { start, end } : null };
}

export function triageDraft(draft: InvestigationDraft): { criteria: TriageCriterion[]; nextAction: string; readyForHumanReview: boolean } {
  const hasValidReferences = draft.evidence.length > 0 && draft.evidence.every((item) => validateEvidence(item).length === 0);
  const hasSupport = draft.evidence.some((item) => item.polarity === "supports");
  const hasCounterEvidence = draft.evidence.some((item) => item.polarity === "challenges");
  const hasDocumentedCoverage = draft.evidence.length > 0 && draft.evidence.every((item) =>
    item.denominator === null ? Boolean(item.denominatorDefinition.trim()) : coverageFraction(item) !== null && Boolean(item.denominatorDefinition.trim()));
  const comparison = compareEvidenceSeries(draft.evidence);
  const criteria: TriageCriterion[] = [
    { id: "question", label: "Pergunta delimitada", complete: Boolean(draft.question.trim()), detail: "Registre uma pergunta investigável; ela não equivale a uma conclusão." },
    { id: "provenance", label: "Referências registradas e hash comparado", complete: hasValidReferences, detail: "A comparação confirma os bytes selecionados contra o SHA-256 declarado; não autentica a URL nem comprova validade científica." },
    { id: "support", label: "Evidência favorável catalogada", complete: hasSupport, detail: "Registre observações compatíveis com a hipótese de trabalho." },
    { id: "counter", label: "Contraevidência procurada", complete: hasCounterEvidence, detail: "Inclua resultados que desafiem a hipótese; ausência de contraevidência não confirma a hipótese." },
    { id: "coverage", label: "Cobertura ou ausência do denominador descrita", complete: hasDocumentedCoverage, detail: "Zero observado é distinto de dado ausente; quando o denominador é desconhecido, registre explicitamente o motivo." },
    { id: "comparability", label: "Compatibilidade temporal e metodológica avaliada", complete: draft.evidence.length >= 2, detail: comparison.comparable ? `Compatibilidade declarada para ${comparison.overlap?.start} a ${comparison.overlap?.end}; isso não é uma conclusão científica.` : comparison.reasons.join(" ") },
  ];
  const nextAction = criteria.find((criterion) => !criterion.complete)?.label ?? "Solicitar revisão humana independente";
  return { criteria, nextAction, readyForHumanReview: criteria.every((criterion) => criterion.complete) };
}

export function exportDraftForReview(draft: InvestigationDraft): string {
  return JSON.stringify({
    exportKind: "local-investigation-draft",
    publicationAuthorized: false,
    reviewStatus: "pending-human-review",
    generatedAt: new Date().toISOString(),
    draft,
    notice: "Rascunho local. Não contém conclusão científica automática e não foi autorizado para publicação.",
  }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeClaims(rawClaims: unknown, validEvidenceIds: Set<string>): InvestigationClaim[] {
  if (!Array.isArray(rawClaims)) return [];
  const out: InvestigationClaim[] = [];
  const seen = new Set<string>();
  for (const entry of rawClaims.slice(0, MAX_CLAIM_ITEMS)) {
    if (!isRecord(entry) || hasForbiddenKeys(entry)) continue;
    if (typeof entry.id !== "string" || !entry.id.trim() || seen.has(entry.id)) continue;
    if (typeof entry.text !== "string" || !entry.text.trim()) continue;
    const kind = EPISTEMIC_KINDS.has(entry.kind as StatementEpistemicKind)
      ? (entry.kind as StatementEpistemicKind)
      : "hypothesis";
    const evidenceIds = Array.isArray(entry.evidenceIds)
      ? Array.from(new Set(entry.evidenceIds.filter((id): id is string => typeof id === "string" && validEvidenceIds.has(id))))
      : [];
    const alternativeExplanations = typeof entry.alternativeExplanations === "string" && entry.alternativeExplanations.trim()
      ? entry.alternativeExplanations.trim().slice(0, 500)
      : undefined;
    seen.add(entry.id);
    out.push({
      id: entry.id.trim().slice(0, 120),
      kind,
      text: entry.text.trim().slice(0, 600),
      evidenceIds,
      uncertainty: typeof entry.uncertainty === "string" ? entry.uncertainty.trim().slice(0, 400) : "",
      ...(alternativeExplanations ? { alternativeExplanations } : {}),
    });
  }
  return out;
}

export function buildClaimTraceability(draft: InvestigationDraft): ClaimTraceabilityRow[] {
  const byId = new Map(draft.evidence.map((ev) => [ev.id, ev]));
  return (draft.claims ?? []).map((claim) => {
    const linked = claim.evidenceIds.map((id) => byId.get(id)).filter((ev): ev is InvestigationEvidence => Boolean(ev));
    const supportsCount = linked.filter((ev) => ev.polarity === "supports").length;
    const challengesCount = linked.filter((ev) => ev.polarity === "challenges").length;
    const verifiedHashCount = linked.filter((ev) => Boolean(ev.sourceHashVerifiedAt)).length;
    const hasContradiction = supportsCount > 0 && challengesCount > 0;
    const unsupported = linked.length === 0;
    const qualityBreakdown: Record<EvidenceSourceQuality, number> = {
      high: 0,
      moderate: 0,
      limited: 0,
      unverified: 0,
    };
    for (const ev of linked) {
      const q: EvidenceSourceQuality = ev.sourceQuality && SOURCE_QUALITIES.has(ev.sourceQuality) ? ev.sourceQuality : "unverified";
      qualityBreakdown[q] += 1;
    }
    const gapNotes: string[] = [];
    if (unsupported) gapNotes.push("Sem evidência vinculada.");
    if (claim.kind === "fact" && verifiedHashCount === 0) gapNotes.push("Fato observado sem hash conferido nesta sessão.");
    if (claim.kind !== "fact" && challengesCount === 0) gapNotes.push("Sem contraevidência ou teste de refutação vinculado.");
    if (hasContradiction) gapNotes.push("Contradição explícita: há evidência favorável e contraevidência vinculadas; exige revisão metodológica.");
    if (!claim.uncertainty.trim()) gapNotes.push("Incerteza ou limite metodológico não explicitado.");
    if (claim.kind !== "fact" && !claim.alternativeExplanations?.trim()) {
      gapNotes.push("Nenhuma explicação alternativa ou fator de confusão registrado.");
    }
    return {
      claim,
      linkedCount: linked.length,
      supportsCount,
      challengesCount,
      verifiedHashCount,
      hasContradiction,
      unsupported,
      qualityBreakdown,
      hasGaps: gapNotes.length > 0,
      gapNotes,
    };
  });
}

export function parseDraftStore(value: string | null): InvestigationDraft[] {
  if (!value || value.length > MAX_IMPORT_BYTES * 4) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const results: InvestigationDraft[] = [];
    for (const item of parsed) {
      if (!isRecord(item) || hasForbiddenKeys(item) || !Array.isArray(item.evidence)) continue;
      if (item.schemaVersion !== 1 || typeof item.id !== "string" || typeof item.title !== "string" ||
        typeof item.question !== "string" || typeof item.hypothesis !== "string" || item.status !== "draft") continue;
      if (item.evidence.length > MAX_EVIDENCE_ITEMS) continue;
      const sanitizedEvidence: InvestigationEvidence[] = [];
      let allValid = true;
      for (const rawEv of item.evidence) {
        if (!isRecord(rawEv) || hasForbiddenKeys(rawEv) || typeof rawEv.id !== "string" || !rawEv.id.trim()) {
          allValid = false;
          break;
        }
        const ev = sanitizeEvidenceRecord(rawEv);
        if (validateEvidence(ev, { requireVerifiedHash: false }).length > 0) {
          allValid = false;
          break;
        }
        sanitizedEvidence.push(ev);
      }
      if (!allValid) continue;
      const validIds = new Set(sanitizedEvidence.map((e) => e.id));
      const claims = sanitizeClaims(item.claims, validIds);
      const synthesisNote = typeof item.synthesisNote === "string" && item.synthesisNote.trim()
        ? item.synthesisNote.trim().slice(0, 1500)
        : undefined;
      const now = new Date().toISOString();
      results.push({
        schemaVersion: 1,
        id: item.id.slice(0, 120),
        title: item.title.slice(0, 160),
        question: item.question.slice(0, 1200),
        hypothesis: item.hypothesis.slice(0, 1200),
        ...(synthesisNote ? { synthesisNote } : {}),
        createdAt: typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt)) ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === "string" && !Number.isNaN(Date.parse(item.updatedAt)) ? item.updatedAt : now,
        status: "draft",
        evidence: sanitizedEvidence,
        ...(claims.length ? { claims } : {}),
      });
    }
    return results;
  } catch {
    return [];
  }
}

export interface DraftGapsSummary {
  supportsCount: number;
  challengesCount: number;
  contextCount: number;
  verifiedHashCount: number;
  missingDenominatorCount: number;
  contradictedClaimsCount: number;
  unsupportedClaimsCount: number;
  hasSynthesisNote: boolean;
  readyForHumanReview: boolean;
  nextAction: string;
  comparable: boolean;
}

export function summarizeDraftGaps(draft: InvestigationDraft): DraftGapsSummary {
  const triage = triageDraft(draft);
  const comparison = compareEvidenceSeries(draft.evidence);
  const traceability = buildClaimTraceability(draft);
  return {
    supportsCount: draft.evidence.filter((item) => item.polarity === "supports").length,
    challengesCount: draft.evidence.filter((item) => item.polarity === "challenges").length,
    contextCount: draft.evidence.filter((item) => item.polarity === "context").length,
    verifiedHashCount: draft.evidence.filter((item) => Boolean(item.sourceHashVerifiedAt)).length,
    missingDenominatorCount: draft.evidence.filter((item) => item.denominator === null).length,
    contradictedClaimsCount: traceability.filter((row) => row.hasContradiction).length,
    unsupportedClaimsCount: traceability.filter((row) => row.unsupported).length,
    hasSynthesisNote: Boolean(draft.synthesisNote?.trim()),
    readyForHumanReview: triage.readyForHumanReview,
    nextAction: triage.nextAction,
    comparable: comparison.comparable,
  };
}

export function exportDraftAsMarkdown(draft: InvestigationDraft): string {
  const triage = triageDraft(draft);
  const comparison = compareEvidenceSeries(draft.evidence);
  const lines = [
    `# ${draft.title.trim() || "Rascunho sem título"}`,
    "",
    "**RASCUNHO LOCAL — publicação não autorizada.**",
    "",
    "## Pergunta e hipótese de trabalho",
    `- **Pergunta:** ${draft.question.trim() || "(não preenchida)"}`,
    `- **Hipótese de trabalho:** ${draft.hypothesis.trim() || "(opcional não preenchida)"}`,
    "",
    "## Lista de verificação",
    ...triage.criteria.map((c) => `- **${c.complete ? "Concluído" : "Pendente"}:** ${c.label} — ${c.detail}`),
    `- **Próximo passo:** ${triage.nextAction}`,
    "",
    "## Evidências e contraevidências",
  ];
  if (draft.evidence.length === 0) {
    lines.push("- Nenhuma ficha registrada.");
  } else {
    for (const item of draft.evidence) {
      const fraction = coverageFraction(item);
      const coverageLabel = item.denominator === null
        ? `denominador ausente (${item.denominatorDefinition})`
        : `${item.observedCount}/${item.denominator} (${item.denominatorDefinition}; cobertura ${fraction === null ? "não calculável" : `${(fraction * 100).toFixed(1)}%`})`;
      const hashStatus = item.sourceHashVerifiedAt ? `comparado nesta sessão (${item.sourceHashVerifiedAt})` : "pendente de comparação nesta sessão";
      const qualityLabel = item.sourceQuality ? ` | Qualidade metodológica: ${item.sourceQuality}${item.sourceQualityNote ? ` (${item.sourceQualityNote})` : ""}` : "";
      lines.push(`- **[${item.polarity}]** ${item.statement} | Fonte: ${item.sourceId} (${item.sourceUrl}) | SHA-256: \`${item.sourceSha256}\` (${hashStatus})${qualityLabel} | Série: ${item.variable} (${item.unit}, ${item.method}, ${item.samplingIntervalMinutes} min, ${item.timestampBasis}, ${item.periodStart}..${item.periodEnd}) | Cobertura: ${coverageLabel}`);
    }
  }
  const traceability = buildClaimTraceability(draft);
  if (traceability.length > 0) {
    lines.push("");
    lines.push("## Afirmações, hipóteses e rastreabilidade");
    const kindLabels: Record<StatementEpistemicKind, string> = {
      fact: "Fato observado",
      hypothesis: "Hipótese",
      interpretation: "Interpretação / limitação",
    };
    for (const row of traceability) {
      const contradictionTag = row.hasContradiction ? " [CONTRADIÇÃO EXPLÍCITA]" : "";
      const altText = row.claim.alternativeExplanations ? ` | Explicações alternativas: ${row.claim.alternativeExplanations}` : "";
      const gapText = row.hasGaps ? `Lacunas: ${row.gapNotes.join(" ")}` : "Sem lacunas documentais registradas.";
      lines.push(`- **[${kindLabels[row.claim.kind]}]${contradictionTag}** ${row.claim.text} | Evidências vinculadas: ${row.linkedCount} (${row.supportsCount} favorável(is), ${row.challengesCount} contraevidência(s), ${row.verifiedHashCount} hash(es) conferido(s)) | Incerteza: ${row.claim.uncertainty || "(não declarada)"}${altText} | ${gapText}`);
    }
  }
  lines.push("");
  lines.push("## Síntese transparente e limitações");
  lines.push(draft.synthesisNote?.trim() || "(Nenhuma síntese narrativa registrada; revise contradições, explicações alternativas e lacunas antes da revisão humana.)");
  lines.push("");
  lines.push("## Comparabilidade metodológica");
  if (comparison.comparable && comparison.overlap) {
    lines.push(`Metadados compatíveis no período comum ${comparison.overlap.start} a ${comparison.overlap.end}. Compatibilidade não estabelece associação ou causalidade.`);
  } else {
    lines.push("Não comparar estas séries como equivalentes:");
    for (const reason of comparison.reasons) lines.push(`- ${reason}`);
  }
  lines.push("");
  lines.push("Rascunho local. Não contém conclusão científica automática e não foi autorizado para publicação.");
  lines.push("");
  return lines.join("\n");
}

export function importDraftFromJson(raw: string): { ok: true; draft: InvestigationDraft; warnings: string[] } | { ok: false; error: string } {
  if (typeof raw !== "string" || raw.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: "O arquivo JSON excede o limite máximo seguro de 512 KB." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "O conteúdo selecionado não é um JSON válido." };
  }
  if (!isRecord(parsed) || hasForbiddenKeys(parsed)) {
    return { ok: false, error: "Estrutura JSON inválida para rascunho de investigação." };
  }

  const candidateRaw = parsed.exportKind === "local-investigation-draft" && isRecord(parsed.draft) ? parsed.draft : parsed;
  if (hasForbiddenKeys(candidateRaw) || candidateRaw.schemaVersion !== 1 || !Array.isArray(candidateRaw.evidence)) {
    return { ok: false, error: "Versão de esquema não suportada ou lista de evidências ausente." };
  }
  if (candidateRaw.evidence.length > MAX_EVIDENCE_ITEMS) {
    return { ok: false, error: `O rascunho excede o limite de ${MAX_EVIDENCE_ITEMS} fichas de evidência.` };
  }
  if (typeof candidateRaw.title !== "string" || typeof candidateRaw.question !== "string" || typeof candidateRaw.hypothesis !== "string") {
    return { ok: false, error: "Campos obrigatórios de título, pergunta ou hipótese ausentes." };
  }

  const seenIds = new Set<string>();
  const evidence: InvestigationEvidence[] = [];
  for (const entry of candidateRaw.evidence) {
    if (!isRecord(entry) || hasForbiddenKeys(entry) || typeof entry.id !== "string" || !entry.id.trim()) {
      return { ok: false, error: "Uma das fichas de evidência não possui identificador válido." };
    }
    if (seenIds.has(entry.id)) {
      return { ok: false, error: `Evidência duplicada detectada (${entry.id}).` };
    }
    seenIds.add(entry.id);
    const ev = sanitizeEvidenceRecord(entry);
    const issues = validateEvidence(ev, { requireVerifiedHash: false });
    if (issues.length > 0) {
      return { ok: false, error: `Ficha ${entry.id} inválida: ${issues[0]}` };
    }
    evidence.push(ev);
  }

  const validIds = new Set(evidence.map((e) => e.id));
  const claims = sanitizeClaims(candidateRaw.claims, validIds);
  const synthesisNote = typeof candidateRaw.synthesisNote === "string" && candidateRaw.synthesisNote.trim()
    ? candidateRaw.synthesisNote.trim().slice(0, 1500)
    : undefined;
  const now = new Date().toISOString();
  const warnings = evidence.length > 0
    ? ["Os hashes declarados precisam ser recomparados com os arquivos locais nesta sessão."]
    : [];
  return {
    ok: true,
    draft: {
      schemaVersion: 1,
      id: typeof candidateRaw.id === "string" && candidateRaw.id.trim() ? candidateRaw.id : `imported-${Date.now()}`,
      title: candidateRaw.title.slice(0, 160),
      question: candidateRaw.question.slice(0, 1200),
      hypothesis: candidateRaw.hypothesis.slice(0, 1200),
      ...(synthesisNote ? { synthesisNote } : {}),
      createdAt: typeof candidateRaw.createdAt === "string" && !Number.isNaN(Date.parse(candidateRaw.createdAt)) ? candidateRaw.createdAt : now,
      updatedAt: now,
      status: "draft",
      evidence,
      ...(claims.length ? { claims } : {}),
    },
    warnings,
  };
}

export interface PublicSourceStatusEntry {
  sourceId: string;
  lastAttemptAt: string | null;
  lastSuccessfulAcquisitionAt: string | null;
  operationalStatus: "available" | "unavailable";
  reason: string;
  freshness: string;
  licenseStatus: string;
  redistribution: string;
}

export interface PublicSourceStatusSnapshot {
  schemaVersion: 1;
  snapshotGeneratedAt: string;
  sources: PublicSourceStatusEntry[];
}

export function parsePublicSourceStatus(value: unknown): PublicSourceStatusSnapshot | null {
  if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.snapshotGeneratedAt !== "string" || !Array.isArray(value.sources)) {
    return null;
  }
  const sources: PublicSourceStatusEntry[] = [];
  for (const item of value.sources) {
    if (!isRecord(item) || typeof item.sourceId !== "string" || typeof item.operationalStatus !== "string") return null;
    sources.push({
      sourceId: item.sourceId,
      lastAttemptAt: typeof item.lastAttemptAt === "string" ? item.lastAttemptAt : null,
      lastSuccessfulAcquisitionAt: typeof item.lastSuccessfulAcquisitionAt === "string" ? item.lastSuccessfulAcquisitionAt : null,
      operationalStatus: item.operationalStatus === "available" ? "available" : "unavailable",
      reason: typeof item.reason === "string" ? item.reason : "unknown",
      freshness: typeof item.freshness === "string" ? item.freshness : "unknown",
      licenseStatus: typeof item.licenseStatus === "string" ? item.licenseStatus : "pending",
      redistribution: typeof item.redistribution === "string" ? item.redistribution : "not_established",
    });
  }
  return { schemaVersion: 1, snapshotGeneratedAt: value.snapshotGeneratedAt, sources };
}
