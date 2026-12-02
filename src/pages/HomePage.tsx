import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../data/volta-redonda-neighborhood-names";
import { STUDY_CATALOG } from "../data/scientific/studyCatalog";
import { AskSemearPanel } from "../components/atlas/AskSemearPanel";
import { MobileDisclosure } from "../components/atlas/MobileDisclosure";
import { MyTerritoryBar } from "../components/atlas/MyTerritoryBar";
import { CityOverviewExplorer } from "../components/home/CityOverviewExplorer";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { usePortalContext } from "../contexts/PortalContext";
import {
  formatAurassureLocalTime,
  stationCollectionLabel,
  useAurassureStationStatus
} from "../hooks/useAurassureStationStatus";
import type { Event, ReportDocument } from "../lib/api";
import type { Locale } from "../lib/i18n";
import { readMyTerritoryPreferences } from "../lib/myTerritoryPrefs";
import { normalizeCanonicalNeighborhood } from "../lib/portalContextContract";
import type { TerritoryAtlasRecord } from "../lib/territorialComparison";

const NEIGHBORHOOD_NAMES = VOLTA_REDONDA_NEIGHBORHOOD_NAMES;
const ATLAS_RECORDS = ((atlasSource as unknown as { neighborhoods: TerritoryAtlasRecord[] }).neighborhoods || []);

const FEATURED_NEIGHBORHOODS = [
  "Retiro",
  "Belmonte",
  "Vila Santa Cecília",
  "Aterrado",
  "Conforto",
  "Roma"
];

const UFF_STATIONS = [
  { id: 46560, name: "UFF", neighborhood: "Vila Santa Cecília" },
  { id: 46561, name: "IFRJ", neighborhood: "N. S. das Graças" },
  { id: 46562, name: "CRIAAD", neighborhood: "Vila Mury" }
];

const INEA_STATIONS = [
  { id: "69", name: "VR - Belmonte", neighborhood: "Belmonte" },
  { id: "70", name: "VR - Retiro", neighborhood: "Retiro" },
  { id: "71", name: "VR - Santa Cecília", neighborhood: "Vila Santa Cecília" }
];

