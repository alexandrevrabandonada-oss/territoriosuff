import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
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

type TerritoriosTabKey = "perfil" | "mapa" | "lista" | "comparar";

const TABS: Array<{ key: TerritoriosTabKey; label: string }> = [
  { key: "perfil", label: "Perfil territorial" },
  { key: "mapa", label: "Mapa interativo" },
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
  byNeighborhood?: CnesNeighborhoodRow[];
  keyPublicFacilities?: CnesPublicFacility[];
}

const MONITORING_BY_NEIGHBORHOOD: Record<string, { label: string; href: string; note: string }> = {
  belmonte: {
    label: "Estação oficial INEA · VR - Belmonte",
    href: "/ambiente?estacao=69&bairro=Belmonte&tema=ar",
    note: "Sedia estação oficial automática com série histórica de material particulado."
  },
  retiro: {
    label: "Estação oficial INEA · VR - Retiro",
    href: "/ambiente?estacao=70&bairro=Retiro&tema=ar",
    note: "Sedia estação oficial automática em área urbana residencial densa."
  },
  "vila santa cecilia": {
    label: "Estação oficial INEA (Santa Cecília) + Estação UFF/Aurassure",
    href: "/ambiente?estacao=71&bairro=Vila%20Santa%20Cec%C3%ADlia&tema=ar",
    note: "Concentra ponto oficial do INEA e estação universitária UFF em validação."
  },
  "n. s. das gracas": {
    label: "Estação universitária UFF/Aurassure · IFRJ",
    href: "/ambiente?aba=uff&estacao=46561&bairro=N.%20S.%20das%20Gra%C3%A7as",
    note: "Monitoramento operacional de coleta da UFF (concentrações ainda em validação)."
  },
  "vila mury": {
    label: "Estação universitária UFF/Aurassure · CRIAAD",
    href: "/ambiente?aba=uff&estacao=46562&bairro=Vila%20Mury",
    note: "Monitoramento operacional de coleta da UFF (concentrações ainda em validação)."
  }
};

