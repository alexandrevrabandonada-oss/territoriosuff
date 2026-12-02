import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { loadIneaSummaryYear, type SummaryPayload } from "../../lib/inea/summaryLoader";
import { PARAMETERS, SITES } from "../../lib/inea/weblakesDictionary";
import {
  RADAR_EXPERIMENTAL_COMPARISON_NOTE,
  RADAR_EXPERIMENTAL_WEBLAKES_SEAL
} from "../../data/air/radar-copy";
import { useRadarReleaseMetadata } from "../../data/air/useRadarReleaseMetadata";
import { RadarEvidenceStateBlock } from "../../pages/air/radar/RadarEvidenceStateBlock";

import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow
});

export interface AirAtlasMapProps {
  stationId?: string;
  onStationChange?: (stationId: string) => void;
  year?: string;
  onYearChange?: (year: string) => void;
  pollutantId?: string;
  onPollutantChange?: (pollutantId: string) => void;
  month?: string;
  onMonthChange?: (month: string) => void;
}

const STATION_COORDINATES: Record<string, { lat: number; lng: number; desc: string }> = {
  "69": { lat: -22.517677, lng: -44.13254, desc: "Bairro residencial Belmonte, próximo à divisa municipal." },
  "70": { lat: -22.502349, lng: -44.12281, desc: "Avenida Jaraguá (Retiro), área urbana densamente habitada." },
  "71": { lat: -22.52253, lng: -44.106564, desc: "Vila Santa Cecília, região central e comercial." },
  "72": { lat: -22.4925, lng: -44.0812, desc: "Ilha das Águas Cruas, estação exclusivamente meteorológica." }
};

const MONTH_NAMES = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez"
];

