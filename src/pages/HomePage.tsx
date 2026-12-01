import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../data/volta-redonda-neighborhood-names";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { usePortalContext } from "../contexts/PortalContext";
import type { Event, ReportDocument } from "../lib/api";

const NEIGHBORHOOD_NAMES = VOLTA_REDONDA_NEIGHBORHOOD_NAMES;

const REPORT_KIND_LABEL: Record<ReportDocument["kind"], string> = {
  relatorio: "Relatório",
  "nota-tecnica": "Nota Técnica",
  boletim: "Boletim",
  anexo: "Anexo"
};

const QUICK_SEARCH_PROMPTS = [
  { label: "Qualidade do ar e PM10", query: "poluicao" },
  { label: "Estação Belmonte", query: "Belmonte" },
  { label: "Hospitais e saúde (CNES)", query: "hospital" },
  { label: "Internações respiratórias", query: "asma" },
  { label: "Saneamento e arborização", query: "saneamento" }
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
  const [searchInput, setSearchInput] = useState("");
  const [selectedBairro, setSelectedBairro] = useState("");
  const [events, setEvents] = useState<Event[]>([]);
  const [reports, setReports] = useState<ReportDocument[]>([]);
  const [loadingContent, setLoadingContent] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoadingContent(true);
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
      } finally {
        if (active) setLoadingContent(false);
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
    if (q) {
      navigate(`/buscar?q=${encodeURIComponent(q)}`);
    } else {
      navigate("/buscar");
    }
  }

  function handleNeighborhoodExplore() {
    if (!selectedBairro) {
      navigate("/territorios");
      return;
    }
    updateContext({ bairro: selectedBairro, tema: "territorio" });
    navigate(`/territorios?bairro=${encodeURIComponent(selectedBairro)}&tema=territorio`);
  }

  return (
    <PortalPageShell className="space-y-8 pb-12" aria-labelledby="home-title">
      {/* Seção A — Identidade e propósito */}
      <section className="semear-card p-6 md:p-10" aria-labelledby="home-title">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-info">Universidade Federal Fluminense · UFF</span>
          <span className="semear-badge semear-badge-ok">Observatório Público de Volta Redonda</span>
        </div>

        <div className="mt-4 max-w-4xl space-y-3">
          <h1 id="home-title" className="text-3xl font-black tracking-tight text-slate-900 md:text-5xl">
            Projeto UFF SEMEAR
          </h1>
          <p className="text-lg font-medium leading-relaxed text-slate-700 md:text-xl">
            Ciência aberta e linguagem clara para entender a <strong>qualidade do ar</strong>, os{" "}
            <strong>58 bairros</strong> e a <strong>saúde coletiva</strong> de Volta Redonda.
          </p>
        </div>

        {/* Seção B — Busca integrada e exploração imediata */}
        <div className="mt-6 grid gap-4 lg:grid-cols-12">
          <form
            role="search"
            aria-label="Busca no portal SEMEAR"
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-3 sm:flex-row lg:col-span-7"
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
              placeholder="Busque bairro, estação, poluição, hospital, saneamento ou estudo..."
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-500"
            />
            <button type="submit" className="ui-btn min-h-11 shrink-0 px-5 text-sm">
              Buscar
            </button>
          </form>

          <div className="flex flex-col gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-3 sm:flex-row lg:col-span-5">
            <label htmlFor="home-bairro-select" className="sr-only">
              Explorar dados do seu bairro
            </label>
            <select
              id="home-bairro-select"
              value={selectedBairro}
              onChange={(event) => setSelectedBairro(event.target.value)}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              <option value="">Escolha seu bairro (58 bairros)</option>
              {NEIGHBORHOOD_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNeighborhoodExplore}
              className="ui-btn-secondary min-h-11 shrink-0 px-4 text-sm"
            >
              Ver bairro
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-600">Comece por uma pergunta:</span>
          {QUICK_SEARCH_PROMPTS.map((item) => (
            <Link
              key={item.query}
              to={`/buscar?q=${encodeURIComponent(item.query)}`}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 no-underline hover:border-brand-primary hover:text-brand-primary"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </section>

      {/* Seções C, D e E — Três pilares centrais do observatório */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Seção C — Situação atual do monitoramento */}
        <section className="semear-card flex flex-col justify-between p-6" aria-labelledby="home-ambiente-heading">
          <div>
            <span className="semear-badge semear-badge-info">Ambiente · Ar e Clima</span>
            <h2 id="home-ambiente-heading" className="mt-3 text-xl font-black text-slate-900">
              Situação do monitoramento do ar
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Acompanhe a operação das <strong>3 estações UFF/Aurassure</strong> (em validação metrológica) e a série
              histórica oficial do <GlossaryTerm term="INEA" /> (Belmonte, Retiro e Santa Cecília) para{" "}
              <GlossaryTerm term="PM10" /> e <GlossaryTerm term="PM2.5" />.
            </p>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              Separamos sempre o status operacional da coleta da validade científica das concentrações.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3 text-sm font-bold">
            <Link to={buildContextualLink("/ambiente")} className="ui-btn text-xs">
              Explorar Ambiente
            </Link>
            <Link to="/qualidade-ar/inea" className="inline-flex min-h-10 items-center text-brand-primary underline">
              Radar oficial INEA
            </Link>
          </div>
        </section>

        {/* Seção D — Panorama dos territórios */}
        <section className="semear-card flex flex-col justify-between p-6" aria-labelledby="home-territorios-heading">
          <div>
            <span className="semear-badge semear-badge-ok">Territórios · 58 bairros</span>
            <h2 id="home-territorios-heading" className="mt-3 text-xl font-black text-slate-900">
              Panorama dos bairros
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Compare saneamento, arborização, renda e demografia com dados oficiais do <GlossaryTerm term="IBGE" />{" "}
              (Censo 2022) e veja onde existem ou faltam estações de monitoramento.
            </p>
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              Sem rankings arbitrários: cada indicador exibe numerador, denominador e lacunas reais.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3 text-sm font-bold">
            <Link to={buildContextualLink("/territorios")} className="ui-btn text-xs">
              Explorar Territórios
            </Link>
            <Link to="/mapa" className="inline-flex min-h-10 items-center text-brand-primary underline">
              Abrir mapa interativo
            </Link>
          </div>
        </section>

        {/* Seção E — Saúde coletiva */}
        <section className="semear-card flex flex-col justify-between p-6" aria-labelledby="home-saude-heading">
          <div>
            <span className="semear-badge semear-badge-warn">Saúde Coletiva · Municipal</span>
            <h2 id="home-saude-heading" className="mt-3 text-xl font-black text-slate-900">
              Internações e rede de saúde
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Consulte 81 meses contínuos de internações respiratórias no <GlossaryTerm term="SIH-SUS" /> (2020–2026) e
              o retrato dos 1.119 estabelecimentos ativos no <GlossaryTerm term="CNES" />.
            </p>
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-950">
              Dados em escala municipal (Volta Redonda), protegidos por supressão estatística e não atribuídos a bairros.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3 text-sm font-bold">
            <Link to={buildContextualLink("/saude")} className="ui-btn text-xs">
              Explorar Saúde Coletiva
            </Link>
          </div>
        </section>
      </div>

      {/* Seção F — Estudos e descobertas */}
      <section className="semear-card p-6 md:p-8" aria-labelledby="home-estudos-heading">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="semear-badge semear-badge-info">Conhecimento · Ciência Aberta</span>
            <h2 id="home-estudos-heading" className="mt-2 text-2xl font-black text-slate-900">
              Estudos reproduzíveis e publicações recentes
            </h2>
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-bold">
            <Link to="/conhecimento" className="text-brand-primary underline">
              Central de Conhecimento →
            </Link>
            <Link to="/relatorios" className="text-brand-primary underline">
              Todos os relatórios →
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Link
            to="/conhecimento?tema=ar"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-brand-primary">Estudo REL-34-A</span>
            <strong className="mt-1 block text-sm font-bold text-slate-900">
              Evolução histórica da qualidade do ar em Volta Redonda
            </strong>
            <span className="mt-1 block text-xs text-slate-600">
              Série INEA 2020–2026, episódios de atenção e cobertura por estação.
            </span>
          </Link>
          <Link
            to="/conhecimento?tema=saude"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-brand-primary">Estudos REL-34-B e D</span>
            <strong className="mt-1 block text-sm font-bold text-slate-900">
              Internações respiratórias e rede assistencial CNES
            </strong>
            <span className="mt-1 block text-xs text-slate-600">
              Série SIH-SUS municipal (81 meses) e estrutura hospitalar e básica.
            </span>
          </Link>
          <Link
            to="/conhecimento?tema=territorio"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-brand-primary">Estudo REL-34-C</span>
            <strong className="mt-1 block text-sm font-bold text-slate-900">
              Desigualdades territoriais de saneamento e infraestrutura
            </strong>
            <span className="mt-1 block text-xs text-slate-600">
              Retrato comparável dos 58 bairros no Censo IBGE 2022.
            </span>
          </Link>
        </div>

        {!loadingContent && reports.length > 0 && (
          <div className="mt-6 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Últimos documentos publicados
            </h3>
            <ul className="mt-3 grid gap-3 md:grid-cols-3">
              {reports.map((report) => (
                <li key={report.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-xs font-semibold text-slate-500">
                    {REPORT_KIND_LABEL[report.kind]} · {formatDate(report.published_at) || String(report.year ?? "")}
                  </span>
                  <Link
                    to={`/relatorios/${report.slug}`}
                    className="mt-1 block text-sm font-bold text-brand-primary underline"
                  >
                    {report.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Seção G — Participação social */}
      <section className="semear-card p-6 md:p-8" aria-labelledby="home-participacao-heading">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <span className="semear-badge semear-badge-ok">Participação Popular</span>
            <h2 id="home-participacao-heading" className="mt-2 text-2xl font-black text-slate-900">
              Construa o observatório com a gente
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Relate episódios ambientais percebidos no seu bairro, acompanhe as rodas de conversa e participe da agenda
              aberta de oficinas da UFF em Volta Redonda.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/participacao" className="ui-btn text-xs">
              Como participar
            </Link>
            <Link to="/conversar" className="ui-btn-secondary text-xs">
              Rodas de conversa
            </Link>
            <Link to="/agenda" className="ui-btn-secondary text-xs">
              Ver agenda
            </Link>
          </div>
        </div>

        {!loadingContent && events.length > 0 && (
          <div className="mt-5 grid gap-3 border-t border-slate-200 pt-5 md:grid-cols-3">
            {events.map((event) => (
              <Link
                key={event.id}
                to="/agenda"
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 no-underline hover:border-brand-primary"
              >
                <span className="text-xs font-bold text-brand-primary">{formatDate(event.start_at)}</span>
                <strong className="mt-1 block text-sm font-bold text-slate-900">{event.title}</strong>
                {typeof event.location === "string" && event.location && (
                  <span className="mt-1 block text-xs text-slate-600">{event.location}</span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </PortalPageShell>
  );
}
