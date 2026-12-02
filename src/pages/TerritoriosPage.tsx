import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { MobileDisclosure } from "../components/atlas/MobileDisclosure";
import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";
import { normalizeCanonicalNeighborhood } from "../lib/portalContextContract";
import type { TerritoryAtlasRecord } from "../lib/territorialComparison";

const DemographicAtlas = lazy(() =>
  import("../components/DemographicAtlas").then((m) => ({ default: m.DemographicAtlas }))
);
const TerritorialComparator = lazy(() =>
  import("../components/territory/TerritorialComparator").then((m) => ({
    default: m.TerritorialComparator
  }))
);

type TerritoriosTabKey = "mapa" | "perfil" | "lista" | "comparar";

const TABS: Array<{ key: TerritoriosTabKey; label: string }> = [
  { key: "mapa", label: "Mapa e perfil integrado" },
  { key: "perfil", label: "Ficha territorial" },
  { key: "lista", label: "Lista acessível (58 bairros)" },
  { key: "comparar", label: "Comparar dois bairros" }
];

const ALL_NEIGHBORHOODS: TerritoryAtlasRecord[] = (
  (atlasSource as unknown as { neighborhoods: TerritoryAtlasRecord[] }).neighborhoods || []
)
  .filter((n) => Boolean(n.name))
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

interface CnesNeighborhoodRow {
  neighborhood: string;
  matchesIbge2022Name: boolean;
  totalFacilities: number;
  isolatedClinics: number;
  publicAdmin: number;
  susAmbulatoryDeclared: number;
  ubsOrPosto: number;
  hospitalOrUrgency: number;
}

interface CnesPublicFacility {
  cnes: string;
  name: string;
  typeLabel: string;
  status: string;
  neighborhood: string;
}

interface CnesStructureJson {
  summary?: {
    publicAdministrationCount: number;
    ubsOrPostoCount: number;
    hospitalCount: number;
  };
  byNeighborhood?: CnesNeighborhoodRow[];
  keyPublicFacilities?: CnesPublicFacility[];
}

const MONITORING_BY_NEIGHBORHOOD: Record<string, { label: string; href: string; note: string }> = {
  belmonte: {
    label: "Estação fixa INEA · VR - Belmonte",
    href: "/ambiente?estacao=69&bairro=Belmonte&tema=ar",
    note: "Ponto fixo oficial com série histórica de material particulado. Não mede exposição individual dentro das casas."
  },
  retiro: {
    label: "Estação fixa INEA · VR - Retiro",
    href: "/ambiente?estacao=70&bairro=Retiro&tema=ar",
    note: "Ponto fixo oficial em área residencial. Não mede exposição individual dentro das casas."
  },
  "vila santa cecilia": {
    label: "Estação fixa INEA (Santa Cecília) + Estação UFF/Aurassure",
    href: "/ambiente?estacao=71&bairro=Vila%20Santa%20Cec%C3%ADlia&tema=ar",
    note: "Concentra ponto fixo do INEA e estação universitária em validação. Não infere exposição individual."
  },
  "n. s. das gracas": {
    label: "Estação universitária UFF/Aurassure · IFRJ (coleta operacional)",
    href: "/ambiente?aba=uff&estacao=46561&bairro=N.%20S.%20das%20Gra%C3%A7as",
    note: "Indica funcionamento de coleta da UFF; concentrações seguem em validação metrológica."
  },
  "vila mury": {
    label: "Estação universitária UFF/Aurassure · CRIAAD (coleta operacional)",
    href: "/ambiente?aba=uff&estacao=46562&bairro=Vila%20Mury",
    note: "Indica funcionamento de coleta da UFF; concentrações seguem em validação metrológica."
  }
};

