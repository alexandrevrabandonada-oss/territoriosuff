import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  exportReportAsCsv,
  exportReportAsJson,
  exportReportAsMarkdown,
  exportReportAsPrintableHtml,
  getEditorialDescriptor,
  type ReadingLevelKey,
  type ScientificReportDocument,
  type ScientificReportsBundle,
} from "../../lib/scientificReports";

const READING_LEVEL_LABELS: Array<{ key: ReadingLevelKey; label: string }> = [
  { key: "public", label: "Síntese para a população" },
  { key: "technical", label: "Relatório técnico" },
  { key: "methodology", label: "Documentação metodológica" },
  { key: "evidence", label: "Evidências estruturadas" },
];

export function KnowledgeCenterPanel() {
  const [bundle, setBundle] = useState<ScientificReportsBundle | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [readingLevel, setReadingLevel] = useState<ReadingLevelKey>("public");
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/data/relatorios/semear-34-scientific-reports.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: ScientificReportsBundle | null) => {
        if (!active || !json?.reports?.length) return;
        setBundle(json);
        setSelectedId(json.reports[0].id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const report: ScientificReportDocument | null =
    bundle?.reports.find((r) => r.id === selectedId) ?? bundle?.reports[0] ?? null;

  function triggerDownload(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportMessage(`Exportado localmente: ${filename}`);
  }

  function handlePrintPdf(r: ScientificReportDocument) {
    const html = exportReportAsPrintableHtml(r);
    const win = window.open("", "_blank", "noopener,noreferrer");
    if (!win) {
      triggerDownload(html, `${r.id}.print.html`, "text/html;charset=utf-8");
      setExportMessage("Pop-up bloqueado; HTML preparado para impressão/PDF foi baixado.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
    setExportMessage(`Visualização de impressão/PDF aberta para ${r.code}.`);
  }

  return (
    <section
      aria-labelledby="semear34-knowledge-center-title"
      className="min-w-0 space-y-5 rounded-3xl border border-slate-300 bg-white p-5 shadow-sm md:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          Central de Conhecimento Científico · SEMEAR 3.4
        </p>
        <h2 id="semear34-knowledge-center-title" className="text-xl font-black tracking-tight text-slate-950 md:text-2xl">
          Estudos reproduzíveis e rastreáveis aos datasets oficiais
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
          Estes estudos são gerados diretamente a partir das séries oficiais versionadas (INEA, DATASUS SIH-SUS, IBGE Censo 2022 e CNES/MS) com hash SHA-256. Permanecem identificados como <strong>rascunhos técnicos aguardando revisão científica e editorial</strong> e são separados das investigações internas.
        </p>
      </div>

      {!report ? (
        <p className="text-sm text-slate-700" role="status" aria-live="polite">
          Carregando coleção de estudos reproduzíveis da SEMEAR 3.4…
        </p>
      ) : (
        <div className="space-y-5">
          {/* Seletor de estudo */}
          <div className="grid gap-3 md:grid-cols-2">
            <label htmlFor="semear34-report-select" className="grid gap-1 text-xs font-bold text-slate-900">
              Selecionar estudo reproduzível ({bundle?.reports.length ?? 0} disponíveis)
              <select
                id="semear34-report-select"
                value={report.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-950"
              >
                {bundle?.reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.title}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-900">Nível de leitura</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Níveis de leitura do estudo">
                {READING_LEVEL_LABELS.map((lvl) => (
                  <button
                    key={lvl.key}
                    type="button"
                    aria-pressed={readingLevel === lvl.key}
                    onClick={() => setReadingLevel(lvl.key)}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      readingLevel === lvl.key
                        ? "border-emerald-900 bg-emerald-900 text-white"
                        : "border-slate-400 bg-white text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Cabeçalho epistêmico + rascunho */}
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <p className="font-black uppercase tracking-wide">
              {report.code} · {getEditorialDescriptor(report.editorialStatus).labelPt} ({report.editorialStatus}) · Classe:{" "}
              {report.epistemicClass === "exploratory_ecological"
                ? "Associação ecológica exploratória (não causal)"
                : "Análise descritiva medida"}
            </p>
            <p className="mt-1">{getEditorialDescriptor(report.editorialStatus).bannerText}</p>
            <p className="mt-1">
              <strong>Período:</strong> {report.periodAnalyzed}
            </p>
          </div>

          {/* Leitura selecionada */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-900">
            <h3 className="text-sm font-black uppercase tracking-wide text-emerald-950">
              {READING_LEVEL_LABELS.find((l) => l.key === readingLevel)?.label}
            </h3>
            <p className="mt-2">{report.readingLevels[readingLevel]}</p>
            <p className="mt-3 text-xs text-slate-700">
              <strong>Pergunta científica:</strong> {report.scientificQuestion}
            </p>
          </div>

          {/* Tabela de resultados rastreáveis */}
          <div
            className="overflow-x-auto rounded-xl border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
            tabIndex={0}
            role="region"
            aria-label={`Resultados rastreáveis do estudo ${report.code}`}
          >
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-slate-900">
                  <th className="p-2">ID</th>
                  <th className="p-2">Indicador / Métrica</th>
                  <th className="p-2">Valor observado</th>
                  <th className="p-2">Unidade</th>
                </tr>
              </thead>
              <tbody>
                {report.results.map((row) => (
                  <tr key={row.id} className="border-b border-slate-200">
                    <td className="p-2 font-mono font-bold text-slate-900">{row.id}</td>
                    <td className="p-2 font-semibold text-slate-950">{row.metric}</td>
                    <td className="p-2 font-bold text-emerald-950">{row.value}</td>
                    <td className="p-2 text-slate-700">{row.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Conclusões sustentadas, Limitações e Contraevidências */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-4 text-xs">
              <h3 className="font-black uppercase tracking-wide text-slate-950">Conclusões sustentadas pelas evidências</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-800">
                {report.supportedConclusions.map((c, i) => (
                  <li key={i}>
                    {c.statement}{" "}
                    <span className="font-mono text-emerald-900">[{c.evidenceRefs.join(", ")}]</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 text-xs">
              <h3 className="font-black uppercase tracking-wide text-slate-950">Limitações, contraevidências e explicações alternativas</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-800">
                {report.limitations.slice(0, 2).map((l, i) => <li key={`l-${i}`}>{l}</li>)}
                {report.counterevidence.slice(0, 1).map((c, i) => <li key={`c-${i}`}><strong>Contraevidência:</strong> {c}</li>)}
                {report.alternativeExplanations.slice(0, 1).map((a, i) => <li key={`a-${i}`}><strong>Explicação alternativa:</strong> {a}</li>)}
              </ul>
            </div>
          </div>

          {/* Proveniência SHA-256 + Exportações (5 formatos) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <p className="font-bold text-slate-900">Datasets e hashes SHA-256 (reprodutibilidade):</p>
            <ul className="space-y-1 font-mono text-[11px] text-slate-700">
              {report.datasetVersions.map((d) => (
                <li key={d.id} className="break-all">
                  {d.id} ({d.versionOrPeriod}) · sha256:{d.sha256}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => triggerDownload(exportReportAsMarkdown(report), `${report.id}.md`, "text/markdown;charset=utf-8")}
                className="min-h-11 rounded-xl bg-emerald-900 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                Exportar Markdown (.md)
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(exportReportAsPrintableHtml(report), `${report.id}.html`, "text/html;charset=utf-8")}
                className="min-h-11 rounded-xl border border-slate-500 bg-white px-3 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                Exportar HTML (.html)
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(exportReportAsJson(report), `${report.id}.json`, "application/json;charset=utf-8")}
                className="min-h-11 rounded-xl border border-slate-500 bg-white px-3 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                Exportar JSON (.json)
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(exportReportAsCsv(report), `${report.id}.csv`, "text/csv;charset=utf-8")}
                className="min-h-11 rounded-xl border border-slate-500 bg-white px-3 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                Exportar CSV (.csv)
              </button>
              <button
                type="button"
                onClick={() => handlePrintPdf(report)}
                className="min-h-11 rounded-xl border border-emerald-900 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
              >
                Imprimir / Salvar PDF
              </button>
              <Link
                to="/investigacao"
                className="min-h-11 inline-flex items-center rounded-xl border border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-900 underline"
              >
                Reproduzir na Bancada Científica
              </Link>
            </div>
            {exportMessage && (
              <p role="status" aria-live="polite" className="font-semibold text-emerald-900">
                {exportMessage}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
