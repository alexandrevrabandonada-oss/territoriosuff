import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { AirQuickView } from "../components/AirQuickView";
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

type AmbienteTabKey = "mapa" | "series" | "disponibilidade" | "meteorologia" | "uff";

const TABS: Array<{ key: AmbienteTabKey; label: string }> = [
  { key: "mapa", label: "Mapa e estações INEA" },
  { key: "series", label: "Séries históricas (2020–2026)" },
  { key: "disponibilidade", label: "Disponibilidade real e lacunas" },
  { key: "meteorologia", label: "Meteorologia (vento e chuva)" },
  { key: "uff", label: "Rede UFF/Aurassure (coleta)" }
];

const INEA_STATIONS = [
  { id: "69", name: "VR - Belmonte", neighborhood: "Belmonte" },
  { id: "70", name: "VR - Retiro", neighborhood: "Retiro" },
  { id: "71", name: "VR - Santa Cecília", neighborhood: "Vila Santa Cecília" }
];

export function AmbientePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, updateContext, buildContextualLink } = usePortalContext();
  const rawTab = searchParams.get("aba") || searchParams.get("modo");
  const initialTab: AmbienteTabKey = TABS.some((t) => t.key === rawTab)
    ? (rawTab as AmbienteTabKey)
    : rawTab === "tempo"
      ? "series"
      : "mapa";
  const [activeTab, setActiveTab] = useState<AmbienteTabKey>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get("aba") || searchParams.get("modo");
    if (paramTab && TABS.some((t) => t.key === paramTab)) {
      setActiveTab(paramTab as AmbienteTabKey);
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
    <PortalPageShell aria-labelledby="ambiente-title" className="space-y-5 pb-10">
      {/* Cabeçalho compacto + seleção de estação oficial */}
      <header className="atlas-panel atlas-accent-ambiente p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-brand-primary">Área 1 · Central de Monitoramento Ambiental</p>
            <h1 id="ambiente-title" className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
              Qualidade do ar, estações e meteorologia
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Base histórica oficial do <GlossaryTerm term="INEA" expandFirst /> (<GlossaryTerm term="PM10" /> e{" "}
              <GlossaryTerm term="PM2.5" />) e estado operacional da rede universitária UFF/Aurassure em universos separados.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link to="/qualidade-ar/inea/metodologia" className="atlas-action-link">
              Metodologia oficial INEA
            </Link>
            <Link to="/qualidade-ar/inea" className="atlas-action-link">
              Radar completo
            </Link>
          </div>
        </div>

        {/* Barra de seleção rápida de estação oficial (sincronizada bidirecionalmente com mapa, séries e matriz) */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <span className="text-xs font-bold text-slate-800">Estação INEA ativa:</span>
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
                    : "border-slate-300 bg-white text-slate-800 hover:border-brand-primary"
                }`}
              >
                {st.name}
              </button>
            );
          })}
          <Link
            to={`/qualidade-ar/inea/estacoes/${activeTimelineStationId}`}
            className="text-xs font-bold text-brand-primary underline"
          >
            Ver ficha técnica da estação →
          </Link>
        </div>

        {/* Faixa de clareza científica imediata: o que se mede, período, referência e limites */}
        <dl className="mt-3 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="font-bold text-slate-600">O que está sendo medido</dt>
            <dd className="font-bold text-slate-900">{CANONICAL_INDICATORS[activeIndicatorKey] ?? "PM10"}</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-600">Estação e cobertura</dt>
            <dd className="font-bold text-slate-900">{activeStationMeta?.shortLabel ?? "VR - Retiro"} · ponto fixo INEA</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-600">Período e referência</dt>
            <dd className="font-bold text-slate-900">Ano {activeYear} · OMS (AQG 2021) / CONAMA 506</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-600">O que pode concluir</dt>
            <dd className="text-slate-800">Tendência na estação selecionada; não mede exposição individual.</dd>
          </div>
        </dl>
      </header>

      {/* Abas exploratórias imediatas */}
      <div role="tablist" aria-label="Modos de exploração ambiental" className="atlas-tablist">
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

      {/* Painel exploratório ativo */}
      <div id={`amb-panel-${activeTab}`} role="tabpanel" aria-labelledby={`amb-tab-${activeTab}`} className="space-y-4">
        {activeTab === "mapa" && (
          <Suspense fallback={<LoadingCard message="Carregando mapa e estações oficiais do INEA..." />}>
            <AirAtlasMap
              stationId={activeIneaStationId}
              onStationChange={handleSelectIneaStation}
              year={activeYear}
              onYearChange={handleYearChange}
              pollutantId={activePollutantId}
              onPollutantChange={handlePollutantChange}
            />
          </Suspense>
        )}

        {activeTab === "series" && (
          <Suspense fallback={<LoadingCard message="Carregando séries históricas 2020–2026..." />}>
            <ParticulateTimeline2020_2026
              stationId={activeTimelineStationId}
              onStationChange={handleSelectIneaStation}
              year={activeYear}
              onYearChange={handleYearChange}
              pollutantId={activePollutantId}
              onPollutantChange={handlePollutantChange}
            />
          </Suspense>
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
          <div className="space-y-5">
            <Suspense fallback={<LoadingCard message="Carregando chuva instrumental INEA..." />}>
              <InstrumentalRainfall />
            </Suspense>
            <Suspense fallback={<LoadingCard message="Carregando modelos meteorológicos, vento e catálogo..." />}>
              <WeatherModels />
            </Suspense>
          </div>
        )}

        {activeTab === "uff" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <strong>Separação científica explícita:</strong> a rede universitária UFF/Aurassure apresenta apenas
              indicadores operacionais de coleta (envio de pacotes e cobertura das últimas 24 h). As concentrações ainda
              não foram validadas metrologicamente e <strong>não são publicadas como índice de qualidade do ar</strong>.
            </div>
            <AirQuickView />
          </div>
        )}

        <ContextualExplainer
          limitation="Medições em estações fixas (Belmonte, Retiro e Santa Cecília) não equivalem à exposição individual dentro das residências nem significam concentração uniforme nos 58 bairros. Ausências na série oficial são mantidas como lacunas (nunca zero)."
          meaning={
            <p>
              As séries oficiais do <GlossaryTerm term="INEA" /> registram concentrações de material particulado (
              <GlossaryTerm term="PM10" />, <GlossaryTerm term="PM2.5" />) e gases ao longo dos anos. Quando a
              cobertura é baixa ou nula, o indicador aponta lacuna de medição — jamais ar limpo por ausência de leitura.
            </p>
          }
          calculation={
            <p>
              Os resumos anuais e mensais aplicam agregação transparente diretamente sobre as séries horárias/diárias do
              INEA (WebLakes), contabilizando horas válidas, lacunas, zeros explícitos e comparações contra os valores de
              referência da <GlossaryTerm term="OMS" /> (AQG 2021) e padrões CONAMA.
            </p>
          }
          sources={
            <p>
              Instituto Estadual do Ambiente (INEA-RJ) · WebLakes; meteorologia complementar INMET / CEMADEN / INEA; e
              telemetria operacional pública da rede UFF/Aurassure (sem concentrações não homologadas).
            </p>
          }
          downloadHref="/data/air/particulate-timeline-2020-2026.csv"
          downloadLabel="Baixar série CSV (2020–2026)"
          exploreTo="/qualidade-ar/inea/analises"
          exploreLabel="Abrir análises avançadas INEA"
        />
      </div>

      {/* Estudos relacionados em perguntas naturais */}
      <section className="atlas-panel p-5" aria-labelledby="amb-estudos-title">
        <h2 id="amb-estudos-title" className="text-base font-black text-slate-900">
          Estudos relacionados ao monitoramento do ar
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Link
            to={buildContextualLink("/conhecimento", { tema: "ar", estudo: "qualidade-ar" })}
            className="semear-card semear-card-interactive block p-3.5 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">
              Como evoluiu a qualidade do ar em Volta Redonda entre 2020 e 2026?
            </strong>
            <span className="mt-1 block text-xs text-slate-600">
              Síntese reproduzível com episódios de atenção, sazonalidade de inverno e cobertura por estação.
            </span>
          </Link>
          <Link
            to={buildContextualLink("/conhecimento", { tema: "saude", estudo: "ambiente-saude" })}
            className="semear-card semear-card-interactive block p-3.5 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">
              É possível relacionar PM10 e internações respiratórias na escala municipal?
            </strong>
            <span className="mt-1 block text-xs text-slate-600">
              Análise ecológica exploratória (não causal) sob contratos de compatibilidade científica.
            </span>
          </Link>
        </div>
      </section>

      <NextStepsStrip currentArea="ambiente" />
    </PortalPageShell>
  );
}
