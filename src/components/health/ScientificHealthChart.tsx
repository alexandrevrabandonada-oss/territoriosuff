import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export interface HealthSeriesCell {
  value: number | null;
  suppressed: boolean;
  suppressionReason?: string;
}

export interface HealthSeriesPoint {
  month: string;
  status: string;
  cell: HealthSeriesCell;
}

export interface ScientificHealthChartProps {
  title: string;
  subtitle: string;
  unitLabel?: string;
  sourceLabel?: string;
  periodLabel?: string;
  points: HealthSeriesPoint[];
}

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

function formatMonthPtBr(ym: string): string {
  const [y, m] = ym.split("-");
  const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const idx = Number(m) - 1;
  return idx >= 0 && idx < 12 ? `${months[idx]}/${y}` : ym;
}

function niceUpperBound(rawMax: number): number {
  if (rawMax <= 10) return 10;
  const exp = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const frac = rawMax / exp;
  const niceFrac = frac <= 1.2 ? 1.2 : frac <= 1.5 ? 1.5 : frac <= 2 ? 2 : frac <= 3 ? 3 : frac <= 5 ? 5 : 10;
  return Math.ceil(niceFrac * exp);
}

export function ScientificHealthChart({
  title,
  subtitle,
  unitLabel = "AIH aprovadas / mês",
  sourceLabel = "DATASUS/TabNet (SIH-SUS · nrrj.def) · residentes de Volta Redonda (IBGE 3306305)",
  periodLabel = "jan/2020 a set/2026 (81 meses calendário)",
  points
}: ScientificHealthChartProps) {
  const headingId = useId();
  const hatchId = useId().replace(/:/g, "");
  const chartScrollRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    let bestIdx = 0;
    let bestVal = -1;
    points.forEach((p, idx) => {
      if (typeof p.cell.value === "number" && p.cell.value > bestVal) {
        bestVal = p.cell.value;
        bestIdx = idx;
      }
    });
    return bestIdx;
  });

  const safeIndex = points.length > 0 ? Math.min(Math.max(activeIndex, 0), points.length - 1) : 0;
  const activePoint = points[safeIndex];

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el || viewMode !== "chart" || points.length === 0) return;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const ratio = (safeIndex + 0.5) / points.length;
    el.scrollLeft = Math.max(0, ratio * el.scrollWidth - el.clientWidth / 2);
  }, [safeIndex, viewMode, points.length]);

  const { maxY, ticks, consolidatedCount, provisionalCount, suppressedCount, absentCount } = useMemo(() => {
    let maxObserved = 0;
    let cons = 0;
    let prov = 0;
    let supp = 0;
    let abs = 0;
    for (const p of points) {
      if (p.cell.suppressed) supp += 1;
      else if (p.cell.value === null) abs += 1;
      else if (p.cell.value > maxObserved) maxObserved = p.cell.value;
      if (p.status === "provisional") prov += 1;
      else cons += 1;
    }
    const upper = niceUpperBound(Math.max(maxObserved, 20));
    const step = upper / 4;
    return {
      maxY: upper,
      ticks: [0, Math.round(step), Math.round(step * 2), Math.round(step * 3), upper],
      consolidatedCount: cons,
      provisionalCount: prov,
      suppressedCount: supp,
      absentCount: abs
    };
  }, [points]);

  function handleChartKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!points.length) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(points.length - 1, prev + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(points.length - 1);
    }
  }

  function exportCsv() {
    const header = "mes,situacao_registro,valor_aih,suprimido,motivo";
    const rows = points.map((p) => {
      const val = p.cell.value === null ? "" : String(p.cell.value);
      const sit = p.status === "provisional" ? "provisorio" : "consolidado";
      const mot = (p.cell.suppressionReason || "").replace(/,/g, ";");
      return `${p.month},${sit},${val},${p.cell.suppressed ? "sim" : "nao"},${mot}`;
    });
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "volta-redonda-sih-sus-serie.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // Geometry constants for SVG coordinate system
  const svgWidth = 860;
  const svgHeight = 290;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 42;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const count = Math.max(points.length, 1);
  const slotW = plotW / count;
  const barW = Math.max(3, slotW - 2.2);

  return (
    <section
      aria-labelledby={headingId}
      className="atlas-panel space-y-4 p-5 md:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="max-w-3xl">
          <h3 id={headingId} className="text-xl font-black text-slate-900">
            {title}
          </h3>
          <p className="mt-1 text-sm text-slate-700">{subtitle}</p>
          <p className="mt-1 text-xs font-semibold text-slate-700">
            <strong>Unidade:</strong> {unitLabel} · <strong>Período:</strong> {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Formato de exibição do gráfico">
          <button
            type="button"
            onClick={() => setViewMode("chart")}
            aria-pressed={viewMode === "chart"}
            className={viewMode === "chart" ? "atlas-btn-primary text-xs" : "atlas-btn-secondary text-xs"}
          >
            Gráfico científico
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            aria-pressed={viewMode === "table"}
            className={viewMode === "table" ? "atlas-btn-primary text-xs" : "atlas-btn-secondary text-xs"}
          >
            Tabela acessível
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="atlas-btn-secondary text-xs"
          >
            Baixar CSV
          </button>
        </div>
      </div>

      {viewMode === "chart" ? (
        <div className="space-y-3">
          {/* Active point keyboard/mouse readout */}
          <div
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900"
          >
            <div>
              <span className="font-semibold text-slate-700">Mês selecionado (Setas Esquerda / Direita): </span>
              <strong className="font-black text-slate-900">
                {activePoint ? formatMonthPtBr(activePoint.month) : "—"}
              </strong>
              {activePoint && (
                <span className="ml-2 font-mono font-black text-brand-primary semear-num">
                  {activePoint.cell.suppressed
                    ? "Suprimido (< 5 casos · proteção estatística)"
                    : activePoint.cell.value === null
                      ? "Dado ausente"
                      : `${fmtInt.format(activePoint.cell.value)} AIH`}
                </span>
              )}
            </div>
            {activePoint && (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-2 rounded border px-2.5 py-0.5 text-xs font-bold ${
                    activePoint.status === "provisional"
                      ? "border-amber-400 bg-amber-50 text-amber-950"
                      : "border-slate-300 bg-white text-slate-900"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={
                      activePoint.status === "provisional"
                        ? "inline-block h-2.5 w-2.5 rounded-sm border border-amber-800 bg-[repeating-linear-gradient(45deg,#9a5b00_0_2px,#fff7ed_2px_4px)]"
                        : "inline-block h-2.5 w-2.5 rounded-sm bg-[#00529b]"
                    }
                  />
                  {activePoint.status === "provisional" ? "Registro provisório (em revisão SUS)" : "Registro consolidado"}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Mês anterior na série"
                    disabled={safeIndex <= 0}
                    onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                    className="min-h-8 rounded border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                  >
                    ‹ Anterior
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo mês na série"
                    disabled={safeIndex >= points.length - 1}
                    onClick={() => setActiveIndex((prev) => Math.min(points.length - 1, prev + 1))}
                    className="min-h-8 rounded border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Próximo ›
                  </button>
                </div>
              </div>
            )}
          </div>

          <p className="text-xs font-semibold text-slate-700 sm:hidden">
            Arraste horizontalmente o gráfico para percorrer 2020–2026 ou alterne para Tabela acessível.
          </p>

          {/* Interactive SVG Canvas with sticky mobile Y-axis, horizontal scroll & non-chromatic encoding */}
          <div className="relative flex rounded-lg border border-slate-300 bg-white">
            {/* Fixed left Y-axis scale visible during horizontal scroll on mobile */}
            <div
              aria-hidden="true"
              className="w-[46px] shrink-0 border-r border-slate-200 bg-white py-3 pl-1 sm:hidden"
            >
              <svg viewBox={`0 0 ${padLeft} ${svgHeight}`} className="block h-[217.5px] w-[42px]">
                {ticks.map((t) => {
                  const y = padTop + plotH - (t / maxY) * plotH;
                  return (
                    <text
                      key={`sticky-${t}`}
                      x={padLeft - 6}
                      y={y + 4.5}
                      textAnchor="end"
                      fontSize="14"
                      fontWeight="700"
                      fill="#334155"
                    >
                      {fmtInt.format(t)}
                    </text>
                  );
                })}
                <text
                  x={13}
                  y={padTop + plotH / 2}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="700"
                  fill="#0f1e2e"
                  transform={`rotate(-90 13 ${padTop + plotH / 2})`}
                >
                  AIH / mês
                </text>
              </svg>
            </div>
            <div
              ref={chartScrollRef}
              tabIndex={0}
              role="application"
              aria-label={`${title}. Use as setas esquerda e direita para percorrer todos os meses da série.`}
              onKeyDown={handleChartKeyDown}
              className="min-w-0 flex-1 overflow-x-auto p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
            <div className="w-[645px] sm:w-auto sm:min-w-[580px]">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="block h-[217.5px] w-full sm:h-auto"
              role="img"
              aria-label={`Série temporal de ${title}, escala de 0 a ${maxY} AIH`}
            >
              <defs>
                <pattern
                  id={hatchId}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="6" height="6" fill="#fff7ed" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#9a5b00" strokeWidth="2.2" />
                </pattern>
              </defs>

              {/* Y-axis gridlines and ticks */}
              {ticks.map((t) => {
                const y = padTop + plotH - (t / maxY) * plotH;
                return (
                  <g key={t}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke={t === 0 ? "#475569" : "#dbe3ec"}
                      strokeWidth={t === 0 ? "1.5" : "1"}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11.5"
                      fontWeight="600"
                      fill="#334155"
                    >
                      {fmtInt.format(t)}
                    </text>
                  </g>
                );
              })}

              {/* Y-axis unit label */}
              <text
                x={14}
                y={padTop + plotH / 2}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#0f1e2e"
                transform={`rotate(-90 14 ${padTop + plotH / 2})`}
              >
                AIH / mês
              </text>

              {/* Y axis vertical spine */}
              <line x1={padLeft} y1={padTop} x2={padLeft} y2={padTop + plotH} stroke="#475569" strokeWidth="1.5" />

              {/* Data bars & explicit non-numeric markers */}
              {points.map((point, idx) => {
                const x = padLeft + idx * slotW + 1.1;
                const isSelected = idx === safeIndex;
                const isProvisional = point.status === "provisional";
                const val = point.cell.value;

                if (point.cell.suppressed || val === null) {
                  const markerY = padTop + plotH - 12;
                  return (
                    <g
                      key={point.month}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => setActiveIndex(idx)}
                      style={{ cursor: "pointer" }}
                    >
                      {isSelected && (
                        <rect
                          x={x - 1.5}
                          y={padTop}
                          width={barW + 3}
                          height={plotH}
                          fill="#00529b"
                          fillOpacity="0.1"
                        />
                      )}
                      <line
                        x1={x + barW / 2}
                        y1={padTop + plotH}
                        x2={x + barW / 2}
                        y2={markerY}
                        stroke="#64748b"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      <circle
                        cx={x + barW / 2}
                        cy={markerY}
                        r="3"
                        fill="#ffffff"
                        stroke={isSelected ? "#0f1e2e" : "#475569"}
                        strokeWidth="1.8"
                      />
                    </g>
                  );
                }

                const h = Math.max(2, (val / maxY) * plotH);
                const y = padTop + plotH - h;

                return (
                  <g
                    key={point.month}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                    style={{ cursor: "pointer" }}
                  >
                    {isSelected && (
                      <rect
                        x={x - 1.5}
                        y={padTop}
                        width={barW + 3}
                        height={plotH}
                        fill="#00529b"
                        fillOpacity="0.09"
                      />
                    )}
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="1.5"
                      fill={isProvisional ? `url(#${hatchId})` : "#00529b"}
                      stroke={isSelected ? "#0f1e2e" : isProvisional ? "#9a5b00" : "#00396e"}
                      strokeWidth={isSelected ? "2" : "1"}
                      strokeDasharray={isProvisional && !isSelected ? "3 1.5" : undefined}
                    />
                  </g>
                );
              })}

              {/* X-axis January year ticks */}
              {points.map((point, idx) => {
                if (!point.month.endsWith("-01") && idx !== points.length - 1) return null;
                const x = padLeft + idx * slotW + barW / 2;
                const label = point.month.endsWith("-01") ? point.month.slice(0, 4) : formatMonthPtBr(point.month);
                return (
                  <g key={`x-${point.month}`}>
                    <line x1={x} y1={padTop + plotH} x2={x} y2={padTop + plotH + 5} stroke="#475569" strokeWidth="1.2" />
                    <text
                      x={x}
                      y={padTop + plotH + 20}
                      textAnchor={idx === points.length - 1 ? "end" : "middle"}
                      fontSize="11.5"
                      fontWeight="700"
                      fill="#0f1e2e"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
            </div>
            </div>
          </div>

          {/* Explicit non-chromatic legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-800">
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className="inline-block h-3.5 w-3.5 rounded-sm border border-[#00396e] bg-[#00529b]" aria-hidden="true" />
              Consolidado ({consolidatedCount} meses)
            </span>
            <span className="inline-flex items-center gap-2 font-semibold">
              <span
                className="inline-block h-3.5 w-3.5 rounded-sm border border-dashed border-[#9a5b00]"
                style={{ backgroundImage: "repeating-linear-gradient(45deg, #9a5b00 0 2px, #fff7ed 2px 5px)" }}
                aria-hidden="true"
              />
              Provisório em revisão ({provisionalCount} meses)
            </span>
            {(suppressedCount > 0 || absentCount > 0) && (
              <span className="inline-flex items-center gap-2 font-semibold">
                <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-slate-700 bg-white" aria-hidden="true" />
                Suprimido &lt; 5 / ausente ({suppressedCount + absentCount} meses — nunca zerados)
              </span>
            )}
          </div>
        </div>
      ) : (
        <div
          className="max-h-[420px] overflow-auto rounded-lg border border-slate-300 bg-white"
          tabIndex={0}
          role="region"
          aria-label={`Tabela acessível: ${title}`}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 border-b-2 border-slate-300 bg-slate-100 text-xs font-bold text-slate-900">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">Mês</th>
                <th scope="col" className="px-3.5 py-2.5">Internações (AIH)</th>
                <th scope="col" className="px-3.5 py-2.5">Situação do registro</th>
                <th scope="col" className="px-3.5 py-2.5">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-900">
              {points.map((point) => (
                <tr key={point.month} className="hover:bg-slate-50">
                  <td className="px-3.5 py-2 font-semibold">{formatMonthPtBr(point.month)}</td>
                  <td className="px-3.5 py-2 font-mono font-bold semear-num">
                    {point.cell.suppressed
                      ? "Suprimido (< 5)"
                      : point.cell.value === null
                        ? "Ausente"
                        : fmtInt.format(point.cell.value)}
                  </td>
                  <td className="px-3.5 py-2">
                    {point.status === "provisional" ? "◧ Provisório" : "● Consolidado"}
                  </td>
                  <td className="px-3.5 py-2 text-xs text-slate-700">
                    {point.cell.suppressed ? point.cell.suppressionReason || "Proteção estatística (< 5)" : "Município de residência"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="border-t border-slate-200 pt-3 text-xs text-slate-700">
        <strong>Fonte:</strong> {sourceLabel}. AIH mede autorizações de internação hospitalar no SUS (não pessoas únicas nem rede privada).
      </p>
    </section>
  );
}
