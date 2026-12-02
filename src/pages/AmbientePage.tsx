import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { AirQuickView } from "../components/AirQuickView";
import { MobileDisclosure } from "../components/atlas/MobileDisclosure";
import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";
import {
  CANONICAL_INDICATORS,
  CANONICAL_STATIONS,
  INEA_POLLUTANT_TO_INDICATOR,
  extractYearFromPeriod,
  indicatorToIneaPollutant,
  neighborhoodToIneaStationId
} from "../lib/portalContextContract";

const AirAtlasMap = lazy(() =>
  import("../components/air/AirAtlasMap").then((m) => ({ default: m.AirAtlasMap }))
);
const ParticulateTimeline2020_2026 = lazy(() =>
  import("../components/air/ParticulateTimeline2020_2026").then((m) => ({
    default: m.ParticulateTimeline2020_2026
  }))
);
const DataAvailabilityMatrix = lazy(() =>
  import("../components/air/DataAvailabilityMatrix").then((m) => ({
    default: m.DataAvailabilityMatrix
  }))
);
const InstrumentalRainfall = lazy(() =>
  import("../components/air/InstrumentalRainfall").then((m) => ({
    default: m.InstrumentalRainfall
  }))
);
const WeatherModels = lazy(() =>
  import("../components/air/WeatherModels").then((m) => ({ default: m.WeatherModels }))
);

type AmbienteTabKey = "integrado" | "disponibilidade" | "meteorologia" | "uff";

const TABS: Array<{ key: AmbienteTabKey; label: string }> = [
  { key: "integrado", label: "Mapa e séries históricas (INEA)" },
  { key: "disponibilidade", label: "Disponibilidade real e lacunas" },
  { key: "meteorologia", label: "Meteorologia (vento e chuva)" },
  { key: "uff", label: "Rede UFF/Aurassure (coleta)" }
];

const INEA_STATIONS = [
  { id: "69", name: "VR - Belmonte", neighborhood: "Belmonte" },
  { id: "70", name: "VR - Retiro", neighborhood: "Retiro" },
  { id: "71", name: "VR - Santa Cecília", neighborhood: "Vila Santa Cecília" }
];

const YEARS_OPTIONS = ["2026", "2025", "2024", "2023", "2022", "2021", "2020"];

function mapParamToTab(rawTab: string | null): AmbienteTabKey {
  if (rawTab === "disponibilidade" || rawTab === "meteorologia" || rawTab === "uff") return rawTab;
  return "integrado";
}

