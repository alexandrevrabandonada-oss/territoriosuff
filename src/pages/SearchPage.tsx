import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { SurfaceCard } from "../components/BrandSystem";
import { PortalPageShell } from "../components/portal";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { SEARCH_SOURCES, searchPublicPortal, type SearchSource } from "../lib/api";
import { searchUnifiedPortal } from "../lib/unifiedSearch";

const sources = Object.entries(SEARCH_SOURCES) as [SearchSource, string][];
type Results = Awaited<ReturnType<typeof searchPublicPortal>>;

const SUGGESTIONS = [
  "poluição",
  "Belmonte",
  "Retiro",
  "hospital",
  "asma",
  "saneamento",
  "arborização",
  "chuva"
];

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const online = useOnlineStatus();
  const query = (params.get("q") ?? "").slice(0, 120);
  const phrase = query.trim();
  const requested = params.get("tipo");
  const activeSource = sources.find(([source]) => source === requested)?.[0] ?? "todos";
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ phrase: string; retry: number; items: Results | null }>();
  const current = online && result?.phrase === phrase && result.retry === retry ? result : undefined;

  const unifiedGroups = useMemo(
    () => (activeSource === "todos" && phrase.length >= 2 ? searchUnifiedPortal(phrase) : []),
    [activeSource, phrase]
  );

  useEffect(() => {
    if (!online || phrase.length < 2) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void searchPublicPortal(phrase, controller.signal).then(
        (items) => {
          if (!controller.signal.aborted) setResult({ phrase, retry, items });
        },
        () => {
          if (!controller.signal.aborted) setResult({ phrase, retry, items: null });
        }
      );
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [online, phrase, retry]);

  function update(next: string, type: string, replace = false) {
    setParams({ q: next, tipo: type }, { replace });
  }

  const visible = current?.items?.filter((entry) => activeSource === "todos" || activeSource === entry.source) ?? [];
  const remoteCount = visible.reduce((total, source) => total + source.items.length, 0);
  const localCount = unifiedGroups.reduce((total, group) => total + group.items.length, 0);
  const totalCount = remoteCount + localCount;
  const unavailable = visible.filter((source) => source.unavailable);
  const failure = current?.items === null;
  const loading = online && phrase.length >= 2 && !current;

  return (
    <PortalPageShell className="search-stage space-y-6 pb-12">
      <header className="space-y-2">
        <h1 className="text-3xl font-black text-text-primary md:text-5xl">Busca integrada no SEMEAR</h1>
        <p className="text-text-secondary">
          Pesquise em linguagem natural por bairros, estações, indicadores de ar e saúde, estudos reproduzíveis,
          relatórios e atividades públicas.
        </p>
      </header>

      <SurfaceCard className="space-y-4 p-4 md:p-6">
        <label className="block font-semibold" htmlFor="global-search">
          O que você procura em Volta Redonda?
        </label>
        <input
          id="global-search"
          type="search"
          maxLength={120}
          value={query}
          placeholder="Ex.: poluição, Belmonte, hospital, asma, saneamento, estudo..."
          onChange={(event) => update(event.target.value, activeSource, true)}
          className="motion-focus min-h-11 w-full rounded-xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary"
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">Sugestões rápidas:</span>
          {SUGGESTIONS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => update(term, "todos")}
              className="rounded-full border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-brand-primary hover:text-brand-primary"
            >
              {term}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Tipos de conteúdo" className="flex flex-wrap gap-2">
          {([["todos", "Todos"], ...sources] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeSource === id}
              className={"motion-focus ui-segment-tab min-h-11 " + (activeSource === id ? "ui-segment-tab-active" : "")}
              onClick={() => update(query, id)}
            >
              {label}
            </button>
          ))}
        </div>
      </SurfaceCard>

      <div role="status" aria-atomic="true" className="text-sm text-text-secondary">
        {phrase.length < 2
          ? "Digite ao menos dois caracteres para buscar bairros, estações, indicadores, estudos e publicações."
          : !online
            ? localCount > 0
              ? `${localCount} resultado(s) do índice local disponível offline.`
              : "Sem conexão. Nenhum item correspondente no índice local offline."
            : loading
              ? localCount > 0
                ? `${localCount} resultado(s) imediatos do observatório; consultando publicações…`
                : "Buscando no observatório e publicações…"
              : totalCount === 0 && (failure || (visible.length > 0 && unavailable.length === visible.length))
                ? "Não foi possível consultar as fontes remotas selecionadas."
                : unavailable.length && totalCount > 0
                  ? `${totalCount} resultado(s) exibido(s). Indisponível no momento: ${unavailable
                      .map((entry) => SEARCH_SOURCES[entry.source])
                      .join(", ")}.`
                  : totalCount === 0
                    ? "Nenhum resultado encontrado para este termo."
                    : `${totalCount} resultado(s) encontrado(s) no observatório e publicações.`}
      </div>

      {(failure || unavailable.length > 0) && online && (
        <button type="button" className="ui-btn-secondary motion-focus" onClick={() => setRetry((value) => value + 1)}>
          Tentar novamente
        </button>
      )}

      {/* Resultados imediatos do observatório (bairros, estações, indicadores, estudos, áreas) */}
      {unifiedGroups.map((group) => (
        <section key={group.category} aria-labelledby={`unified-${group.category}`} className="space-y-3">
          <h2 id={`unified-${group.category}`} className="text-xl font-bold text-slate-900">
            {group.label}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {group.items.map((item) => (
              <li
                key={item.id}
                className="min-w-0 rounded-xl border border-border-subtle bg-white p-4 [overflow-wrap:anywhere]"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{item.categoryLabel}</p>
                <Link className="motion-focus mt-1 block font-bold text-brand-primary underline" to={item.href}>
                  {item.title}
                </Link>
                <p className="mt-1.5 text-sm text-text-secondary">{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* Resultados remotos do acervo, relatórios e agenda */}
      {visible
        .filter((entry) => entry.items.length > 0)
        .map((entry) => (
          <section key={entry.source} aria-labelledby={"search-" + entry.source} className="space-y-3">
            <h2 id={"search-" + entry.source} className="text-xl font-bold text-slate-900">
              {SEARCH_SOURCES[entry.source]}
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {entry.items.map((item) => (
                <li
                  key={item.id}
                  className="min-w-0 rounded-xl border border-border-subtle bg-white p-4 [overflow-wrap:anywhere]"
                >
                  <p className="text-sm text-text-secondary">{item.type}</p>
                  <Link className="motion-focus font-bold text-brand-primary underline" to={item.href}>
                    {item.title}
                  </Link>
                  {item.description && <p className="mt-2 line-clamp-3 text-sm text-text-secondary">{item.description}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}
    </PortalPageShell>
  );
}