function createCustomMarkerIcon(color: string, symbol: string, label: string, isSelected: boolean) {
  const size = isSelected ? 36 : 28;
  const border = isSelected ? "3px solid #0f172a" : "2px solid #ffffff";
  const shadow = isSelected
    ? "0 0 0 4px rgba(0, 93, 170, 0.35), 0 4px 10px rgba(15, 23, 42, 0.3)"
    : "0 2px 6px rgba(15, 23, 42, 0.35)";

  return new L.DivIcon({
    html: `<div style="background-color:${color};border:${border};border-radius:50%;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:900;font-size:${isSelected ? "13px" : "11px"};box-shadow:${shadow};" title="${label}">${symbol}</div>`,
    className: "custom-map-marker",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

export function AirAtlasMap({
  stationId: controlledStation,
  onStationChange,
  year: controlledYear,
  onYearChange,
  pollutantId: controlledPollutant,
  onPollutantChange,
  month: controlledMonth,
  onMonthChange
}: AirAtlasMapProps) {
  const releaseMetadata = useRadarReleaseMetadata();

  const [internalYear, setInternalYear] = useState<string>("2024");
  const [internalPollutant, setInternalPollutant] = useState<string>("18");
  const [internalMonth, setInternalMonth] = useState<string>("ALL");
  const [internalStation, setInternalStation] = useState<string>("70");
  const [selectedMetric, setSelectedMetric] = useState<string>("mean");
  const [selectedRegime, setSelectedRegime] = useState<"OMS" | "BR">("OMS");
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showLegend, setShowLegend] = useState<boolean>(true);
  const [loadedSummary, setLoadedSummary] = useState<SummaryPayload | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);
  const [summaryLoadError, setSummaryLoadError] = useState<boolean>(false);

  const selectedYear = controlledYear ?? internalYear;
  const selectedPollutant = controlledPollutant ?? internalPollutant;
  const selectedMonth = controlledMonth ?? internalMonth;
  const selectedStation = controlledStation ?? internalStation;

  const updateYear = (next: string) => {
    setInternalYear(next);
    onYearChange?.(next);
    setInternalMonth("ALL");
    onMonthChange?.("ALL");
  };

  const updatePollutant = (next: string) => {
    setInternalPollutant(next);
    onPollutantChange?.(next);
  };

  const updateMonth = (next: string) => {
    setInternalMonth(next);
    onMonthChange?.(next);
  };

  const updateStation = (next: string) => {
    setInternalStation(next);
    onStationChange?.(next);
  };

  const updateMonthRef = useRef(updateMonth);
  updateMonthRef.current = updateMonth;

  // Play monthly animation cleanly
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const current = selectedMonth;
      let nextMonth: string;
      if (current === "ALL") {
        nextMonth = `${selectedYear}-01`;
      } else {
        const m = Number.parseInt(current.split("-")[1] ?? "0", 10);
        nextMonth = m >= 12 ? "ALL" : `${selectedYear}-${String(m + 1).padStart(2, "0")}`;
      }
      updateMonthRef.current(nextMonth);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isPlaying, selectedMonth, selectedYear]);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingSummary(true);
    setSummaryLoadError(false);

    loadIneaSummaryYear(selectedYear)
      .then((summary) => {
        if (!cancelled) setLoadedSummary(summary);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedSummary(null);
          setSummaryLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSummary(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedYear]);

  const pollutantInfo = PARAMETERS[selectedPollutant] || { pollutant: "PM10", unit: "µg/m³" };

  const getMarkerColorAndStatus = (
    val: number | null,
    metric: string,
    pollutant: string,
    regime: "OMS" | "BR"
  ) => {
    if (val === null) return { color: "#475569", symbol: "○", status: "Sem dados disponíveis" };

    if (metric === "coveragePct") {
      if (val >= 90) return { color: "#047857", symbol: "✓", status: "Cobertura excelente (≥ 90%)" };
      if (val >= 75) return { color: "#0369a1", symbol: "✓", status: "Cobertura aceitável (≥ 75%)" };
      return { color: "#b91c1c", symbol: "!", status: "Cobertura insuficiente (< 75%)" };
    }

    if (metric === "gaps" || metric === "zeroHours") {
      if (val === 0) return { color: "#047857", symbol: "✓", status: "Nenhuma ocorrência" };
      if (val < 24) return { color: "#b45309", symbol: "▲", status: "Ocorrência pontual" };
      return { color: "#b91c1c", symbol: "!", status: "Ocorrência frequente" };
    }

    if (metric === "exceedances_who" || metric === "exceedances_br") {
      if (val === 0) return { color: "#047857", symbol: "✓", status: "Sem excedências diárias" };
      if (val < 5) return { color: "#b45309", symbol: "▲", status: "Episódios isolados" };
      return { color: "#b91c1c", symbol: "!", status: "Excedências recorrentes" };
    }

    if (pollutant === "18") {
      const limit = regime === "OMS" ? 45 : 50;
      if (val > limit) return { color: "#b91c1c", symbol: "!", status: "Acima da referência" };
      if (val > limit * 0.7) return { color: "#b45309", symbol: "▲", status: "Faixa de atenção" };
      return { color: "#047857", symbol: "✓", status: "Dentro da referência" };
    }

    if (pollutant === "20") {
      const limit = regime === "OMS" ? 15 : 25;
      if (val > limit) return { color: "#b91c1c", symbol: "!", status: "Acima da referência" };
      if (val > limit * 0.7) return { color: "#b45309", symbol: "▲", status: "Faixa de atenção" };
      return { color: "#047857", symbol: "✓", status: "Dentro da referência" };
    }

    if (pollutant === "3") {
      const limit = 9.0;
      if (val > limit) return { color: "#b91c1c", symbol: "!", status: "Acima da referência" };
      return { color: "#047857", symbol: "✓", status: "Dentro da referência" };
    }

    return { color: "#0369a1", symbol: "✓", status: "Monitorado" };
  };

  const mapData = useMemo(() => {
    const result: Record<
      string,
      {
        id: string;
        name: string;
        lat: number;
        lng: number;
        desc: string;
        value: number | null;
        unit: string;
        coveragePct: number;
        zeroHours: number;
        totalHours: number;
        exceedancesWho: number;
        exceedancesBr: number;
        mean: number | null;
        max: number | null;
        color: string;
        symbol: string;
        status: string;
      }
    > = {};

    for (const stId of ["69", "70", "71", "72"]) {
      const coords = STATION_COORDINATES[stId] || { lat: -22.5, lng: -44.1, desc: "" };
      const stationSummary = loadedSummary?.[stId]?.pollutants[selectedPollutant];

      let value: number | null = null;
      let coveragePct = 0;
      let zeroHours = 0;
      let exceedancesWho = 0;
      let exceedancesBr = 0;
      let totalHours = 0;
      let mean: number | null = null;
      let max: number | null = null;

      if (stationSummary) {
        if (selectedMonth === "ALL") {
          totalHours = stationSummary.totalHours;
          coveragePct = stationSummary.coveragePct;
          zeroHours = stationSummary.zeroHours;
          exceedancesWho = stationSummary.exceedances?.WHO_24H || 0;
          exceedancesBr = stationSummary.exceedances?.BR_24H_FINAL || 0;
          mean = stationSummary.mean;
          max = stationSummary.max;

          if (selectedMetric === "mean") value = stationSummary.mean;
          else if (selectedMetric === "max") value = stationSummary.max;
          else if (selectedMetric === "coveragePct") value = stationSummary.coveragePct;
          else if (selectedMetric === "zeroHours") value = stationSummary.zeroHours;
          else if (selectedMetric === "exceedances_who") value = exceedancesWho;
          else if (selectedMetric === "exceedances_br") value = exceedancesBr;
        } else {
          const monthData = stationSummary.months?.[selectedMonth];
          if (monthData) {
            coveragePct = monthData.coveragePct;
            zeroHours = monthData.zeroHours;
            exceedancesWho = monthData.exceedances?.WHO_24H || 0;
            exceedancesBr = monthData.exceedances?.BR_24H_FINAL || 0;
            mean = monthData.mean;
            max = monthData.max;

            if (selectedMetric === "mean") value = monthData.mean;
            else if (selectedMetric === "max") value = monthData.max;
            else if (selectedMetric === "coveragePct") value = monthData.coveragePct;
            else if (selectedMetric === "zeroHours") value = monthData.zeroHours;
            else if (selectedMetric === "exceedances_who") value = exceedancesWho;
            else if (selectedMetric === "exceedances_br") value = exceedancesBr;
          }
        }
      }

      let { color, symbol, status } = getMarkerColorAndStatus(
        value,
        selectedMetric,
        selectedPollutant,
        selectedRegime
      );
      if (stId !== "72" && selectedMetric !== "coveragePct" && coveragePct > 0 && coveragePct < 75) {
        color = "#475569";
        symbol = "○";
        status = "Cobertura insuficiente (< 75%)";
      }
      if (stId === "72") {
        color = "#475569";
        symbol = "M";
        status = "Estação meteorológica (sem poluentes)";
      }

      result[stId] = {
        id: stId,
        name: SITES[stId].name,
        lat: coords.lat,
        lng: coords.lng,
        desc: coords.desc,
        value,
        unit:
          selectedMetric === "coveragePct"
            ? "%"
            : selectedMetric === "exceedances_who" || selectedMetric === "exceedances_br"
              ? "dias"
              : selectedMetric === "zeroHours"
                ? "h"
                : pollutantInfo.unit,
        coveragePct,
        zeroHours,
        totalHours,
        exceedancesWho,
        exceedancesBr,
        mean,
        max,
        color,
        symbol,
        status
      };
    }

    return result;
  }, [loadedSummary, selectedPollutant, selectedMonth, selectedMetric, selectedRegime, pollutantInfo.unit]);

  const activeStationData = mapData[selectedStation] ?? mapData["70"];

  const getSelectedStationBadge = (stId: string, data: (typeof mapData)[string]) => {
    if (stId === "72") {
      return {
        symbol: "M",
        text: "Estação meteorológica (sem medição de particulados)",
        badgeClass: "border-slate-300 bg-slate-100 text-slate-800"
      };
    }
    if (!data || data.mean === null || data.coveragePct === 0) {
      return {
        symbol: "○",
        text: "Sem dado válido no recorte",
        badgeClass: "border-slate-300 bg-slate-100 text-slate-800"
      };
    }
    if (data.coveragePct < 75) {
      return {
        symbol: "○",
        text: "Cobertura insuficiente (< 75%)",
        badgeClass: "border-slate-400 bg-slate-100 text-slate-900"
      };
    }
    const val = data.mean;
    const limit =
      selectedPollutant === "20"
        ? selectedRegime === "OMS"
          ? 15
          : 25
        : selectedPollutant === "3"
          ? 9
          : selectedRegime === "OMS"
            ? 45
            : 50;

    if (val > limit) {
      return {
        symbol: "!",
        text: "Acima do valor de referência",
        badgeClass: "border-rose-300 bg-rose-50 text-rose-900"
      };
    }
    if (val > limit * 0.7) {
      return {
        symbol: "▲",
        text: "Faixa de atenção",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-950"
      };
    }
    return {
      symbol: "✓",
      text: "Dentro da referência do período",
      badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-900"
    };
  };

  const activeBadge = getSelectedStationBadge(selectedStation, activeStationData);
  const periodLabel =
    selectedMonth === "ALL"
      ? `Ano inteiro (${selectedYear})`
      : `${MONTH_NAMES[Number.parseInt(selectedMonth.split("-")[1] ?? "1", 10) - 1]} / ${selectedYear}`;

  return (
    <section
      aria-labelledby="air-atlas-title"
      className="atlas-panel space-y-5 p-4 text-slate-900 md:p-6"
    >
      {/* Cabeçalho direto ao ponto sem badges de versão técnica */}
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold text-brand-primary">
            Mapa das estações oficiais (INEA-RJ)
          </p>
          <h3 id="air-atlas-title" className="mt-0.5 text-lg font-black text-slate-900 md:text-xl">
            {pollutantInfo.pollutant} em {periodLabel} — {activeStationData?.name}
          </h3>
          <p className="mt-1 text-xs text-slate-700">
            Selecione o poluente, o período, a estação ou clique diretamente nos pontos do mapa para comparar médias, cobertura de medição e referências de saúde.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1 shrink-0" role="group" aria-label="Referência de comparação">
          <button
            type="button"
            aria-pressed={selectedRegime === "OMS"}
            onClick={() => setSelectedRegime("OMS")}
            className={`min-h-[38px] rounded-md px-3 py-1 text-xs font-bold transition-colors ${
              selectedRegime === "OMS"
                ? "bg-brand-primary text-white shadow-sm"
                : "text-slate-800 hover:bg-white"
            }`}
          >
            Referência OMS
          </button>
          <button
            type="button"
            aria-pressed={selectedRegime === "BR"}
            onClick={() => setSelectedRegime("BR")}
            className={`min-h-[38px] rounded-md px-3 py-1 text-xs font-bold transition-colors ${
              selectedRegime === "BR"
                ? "bg-brand-primary text-white shadow-sm"
                : "text-slate-800 hover:bg-white"
            }`}
          >
            Padrão CONAMA
          </button>
        </div>
      </div>

      {/* Filtros compactos integrados acima da dobra */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="air-map-station" className="block text-xs font-bold text-slate-800">
            Estação oficial
          </label>
          <select
            id="air-map-station"
            value={selectedStation}
            onChange={(e) => updateStation(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            {Object.values(mapData).map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="air-map-pollutant" className="block text-xs font-bold text-slate-800">
            Poluente monitorado
          </label>
          <select
            id="air-map-pollutant"
            value={selectedPollutant}
            onChange={(e) => updatePollutant(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            <option value="18">PM10 (poeira inalável)</option>
            <option value="20" disabled={selectedYear === "2020"}>
              PM2.5 (partículas finas){selectedYear === "2020" ? " — indisponível em 2020" : ""}
            </option>
            <option value="3">CO (monóxido de carbono)</option>
            <option value="23">SO₂ (dióxido de enxofre)</option>
          </select>
        </div>

        <div>
          <label htmlFor="air-map-year" className="block text-xs font-bold text-slate-800">
            Ano de referência
          </label>
          <select
            id="air-map-year"
            value={selectedYear}
            onChange={(e) => updateYear(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            <option value="2026">2026 (parcial em atualização)</option>
            <option value="2025">2025</option>
            <option value="2024">2024</option>
            <option value="2023">2023</option>
            <option value="2022">2022</option>
            <option value="2021">2021</option>
            <option value="2020">2020</option>
          </select>
        </div>

        <div>
          <label htmlFor="air-map-metric" className="block text-xs font-bold text-slate-800">
            Indicador exibido no mapa
          </label>
          <select
            id="air-map-metric"
            value={selectedMetric}
            onChange={(e) => setSelectedMetric(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            <option value="mean">Média do período</option>
            <option value="max">Pico horário pontual</option>
            <option value="exceedances_who">Dias acima da diretriz OMS</option>
            <option value="exceedances_br">Dias acima do padrão CONAMA</option>
            <option value="coveragePct">Cobertura de medição (%)</option>
            <option value="zeroHours">Leituras zero em revisão</option>
          </select>
        </div>
      </div>

      {/* Mapa + Painel lateral em alto contraste claro */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="relative h-[430px] overflow-hidden rounded-xl border border-slate-300 bg-slate-100 lg:col-span-8">
          <MapContainer
            center={[-22.51, -44.115]}
            zoom={13}
            style={{ height: "100%", width: "100%" }}
            scrollWheelZoom={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {Object.values(mapData).map((m) => (
              <Marker
                key={m.id}
                position={[m.lat, m.lng]}
                icon={createCustomMarkerIcon(
                  m.color,
                  m.symbol,
                  `${m.name}: ${m.id === "72" ? "Meteorológica" : m.value !== null ? `${m.value.toFixed(1)} ${m.unit}` : "Sem dado"}`,
                  selectedStation === m.id
                )}
                eventHandlers={{
                  click: () => updateStation(m.id)
                }}
              >
                <Popup>
                  <div className="p-1 font-sans text-slate-900">
                    <h4 className="mb-1 border-b border-slate-200 pb-1 text-sm font-bold text-slate-900">{m.name}</h4>
                    <p className="mb-2 text-xs font-medium leading-normal text-slate-700">{m.desc}</p>
                    {m.id === "72" ? (
                      <div className="rounded border border-sky-300 bg-sky-50 p-2 text-xs font-semibold text-slate-900">
                        Estação exclusivamente meteorológica. Não mede {pollutantInfo.pollutant}.
                      </div>
                    ) : (
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <dt className="text-slate-700">Média:</dt>
                        <dd className="text-right font-mono font-bold text-slate-900">
                          {m.mean !== null ? `${m.mean.toFixed(2)} ${pollutantInfo.unit}` : "Sem dado"}
                        </dd>
                        <dt className="text-slate-700">Pico horário:</dt>
                        <dd className="text-right font-mono font-bold text-slate-900">
                          {m.max !== null ? `${m.max.toFixed(2)} ${pollutantInfo.unit}` : "Sem dado"}
                        </dd>
                        <dt className="text-slate-700">Cobertura:</dt>
                        <dd className="text-right font-mono font-bold text-slate-900">{m.coveragePct.toFixed(1)}%</dd>
                        <dt className="text-slate-700">Dias acima OMS:</dt>
                        <dd className="text-right font-mono font-bold text-rose-800">{m.exceedancesWho} d</dd>
                        <dt className="text-slate-700">Dias acima CONAMA:</dt>
                        <dd className="text-right font-mono font-bold text-amber-900">{m.exceedancesBr} d</dd>
                      </dl>
                    )}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {isLoadingSummary && (
            <div
              role="status"
              className="absolute inset-x-4 top-4 z-[1100] rounded-lg border border-sky-300 bg-white/95 px-4 py-2.5 text-xs font-bold text-slate-900 shadow-md"
            >
              Carregando medições oficiais de {selectedYear}...
            </div>
          )}

          {!isLoadingSummary && summaryLoadError && (
            <div
              role="alert"
              className="absolute inset-x-4 top-4 z-[1100] rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-950 shadow-md"
            >
              Não foi possível carregar o resumo anual de {selectedYear} neste momento.
            </div>
          )}

          {/* Legenda clara de alto contraste (WCAG AA >= 7:1) com símbolo + texto */}
          <div className="absolute bottom-3 right-3 z-[1000] max-w-[260px] rounded-xl border border-slate-300 bg-white/95 p-3 text-xs text-slate-900 shadow-lg">
            {showLegend ? (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h4 className="text-xs font-extrabold text-slate-900">Como ler os pontos</h4>
                  <button
                    type="button"
                    onClick={() => setShowLegend(false)}
                    aria-label="Ocultar legenda do mapa"
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 hover:bg-slate-200"
                  >
                    ✕
                  </button>
                </div>
                <ul className="space-y-1.5 text-xs font-semibold text-slate-800">
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#047857] text-[10px] font-black text-white">
                      ✓
                    </span>
                    <span>Dentro da referência ({selectedRegime === "OMS" ? "OMS" : "CONAMA"})</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#b45309] text-[10px] font-black text-white">
                      ▲
                    </span>
                    <span>Faixa de atenção</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#b91c1c] text-[10px] font-black text-white">
                      !
                    </span>
                    <span>Acima da referência</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#475569] text-[10px] font-black text-white">
                      ○
                    </span>
                    <span>Sem dado ou cobertura &lt; 75%</span>
                  </li>
                </ul>
                <p className="mt-2 border-t border-slate-200 pt-1.5 text-[11px] leading-snug text-slate-700">
                  Ausência de leitura indica lacuna de medição, nunca ar limpo.
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowLegend(true)}
                className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-900 hover:bg-slate-100"
              >
                Mostrar legenda
              </button>
            )}
          </div>
        </div>

        {/* Painel da estação selecionada em superfície clara */}
        <aside
          aria-label="Resumo da estação selecionada"
          className="flex flex-col justify-between rounded-xl border border-slate-300 bg-slate-50 p-4 text-slate-900 lg:col-span-4"
        >
          <div className="space-y-3">
            <div className="border-b border-slate-200 pb-3">
              <p className="text-xs font-bold text-brand-primary">Estação selecionada</p>
              <h4 className="mt-0.5 text-base font-black text-slate-900">
                {activeStationData?.name}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {activeStationData?.desc}
              </p>
            </div>

            <div>
              <span className={`semear-badge ${activeBadge.badgeClass}`}>
                <span aria-hidden="true" className="font-black">{activeBadge.symbol}</span>
                <span>{activeBadge.text}</span>
              </span>
            </div>

            <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-3 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Poluente e unidade</dt>
                <dd className="font-bold text-slate-900">
                  {pollutantInfo.pollutant} ({pollutantInfo.unit})
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Período</dt>
                <dd className="semear-num font-bold text-slate-900">{periodLabel}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Concentração média</dt>
                <dd className="semear-num font-mono font-bold text-slate-900">
                  {activeStationData?.mean !== null
                    ? `${activeStationData.mean.toFixed(2)} ${pollutantInfo.unit}`
                    : "Sem dado"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Pico horário pontual</dt>
                <dd className="semear-num font-mono font-bold text-slate-900">
                  {activeStationData?.max !== null
                    ? `${activeStationData.max.toFixed(2)} ${pollutantInfo.unit}`
                    : "Sem dado"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Cobertura temporal</dt>
                <dd className="semear-num font-mono font-bold text-slate-900">
                  {activeStationData ? `${activeStationData.coveragePct.toFixed(1)}%` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Dias acima OMS (24h)</dt>
                <dd className="semear-num font-mono font-bold text-rose-800">
                  {activeStationData ? `${activeStationData.exceedancesWho} dias` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700">Dias acima CONAMA</dt>
                <dd className="semear-num font-mono font-bold text-amber-900">
                  {activeStationData ? `${activeStationData.exceedancesBr} dias` : "—"}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
              <strong className="block text-slate-900">O que esta medição representa</strong>
              <p className="mt-1">
                Medição em ponto fixo do INEA. Não representa a concentração uniforme em toda a cidade nem substitui avaliação médica individual.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Controle de mês ao longo do ano */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 md:flex-row md:items-center">
        <button
          type="button"
          onClick={() => setIsPlaying((prev) => !prev)}
          aria-label={isPlaying ? "Pausar avanço mensal" : "Avançar pelos meses do ano"}
          className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border px-3 text-xs font-bold transition-colors ${
            isPlaying
              ? "border-amber-700 bg-amber-100 text-amber-950"
              : "border-brand-primary bg-brand-primary text-white hover:bg-brand-primary-dark"
          }`}
        >
          {isPlaying ? "Pausar" : "Percorrer meses"}
        </button>

        <div className="w-full space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label htmlFor="air-atlas-month-range" className="font-bold text-slate-800">
              Recorte mensal dentro de {selectedYear}:
            </label>
            <span className="semear-num rounded border border-slate-300 bg-white px-2.5 py-0.5 font-mono font-bold text-slate-900">
              {periodLabel}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => updateMonth("ALL")}
              className={`min-h-[36px] shrink-0 rounded-md border px-3 text-xs font-bold ${
                selectedMonth === "ALL"
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
              }`}
            >
              Ano todo
            </button>
            <input
              id="air-atlas-month-range"
              type="range"
              min="0"
              max={selectedYear === "2026" ? 5 : 12}
              step="1"
              value={selectedMonth === "ALL" ? 0 : Number.parseInt(selectedMonth.split("-")[1] ?? "0", 10)}
              onChange={(e) => {
                const val = Number.parseInt(e.target.value, 10);
                if (val === 0) updateMonth("ALL");
                else updateMonth(`${selectedYear}-${String(val).padStart(2, "0")}`);
              }}
              className="h-2 w-full cursor-pointer accent-brand-primary"
            />
          </div>
        </div>
      </div>

      {selectedYear === "2026" && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <strong>Ano parcial em andamento:</strong> os dados de 2026 reúnem registros parciais e não devem ser comparados diretamente com séries anuais completas já fechadas.
        </div>
      )}

      {/* Nota metodológica discreta com metadados técnicos preservados fora do título */}
      <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
        <summary className="cursor-pointer font-bold text-slate-900">
          Notas técnicas e metadados da base pública INEA/WebLakes
        </summary>
        <div className="mt-2 space-y-2">
          <p>{RADAR_EXPERIMENTAL_WEBLAKES_SEAL}</p>
          <p className="text-slate-700">
            Versão do ciclo: {releaseMetadata.cycleVersion} · Metodologia: {releaseMetadata.methodologyVersion} · Revisão prevista: {releaseMetadata.plannedReviewDate}
          </p>
          <RadarEvidenceStateBlock
            state="partial"
            title="Comparação dependente de cobertura e validação contínua"
            description={RADAR_EXPERIMENTAL_COMPARISON_NOTE}
          />
        </div>
      </details>
    </section>
  );
}