export function AmbientePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, updateContext, buildContextualLink } = usePortalContext();
  const rawTab = searchParams.get("aba") || searchParams.get("modo");
  const [activeTab, setActiveTab] = useState<AmbienteTabKey>(() => mapParamToTab(rawTab));

  useEffect(() => {
    const paramTab = searchParams.get("aba") || searchParams.get("modo");
    if (paramTab) {
      setActiveTab(mapParamToTab(paramTab));
    }
  }, [searchParams]);

  function selectTab(next: AmbienteTabKey) {
    setActiveTab(next);
    const updated = new URLSearchParams(searchParams);
    updated.set("aba", next);
    setSearchParams(updated, { replace: false });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = TABS[(idx + 1) % TABS.length].key;
      selectTab(next);
      document.getElementById(`amb-tab-${next}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length].key;
      selectTab(prev);
      document.getElementById(`amb-tab-${prev}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      selectTab(TABS[0].key);
      document.getElementById(`amb-tab-${TABS[0].key}`)?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = TABS[TABS.length - 1].key;
      selectTab(last);
      document.getElementById(`amb-tab-${last}`)?.focus();
    }
  }

  const activeIneaStationId = useMemo(() => {
    if (context.estacao && ["69", "70", "71", "72"].includes(context.estacao)) {
      return context.estacao;
    }
    return neighborhoodToIneaStationId(context.bairro) ?? "70";
  }, [context.estacao, context.bairro]);

  const activeTimelineStationId = activeIneaStationId === "72" ? "70" : activeIneaStationId;
  const activePollutantId = indicatorToIneaPollutant(context.indicador);
  const activeYear = extractYearFromPeriod(context.periodo, "2024");
  const activeIndicatorKey = INEA_POLLUTANT_TO_INDICATOR[activePollutantId] ?? "pm10";
  const activeStationMeta = CANONICAL_STATIONS[activeIneaStationId];

  function handleSelectIneaStation(stationId: string) {
    const meta = CANONICAL_STATIONS[stationId];
    updateContext({
      estacao: stationId,
      bairro: meta?.neighborhood ?? context.bairro,
      tema: "ar"
    });
  }

  function handleYearChange(year: string) {
    updateContext({ periodo: year, tema: "ar" });
  }

  function handlePollutantChange(pollutantId: string) {
    const canonical = INEA_POLLUTANT_TO_INDICATOR[pollutantId] ?? "pm10";
    updateContext({ indicador: canonical, tema: "ar" });
  }

  return (
    <PortalPageShell aria-labelledby="ambiente-title" className="space-y-6 pb-12">
      {/* Cabeçalho editorial e filtros compactos sincronizados */}
      <header className="border-b border-slate-300 pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-bold text-brand-primary">Monitoramento Ambiental · Volta Redonda (RJ)</p>
            <h1 id="ambiente-title" className="atlas-hero-title mt-1">
              Qualidade do ar, estações e meteorologia
            </h1>
            <p className="atlas-muted mt-1.5 max-w-3xl">
              Explore as séries históricas oficiais do <GlossaryTerm term="INEA" expandFirst /> (<GlossaryTerm term="PM10" /> e{" "}
              <GlossaryTerm term="PM2.5" />) integradas ao mapa e à cobertura real, mantendo a rede UFF/Aurassure em painel separado.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/conhecimento/qualidade-do-ar" className="atlas-btn-secondary">
              Ler estudo completo do ar
            </Link>
            <Link to="/qualidade-ar/inea/metodologia" className="atlas-btn-secondary">
              Metodologia oficial
            </Link>
          </div>
        </div>

        {/* Barra compacta única de controle (estação, poluente e ano) */}
        <div className="atlas-panel mt-4 flex flex-wrap items-center justify-between gap-3 p-3.5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Selecionar estação INEA">
            <span className="text-xs font-bold text-slate-900">Estação INEA:</span>
            {INEA_STATIONS.map((st) => {
              const selected = activeIneaStationId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectIneaStation(st.id)}
                  className={`min-h-10 rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
                    selected
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-300 bg-white text-slate-900 hover:border-brand-primary"
                  }`}
                >
                  {st.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <label htmlFor="amb-header-pollutant" className="text-xs font-bold text-slate-900">
                Poluente:
              </label>
              <select
                id="amb-header-pollutant"
                value={activePollutantId}
                onChange={(e) => handlePollutantChange(e.target.value)}
                className="min-h-10 rounded-md border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-900"
              >
                <option value="18">PM10 (poeira grossa · µg/m³)</option>
                <option value="20">PM2.5 (partículas finas · µg/m³)</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="amb-header-year" className="text-xs font-bold text-slate-900">
                Ano:
              </label>
              <select
                id="amb-header-year"
                value={activeYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="min-h-10 rounded-md border border-slate-400 bg-white px-2.5 text-xs font-bold text-slate-900"
              >
                {YEARS_OPTIONS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}{yr === "2026" ? " (parcial)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Contexto científico sintético: unidade, fonte, referência e escopo */}
        <dl className="mt-3 grid gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="font-bold text-slate-700">Poluente e unidade</dt>
            <dd className="font-bold text-slate-900">{CANONICAL_INDICATORS[activeIndicatorKey] ?? "PM10"} (µg/m³)</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-700">Estação e fonte</dt>
            <dd className="font-bold text-slate-900">{activeStationMeta?.shortLabel ?? "VR - Retiro"} · INEA/WebLakes</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-700">Período e referência</dt>
            <dd className="font-bold text-slate-900">Ano {activeYear} · OMS (2021) / CONAMA 506</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-700">Limite de interpretação</dt>
            <dd className="text-slate-800">Leitura pontual na estação; não mede exposição individual.</dd>
          </div>
        </dl>
      </header>

      {/* Navegação enxuta das dimensões ambientais */}
      <div role="tablist" aria-label="Camadas do monitoramento ambiental" className="atlas-tablist">
        {TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`amb-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`amb-panel-${tab.key}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTab(tab.key)}
              onKeyDown={(event) => onTabKeyDown(event, idx)}
              className={`atlas-tab ${isSelected ? "atlas-tab-active" : ""}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Área de trabalho integrada */}
      <div id={`amb-panel-${activeTab}`} role="tabpanel" aria-labelledby={`amb-tab-${activeTab}`} className="space-y-6">
        {activeTab === "integrado" && (
          <div className="space-y-6">
            <Suspense fallback={<LoadingCard message="Carregando mapa e estações oficiais do INEA..." />}>
              <AirAtlasMap
                stationId={activeIneaStationId}
                onStationChange={handleSelectIneaStation}
                year={activeYear}
                onYearChange={handleYearChange}
                pollutantId={activePollutantId}
                onPollutantChange={handlePollutantChange}
                hideTopControls
              />
            </Suspense>

            <div className="atlas-band">
              <Suspense fallback={<LoadingCard message="Carregando série histórica sincronizada 2020–2026..." />}>
                <ParticulateTimeline2020_2026
                  stationId={activeTimelineStationId}
                  onStationChange={handleSelectIneaStation}
                  year={activeYear}
                  onYearChange={handleYearChange}
                  pollutantId={activePollutantId}
                  onPollutantChange={handlePollutantChange}
                  hideHeaderControls
                />
              </Suspense>
            </div>
          </div>
        )}

        {activeTab === "disponibilidade" && (
          <Suspense fallback={<LoadingCard message="Carregando matriz real de disponibilidade..." />}>
            <DataAvailabilityMatrix
              stationId={activeTimelineStationId}
              onStationChange={handleSelectIneaStation}
            />
          </Suspense>
        )}

        {activeTab === "meteorologia" && (
          <div className="space-y-6">
            <Suspense fallback={<LoadingCard message="Carregando chuva instrumental INEA..." />}>
              <InstrumentalRainfall />
            </Suspense>
            <Suspense fallback={<LoadingCard message="Carregando vento, estabilidade atmosférica e modelos..." />}>
              <WeatherModels />
            </Suspense>
          </div>
        )}

        {activeTab === "uff" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <strong>Separação científica estrita:</strong> a rede universitária UFF/Aurassure mostra apenas a{" "}
              <strong>disponibilidade operacional de coleta</strong> (transmissão de dados das estações piloto). Concentrações seguem em validação metrológica e{" "}
              <strong>não são publicadas como índice de qualidade do ar</strong>.
            </div>
            <AirQuickView />
          </div>
        )}

        <MobileDisclosure
          title="Como interpretar, fontes oficiais e estudos relacionados"
          summaryHint="Limitações de cobertura, downloads CSV e próximos passos"
          defaultOpenDesktop
        >
          <div className="space-y-5">
            <ContextualExplainer
              limitation="Medições em estações fixas (Belmonte, Retiro e Santa Cecília) não equivalem à exposição individual dentro das residências nem significam concentração uniforme nos 58 bairros. Lacunas na série permanecem lacunas, nunca zero."
              meaning={
                <p>
                  As séries oficiais do <GlossaryTerm term="INEA" /> registram concentrações de material particulado (<GlossaryTerm term="PM10" />, <GlossaryTerm term="PM2.5" />) ao longo dos anos. Cobertura inferior a 75% exige cautela ao comparar anos.
                </p>
              }
              calculation={
                <p>
                  Agregação direta das séries públicas do INEA/WebLakes contabilizando horas válidas, lacunas explícitas e comparações contra referências da OMS (AQG 2021) e padrões brasileiros CONAMA.
                </p>
              }
              sources={
                <p>
                  INEA-RJ (WebLakes · estações 69, 70, 71 e 72), meteorologia INMET/CEMADEN e operação da rede universitária UFF/Aurassure.
                </p>
              }
              downloadHref="/data/air/particulate-timeline-2020-2026.csv"
              downloadLabel="Baixar série CSV (2020–2026)"
              exploreTo="/qualidade-ar/inea/analises"
              exploreLabel="Abrir análises avançadas INEA"
            />

            {/* Estudos relacionados */}
            <section className="space-y-3" aria-labelledby="amb-estudos-title">
              <h2 id="amb-estudos-title" className="text-lg font-black text-slate-900">
                Estudos relacionados à qualidade do ar
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                <Link
                  to={buildContextualLink("/conhecimento/qualidade-do-ar")}
                  className="atlas-panel block p-4 text-slate-900 no-underline hover:border-brand-primary"
                >
                  <strong className="block text-base font-black">
                    Como evoluiu a qualidade do ar em Volta Redonda entre 2020 e 2026?
                  </strong>
                  <span className="mt-1 block text-xs text-slate-700">
                    Síntese com 304 estação-dias (PM10) e 466 estação-dias (PM2.5) acima da referência OMS 2021, detalhando unidade e cobertura.
                  </span>
                </Link>
                <Link
                  to={buildContextualLink("/conhecimento/ambiente-e-saude-exploratorio")}
                  className="atlas-panel block p-4 text-slate-900 no-underline hover:border-brand-primary"
                >
                  <strong className="block text-base font-black">
                    Que cuidados são necessários ao cruzar PM10 e internações respiratórias?
                  </strong>
                  <span className="mt-1 block text-xs text-slate-700">
                    Análise ecológica exploratória (não causal) na escala municipal sob contratos de compatibilidade.
                  </span>
                </Link>
              </div>
            </section>

            <NextStepsStrip currentArea="ambiente" />
          </div>
        </MobileDisclosure>
      </div>
    </PortalPageShell>
  );
}
