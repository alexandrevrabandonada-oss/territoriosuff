import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import atlasSource from "../../data/volta-redonda-atlas-integrado-2022.json";
import { PARTICULATE_TIMELINE } from "../../data/air/particulate-timeline-2020-2026";
import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../../data/volta-redonda-neighborhood-names";
import { usePortalContext } from "../../contexts/PortalContext";
import { isSonificationSupported, sonifyNumericSeries, type SonificationController } from "../../lib/dataSonification";
import { translateAtlas, type Locale } from "../../lib/i18n";
import {
  checkScientificCompatibility,
  getNeighborhoodEntityId,
  getRelatedEntities
} from "../../lib/knowledgeGraph";
import { normalizeCanonicalNeighborhood } from "../../lib/portalContextContract";
import {
  formatCsvWithProvenance,
  formatJsonWithProvenance,
  triggerSliceDownload
} from "../../lib/sliceExport";
import { compareNeighborhoods, type TerritoryAtlasRecord } from "../../lib/territorialComparison";
import { startSafeViewTransition } from "../../lib/viewTransitions";
import { CityOverviewExplorer } from "../home/CityOverviewExplorer";

type ViewFormat = "mapa" | "grafico" | "tabela";

interface AtlasExploreModeProps {
  locale: Locale;
}

const RECORDS = ((atlasSource as unknown as { neighborhoods?: TerritoryAtlasRecord[] }).neighborhoods || []).filter(
  (r) => Boolean(r.name)
);

const PRIMARY_INDICATORS: Array<{ id: string; label: string; domain: "territorio" | "ar" }> = [
  { id: "saneamento", label: "Saneamento — Rede de esgoto (%)", domain: "territorio" },
  { id: "arborizacao", label: "Arborização — Sem árvores na via (%)", domain: "territorio" },
  { id: "renda", label: "Renda nominal mediana (R$)", domain: "territorio" },
  { id: "pm10", label: "PM10 — Excedências OMS 2021 (INEA)", domain: "ar" },
  { id: "pm25", label: "PM2.5 — Excedências OMS 2021 (INEA)", domain: "ar" }
];

const SECONDARY_COMPAT_OPTIONS = [
  { id: "", label: "Nenhuma camada secundária" },
  { id: "arborizacao", label: "Arborização viária (IBGE 2022)" },
  { id: "renda", label: "Rendimento nominal mediano (IBGE 2022)" },
  { id: "sih_respiratorias", label: "Internações respiratórias SUS (SIH-SUS)" },
  { id: "uff_operacional", label: "Cobertura operacional UFF/Aurassure (%)" }
];

const fmtNum = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function computeNeighborhoodMetric(rec: TerritoryAtlasRecord, indicator: string): { value: number | null; display: string } {
  if (indicator === "arborizacao") {
    const num = rec.surroundings.counts?.v05200_v05230;
    const den = rec.surroundings.denominatorResidents;
    if (typeof num === "number" && typeof den === "number" && den > 0) {
      const val = Number(((num / den) * 100).toFixed(1));
      return { value: val, display: `${fmtNum.format(val)}%` };
    }
    return { value: null, display: "—" };
  }
  if (indicator === "renda") {
    const val = rec.income.medianMonthlyNominalBRL;
    return typeof val === "number" ? { value: val, display: `R$ ${val.toLocaleString("pt-BR")}` } : { value: null, display: "—" };
  }
  const num = (rec.sewer.householdCounts?.V00309 ?? 0) + (rec.sewer.householdCounts?.V00310 ?? 0);
  const den = rec.sewer.householdDenominator;
  if (typeof den === "number" && den > 0) {
    const val = Number(((num / den) * 100).toFixed(1));
    return { value: val, display: `${fmtNum.format(val)}%` };
  }
  return { value: null, display: "—" };
}

