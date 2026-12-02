/**
 * Motor de produção científica reproduzível (SEMEAR 3.4).
 * Garante rastreabilidade entre resultados, hashes SHA-256 dos datasets,
 * limitações, contraevidências, explicações alternativas e múltiplos níveis de leitura.
 */

import {
  filterPubliclyExportableItems,
  getEditorialDescriptor,
  isPubliclyExportableStatus,
  type EditorialStatus,
} from "./editorialPolicy.ts";

export type ReportEditorialStatus = EditorialStatus;
export type ReportEpistemicClass = "descriptive_measured" | "exploratory_ecological";
export type ReadingLevelKey = "public" | "technical" | "methodology" | "evidence";

export { filterPubliclyExportableItems, getEditorialDescriptor, isPubliclyExportableStatus };

export interface ReportResultRow {
  id: string;
  metric: string;
  value: string;
  unit: string;
  evidenceRef: string;
}

export interface TraceableConclusion {
  statement: string;
  evidenceRefs: string[];
}

export interface ReportDatasetVersion {
  id: string;
  path: string;
  versionOrPeriod: string;
  sha256: string;
}

export interface ScientificReportDocument {
  schemaVersion: 1;
  id: string;
  code: string;
  title: string;
  editorialStatus: ReportEditorialStatus;
  epistemicClass: ReportEpistemicClass;
  generatedAt: string;
  scientificQuestion: string;
  rationale: string;
  sources: string[];
  periodAnalyzed: string;
  methodology: string[];
  parameters: Record<string, string | number | boolean>;
  results: ReportResultRow[];
  limitations: string[];
  counterevidence: string[];
  alternativeExplanations: string[];
  supportedConclusions: TraceableConclusion[];
  bibliographicReferences: string[];
  datasetVersions: ReportDatasetVersion[];
  readingLevels: {
    public: string;
    technical: string;
    methodology: string;
    evidence: string;
  };
}

export interface ScientificReportsBundle {
  schemaVersion: 1;
  generatedAt: string;
  editorialNotice: string;
  reports: ScientificReportDocument[];
}