const QUICK_NEIGHBORHOODS = ["Retiro", "Belmonte", "Vila Santa Cecília", "Aterrado", "Conforto", "Roma"];

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtPct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function normalizeName(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function pctFrom(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (typeof numerator !== "number" || typeof denominator !== "number" || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

function getNoTreesPct(n: TerritoryAtlasRecord): number | null {
  return (
    pctFrom(
      n.surroundings?.counts?.v05200_v05230 ?? n.surroundings?.counts?.v05218,
      n.surroundings?.denominatorResidents
    ) ??
    n.surroundings?.sourcePercentages?.v05200_v05230 ??
    n.surroundings?.sourcePercentages?.v05218 ??
    null
  );
}

export function TerritoriosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, updateContext, buildContextualLink } = usePortalContext();

  const rawTab = searchParams.get("aba");
  const initialTab: TerritoriosTabKey = TABS.some((t) => t.key === rawTab)
    ? (rawTab as TerritoriosTabKey)
    : "mapa";
  const [activeTab, setActiveTab] = useState<TerritoriosTabKey>(initialTab);
  const [filterText, setFilterText] = useState("");
  const [cnesData, setCnesData] = useState<CnesStructureJson | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get("aba");
    if (paramTab && TABS.some((t) => t.key === paramTab)) {
      setActiveTab(paramTab as TerritoriosTabKey);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch("/data/saude/volta-redonda-cnes-estrutura.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CnesStructureJson | null) => {
        if (active && data) setCnesData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const selectedNeighborhood = useMemo(() => {
    const canonical = normalizeCanonicalNeighborhood(context.bairro) ?? context.bairro;
    if (!canonical) return null;
    const needle = normalizeName(canonical);
    return ALL_NEIGHBORHOODS.find((n) => normalizeName(n.name) === needle) ?? null;
  }, [context.bairro]);

  const municipalSummary = useMemo(() => {
    let totalPop = 0;
    let lowSewer = 0;
    let highNoTrees = 0;
    let minIncome: { name: string; v: number } | null = null;
    let maxIncome: { name: string; v: number } | null = null;
    for (const n of ALL_NEIGHBORHOODS) {
      totalPop += n.population ?? 0;
      const sew = pctFrom(n.sewer?.householdCounts?.V00309, n.sewer?.householdDenominator);
      if (sew !== null && sew < 90) lowSewer += 1;
      const noTree = getNoTreesPct(n);
      if (noTree !== null && noTree >= 40) highNoTrees += 1;
      const med = n.income?.medianMonthlyNominalBRL;
      if (typeof med === "number") {
        if (!minIncome || med < minIncome.v) minIncome = { name: n.name, v: med };
        if (!maxIncome || med > maxIncome.v) maxIncome = { name: n.name, v: med };
      }
    }
    return { totalPop, lowSewer, highNoTrees, minIncome, maxIncome };
  }, []);

  const filteredList = useMemo(() => {
    const needle = normalizeName(filterText);
    if (!needle) return ALL_NEIGHBORHOODS;
    return ALL_NEIGHBORHOODS.filter((n) => normalizeName(n.name).includes(needle));
  }, [filterText]);

  const neighborhoodCnes = useMemo(() => {
    if (!selectedNeighborhood || !cnesData) return null;
    const key = normalizeName(selectedNeighborhood.name);
    const summaryRow = (cnesData.byNeighborhood || []).find(
      (row) => normalizeName(row.neighborhood) === key
    );
    const publicList = (cnesData.keyPublicFacilities || []).filter(
      (f) => normalizeName(f.neighborhood) === key && f.status === "active"
    );
    return { summaryRow: summaryRow ?? null, publicList };
  }, [selectedNeighborhood, cnesData]);

  const stationPresence = useMemo(() => {
    if (!selectedNeighborhood) return null;
    return MONITORING_BY_NEIGHBORHOOD[normalizeName(selectedNeighborhood.name)] ?? null;
  }, [selectedNeighborhood]);

  function selectTab(next: TerritoriosTabKey) {
    setActiveTab(next);
    const updated = new URLSearchParams(searchParams);
    updated.set("aba", next);
    setSearchParams(updated, { replace: false });
  }

  function handleSelectNeighborhood(name: string, openProfile = false) {
    updateContext({ bairro: name || null, tema: "territorio" });
    if (openProfile && name && activeTab === "lista") {
      setActiveTab("mapa");
      const updated = new URLSearchParams(searchParams);
      if (name) updated.set("bairro", name);
      updated.set("tema", "territorio");
      updated.set("aba", "mapa");
      setSearchParams(updated, { replace: true });
    }
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = TABS[(idx + 1) % TABS.length].key;
      selectTab(next);
      document.getElementById(`terr-tab-${next}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length].key;
      selectTab(prev);
      document.getElementById(`terr-tab-${prev}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      selectTab(TABS[0].key);
      document.getElementById(`terr-tab-${TABS[0].key}`)?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = TABS[TABS.length - 1].key;
      selectTab(last);
      document.getElementById(`terr-tab-${last}`)?.focus();
    }
  }

  function renderInspectorCard() {
    if (!selectedNeighborhood) {
      return (
        <section className="atlas-panel space-y-4 p-5" aria-labelledby="panorama-municipal-heading">
          <div className="border-b border-slate-200 pb-3">
            <span className="text-xs font-bold text-emerald-800">Panorama municipal · Censo IBGE 2022</span>
            <h2 id="panorama-municipal-heading" className="mt-1 text-xl font-black text-slate-900">
              Volta Redonda em 58 bairros oficiais
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              Clique em um bairro no mapa ou selecione no campo acima para abrir o perfil detalhado. Veja o retrato geral da cidade:
            </p>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <dt className="text-xs font-bold text-slate-700">População nos 58 bairros</dt>
              <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                {fmtInt.format(municipalSummary.totalPop)} hab.
              </dd>
              <dd className="text-xs text-slate-700">Censo Demográfico IBGE 2022</dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <dt className="text-xs font-bold text-slate-700">Amplitude da renda mediana</dt>
              <dd className="semear-num mt-1 text-lg font-black text-slate-900">
                {municipalSummary.minIncome ? fmtBrl.format(municipalSummary.minIncome.v) : "—"} a{" "}
                {municipalSummary.maxIncome ? fmtBrl.format(municipalSummary.maxIncome.v) : "—"}
              </dd>
              <dd className="text-xs text-slate-700">
                {municipalSummary.minIncome?.name} vs. {municipalSummary.maxIncome?.name}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <dt className="text-xs font-bold text-slate-700">Déficit de esgoto em rede geral</dt>
              <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                {municipalSummary.lowSewer} de 58 bairros
              </dd>
              <dd className="text-xs text-slate-700">Abaixo de 90% dos domicílios ligados à rede</dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <dt className="text-xs font-bold text-slate-700">Vias sem arborização na face</dt>
              <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                {municipalSummary.highNoTrees} de 58 bairros
              </dd>
              <dd className="text-xs text-slate-700">40% ou mais dos moradores em faces sem árvores</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
            <button type="button" onClick={() => selectTab("comparar")} className="atlas-btn-primary text-xs">
              Comparar dois bairros →
            </button>
            <Link to="/conhecimento/desigualdades-territoriais" className="atlas-btn-secondary text-xs">
              Ler estudo de desigualdades
            </Link>
          </div>
        </section>
      );
    }

    const waterPct = pctFrom(
      selectedNeighborhood.water?.sourceCounts?.V00111,
      selectedNeighborhood.water?.sourceDenominator
    );
    const sewerPct = pctFrom(
      selectedNeighborhood.sewer?.householdCounts?.V00309,
      selectedNeighborhood.sewer?.householdDenominator
    );
    const atHome = selectedNeighborhood.waste?.householdCounts?.V00397;
    const container = selectedNeighborhood.waste?.householdCounts?.V00398;
    const wastePct = pctFrom(
      typeof atHome === "number" && typeof container === "number" ? atHome + container : null,
      selectedNeighborhood.waste?.householdDenominator
    );
    const pavedPct =
      pctFrom(
        selectedNeighborhood.surroundings?.counts?.v05206,
        selectedNeighborhood.surroundings?.denominatorResidents
      ) ?? selectedNeighborhood.surroundings?.sourcePercentages?.v05206 ?? null;
    const noTreesPct = getNoTreesPct(selectedNeighborhood);
    const sidewalkPct =
      pctFrom(
        selectedNeighborhood.surroundings?.counts?.v05221,
        selectedNeighborhood.surroundings?.denominatorResidents
      ) ?? selectedNeighborhood.surroundings?.sourcePercentages?.v05221 ?? null;

    return (
      <section className="atlas-panel space-y-4 p-5" aria-labelledby="perfil-heading">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <span className="text-xs font-bold text-emerald-800">Perfil territorial · IBGE Censo 2022</span>
            <h2 id="perfil-heading" className="mt-0.5 text-xl font-black text-slate-900">
              {selectedNeighborhood.name}
            </h2>
          </div>
          <button type="button" onClick={() => selectTab("comparar")} className="atlas-btn-secondary text-xs">
            Comparar com outro bairro →
          </button>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-bold text-slate-700">População residente</dt>
            <dd className="semear-num mt-1 text-xl font-black text-slate-900">
              {typeof selectedNeighborhood.population === "number"
                ? `${fmtInt.format(selectedNeighborhood.population)} hab.`
                : "Dado ausente"}
            </dd>
            <dd className="text-xs text-slate-700">Censo IBGE 2022</dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-bold text-slate-700">Rendimento mediano mensal</dt>
            <dd className="semear-num mt-1 text-xl font-black text-slate-900">
              {typeof selectedNeighborhood.income?.medianMonthlyNominalBRL === "number"
                ? fmtBrl.format(selectedNeighborhood.income.medianMonthlyNominalBRL)
                : "Dado ausente"}
            </dd>
            <dd className="semear-num text-xs text-slate-700">
              Médio:{" "}
              {typeof selectedNeighborhood.income?.meanMonthlyNominalBRL === "number"
                ? fmtBrl.format(selectedNeighborhood.income.meanMonthlyNominalBRL)
                : "Dado ausente"}{" "}
              (não aditiva)
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-bold text-slate-700">Esgoto em rede geral</dt>
            <dd className="semear-num mt-1 text-xl font-black text-slate-900">
              {sewerPct !== null ? `${fmtPct.format(sewerPct)}%` : "Dado ausente"}
            </dd>
            <dd className="semear-num text-xs text-slate-700">
              Água: {waterPct !== null ? `${fmtPct.format(waterPct)}%` : "—"} · Lixo: {wastePct !== null ? `${fmtPct.format(wastePct)}%` : "—"}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <dt className="text-xs font-bold text-slate-700">Moradores sem árvores na via</dt>
            <dd className="semear-num mt-1 text-xl font-black text-slate-900">
              {typeof noTreesPct === "number" ? `${fmtPct.format(noTreesPct)}% sem árvores` : "Dado ausente"}
            </dd>
            <dd className="semear-num text-xs text-slate-700">
              Asfalto: {typeof pavedPct === "number" ? `${fmtPct.format(pavedPct)}%` : "—"} · Calçada:{" "}
              {typeof sidewalkPct === "number" ? `${fmtPct.format(sidewalkPct)}%` : "—"}
            </dd>
          </div>
        </dl>

        {/* Equipamentos CNES e Monitoramento Ambiental */}
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800">
            <h3 className="text-sm font-black text-slate-900">
              Equipamentos de saúde cadastrados (<GlossaryTerm term="CNES" />)
            </h3>
            {neighborhoodCnes?.summaryRow ? (
              <div className="mt-1.5 space-y-1.5">
                <p className="semear-num">
                  <strong>{neighborhoodCnes.summaryRow.publicAdmin}</strong> públicos ·{" "}
                  <strong>{neighborhoodCnes.summaryRow.ubsOrPosto}</strong> UBS/postos ·{" "}
                  <strong>{neighborhoodCnes.summaryRow.hospitalOrUrgency}</strong> hospitais/urgência ·{" "}
                  <strong>{neighborhoodCnes.summaryRow.isolatedClinics}</strong> consultórios isolados.
                </p>
                {neighborhoodCnes.publicList.length > 0 && (
                  <ul className="space-y-1 border-t border-slate-200 pt-1.5">
                    {neighborhoodCnes.publicList.slice(0, 4).map((f) => (
                      <li key={f.cnes}>
                        <strong>{f.name}</strong> ({f.typeLabel})
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-slate-700">
                  Registro cadastral CNES; não comprova capacidade de atendimento, leitos ou equipe.
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-slate-700">
                Sem correspondência nominal exata no CNES para {selectedNeighborhood.name}.{" "}
                <Link to="/saude?aba=rede" className="font-bold text-brand-primary underline">
                  Ver rede no município →
                </Link>
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800">
            <h3 className="text-sm font-black text-slate-900">Monitoramento ambiental e escala de saúde</h3>
            {stationPresence ? (
              <div className="mt-1.5 space-y-1">
                <p className="font-bold text-brand-primary">{stationPresence.label}</p>
                <p>{stationPresence.note}</p>
                <Link to={stationPresence.href} className="inline-block font-bold text-brand-primary underline">
                  Abrir painel da estação →
                </Link>
              </div>
            ) : (
              <p className="mt-1.5">
                Não há estação fixa do INEA instalada dentro de {selectedNeighborhood.name}.{" "}
                <Link to={buildContextualLink("/ambiente")} className="font-bold text-brand-primary underline">
                  Consultar estações da cidade →
                </Link>
              </p>
            )}
            <p className="mt-2 border-t border-slate-200 pt-2 text-amber-950">
              <strong>Limite científico:</strong> não inferimos exposição individual nem atribuímos internações hospitalares municipais (SIH-SUS) a bairros isolados.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <PortalPageShell aria-labelledby="territorios-title" className="space-y-6 pb-12">
      {/* Cabeçalho compacto + Seletor único unificado */}
      <header className="border-b border-slate-300 pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-bold text-emerald-800">Atlas Territorial · Volta Redonda (IBGE 2022)</p>
            <h1 id="territorios-title" className="atlas-hero-title mt-1">
              Bairros, infraestrutura e desigualdades
            </h1>
            <p className="atlas-muted mt-1.5 max-w-3xl">
              Explore os 58 bairros oficiais lado a lado com o mapa temático, compare infraestrutura e veja equipamentos públicos (<GlossaryTerm term="CNES" />).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/conhecimento/desigualdades-territoriais" className="atlas-btn-secondary">
              Ler estudo de desigualdades
            </Link>
          </div>
        </div>

        <div className="atlas-panel mt-4 flex flex-col gap-3 p-3.5 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="territorio-bairro-select" className="block text-xs font-bold text-slate-900">
              Escolha um bairro (sincronizado com mapa, ficha e comparador):
            </label>
            <select
              id="territorio-bairro-select"
              value={selectedNeighborhood?.name ?? ""}
              onChange={(event) => handleSelectNeighborhood(event.target.value, false)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
            >
              <option value="">Ver panorama geral da cidade (58 bairros)</option>
              {ALL_NEIGHBORHOODS.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5" aria-label="Bairros frequentes">
            {QUICK_NEIGHBORHOODS.map((name) => {
              const isSelected = selectedNeighborhood?.name === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectNeighborhood(name, false)}
                  className={`min-h-10 rounded-md border px-3 py-1 text-xs font-bold transition-colors ${
                    isSelected
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-300 bg-white text-slate-900 hover:border-brand-primary"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Alternador de modos (responsivo em mobile/tablet/desktop) */}
      <div role="tablist" aria-label="Visualizações do atlas territorial" className="atlas-tablist">
        {TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`terr-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`terr-panel-${tab.key}`}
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

      {/* Painel ativo */}
      <div id={`terr-panel-${activeTab}`} role="tabpanel" aria-labelledby={`terr-tab-${activeTab}`} className="space-y-6">
        {activeTab === "mapa" && (
          <div className="grid min-w-0 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 lg:col-span-7">
              <Suspense fallback={<LoadingCard message="Carregando mapa interativo de Volta Redonda..." />}>
                <DemographicAtlas
                  selectedNeighborhoodName={selectedNeighborhood?.name ?? null}
                  onSelectNeighborhood={(name) => handleSelectNeighborhood(name, false)}
                  hideInternalNeighborhoodSearch
                  embeddedInHub
                />
              </Suspense>
            </div>
            <div className="min-w-0 lg:col-span-5">{renderInspectorCard()}</div>
          </div>
        )}

        {activeTab === "perfil" && renderInspectorCard()}

        {activeTab === "lista" && (
          <section className="atlas-panel space-y-4 p-5" aria-labelledby="lista-bairros-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="lista-bairros-heading" className="text-lg font-black text-slate-900">
                  Lista acessível dos 58 bairros (Censo IBGE 2022)
                </h2>
                <p className="text-xs text-slate-700">
                  Filtre pelo nome e clique em “Abrir no atlas” para visualizar os indicadores completos.
                </p>
              </div>
              <div className="w-full sm:w-64">
                <label htmlFor="lista-bairros-filtro" className="sr-only">
                  Filtrar bairros por nome
                </label>
                <input
                  id="lista-bairros-filtro"
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filtrar bairro..."
                  className="min-h-10 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-900"
                />
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Tabela dos 58 bairros de Volta Redonda"
              className="overflow-x-auto rounded-lg border border-slate-300"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-100 text-slate-900">
                  <tr>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Bairro</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">População</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Renda mediana</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Sem árvores na face</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredList.map((n) => {
                    const noTree = getNoTreesPct(n);
                    return (
                      <tr key={n.name} className={selectedNeighborhood?.name === n.name ? "bg-blue-50" : ""}>
                        <th scope="row" className="px-3 py-2 font-bold text-slate-900">{n.name}</th>
                        <td className="semear-num px-3 py-2 text-slate-900">
                          {typeof n.population === "number" ? fmtInt.format(n.population) : "Dado ausente"}
                        </td>
                        <td className="semear-num px-3 py-2 text-slate-900">
                          {typeof n.income?.medianMonthlyNominalBRL === "number"
                            ? fmtBrl.format(n.income.medianMonthlyNominalBRL)
                            : "Dado ausente"}
                        </td>
                        <td className="semear-num px-3 py-2 text-slate-900">
                          {typeof noTree === "number" ? `${fmtPct.format(noTree)}%` : "Dado ausente"}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => handleSelectNeighborhood(n.name, true)}
                            className="font-bold text-brand-primary underline"
                          >
                            Abrir no atlas
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "comparar" && (
          <Suspense fallback={<LoadingCard message="Carregando comparador de bairros..." />}>
            <TerritorialComparator
              primaryNeighborhoodName={selectedNeighborhood?.name ?? null}
              onPrimaryNeighborhoodChange={(name) => handleSelectNeighborhood(name, false)}
            />
          </Suspense>
        )}

        <MobileDisclosure
          title="Metodologia censitária IBGE 2022, limites e próximos passos"
          summaryHint="Universos distintos de domicílios e moradores e links relacionados"
          defaultOpenDesktop
        >
          <div className="space-y-5">
            <ContextualExplainer
              limitation="O SEMEAR não cria rankings arbitrários nem índices compostos. Dados ausentes permanecem explícitos. Dados municipais de internações (SIH-SUS) não são atribuídos a bairros."
              meaning={
                <p>
                  Permite identificar desigualdades concretas de infraestrutura urbana (esgoto, água, pavimentação, arborização viária e renda) entre os 58 bairros de Volta Redonda.
                </p>
              }
              calculation={
                <p>
                  Razões censitárias preservando o universo exato de cada variável: domicílios (água, esgoto, lixo) versus moradores avaliados no entorno (arborização e pavimentação), e mediana não aditiva de renda.
                </p>
              }
              sources={
                <p>
                  IBGE · Censo Demográfico 2022 e Ministério da Saúde · CNES (<Link to="/conhecimento/desigualdades-territoriais" className="underline">estudo de desigualdades</Link>).
                </p>
              }
              exploreTo="/conhecimento/desigualdades-territoriais"
              exploreLabel="Ler estudo completo de territórios"
            />
            <NextStepsStrip currentArea="territorios" />
          </div>
        </MobileDisclosure>
      </div>
    </PortalPageShell>
  );
}
