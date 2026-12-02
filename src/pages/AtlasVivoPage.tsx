import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { AskSemearPanel } from "../components/atlas/AskSemearPanel";
import { AtlasExploreMode } from "../components/atlas/AtlasExploreMode";
import { InteractiveStoryReader } from "../components/atlas/InteractiveStoryReader";
import { MyTerritoryBar } from "../components/atlas/MyTerritoryBar";
import { PortalPageShell } from "../components/portal";
import { usePortalContext } from "../contexts/PortalContext";
import { translateAtlas, type Locale } from "../lib/i18n";
import {
  getKnowledgeGraph,
  getRelatedEntities,
  type KnowledgeEntity
} from "../lib/knowledgeGraph";
import { readMyTerritoryPreferences } from "../lib/myTerritoryPrefs";
import { normalizeCanonicalNeighborhood } from "../lib/portalContextContract";
import { startSafeViewTransition } from "../lib/viewTransitions";

type AtlasModeId = "explorar" | "perguntar" | "aprender" | "investigar";

const MODE_ORDER: AtlasModeId[] = ["explorar", "perguntar", "aprender", "investigar"];

function resolveMode(raw: string | null): AtlasModeId {
  if (raw === "perguntar" || raw === "aprender" || raw === "investigar") return raw;
  return "explorar";
}

export function AtlasVivoPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, updateContext } = usePortalContext();
  const [locale, setLocale] = useState<Locale>("pt-BR");
  const [selectedGraphEntityId, setSelectedGraphEntityId] = useState<string>("study:qualidade-do-ar");

  const activeMode = resolveMode(searchParams.get("modo"));
  const activeBairro = normalizeCanonicalNeighborhood(context.bairro) ?? "Retiro";

  useEffect(() => {
    setLocale(readMyTerritoryPreferences().locale);
  }, []);

  const graph = useMemo(() => getKnowledgeGraph(), []);
  const graphSelectableEntities = useMemo<KnowledgeEntity[]>(
    () => graph.entities.filter((e) => e.type !== "neighborhood").slice(0, 18),
    [graph]
  );
  const graphRelations = useMemo(
    () => getRelatedEntities(selectedGraphEntityId),
    [selectedGraphEntityId]
  );

  function switchMode(nextMode: AtlasModeId) {
    startSafeViewTransition(() => {
      const next = new URLSearchParams(searchParams);
      next.set("modo", nextMode);
      setSearchParams(next, { replace: false });
    });
  }

  return (
    <PortalPageShell aria-labelledby="atlas-vivo-title" className="space-y-5 pb-12">
      <header className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-wide text-brand-primary">
          Observatório Científico Integrado · Volta Redonda (RJ)
        </p>
        <h1 id="atlas-vivo-title" className="atlas-hero-title">
          {translateAtlas(locale, "atlas.title")}
        </h1>
        <p className="atlas-muted max-w-3xl">
          {translateAtlas(locale, "atlas.subtitle")}
        </p>
      </header>

      <MyTerritoryBar
        currentNeighborhood={activeBairro}
        onSelectNeighborhood={(name) => updateContext({ bairro: name, tema: "territorio" })}
        locale={locale}
        onLocaleChange={setLocale}
      />

      {/* Abas dos 4 Modos */}
      <div
        role="tablist"
        aria-label="Modos do SEMEAR Atlas Vivo"
        className="flex flex-wrap gap-2 border-b border-slate-300 pb-3"
      >
        {MODE_ORDER.map((modeId, idx) => {
          const selected = activeMode === modeId;
          return (
            <button
              key={modeId}
              type="button"
              role="tab"
              id={`atlas-tab-${modeId}`}
              aria-selected={selected}
              aria-controls={`atlas-panel-${modeId}`}
              onClick={() => switchMode(modeId)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") switchMode(MODE_ORDER[(idx + 1) % MODE_ORDER.length]);
                else if (e.key === "ArrowLeft") switchMode(MODE_ORDER[(idx - 1 + MODE_ORDER.length) % MODE_ORDER.length]);
                else if (e.key === "Home") switchMode(MODE_ORDER[0]);
                else if (e.key === "End") switchMode(MODE_ORDER[MODE_ORDER.length - 1]);
              }}
              className={`min-h-10 rounded-lg border px-4 py-2 text-sm font-extrabold transition-colors ${
                selected
                  ? "border-brand-primary bg-brand-primary text-white shadow-sm"
                  : "border-slate-300 bg-white text-slate-900 hover:border-brand-primary"
              }`}
            >
              {translateAtlas(locale, `atlas.mode.${modeId}`)}
            </button>
          );
        })}
      </div>

      {/* Painel do Modo Ativo */}
      <div id={`atlas-panel-${activeMode}`} role="tabpanel" aria-labelledby={`atlas-tab-${activeMode}`}>
        {activeMode === "explorar" && <AtlasExploreMode locale={locale} />}

        {activeMode === "perguntar" && (
          <AskSemearPanel
            locale={locale}
            initialQuery={searchParams.get("q") || undefined}
            onSelectNeighborhood={(name) => {
              updateContext({ bairro: name, tema: "territorio" });
              switchMode("explorar");
            }}
          />
        )}

        {activeMode === "aprender" && (
          <InteractiveStoryReader
            initialChapterIndex={Math.max(0, Number(searchParams.get("capitulo") || "1") - 1)}
          />
        )}

        {activeMode === "investigar" && (
          <section aria-labelledby="investigar-mode-heading" className="atlas-panel space-y-5 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="investigar-mode-heading" className="text-xl font-black text-slate-900">
                  Laboratório Analítico & Grafo de Entidades
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  Inspecione o catálogo tipado de estações, indicadores, estudos, datasets e fontes oficiais, ou abra o caderno local de investigação verificável.
                </p>
              </div>
              <Link to="/investigacao" className="atlas-btn-primary text-xs">
                Abrir caderno local (/investigacao) →
              </Link>
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-5">
                <label htmlFor="graph-entity-select" className="block text-xs font-bold text-slate-900">
                  Entidade científica do grafo ({graph.entities.length} nós totais)
                </label>
                <select
                  id="graph-entity-select"
                  value={selectedGraphEntityId}
                  onChange={(e) => setSelectedGraphEntityId(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-sm font-semibold text-slate-900"
                >
                  {graphSelectableEntities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      [{ent.type}] {ent.label}
                    </option>
                  ))}
                </select>
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
                  {graph.byId.get(selectedGraphEntityId)?.summary}
                </p>
              </div>

              <div className="space-y-2 lg:col-span-7">
                <h3 className="text-xs font-black uppercase tracking-wide text-slate-900">
                  Relações rastreáveis ({graphRelations.length})
                </h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {graphRelations.map(({ relation, entity }) => (
                    <li key={`${relation.relation}:${entity.id}`} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                      <span className="block text-[11px] font-extrabold text-brand-primary">
                        {relation.label} ({entity.type})
                      </span>
                      <Link to={entity.href} className="mt-0.5 block font-bold text-slate-900 underline">
                        {entity.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}
      </div>
    </PortalPageShell>
  );
}