export function validateScientificReport(report: ScientificReportDocument): string[] {
  const issues: string[] = [];
  if (!getEditorialDescriptor(report.editorialStatus)) {
    issues.push(`${report.code}: editorialStatus inválido (${String(report.editorialStatus)}).`);
  }
  if (report.editorialStatus === "published_definitive") {
    issues.push(`${report.code}: gerador automático não pode promover relatório para published_definitive.`);
  }
  if (!report.scientificQuestion.trim()) issues.push(`${report.code}: pergunta científica ausente.`);
  if (!report.rationale.trim()) issues.push(`${report.code}: fundamentação ausente.`);
  if (report.sources.length === 0) issues.push(`${report.code}: fontes ausentes.`);
  if (report.methodology.length === 0) issues.push(`${report.code}: metodologia ausente.`);
  if (report.results.length === 0) issues.push(`${report.code}: resultados ausentes.`);
  if (report.limitations.length === 0) issues.push(`${report.code}: limitações ausentes.`);
  if (report.counterevidence.length === 0) issues.push(`${report.code}: contraevidências ausentes.`);
  if (report.alternativeExplanations.length === 0) issues.push(`${report.code}: explicações alternativas ausentes.`);
  if (report.bibliographicReferences.length === 0) issues.push(`${report.code}: referências bibliográficas ausentes.`);
  if (report.datasetVersions.length === 0) issues.push(`${report.code}: versões/hashes de datasets ausentes.`);

  const resultIds = new Set(report.results.map((r) => r.id));
  for (const ds of report.datasetVersions) {
    if (!/^[0-9a-f]{64}$/i.test(ds.sha256)) {
      issues.push(`${report.code}: SHA-256 inválido em ${ds.id}.`);
    }
  }
  for (const c of report.supportedConclusions) {
    if (c.evidenceRefs.length === 0) {
      issues.push(`${report.code}: conclusão sem evidenceRefs rastreáveis.`);
    }
    for (const ref of c.evidenceRefs) {
      if (!resultIds.has(ref)) {
        issues.push(`${report.code}: conclusão referencia resultado inexistente (${ref}).`);
      }
    }
  }
  return issues;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function csvCell(raw: string): string {
  const s = String(raw ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportReportAsMarkdown(r: ScientificReportDocument): string {
  const ul = (arr: string[]) => arr.map((x) => `- ${x}`).join("\n");
  const params = Object.entries(r.parameters)
    .map(([k, v]) => `- **${k}:** ${String(v)}`)
    .join("\n");
  const rows = r.results
    .map((x) => `| \`${x.id}\` | ${x.metric} | ${x.value} | ${x.unit} | ${x.evidenceRef} |`)
    .join("\n");
  const conclusions = r.supportedConclusions
    .map((c) => `- ${c.statement} *(evidências: ${c.evidenceRefs.join(", ")})*`)
    .join("\n");
  const datasets = r.datasetVersions
    .map((d) => `- \`${d.id}\` (${d.versionOrPeriod}) · \`${d.path}\` · SHA-256 \`${d.sha256}\``)
    .join("\n");

  return [
    `# ${r.code} — ${r.title}`,
    ``,
    `- **Status Editorial:** \`${r.editorialStatus}\` *(${getEditorialDescriptor(r.editorialStatus).labelPt})*`,
    `- **Aviso Editorial:** ${getEditorialDescriptor(r.editorialStatus).bannerText}`,
    `- **Classe Epistêmica:** \`${r.epistemicClass}\``,
    `- **Período Analisado:** ${r.periodAnalyzed}`,
    `- **Gerado em:** ${r.generatedAt}`,
    ``,
    `## Síntese para a População`,
    r.readingLevels.public,
    ``,
    `## 1. Pergunta Científica`,
    r.scientificQuestion,
    ``,
    `## 2. Fundamentação`,
    r.rationale,
    ``,
    `## 3. Fontes e Hashes SHA-256 dos Datasets`,
    ul(r.sources),
    ``,
    datasets,
    ``,
    `## 4. Metodologia e Parâmetros`,
    ul(r.methodology),
    ``,
    params,
    ``,
    `## 5. Resultados Rastreáveis`,
    `| ID | Indicador / Métrica | Valor | Unidade | Referência |`,
    `| --- | --- | --- | --- | --- |`,
    rows,
    ``,
    `## 6. Conclusões Sustentadas pelas Evidências`,
    conclusions,
    ``,
    `## 7. Limitações`,
    ul(r.limitations),
    ``,
    `## 8. Contraevidências`,
    ul(r.counterevidence),
    ``,
    `## 9. Explicações Alternativas`,
    ul(r.alternativeExplanations),
    ``,
    `## 10. Referências Bibliográficas`,
    ul(r.bibliographicReferences),
    ``,
  ].join("\n");
}

export function exportReportAsCsv(r: ScientificReportDocument): string {
  const header = ["report_code", "result_id", "metric", "value", "unit", "evidence_ref", "editorial_status", "period_analyzed"];
  const lines = [
    header.join(","),
    ...r.results.map((row) =>
      [r.code, row.id, row.metric, row.value, row.unit, row.evidenceRef, r.editorialStatus, r.periodAnalyzed]
        .map(csvCell)
        .join(",")
    ),
  ];
  return lines.join("\n") + "\n";
}

export function exportReportAsJson(r: ScientificReportDocument): string {
  return JSON.stringify(r, null, 2) + "\n";
}

export function exportReportAsPrintableHtml(r: ScientificReportDocument): string {
  const li = (items: string[]) => items.map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  const tr = r.results
    .map(
      (x) =>
        `<tr><td><code>${escapeHtml(x.id)}</code></td><td>${escapeHtml(x.metric)}</td><td><strong>${escapeHtml(x.value)}</strong></td><td>${escapeHtml(x.unit)}</td><td>${escapeHtml(x.evidenceRef)}</td></tr>`
    )
    .join("");
  const concl = r.supportedConclusions
    .map((c) => `<li>${escapeHtml(c.statement)} <small>(Evidências: ${escapeHtml(c.evidenceRefs.join(", "))})</small></li>`)
    .join("");
  const dsets = r.datasetVersions
    .map((d) => `<li><code>${escapeHtml(d.id)}</code> (${escapeHtml(d.versionOrPeriod)}) — SHA-256: <code>${escapeHtml(d.sha256)}</code></li>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(r.code)} — ${escapeHtml(r.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 900px; margin: 24px auto; padding: 0 20px; line-height: 1.55; }
  h1, h2 { color: #064e3b; }
  .badge { display: inline-block; padding: 4px 10px; border: 1px solid #b45309; background: #fffbeb; color: #78350f; border-radius: 6px; font-size: 12px; font-weight: 700; }
  .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin: 14px 0; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
  th { background: #f1f5f9; }
  code { font-family: ui-monospace, monospace; font-size: 12px; word-break: break-all; }
  @media print { body { margin: 0; max-width: none; } .no-print { display: none; } }
</style>
</head>
<body>
  <p class="badge">${escapeHtml(getEditorialDescriptor(r.editorialStatus).labelPt.toUpperCase())} (${escapeHtml(r.editorialStatus)})</p>
  <h1>${escapeHtml(r.code)} — ${escapeHtml(r.title)}</h1>
  <p><strong>Período analisado:</strong> ${escapeHtml(r.periodAnalyzed)} · <strong>Classe epistêmica:</strong> ${escapeHtml(r.epistemicClass)} · <strong>Gerado em:</strong> ${escapeHtml(r.generatedAt)}</p>
  <div class="box"><h2>Síntese para a População</h2><p>${escapeHtml(r.readingLevels.public)}</p></div>
  <h2>1. Pergunta Científica</h2><p>${escapeHtml(r.scientificQuestion)}</p>
  <h2>2. Fundamentação</h2><p>${escapeHtml(r.rationale)}</p>
  <h2>3. Metodologia</h2><ul>${li(r.methodology)}</ul>
  <h2>4. Resultados Rastreáveis</h2>
  <table><thead><tr><th>ID</th><th>Indicador</th><th>Valor</th><th>Unidade</th><th>Referência</th></tr></thead><tbody>${tr}</tbody></table>
  <h2>5. Conclusões Sustentadas pelas Evidências</h2><ul>${concl}</ul>
  <h2>6. Limitações</h2><ul>${li(r.limitations)}</ul>
  <h2>7. Contraevidências</h2><ul>${li(r.counterevidence)}</ul>
  <h2>8. Explicações Alternativas</h2><ul>${li(r.alternativeExplanations)}</ul>
  <h2>9. Versões e Hashes SHA-256 dos Datasets</h2><ul>${dsets}</ul>
  <h2>10. Referências Bibliográficas</h2><ul>${li(r.bibliographicReferences)}</ul>
</body>
</html>`;
}