const QUICK_NEIGHBORHOODS = ["Retiro", "Belmonte", "Vila Santa Cecília", "Aterrado", "Conforto", "Roma"];

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtPct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function normalizeName(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function pctFrom(numerator: number | null | undefined, denominator: number | null | undefined): number | null {
  if (typeof numerator !== "number" || typeof denominator !== "number" || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function TerritoriosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, updateContext, buildContextualLink } = usePortalContext();

  const rawTab = searchParams.get("aba");
  const initialTab: TerritoriosTabKey = TABS.some((t) => t.key === rawTab)
    ? (rawTab as TerritoriosTabKey)
    : "perfil";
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
    if (openProfile && name && activeTab !== "perfil") {
      setActiveTab("perfil");
      const updated = new URLSearchParams(searchParams);
      if (name) updated.set("bairro", name);
      updated.set("tema", "territorio");
      updated.set("aba", "perfil");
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

  return (
    <PortalPageShell aria-labelledby="territorios-title" className="space-y-5 pb-10">
      {/* Cabeçalho compacto + Seletor imediato de bairro */}
      <header className="atlas-panel atlas-accent-territorios p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-emerald-800">Área 2 · Atlas Territorial Interativo</p>
            <h1 id="territorios-title" className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
              Bairros e desigualdades em Volta Redonda
            </h1>
            <p className="mt-1 text-sm text-slate-700">
              Explore os 58 bairros do Censo <GlossaryTerm term="IBGE" expandFirst /> 2022, compare saneamento,
              arborização e renda, e veja equipamentos de saúde (<GlossaryTerm term="CNES" />) e estações ambientais.
            </p>
          </div>
          <Link to="/ambiente?aba=uff" className="atlas-action-link shrink-0">
            Rede universitária UFF/Aurassure
          </Link>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label htmlFor="territorio-bairro-select" className="block text-xs font-bold text-slate-700">
              Selecione um bairro (mantido entre mapa, lista e perfil):
            </label>
            <select
              id="territorio-bairro-select"
              value={selectedNeighborhood?.name ?? ""}
              onChange={(event) => handleSelectNeighborhood(event.target.value, true)}
              className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              <option value="">Escolha um dos 58 bairros...</option>
              {ALL_NEIGHBORHOODS.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_NEIGHBORHOODS.map((name) => {
              const isSelected = selectedNeighborhood?.name === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectNeighborhood(name, true)}
                  className={`min-h-10 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    isSelected
                      ? "border-brand-primary bg-brand-primary text-white"
                      : "border-slate-300 bg-white text-slate-800 hover:border-brand-primary"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Modos de exploração sem perda de contexto */}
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
      <div id={`terr-panel-${activeTab}`} role="tabpanel" aria-labelledby={`terr-tab-${activeTab}`} className="space-y-4">
        {activeTab === "perfil" && (
          <section className="atlas-panel p-5" aria-labelledby="perfil-heading">
            {selectedNeighborhood ? (
              (() => {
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
                const noTreesPct =
                  pctFrom(
                    selectedNeighborhood.surroundings?.counts?.v05218,
                    selectedNeighborhood.surroundings?.denominatorResidents
                  ) ?? selectedNeighborhood.surroundings?.sourcePercentages?.v05218 ?? null;
                const sidewalkPct =
                  pctFrom(
                    selectedNeighborhood.surroundings?.counts?.v05221,
                    selectedNeighborhood.surroundings?.denominatorResidents
                  ) ?? selectedNeighborhood.surroundings?.sourcePercentages?.v05221 ?? null;

                return (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <span className="semear-badge semear-badge-ok">Perfil territorial · IBGE Censo 2022</span>
                        <h2 id="perfil-heading" className="mt-1.5 text-xl font-black text-slate-900">
                          Perfil rápido: {selectedNeighborhood.name}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab("comparar")}
                        className="atlas-action-link"
                      >
                        Comparar com outro bairro →
                      </button>
                    </div>

                    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="atlas-kpi">
                        <dt className="text-xs font-semibold text-slate-600">População residente</dt>
                        <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                          {typeof selectedNeighborhood.population === "number"
                            ? `${fmtInt.format(selectedNeighborhood.population)} hab.`
                            : "Dado ausente"}
                        </dd>
                        <dd className="text-[11px] text-slate-500">Censo IBGE 2022</dd>
                      </div>
                      <div className="atlas-kpi">
                        <dt className="text-xs font-semibold text-slate-600">Rendimento médio mensal</dt>
                        <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                          {typeof selectedNeighborhood.income?.meanMonthlyNominalBRL === "number"
                            ? fmtBrl.format(selectedNeighborhood.income.meanMonthlyNominalBRL)
                            : "Dado ausente"}
                        </dd>
                        <dd className="semear-num text-[11px] text-slate-500">
                          Mediana:{" "}
                          {typeof selectedNeighborhood.income?.medianMonthlyNominalBRL === "number"
                            ? fmtBrl.format(selectedNeighborhood.income.medianMonthlyNominalBRL)
                            : "Dado ausente"}
                        </dd>
                      </div>
                      <div className="atlas-kpi">
                        <dt className="text-xs font-semibold text-slate-600">Esgotamento (rede geral/pluvial)</dt>
                        <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                          {sewerPct !== null ? `${fmtPct.format(sewerPct)}%` : "Dado ausente"}
                        </dd>
                        <dd className="semear-num text-[11px] text-slate-500">
                          Água rede geral: {waterPct !== null ? `${fmtPct.format(waterPct)}%` : "Dado ausente"} · Lixo:{" "}
                          {wastePct !== null ? `${fmtPct.format(wastePct)}%` : "Dado ausente"}
                        </dd>
                      </div>
                      <div className="atlas-kpi">
                        <dt className="text-xs font-semibold text-slate-600">Infraestrutura e arborização</dt>
                        <dd className="semear-num mt-1 text-xl font-black text-slate-900">
                          {typeof noTreesPct === "number"
                            ? `${fmtPct.format(noTreesPct)}% sem árvores`
                            : "Dado ausente"}
                        </dd>
                        <dd className="semear-num text-[11px] text-slate-500">
                          Via pavimentada: {typeof pavedPct === "number" ? `${fmtPct.format(pavedPct)}%` : "—"} · Calçada:{" "}
                          {typeof sidewalkPct === "number" ? `${fmtPct.format(sidewalkPct)}%` : "—"}
                        </dd>
                      </div>
                    </dl>

                    {/* Equipamentos assistenciais CNES + Estações ambientais */}
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <h3 className="text-sm font-black text-slate-900">
                          Equipamentos de saúde (<GlossaryTerm term="CNES" />) em {selectedNeighborhood.name}
                        </h3>
                        {neighborhoodCnes?.summaryRow ? (
                          <div className="mt-2 space-y-2 text-xs text-slate-700">
                            <p className="semear-num">
                              <strong>{neighborhoodCnes.summaryRow.totalFacilities}</strong> estabelecimentos
                              cadastrados · <strong>{neighborhoodCnes.summaryRow.publicAdmin}</strong> públicos ·{" "}
                              <strong>{neighborhoodCnes.summaryRow.ubsOrPosto}</strong> UBS/postos ·{" "}
                              <strong>{neighborhoodCnes.summaryRow.hospitalOrUrgency}</strong> hospitais/urgência ·{" "}
                              <strong>{neighborhoodCnes.summaryRow.isolatedClinics}</strong> consultórios isolados.
                            </p>
                            {neighborhoodCnes.publicList.length > 0 && (
                              <ul className="space-y-1 border-t border-slate-200 pt-2">
                                {neighborhoodCnes.publicList.slice(0, 5).map((f) => (
                                  <li key={f.cnes}>
                                    <strong>{f.name}</strong> · {f.typeLabel}
                                  </li>
                                ))}
                              </ul>
                            )}
                            <p className="text-[11px] text-slate-500">
                              Pareamento por nome oficial do bairro IBGE 2022 (83,5% de correspondência exata no município).
                            </p>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-slate-700">
                            Nenhum estabelecimento com correspondência exata ao nome oficial de {selectedNeighborhood.name} cadastrado na rede CNES para este recorte.{" "}
                            <Link to="/saude?aba=rede" className="font-bold text-brand-primary underline">
                              Ver rede completa no município
                            </Link>
                            .
                          </p>
                        )}
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                        <h3 className="text-sm font-black text-slate-900">
                          Monitoramento do ar e limites de saúde coletiva
                        </h3>
                        {stationPresence ? (
                          <div className="mt-2 space-y-2 text-xs text-slate-700">
                            <p className="font-bold text-brand-primary">{stationPresence.label}</p>
                            <p>{stationPresence.note}</p>
                            <Link to={stationPresence.href} className="inline-block font-bold text-brand-primary underline">
                              Abrir painel da estação →
                            </Link>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-slate-700">
                            <strong>Lacuna de monitoramento direto:</strong> não há estação fixa do INEA ou da rede
                            UFF instalada dentro de {selectedNeighborhood.name}. Consulte a estação mais próxima em{" "}
                            <Link to={buildContextualLink("/ambiente")} className="font-bold text-brand-primary underline">
                              Ambiente
                            </Link>
                            .
                          </p>
                        )}
                        <p className="mt-2.5 border-t border-slate-200 pt-2 text-[11px] text-amber-950">
                          <strong>Escala de saúde:</strong> taxas de internações hospitalares (SIH-SUS) são municipais e{" "}
                          <strong>não são atribuídas a este bairro</strong>.{" "}
                          <Link to={buildContextualLink("/saude")} className="font-bold text-brand-primary underline">
                            Consultar saúde municipal
                          </Link>
                          .
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-4">
                <h2 id="perfil-heading" className="text-lg font-black text-slate-900">
                  Selecione um bairro para abrir o perfil completo
                </h2>
                <p className="text-sm text-slate-700">
                  Clique em qualquer bairro abaixo para consultar imediatamente população, renda, saneamento, arborização,
                  estabelecimentos CNES e presença de estações ambientais.
                </p>
                <div className="flex flex-wrap gap-2">
                  {ALL_NEIGHBORHOODS.slice(0, 18).map((n) => (
                    <button
                      key={n.name}
                      type="button"
                      onClick={() => handleSelectNeighborhood(n.name, true)}
                      className="atlas-chip"
                    >
                      {n.name}
                    </button>
                  ))}
                  <button type="button" onClick={() => selectTab("lista")} className="atlas-action-link">
                    Ver tabela com todos os 58 bairros →
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === "mapa" && (
          <Suspense fallback={<LoadingCard message="Carregando mapa interativo de Volta Redonda..." />}>
            <DemographicAtlas
              selectedNeighborhoodName={selectedNeighborhood?.name ?? null}
              onSelectNeighborhood={(name) => handleSelectNeighborhood(name, false)}
              hideInternalNeighborhoodSearch
            />
          </Suspense>
        )}

        {activeTab === "lista" && (
          <section className="atlas-panel p-5 space-y-4" aria-labelledby="lista-bairros-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="lista-bairros-heading" className="text-lg font-black text-slate-900">
                  Lista acessível dos 58 bairros (Censo IBGE 2022)
                </h2>
                <p className="text-xs text-slate-600">
                  Filtre pelo nome e clique em “Abrir perfil” para carregar todos os detalhes do bairro.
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
                  className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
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
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Rendimento médio</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Sem árvores na face</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {filteredList.map((n) => {
                    const noTree =
                      pctFrom(n.surroundings?.counts?.v05218, n.surroundings?.denominatorResidents) ??
                      n.surroundings?.sourcePercentages?.v05218 ??
                      null;
                    return (
                      <tr key={n.name} className={selectedNeighborhood?.name === n.name ? "bg-blue-50/60" : ""}>
                        <th scope="row" className="px-3 py-2 font-bold text-slate-900">{n.name}</th>
                        <td className="semear-num px-3 py-2 text-slate-800">
                          {typeof n.population === "number" ? fmtInt.format(n.population) : "Dado ausente"}
                        </td>
                        <td className="semear-num px-3 py-2 text-slate-800">
                          {typeof n.income?.meanMonthlyNominalBRL === "number"
                            ? fmtBrl.format(n.income.meanMonthlyNominalBRL)
                            : "Dado ausente"}
                        </td>
                        <td className="semear-num px-3 py-2 text-slate-800">
                          {typeof noTree === "number" ? `${fmtPct.format(noTree)}%` : "Dado ausente"}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => handleSelectNeighborhood(n.name, true)}
                            className="font-bold text-brand-primary underline"
                          >
                            Abrir perfil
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

        <ContextualExplainer
          limitation="O SEMEAR não cria rankings arbitrários nem índices compostos sem fundamentação metodológica. Quando um indicador não possui dado comparável para o bairro no IBGE 2022, exibimos 'Dado ausente'. Dados municipais de saúde (SIH-SUS) não são atribuídos a bairros."
          meaning={
            <p>
              As informações permitem enxergar diferenças estruturais reais entre os 58 bairros de Volta Redonda — como
              acesso à rede de esgoto, renda, calçadas, arborização e equipamentos do SUS — para orientar controle
              social e políticas públicas.
            </p>
          }
          calculation={
            <p>
              Cada taxa percentual é calculada diretamente da razão entre o numerador e o denominador censitário
              declarado pelo IBGE para aquele universo (domicílios particulares ocupados ou moradores em domicílios
              urbanos).
            </p>
          }
          sources={
            <p>
              IBGE · Censo Demográfico 2022 (Agregados básicos, Características dos domicílios, Entorno e Rendimento) e
              Ministério da Saúde · Cadastro Nacional de Estabelecimentos de Saúde (CNES).
            </p>
          }
          exploreTo="/conhecimento?tema=territorio"
          exploreLabel="Ler estudo de desigualdades"
        />
      </div>

      <NextStepsStrip currentArea="territorios" />
    </PortalPageShell>
  );
}
