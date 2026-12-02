import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../data/volta-redonda-neighborhood-names";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { usePortalContext } from "../contexts/PortalContext";
import {
  formatAurassureLocalTime,
  stationCollectionLabel,
  useAurassureStationStatus
} from "../hooks/useAurassureStationStatus";
import type { Event, ReportDocument } from "../lib/api";

const NEIGHBORHOOD_NAMES = VOLTA_REDONDA_NEIGHBORHOOD_NAMES;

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
  { id: 46561, name: "IFRJ", neighborhood: "Nossa Senhora das Graças" },
  { id: 46562, name: "CRIAAD", neighborhood: "Vila Mury" }
];

const INEA_STATIONS = [
  { id: "69", name: "VR - Belmonte", neighborhood: "Belmonte" },
  { id: "70", name: "VR - Retiro", neighborhood: "Retiro" },
  { id: "71", name: "VR - Santa Cecília", neighborhood: "Vila Santa Cecília" }
];

const NATURAL_QUESTIONS = [
  {
    question: "Como evoluiu a poeira fina (PM10 e PM2.5) entre 2020 e 2026?",
    detail: "Explore as séries oficiais por estação, poluente, vento e chuva.",
    to: "/ambiente?aba=series&indicador=pm10&tema=ar",
    tag: "Qualidade do ar"
  },
  {
    question: "Quais bairros têm menor cobertura de saneamento ou arborização?",
    detail: "Compare os 58 bairros de Volta Redonda com dados do Censo IBGE 2022.",
    to: "/territorios?tema=territorio",
    tag: "Desigualdades"
  },
  {
    question: "Como evoluíram as internações respiratórias de residentes no SUS?",
    detail: "Explore a série mensal contínua (jan/2020 a set/2026) com proteção estatística.",
    to: "/saude?aba=internacoes&tema=saude&indicador=sih_respiratorias",
    tag: "Saúde coletiva"
  },
  {
    question: "Onde ficam as UBS, UPAs, hospitais e policlínicas da cidade?",
    detail: "Veja a distribuição da rede assistencial (CNES) por bairro e natureza.",
    to: "/saude?aba=rede&tema=saude&indicador=cnes",
    tag: "Rede assistencial"
  }
];

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function HomePage() {
  const navigate = useNavigate();
  const { updateContext, buildContextualLink } = usePortalContext();
  const { stations, loading: stationsLoading, savedAt } = useAurassureStationStatus();
  const [searchInput, setSearchInput] = useState("");
  const [selectedBairro, setSelectedBairro] = useState("");
  const [events, setEvents] = useState<Event[]>([]);
  const [reports, setReports] = useState<ReportDocument[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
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
      } catch (err) {
        console.error("Erro ao carregar destaques da home:", err);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = searchInput.trim();
    navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar");
  }

  function handleNeighborhoodExplore(bairro?: string) {
    const target = bairro ?? selectedBairro;
    if (!target) {
      navigate("/territorios");
      return;
    }
    updateContext({ bairro: target, tema: "territorio" });
    navigate(`/territorios?bairro=${encodeURIComponent(target)}&tema=territorio`);
  }

  return (
    <PortalPageShell className="space-y-6 pb-10" aria-labelledby="home-title">
      {/* Cabeçalho compacto + Explorador imediato */}
      <section className="atlas-panel p-5 md:p-6" aria-labelledby="home-title">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-brand-primary">
              Universidade Federal Fluminense · Observatório de Volta Redonda
            </p>
            <h1 id="home-title" className="mt-1 text-2xl font-black tracking-tight text-slate-900 md:text-4xl">
              Observatório SEMEAR
            </h1>
            <p className="mt-1 text-sm text-slate-700 md:text-base">
              Qualidade do ar, infraestrutura dos 58 bairros e saúde coletiva em dados abertos e exploráveis.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link to="/ambiente" className="atlas-action-link">
              Mapa do ar
            </Link>
            <Link to="/territorios" className="atlas-action-link">
              Atlas de bairros
            </Link>
            <Link to="/saude" className="atlas-action-link">
              Saúde coletiva
            </Link>
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-12">
          <form
            role="search"
            aria-label="Busca no portal SEMEAR"
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-2 rounded-lg border border-slate-300 bg-slate-50 p-2.5 sm:flex-row lg:col-span-7"
          >
            <label htmlFor="home-search-input" className="sr-only">
              Busque por bairro, estação, poluente, saúde ou estudo
            </label>
            <input
              id="home-search-input"
              name="q"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Pergunte ou busque: poluição, Belmonte, asma, hospital, saneamento..."
              className="min-h-11 flex-1 rounded-md border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-500"
            />
            <button type="submit" className="ui-btn min-h-11 shrink-0 !rounded-md px-5 text-sm">
              Buscar
            </button>
          </form>

          <div className="flex flex-col gap-2 rounded-lg border border-slate-300 bg-slate-50 p-2.5 sm:flex-row lg:col-span-5">
            <label htmlFor="home-bairro-select" className="sr-only">
              Explorar dados do seu bairro
            </label>
            <select
              id="home-bairro-select"
              value={selectedBairro}
              onChange={(event) => setSelectedBairro(event.target.value)}
              className="min-h-11 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              <option value="">Abrir perfil de um bairro (58)</option>
              {NEIGHBORHOOD_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleNeighborhoodExplore()}
              className="ui-btn-secondary min-h-11 shrink-0 !rounded-md px-4 text-sm"
            >
              Ver perfil
            </button>
          </div>
        </div>

        {/* Faixa de achados principais e entradas diretas */}
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="atlas-kpi atlas-accent-ambiente">
            <dt className="text-xs font-semibold text-slate-700">Qualidade do ar (INEA)</dt>
            <dd className="semear-num mt-1 text-lg font-black text-slate-900">
              <Link to="/ambiente?aba=series&indicador=pm10&tema=ar" className="text-slate-900 no-underline hover:text-brand-primary hover:underline">
                Picos no período seco
              </Link>
            </dd>
            <dd className="mt-0.5 text-xs text-slate-600">Estações fixas (PM10 e PM2.5, 2020–2026) e lacunas visíveis</dd>
          </div>
          <div className="atlas-kpi atlas-accent-territorios">
            <dt className="text-xs font-semibold text-slate-700">Território (IBGE 2022)</dt>
            <dd className="semear-num mt-1 text-lg font-black text-slate-900">
              <Link to="/territorios?tema=territorio" className="text-slate-900 no-underline hover:text-brand-primary hover:underline">
                Saneamento, renda e árvores
              </Link>
            </dd>
            <dd className="mt-0.5 text-xs text-slate-600">Perfis e comparações bairro a bairro em Volta Redonda</dd>
          </div>
          <div className="atlas-kpi atlas-accent-saude">
            <dt className="text-xs font-semibold text-slate-700">Saúde coletiva (SUS)</dt>
            <dd className="semear-num mt-1 text-lg font-black text-slate-900">
              <Link to="/saude?tema=saude" className="text-slate-900 no-underline hover:text-brand-primary hover:underline">
                Sazonalidade respiratória
              </Link>
            </dd>
            <dd className="mt-0.5 text-xs text-slate-600">Internações de moradores (2020–2026) e unidades de saúde</dd>
          </div>
          <div className="atlas-kpi atlas-accent-conhecimento">
            <dt className="text-xs font-semibold text-slate-700">Ciência aberta</dt>
            <dd className="semear-num mt-1 text-lg font-black text-slate-900">
              <Link to="/conhecimento?tema=conhecimento" className="text-slate-900 no-underline hover:text-brand-primary hover:underline">
                Evidências e limites
              </Link>
            </dd>
            <dd className="mt-0.5 text-xs text-slate-600">Estudos com fontes oficiais, metodologia e dados abertos</dd>
          </div>
        </dl>
      </section>

      {/* Mostrar primeiro: 2 painéis utilizáveis imediatamente */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Situação do monitoramento e estações oficiais */}
        <section className="atlas-panel atlas-accent-ambiente p-5 lg:col-span-6" aria-labelledby="home-ar-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="home-ar-heading" className="text-lg font-black text-slate-900">
              Situação do monitoramento do ar
            </h2>
            <Link to={buildContextualLink("/ambiente")} className="text-xs font-bold text-brand-primary underline">
              Abrir central ambiental →
            </Link>
          </div>

          <p className="mt-1.5 text-xs text-slate-700">
            <strong>Estações oficiais <GlossaryTerm term="INEA" />:</strong> séries históricas consolidadas de{" "}
            <GlossaryTerm term="PM10" /> e <GlossaryTerm term="PM2.5" />. Selecione uma estação para explorar mapa e gráficos:
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
            {INEA_STATIONS.map((st) => (
              <Link
                key={st.id}
                to={`/ambiente?estacao=${st.id}&bairro=${encodeURIComponent(st.neighborhood)}&tema=ar`}
                className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 no-underline hover:border-brand-primary hover:bg-blue-50"
              >
                <span className="block text-brand-primary">{st.name}</span>
                <span className="font-normal text-slate-600">Ver série e mapa →</span>
              </Link>
            ))}
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Coleta da rede universitária UFF/Aurassure (concentrações em validação metrológica)
              </p>
              <Link to="/ambiente?aba=uff" className="text-xs font-semibold text-brand-primary underline">
                Detalhes da coleta
              </Link>
            </div>
            <ul className="mt-2 grid gap-2 sm:grid-cols-3" aria-label="Status operacional das estações UFF">
              {UFF_STATIONS.map((st) => {
                const status = stations.find((s) => s.station_id === st.id);
                const label = !mounted || stationsLoading
                  ? "Consultando operação…"
                  : status
                    ? stationCollectionLabel(status, Date.now(), Boolean(savedAt))
                    : "Operação indisponível";
                return (
                  <li key={st.id} className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs">
                    <strong className="block text-slate-900">
                      {st.name} · {st.neighborhood}
                    </strong>
                    <span className="text-slate-700">{label}</span>
                    {mounted && status?.last_measured_at && (
                      <span className="block text-[11px] text-slate-500">
                        Última leitura: {formatAurassureLocalTime(status.last_measured_at)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-slate-600">
              Nota: a disponibilidade operacional da coleta não informa se o ar está limpo ou poluído.
            </p>
          </div>
        </section>

        {/* Perguntas naturais + Bairros rápidos */}
        <section className="atlas-panel atlas-accent-territorios p-5 lg:col-span-6" aria-labelledby="home-perguntas-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="home-perguntas-heading" className="text-lg font-black text-slate-900">
              O que você quer investigar hoje?
            </h2>
            <Link to="/conhecimento" className="text-xs font-bold text-brand-primary underline">
              Ver todos os estudos →
            </Link>
          </div>

          <ul className="mt-3 space-y-2">
            {NATURAL_QUESTIONS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex flex-col justify-between gap-1 rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 no-underline transition-colors hover:border-brand-primary hover:bg-blue-50/40"
                >
                  <span className="text-sm font-bold text-slate-900">{item.question}</span>
                  <span className="text-xs text-slate-600">
                    <strong className="text-brand-primary">{item.tag}:</strong> {item.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="text-xs font-bold text-slate-700">Acesso rápido a perfis de bairros:</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {FEATURED_NEIGHBORHOODS.map((bairro) => (
                <button
                  key={bairro}
                  type="button"
                  onClick={() => handleNeighborhoodExplore(bairro)}
                  className="atlas-chip"
                >
                  {bairro}
                </button>
              ))}
              <Link to="/territorios?aba=lista" className="atlas-chip">
                Todos os 58 bairros →
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Faixa compacta: Participação social + Publicações recentes */}
      <section className="atlas-panel atlas-accent-participacao p-5" aria-labelledby="home-participacao-heading">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="home-participacao-heading" className="text-base font-black text-slate-900">
              Participação popular, rodas de conversa e publicações
            </h2>
            <p className="text-xs text-slate-700">
              Relate ocorrências ambientais do seu bairro, participe das oficinas da UFF ou consulte os últimos documentos.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/participacao" className="ui-btn !rounded-md text-xs">
              Registrar relato ou participar
            </Link>
            <Link to="/conversar" className="atlas-action-link">
              Rodas de conversa
            </Link>
            <Link to="/agenda" className="atlas-action-link">
              Agenda pública
            </Link>
          </div>
        </div>

        {mounted && (events.length > 0 || reports.length > 0) && (
          <div className="mt-4 grid gap-3 border-t border-slate-200 pt-3 md:grid-cols-2">
            {reports.length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-600">Documentos recentes</p>
                <ul className="mt-1.5 space-y-1 text-xs">
                  {reports.map((report) => (
                    <li key={report.id}>
                      <Link to={`/relatorios/${report.slug}`} className="font-semibold text-brand-primary underline">
                        {report.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {events.length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-600">Próximos encontros</p>
                <ul className="mt-1.5 space-y-1 text-xs">
                  {events.map((event) => (
                    <li key={event.id}>
                      <Link to="/agenda" className="font-semibold text-brand-primary underline">
                        {formatDate(event.start_at)} — {event.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </PortalPageShell>
  );
}