export function AtlasExploreMode({ locale }: AtlasExploreModeProps) {
  const { context, updateContext, buildContextualLink } = usePortalContext();
  const [viewFormat, setViewFormat] = useState<ViewFormat>("mapa");
  const [secondaryIndicator, setSecondaryIndicator] = useState<string>("");
  const [compareNeighborhood, setCompareNeighborhood] = useState<string>("Belmonte");
  const [copiedLink, setCopiedLink] = useState(false);
  const [sonifying, setSonifying] = useState(false);

  const activeBairro = normalizeCanonicalNeighborhood(context.bairro) ?? "Retiro";
  const activeIndicator = PRIMARY_INDICATORS.some((i) => i.id === context.indicador)
    ? (context.indicador as string)
    : "saneamento";
  const isAirIndicator = activeIndicator === "pm10" || activeIndicator === "pm25";

  const activeRecord = useMemo(
    () => RECORDS.find((r) => r.name === activeBairro) ?? RECORDS[0] ?? null,
    [activeBairro]
  );
  const compareRecord = useMemo(
    () => RECORDS.find((r) => r.name === compareNeighborhood) ?? RECORDS[1] ?? null,
    [compareNeighborhood]
  );

  const comparisonRows = useMemo(() => {
    if (!activeRecord || !compareRecord || activeRecord.name === compareRecord.name) return [];
    return compareNeighborhoods(activeRecord, compareRecord);
  }, [activeRecord, compareRecord]);

  const compatibility = useMemo(
    () => checkScientificCompatibility(activeIndicator, secondaryIndicator || null),
    [activeIndicator, secondaryIndicator]
  );

  const relatedGraphItems = useMemo(() => {
    const entityId = getNeighborhoodEntityId(activeBairro);
    if (!entityId) return [];
    return getRelatedEntities(entityId).slice(0, 8);
  }, [activeBairro]);

  const rankingRows = useMemo(() => {
    if (isAirIndicator) {
      const targetPollutant = activeIndicator === "pm25" ? "PM2.5" : "PM10";
      return PARTICULATE_TIMELINE.filter((r) => r.pollutant === targetPollutant)
        .sort((a, b) => a.year - b.year || a.station_name.localeCompare(b.station_name))
        .map((r) => ({
          id: `${r.year}-${r.station_id}`,
          label: `${r.year} · ${r.station_name}`,
          value: r.exceedances_who,
          display: `${r.exceedances_who} est.-dias OMS · cobertura ${fmtNum.format(r.coveragePct)}%`,
          note: r.partial ? "Ano parcial" : "Ano consolidado"
        }));
    }

    return RECORDS.map((rec) => {
      const m = computeNeighborhoodMetric(rec, activeIndicator);
      return {
        id: rec.code,
        label: rec.name,
        value: m.value ?? 0,
        display: m.display,
        note: `${(rec.population ?? 0).toLocaleString("pt-BR")} moradores`
      };
    })
      .sort((a, b) => (activeIndicator === "saneamento" ? a.value - b.value : b.value - a.value));
  }, [activeIndicator, isAirIndicator]);

  const chartSlice = useMemo(() => {
    const top10 = rankingRows.slice(0, 10);
    if (!isAirIndicator && !top10.some((r) => r.label === activeBairro)) {
      const selectedRow = rankingRows.find((r) => r.label === activeBairro);
      if (selectedRow) return [...top10, selectedRow];
    }
    return top10;
  }, [rankingRows, isAirIndicator, activeBairro]);
  const maxChartValue = useMemo(() => Math.max(1, ...chartSlice.map((r) => r.value)), [chartSlice]);
  const sonificationAvailable = typeof window !== "undefined" && isSonificationSupported();

  useEffect(() => {
    let controller: SonificationController | null = null;
    if (sonifying) {
      controller = sonifyNumericSeries(
        chartSlice.map((r) => r.value),
        { onEnd: () => setSonifying(false) }
      );
      if (!controller) setSonifying(false);
    }
    return () => controller?.stop();
  }, [sonifying, chartSlice]);

  function handleFormatSwitch(next: ViewFormat) {
    setSonifying(false);
    startSafeViewTransition(() => setViewFormat(next));
  }

  function handleCopyShareable() {
    if (typeof window === "undefined") return;
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  }

  function exportSlice(format: "csv" | "json") {
    const provenance = {
      title: `SEMEAR Atlas Vivo — ${PRIMARY_INDICATORS.find((i) => i.id === activeIndicator)?.label ?? activeIndicator}`,
      source: isAirIndicator ? "INEA Dados Abertos RJ (Radar INEA)" : "IBGE Censo Demográfico 2022",
      period: isAirIndicator ? "2020–2026" : "Referência 2022",
      unit: isAirIndicator
        ? "estação-dias acima OMS 2021"
        : activeIndicator === "renda"
          ? "R$ nominais medianos"
          : "percentual (%) sobre denominador oficial",
      limitations: isAirIndicator
        ? "Séries pontuais de 3 estações; lacunas de cobertura não significam ar limpo."
        : "Ligação à rede de esgoto não comprova tratamento de efluentes.",
      contextUrl: typeof window !== "undefined" ? window.location.href : undefined
    };

    const payloadRows = rankingRows.map((r) => ({
      recorte: r.label,
      valor: r.value,
      leitura: r.display,
      observacao: r.note
    }));

    if (format === "csv") {
      triggerSliceDownload(
        formatCsvWithProvenance(payloadRows, provenance),
        `semear-recorte-${activeIndicator}.csv`,
        "text/csv;charset=utf-8"
      );
    } else {
      triggerSliceDownload(
        formatJsonWithProvenance(payloadRows, provenance),
        `semear-recorte-${activeIndicator}.json`,
        "application/json;charset=utf-8"
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Controles coordenados de exploração */}
      <section aria-label="Controles coordenados de exploração" className="atlas-panel space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="atlas-bairro-select" className="block text-xs font-bold text-slate-900">
              Bairro selecionado (58 IBGE)
            </label>
            <select
              id="atlas-bairro-select"
              value={activeBairro}
              onChange={(e) => updateContext({ bairro: e.target.value, tema: "territorio" })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {VOLTA_REDONDA_NEIGHBORHOOD_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="atlas-indicador-select" className="block text-xs font-bold text-slate-900">
              Indicador principal
            </label>
            <select
              id="atlas-indicador-select"
              value={activeIndicator}
              onChange={(e) => updateContext({ indicador: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {PRIMARY_INDICATORS.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="atlas-compat-select" className="block text-xs font-bold text-slate-900">
              Camada para cruzamento (opcional)
            </label>
            <select
              id="atlas-compat-select"
              value={secondaryIndicator}
              onChange={(e) => setSecondaryIndicator(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {SECONDARY_COMPAT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="atlas-compare-select" className="block text-xs font-bold text-slate-900">
              Comparar {activeBairro} com
            </label>
            <select
              id="atlas-compare-select"
              value={compareNeighborhood}
              onChange={(e) => setCompareNeighborhood(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              {VOLTA_REDONDA_NEIGHBORHOOD_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Guarda de compatibilidade científica */}
        {secondaryIndicator && (
          <div
            role="status"
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              compatibility.level === "incompatible"
                ? "border-rose-700 bg-rose-50 text-rose-950"
                : compatibility.level === "caution"
                  ? "border-amber-700 bg-amber-50 text-amber-950"
                  : "border-emerald-700 bg-emerald-50 text-emerald-950"
            }`}
          >
            <strong className="block">{compatibility.title}</strong>
            <span className="mt-0.5 block">{compatibility.explanation}</span>
          </div>
        )}

        {/* Alternador Mapa / Gráfico / Tabela + Ações de compartilhamento e exportação */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <div role="tablist" aria-label="Formato de visualização do Atlas" className="flex gap-1.5">
            {(
              [
                { id: "mapa", label: translateAtlas(locale, "atlas.view.map") },
                { id: "grafico", label: translateAtlas(locale, "atlas.view.chart") },
                { id: "tabela", label: translateAtlas(locale, "atlas.view.table") }
              ] as Array<{ id: ViewFormat; label: string }>
            ).map((fmt) => {
              const selected = viewFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleFormatSwitch(fmt.id)}
                  className={`min-h-9 rounded-md border px-3.5 py-1.5 text-xs font-extrabold ${
                    selected
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-300 bg-slate-50 text-slate-900 hover:border-brand-primary"
                  }`}
                >
                  {fmt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sonificationAvailable && (
              <button
                type="button"
                onClick={() => setSonifying((v) => !v)}
                className="min-h-9 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
              >
                {sonifying ? translateAtlas(locale, "atlas.sonifyStop") : translateAtlas(locale, "atlas.sonify")}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyShareable}
              className="min-h-9 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-brand-primary hover:bg-blue-50"
            >
              {copiedLink ? "Link copiado!" : translateAtlas(locale, "atlas.copyLink")}
            </button>
            <button
              type="button"
              onClick={() => exportSlice("csv")}
              className="min-h-9 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50"
            >
              {translateAtlas(locale, "atlas.export.csv")}
            </button>
            <button
              type="button"
              onClick={() => exportSlice("json")}
              className="min-h-9 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50"
            >
              {translateAtlas(locale, "atlas.export.json")}
            </button>
          </div>
        </div>
      </section>

      {/* Palco Principal: Mapa | Gráfico | Tabela + Relacionamentos do Grafo */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {viewFormat === "mapa" && (
            <CityOverviewExplorer
              selectedNeighborhood={activeBairro}
              onSelectNeighborhood={(name) => updateContext({ bairro: name, tema: "territorio" })}
            />
          )}

          {viewFormat === "grafico" && (
            <section aria-label="Gráfico comparativo do recorte" className="atlas-panel min-w-0 space-y-3 p-4 sm:p-5">
              <h3 className="text-base font-black text-slate-900">
                {PRIMARY_INDICATORS.find((i) => i.id === activeIndicator)?.label}
              </h3>
              <div className="space-y-2.5">
                {chartSlice.map((row) => {
                  const widthPct = Math.max(4, Math.round((row.value / maxChartValue) * 100));
                  const highlighted = row.label === activeBairro;
                  return (
                    <div key={row.id} className="space-y-1 text-xs">
                      <div className="flex flex-col gap-0.5 font-bold text-slate-900 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-2">
                        <span>{row.label}</span>
                        <span className="semear-num">{row.display}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                        <div
                          className={`h-full rounded-full ${highlighted ? "bg-emerald-700" : "bg-brand-primary"}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {viewFormat === "tabela" && (
            <section aria-label="Tabela acessível do recorte" className="atlas-panel min-w-0 p-4 sm:p-5">
              <div className="w-full overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-900">
                      <th className="py-2 pr-3 font-black">Recorte</th>
                      <th className="py-2 pr-3 font-black">Leitura oficial</th>
                      <th className="hidden py-2 font-black sm:table-cell">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingRows.slice(0, 20).map((row) => (
                      <tr key={row.id} className="border-b border-slate-200 text-slate-800">
                        <td className="py-2 pr-3 font-bold text-slate-900">{row.label}</td>
                        <td className="semear-num py-2 pr-3 font-semibold">{row.display}</td>
                        <td className="hidden py-2 text-slate-700 sm:table-cell">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Comparação lado a lado quando bairro != comparado */}
          {comparisonRows.length > 0 && (
            <section aria-label="Comparação territorial entre dois bairros" className="atlas-panel min-w-0 p-4 sm:p-5">
              <h3 className="text-sm font-black text-slate-900">
                Comparação rápida: {activeBairro} vs {compareNeighborhood} (IBGE 2022)
              </h3>
              <div className="mt-2 w-full overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-900">
                      <th className="py-2 pr-2 font-bold">Indicador</th>
                      <th className="py-2 pr-2 font-bold">{activeBairro}</th>
                      <th className="py-2 font-bold">{compareNeighborhood}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonRows.slice(0, 5).map((r) => (
                      <tr key={r.id} className="border-b border-slate-200 text-slate-800">
                        <td className="py-1.5 pr-2 font-semibold">{r.label}</td>
                        <td className="semear-num py-1.5 pr-2">
                          {r.valueA === null ? "—" : r.unit === "percent" ? `${fmtNum.format(r.valueA)}%` : r.valueA.toLocaleString("pt-BR")}
                        </td>
                        <td className="semear-num py-1.5">
                          {r.valueB === null ? "—" : r.unit === "percent" ? `${fmtNum.format(r.valueB)}%` : r.valueB.toLocaleString("pt-BR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Coluna lateral: Grafo de Conhecimento de entidades ligadas ao bairro */}
        <aside aria-label="Conexões científicas do bairro" className="atlas-panel min-w-0 space-y-3 p-4 lg:col-span-4">
          <h3 className="text-sm font-black text-slate-900">
            Conexões no Grafo: {activeBairro}
          </h3>
          <p className="text-xs text-slate-700">
            Estações, datasets e estudos vinculados oficialmente ao bairro selecionado:
          </p>
          <ul className="space-y-2 text-xs">
            {relatedGraphItems.map(({ relation, entity }) => (
              <li key={`${relation.relation}-${entity.id}`} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <span className="block text-[11px] font-bold uppercase text-brand-primary">
                  {relation.label}
                </span>
                <Link to={entity.href} className="mt-0.5 block break-words font-black text-slate-900 no-underline hover:underline">
                  {entity.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-200 pt-2">
            <Link
              to={buildContextualLink("/territorios", { bairro: activeBairro, tema: "territorio" })}
              className="text-xs font-bold text-brand-primary underline"
            >
              Abrir ficha censitária completa de {activeBairro} →
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
