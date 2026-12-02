export interface SliceProvenance {
  title: string;
  source: string;
  period: string;
  unit: string;
  limitations: string;
  contextUrl?: string;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatCsvWithProvenance(
  rows: Array<Record<string, string | number | boolean | null | undefined>>,
  provenance: SliceProvenance
): string {
  const lines: string[] = [
    `# SEMEAR Observatório Público (UFF) — Recorte exportável`,
    `# Titulo: ${provenance.title}`,
    `# Fonte: ${provenance.source}`,
    `# Periodo: ${provenance.period}`,
    `# Unidade: ${provenance.unit}`,
    `# Limitacoes: ${provenance.limitations}`,
    `# GeradoEm: ${new Date().toISOString()}`
  ];
  if (provenance.contextUrl) {
    lines.push(`# Contexto: ${provenance.contextUrl}`);
  }

  if (rows.length === 0) {
    return `\uFEFF${lines.join("\n")}\n`;
  }

  const headers = Object.keys(rows[0]);
  lines.push(headers.map((h) => escapeCsvCell(h)).join(","));
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(","));
  }
  return `\uFEFF${lines.join("\n")}\n`;
}

export function formatJsonWithProvenance(
  rows: Array<Record<string, unknown>>,
  provenance: SliceProvenance
): string {
  return JSON.stringify(
    {
      schema: "semear-slice-export-v1",
      generatedAt: new Date().toISOString(),
      provenance,
      count: rows.length,
      rows
    },
    null,
    2
  );
}

export function triggerSliceDownload(content: string, filename: string, mimeType: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