const MONITORING_BY_NEIGHBORHOOD: Record<string, { label: string; to: string }> = {
  belmonte: { label: "Estação fixa INEA no bairro (VR - Belmonte)", to: "/ambiente?estacao=69&bairro=Belmonte&tema=ar" },
  retiro: { label: "Estação fixa INEA no bairro (VR - Retiro)", to: "/ambiente?estacao=70&bairro=Retiro&tema=ar" },
  "vila santa cecilia": { label: "Estação fixa INEA + estação UFF", to: "/ambiente?estacao=71&bairro=Vila%20Santa%20Cec%C3%ADlia&tema=ar" },
  "n. s. das gracas": { label: "Coleta universitária UFF/IFRJ em validação", to: "/ambiente?aba=uff&estacao=46561&bairro=N.%20S.%20das%20Gra%C3%A7as" },
  "vila mury": { label: "Coleta universitária UFF/CRIAAD em validação", to: "/ambiente?aba=uff&estacao=46562&bairro=Vila%20Mury" }
};

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtPct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function normalizeName(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function pctFrom(num: number | null | undefined, den: number | null | undefined): string {
  if (typeof num !== "number" || typeof den !== "number" || den <= 0) return "Indisponível";
  return `${fmtPct.format((num / den) * 100)}%`;
}

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

export function HomePage() {
  const navigate = useNavigate();
  const { context, updateContext, buildContextualLink } = usePortalContext();
  const { stations, loading: stationsLoading, savedAt } = useAurassureStationStatus();
  const [searchInput, setSearchInput] = useState("");
  const [events, setEvents] = useState<Event[]>([]);
  const [reports, setReports] = useState<ReportDocument[]>([]);
  const [mounted, setMounted] = useState(false);
  const [locale, setLocale] = useState<Locale>("pt-BR");

  const activeBairro = normalizeCanonicalNeighborhood(context.bairro) ?? "Retiro";

  useEffect(() => {
    setMounted(true);
    setLocale(readMyTerritoryPreferences().locale);
    let active = true;
    async function load() {
      try {
        const contentApi = await import("../lib/api/content");
        const [eventsData, reportsData] = await Promise.all([
          contentApi.listUpcomingEvents(),
          contentApi.listLatestReports(3)
        ]);
        if (!active) return;
        setEvents(eventsData.slice(0, 3));
        setReports(reportsData.slice(0, 3));
      } catch {
        // Highlights are optional offline
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const activeProfile = useMemo(() => {
    const key = normalizeName(activeBairro);
    return ATLAS_RECORDS.find((n) => normalizeName(n.name) === key) ?? ATLAS_RECORDS[0] ?? null;
  }, [activeBairro]);

  const activeMonitoring = MONITORING_BY_NEIGHBORHOOD[normalizeName(activeBairro)] ?? {
    label: "Sem estação fixa no bairro (consulte estações da cidade)",
    to: `/ambiente?bairro=${encodeURIComponent(activeBairro)}&tema=ar`
  };

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = searchInput.trim();
    navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar");
  }

  function selectNeighborhoodInline(name: string) {
    updateContext({ bairro: name, tema: "territorio" });
  }

  return (
    <PortalPageShell className="space-y-6 pb-12" aria-labelledby="home-title">
      {/* Personalização local opcional + 6 portas do Atlas Vivo */}
      <MyTerritoryBar
        currentNeighborhood={activeBairro}
        onSelectNeighborhood={selectNeighborhoodInline}
        locale={locale}
        onLocaleChange={setLocale}
      />

      {/* PRIMEIRA DOBRA: Explorador Híbrido Imediato da Cidade */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-start" aria-labelledby="home-title">
        {/* Coluna esquerda: Pergunta cidadã, busca e seletor com perfil instantâneo */}
        <div className="min-w-0 space-y-4 lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-brand-primary">
                Universidade Federal Fluminense · Volta Redonda (RJ)
              </p>
              <h1 id="home-title" className="atlas-hero-title mt-1">
                Explore ar, bairros e saúde de Volta Redonda
              </h1>
            </div>
            <Link
              to="/atlas"
              className="min-h-8 shrink-0 rounded-full border border-brand-primary bg-blue-50 px-3 py-1 text-xs font-black text-brand-primary no-underline hover:bg-blue-100"
            >
              Abrir Atlas Vivo →
            </Link>
          </div>
          <p className="atlas-muted">
            Comece escolhendo seu bairro, fazendo uma pergunta ou clicando no mapa interativo de Volta Redonda.
          </p>

          <form
            role="search"
            aria-label="Busca integrada no portal SEMEAR"
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <label htmlFor="home-search-input" className="sr-only">
              Busque por bairro, estação, poluente, saúde ou estudo
            </label>
            <input
              id="home-search-input"
              name="q"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Busque bairro, PM10, asma, UBS, estudo..."
              className="min-h-11 flex-1 rounded-lg border border-slate-400 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-600"
            />
            <button type="submit" className="atlas-btn-primary shrink-0">
              Buscar
            </button>
          </form>

          {/* Seletor imediato do bairro com leitura ao vivo */}
          <div className="atlas-panel space-y-3 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label htmlFor="home-bairro-select" className="block text-xs font-bold text-slate-900">
                  Selecione um bairro para inspecionar no mapa (58 bairros IBGE)
                </label>
                <select
                  id="home-bairro-select"
                  value={activeBairro}
                  onChange={(e) => selectNeighborhoodInline(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
                >
                  {NEIGHBORHOOD_NAMES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <Link
                to={buildContextualLink("/territorios", { bairro: activeBairro, tema: "territorio" })}
                className="atlas-btn-secondary shrink-0"
              >
                Abrir perfil completo →
              </Link>
            </div>

            <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap" aria-label="Bairros em destaque">
              {FEATURED_NEIGHBORHOODS.map((bairro) => {
                const active = normalizeName(activeBairro) === normalizeName(bairro);
                return (
                  <button
                    key={bairro}
                    type="button"
                    onClick={() => selectNeighborhoodInline(bairro)}
                    aria-pressed={active}
                    className={`min-h-9 shrink-0 rounded-md border px-3 py-1 text-xs font-bold transition-colors ${
                      active
                        ? "border-brand-primary bg-brand-primary text-white"
                        : "border-slate-300 bg-slate-50 text-slate-900 hover:border-brand-primary"
                    }`}
                  >
                    {bairro}
                  </button>
                );
              })}
            </div>

            {activeProfile && (
              <dl className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-4">
                <div>
                  <dt className="text-xs font-semibold text-slate-700">População (2022)</dt>
                  <dd className="semear-num text-base font-black text-slate-900">
                    {activeProfile.population !== null ? fmtInt.format(activeProfile.population) : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-700">Esgoto em rede geral</dt>
                  <dd className="semear-num text-base font-black text-slate-900">
                    {pctFrom(activeProfile.sewer.householdCounts?.V00309, activeProfile.sewer.householdDenominator)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-700">Vias sem árvores</dt>
                  <dd className="semear-num text-base font-black text-slate-900">
                    {pctFrom(activeProfile.surroundings.counts?.v05200_v05230, activeProfile.surroundings.denominatorResidents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-slate-700">Renda mediana</dt>
                  <dd className="semear-num text-base font-black text-slate-900">
                    {activeProfile.income.medianMonthlyNominalBRL !== null
                      ? fmtBrl.format(activeProfile.income.medianMonthlyNominalBRL)
                      : "—"}
                  </dd>
                </div>
              </dl>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs">
              <span className="font-semibold text-slate-800">{activeMonitoring.label}</span>
              <div className="flex flex-wrap gap-3 font-bold">
                <Link to={activeMonitoring.to} className="text-brand-primary underline">
                  Ver monitoramento →
                </Link>
                <Link to="/territorios?aba=comparar" className="text-slate-900 underline">
                  Comparar bairros
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Coluna direita: Mapa real interativo de Volta Redonda */}
        <div className="lg:col-span-6">
          <CityOverviewExplorer
            selectedNeighborhood={activeBairro}
            onSelectNeighborhood={selectNeighborhoodInline}
          />
        </div>
      </section>

      {/* DESCOBERTA EM LINGUAGEM NATURAL */}
      <AskSemearPanel
        compact
        locale={locale}
        onSelectNeighborhood={selectNeighborhoodInline}
      />

      {/* FAIXAS SECUNDÁRIAS COM MOBILE FIRST REAL (recolhíveis em telas pequenas, abertas no desktop) */}
      <MobileDisclosure
        title="Qualidade do ar e situação do monitoramento (INEA + UFF)"
        summaryHint="3 estações históricas INEA e 3 estações universitárias UFF em validação"
        defaultOpenDesktop
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="text-sm text-slate-700">
              O SEMEAR mantém separadas as séries históricas oficiais do <GlossaryTerm term="INEA" /> e a disponibilidade operacional da rede UFF/Aurassure.
            </p>
            <Link to={buildContextualLink("/ambiente")} className="atlas-btn-secondary">
              Abrir central ambiental →
            </Link>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-6">
              <h3 className="text-base font-black text-slate-900">
                Estações oficiais do INEA (2020–2026)
              </h3>
              <p className="text-xs text-slate-700">
                Médias anuais, excedências OMS (<GlossaryTerm term="PM10" /> e <GlossaryTerm term="PM2.5" />) e cobertura horária real.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {INEA_STATIONS.map((st) => (
                  <Link
                    key={st.id}
                    to={`/ambiente?estacao=${st.id}&bairro=${encodeURIComponent(st.neighborhood)}&tema=ar`}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 no-underline hover:border-brand-primary hover:bg-blue-50"
                  >
                    <span className="block text-brand-primary">{st.name}</span>
                    <span className="mt-0.5 block font-normal text-slate-700">Mapa e série →</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black text-slate-900">
                  Rede UFF/Aurassure (coleta operacional)
                </h3>
                <Link to="/ambiente?aba=uff" className="text-xs font-bold text-brand-primary underline">
                  Ver operação →
                </Link>
              </div>
              <ul className="grid gap-2 sm:grid-cols-3" aria-label="Status operacional das estações UFF">
                {UFF_STATIONS.map((st) => {
                  const status = stations.find((s) => s.station_id === st.id);
                  const label = !mounted || stationsLoading
                    ? "Consultando…"
                    : status
                      ? stationCollectionLabel(status, Date.now(), Boolean(savedAt))
                      : "Indisponível";
                  return (
                    <li key={st.id} className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                      <strong className="block text-slate-900">{st.name} · {st.neighborhood}</strong>
                      <span className="text-slate-800">{label}</span>
                      {mounted && status?.last_measured_at && (
                        <span className="mt-0.5 block text-slate-700">
                          {formatAurassureLocalTime(status.last_measured_at)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </MobileDisclosure>

      <MobileDisclosure
        title="Estudos abertos, narrativas interativas e participação popular"
        summaryHint="5 estudos reproduzíveis (ar, asma/SIH-SUS, saneamento, CNES) e relatos de bairro"
        defaultOpenDesktop
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black text-slate-900">Estudos abertos e narrativa interativa</h3>
            <div className="flex flex-wrap gap-2">
              <Link to="/atlas?modo=aprender" className="atlas-btn-secondary text-xs">
                Narrativa interativa →
              </Link>
              <Link to="/conhecimento" className="atlas-btn-secondary text-xs">
                Todos os estudos →
              </Link>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {STUDY_CATALOG.slice(0, 4).map((study) => (
              <Link
                key={study.slug}
                to={buildContextualLink(`/conhecimento/${study.slug}`)}
                className="block rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-900 no-underline hover:border-brand-primary"
              >
                <span className="text-xs font-bold text-brand-primary">{study.theme}</span>
                <strong className="mt-1 block text-sm font-black text-slate-900">{study.question}</strong>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{study.shortSynthesis}</p>
              </Link>
            ))}
          </div>

          <div className="grid gap-4 border-t border-slate-200 pt-4 md:grid-cols-12">
            <div className="space-y-2 md:col-span-6">
              <h3 className="text-base font-black text-slate-900">Participação popular e saúde coletiva</h3>
              <p className="text-xs text-slate-700">
                Envie relatos ambientais de poeira, fumaça ou saneamento ou consulte as internações SUS (2020–2026).
              </p>
              <div className="flex flex-wrap gap-2">
                <Link to="/participacao" className="atlas-btn-primary text-xs">
                  Registrar relato ou participar
                </Link>
                <Link to="/saude" className="atlas-btn-secondary text-xs">
                  Ver internações e rede SUS
                </Link>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 md:col-span-6">
              <strong className="block text-xs font-black text-slate-900">Agenda pública e documentos</strong>
              {mounted && (events.length > 0 || reports.length > 0) ? (
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  {events.length > 0 && (
                    <ul className="space-y-1">
                      {events.map((ev) => (
                        <li key={ev.id}>
                          <Link to="/agenda" className="font-semibold text-brand-primary underline">
                            {formatDate(ev.start_at)} — {ev.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {reports.length > 0 && (
                    <ul className="space-y-1">
                      {reports.map((rep) => (
                        <li key={rep.id}>
                          <Link to={`/relatorios/${rep.slug}`} className="font-semibold text-brand-primary underline">
                            {rep.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-700">
                  Consulte as <Link to="/agenda" className="font-bold text-brand-primary underline">atividades da agenda pública</Link> ou explore os{" "}
                  <Link to="/relatorios" className="font-bold text-brand-primary underline">relatórios e boletins publicados</Link>.
                </p>
              )}
            </div>
          </div>
        </div>
      </MobileDisclosure>
    </PortalPageShell>
  );
}
