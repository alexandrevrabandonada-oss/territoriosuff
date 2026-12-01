import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { SurfaceCard } from "../components/BrandSystem";
import { PortalPageShell } from "../components/portal";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { SEARCH_SOURCES, searchPublicPortal, type SearchSource } from "../lib/api";

const sources = Object.entries(SEARCH_SOURCES) as [SearchSource, string][];
type Results = Awaited<ReturnType<typeof searchPublicPortal>>;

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

  useEffect(() => {
    if (!online || phrase.length < 2) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void searchPublicPortal(phrase, controller.signal).then(items => {
        if (!controller.signal.aborted) setResult({ phrase, retry, items });
      }, () => {
        if (!controller.signal.aborted) setResult({ phrase, retry, items: null });
      });
    }, 250);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [online, phrase, retry]);

  function update(next: string, type: string, replace = false) {
    setParams({ q: next, tipo: type }, { replace });
  }

  const visible = current?.items?.filter(entry => activeSource === "todos" || activeSource === entry.source) ?? [];
  const resultsCount = visible.reduce((total, source) => total + source.items.length, 0);
  const unavailable = visible.filter(source => source.unavailable);
  const failure = current?.items === null;
  const loading = online && phrase.length >= 2 && !current;

  return (
    <PortalPageShell className="search-stage">
      <header className="space-y-2">
        <h1 className="text-3xl font-black text-text-primary md:text-5xl">Busca no portal</h1>
        <p className="text-text-secondary">Pesquise artigos, notícias, relatórios, dossiês territoriais e outras publicações do SEMEAR.</p>
      </header>
      <SurfaceCard className="space-y-4 p-4 md:p-6">
        <label className="block font-semibold" htmlFor="global-search">Pesquisar publicações</label>
        <input id="global-search" type="search" maxLength={120} value={query} placeholder="Tema ou título"
          onChange={event => update(event.target.value, activeSource, true)}
          className="motion-focus min-h-11 w-full rounded-xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary" />
        <div role="group" aria-label="Tipos de conteúdo" className="flex flex-wrap gap-2">
          {([["todos", "Todos"], ...sources] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={activeSource === id}
              className={"motion-focus ui-segment-tab min-h-11 " + (activeSource === id ? "ui-segment-tab-active" : "")}
              onClick={() => update(query, id)}>{label}</button>
          ))}
        </div>
      </SurfaceCard>

      <div role="status" aria-atomic="true" className="text-sm text-text-secondary">
        {!online ? "Busca indisponível offline."
          : phrase.length < 2 ? "Digite ao menos dois caracteres."
          : loading ? "Buscando publicações…"
          : failure || (visible.length > 0 && unavailable.length === visible.length) ? "Não foi possível consultar as fontes selecionadas."
          : unavailable.length ? "Resultados parciais. Indisponível: " + unavailable.map(entry => SEARCH_SOURCES[entry.source]).join(", ") + "."
          : resultsCount === 0 ? "Nenhuma publicação encontrada nas fontes consultadas."
          : resultsCount + " resultado(s) exibido(s), até 12 por fonte."}
      </div>
      {(failure || unavailable.length > 0) && <button type="button" className="ui-btn-secondary motion-focus" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button>}
      {visible.filter(entry => entry.items.length > 0).map(entry => (
        <section key={entry.source} aria-labelledby={"search-" + entry.source} className="space-y-3">
          <h2 id={"search-" + entry.source} className="text-xl font-bold">{SEARCH_SOURCES[entry.source]}</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {entry.items.map(item => (
              <li key={item.id} className="min-w-0 rounded-xl border border-border-subtle p-4 [overflow-wrap:anywhere]">
                <p className="text-sm text-text-secondary">{item.type}</p>
                <Link className="motion-focus font-bold text-brand-primary underline" to={item.href}>{item.title}</Link>
                {item.description && <p className="mt-2 line-clamp-3 text-sm text-text-secondary">{item.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </PortalPageShell>
  );
}
