import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "../../styles/acervo.css";

import { IconShell, SurfaceCard } from "../../components/BrandSystem";
import { BrandIllustratedEmptyState, BrandTextureSkeleton } from "../../components/BrandMicro";
import { discoverPublicAcervo, type AcervoItem } from "../../lib/api";
import { ACERVO_KIND_LABELS, type AcervoArea, AREA_KINDS } from "../../lib/acervo";
import { matchesAcervo } from "../../lib/acervoDiscovery";
import { AcervoReference } from "./AcervoReference";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { usePageMetadata } from "../../hooks/usePageMetadata";

const AREA_ORDER: AcervoArea[] = ["artigos", "noticias", "midias", "documentos"];

const AREA_META: Record<AcervoArea, { label: string; shortLabel: string; eyebrow: string; emoji: string; description: string; detail: string; tone: "brand" | "seed" | "lab" | "warm"; accent: string; gradient: string }> = {
  artigos: {
    label: "Artigos científicos",
    shortLabel: "Artigos",
    eyebrow: "Pesquisa aberta",
    emoji: "📄",
    description: "Papers, estudos e publicações acadêmicas do Acervo SEMEAR.",
    detail: "Produção científica organizada para leitura pública, referência técnica e uso em ações de educação ambiental.",
    tone: "brand",
    accent: "from-brand-primary to-accent-lab",
    gradient: "from-brand-primary/14 via-surface-1 to-accent-lab/10"
  },
  noticias: {
    label: "Notícias e matérias",
    shortLabel: "Notícias",
    eyebrow: "Memória pública",
    emoji: "📰",
    description: "Cobertura jornalística, matérias históricas e clipping sobre qualidade do ar e meio ambiente.",
    detail: "Registros editoriais que ajudam a contextualizar território, saúde, ambiente e participação social.",
    tone: "seed",
    accent: "from-accent-seed to-brand-primary",
    gradient: "from-accent-seed/14 via-surface-1 to-brand-primary/10"
  },
  midias: {
    label: "Mídias",
    shortLabel: "Mídias",
    eyebrow: "Registro audiovisual",
    emoji: "🎬",
    description: "Fotos, vídeos, galerias e materiais audiovisuais do Acervo.",
    detail: "Narrativas visuais e sonoras para aproximar dados, pessoas e territórios.",
    tone: "lab",
    accent: "from-accent-lab to-brand-primary",
    gradient: "from-accent-lab/14 via-surface-1 to-brand-primary/10"
  },
  documentos: {
    label: "Documentos e relatórios",
    shortLabel: "Documentos",
    eyebrow: "Base documental",
    emoji: "🏛️",
    description: "Documentos históricos, relatórios técnicos, boletins e registros institucionais.",
    detail: "Materiais de referência para auditoria pública, memória institucional e acompanhamento técnico.",
    tone: "warm",
    accent: "from-accent-brown to-brand-primary",
    gradient: "from-accent-yellow/18 via-surface-1 to-brand-primary/10"
  }
};

const SOURCE_TYPE_LABELS: Record<string, string> = {
  cientifico: "Científico",
  imprensa: "Imprensa",
  institucional: "Institucional",
  pessoal: "Pessoal",
  academic_journal: "Revista acadêmica",
  book: "Livro",
  book_chapter: "Capítulo de livro",
  thesis: "Tese/dissertação",
  audiovisual: "Audiovisual",
  historico: "Histórico"
};

function isAcervoArea(value: string | undefined): value is AcervoArea {
  return value === "artigos" || value === "noticias" || value === "midias" || value === "documentos";
}

export function AcervoListPage() {
  const { area } = useParams<{ area: string }>();
  const online = useOnlineStatus();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string; items: AcervoItem[]; state: "complete" | "partial" | "error";
  }>();
  const key = area + ":" + attempt;
  const current = online && result?.key === key ? result : undefined;
  const items = useMemo(() => current?.items ?? [], [current]);
  const loading = online && !current;

  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const areaMetadata = isAcervoArea(area) ? AREA_META[area] : null;

  usePageMetadata({
    title: areaMetadata?.label,
    description: areaMetadata?.description
  });

  useEffect(() => {
    setSearch("");
    setTagFilter("");
    setYearFilter("");
    setSourceTypeFilter("");
    setFeaturedOnly(false);
  }, [area]);

  useEffect(() => {
    if (!isAcervoArea(area)) return;
    if (!online) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    void discoverPublicAcervo(AREA_KINDS[area], controller.signal).then(({ items, complete }) => {
      if (!controller.signal.aborted) setResult({ key, items, state: complete ? "complete" : "partial" });
    }, () => {
      if (!controller.signal.aborted) setResult({ key, items: [], state: "error" });
    });
    return () => controller.abort();
  }, [area, key, online]);

  const allTags = useMemo(() => Array.from(new Set(items.flatMap((i) => i.tags))).sort(), [items]);
  const allYears = useMemo(
    () => Array.from(new Set(items.map((i) => i.year).filter((y): y is number => y !== null))).sort((a, b) => b - a).map(String),
    [items]
  );
  const allSourceTypes = useMemo(() => Array.from(new Set(items.map((i) => i.source_type).filter((t): t is string => t !== null))).sort(), [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchSearch = matchesAcervo(item, search);
      const matchTag = !tagFilter || item.tags.includes(tagFilter);
      const matchYear = !yearFilter || String(item.year ?? "") === yearFilter;
      const matchSourceType = !sourceTypeFilter || item.source_type === sourceTypeFilter;
      const matchFeatured = !featuredOnly || item.featured;
      return matchSearch && matchTag && matchYear && matchSourceType && matchFeatured;
    });
  }, [items, search, tagFilter, yearFilter, sourceTypeFilter, featuredOnly]);

  if (!isAcervoArea(area)) {
    return (
      <p aria-live="polite" className="rounded-md border border-error bg-error/10 p-3 text-base text-error" role="alert">
        Área inválida. Use /acervo/artigos, /acervo/noticias, /acervo/midias ou /acervo/documentos.
      </p>
    );
  }

  const meta = AREA_META[area];
  const activeFilterCount = [search, tagFilter, yearFilter, sourceTypeFilter, featuredOnly ? "featured" : ""].filter(Boolean).length;
  const status = !online ? "Acervo indisponível offline. Reconecte-se para atualizar."
    : loading ? "Carregando publicações…"
    : current?.state === "error" ? "Não foi possível carregar as publicações."
    : current?.state === "partial" ? "Resultados parciais. A contagem e os filtros consideram apenas os itens recebidos."
    : null;

  return (
    <section className="space-y-7 md:space-y-9">
      <SurfaceCard className={`signature-shell overflow-hidden bg-gradient-to-br ${meta.gradient} p-0`}>
        <div className="relative grid gap-6 p-5 md:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/45 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute bottom-0 right-10 hidden h-36 w-36 rounded-full border border-brand-primary/10 bg-[radial-gradient(circle,rgba(0,93,170,0.12)_1px,transparent_1.5px)] bg-[length:13px_13px] md:block" aria-hidden="true" />

          <div className="relative min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <span className="section-badge">Acervo / {meta.eyebrow}</span>
            </div>
            <div className="mt-6 flex flex-col gap-5 md:flex-row md:items-end">
              <IconShell tone={meta.tone} className="h-16 w-16 rounded-[1.35rem] text-2xl shadow-[0_18px_40px_rgba(17,38,59,0.10)]">
                <span aria-hidden="true">{meta.emoji}</span>
              </IconShell>
              <div className="min-w-0">
                <h1 className="max-w-4xl text-4xl font-black leading-[0.95] tracking-[-0.045em] text-text-primary md:text-6xl">
                  {meta.label}
                </h1>
                <p className="mt-4 max-w-3xl text-base leading-relaxed text-text-secondary md:text-lg">
                  {meta.description} {meta.detail}
                </p>
              </div>
            </div>
          </div>

        </div>
      </SurfaceCard>

      <nav aria-label="Áreas do acervo" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {AREA_ORDER.map((areaKey) => {
          const areaMeta = AREA_META[areaKey];
          const isActive = areaKey === area;
          return (
            <Link
              key={areaKey}
              aria-current={isActive ? "page" : undefined}
              to={`/acervo/${areaKey}`}
              className={`group relative overflow-hidden rounded-[1.35rem] border p-4 transition-all duration-200 ${isActive ? "border-brand-primary/25 bg-white shadow-[0_18px_42px_rgba(0,93,170,0.12)]" : "border-border-subtle bg-white/70 hover:-translate-y-0.5 hover:border-brand-primary/20 hover:bg-white hover:shadow-[0_16px_36px_rgba(17,38,59,0.08)]"}`}
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${areaMeta.accent} ${isActive ? "opacity-100" : "opacity-35 group-hover:opacity-80"}`} aria-hidden="true" />
              <div className="flex items-center gap-3">
                <IconShell tone={areaMeta.tone} className="h-11 w-11 rounded-2xl text-lg">
                  <span aria-hidden="true">{areaMeta.emoji}</span>
                </IconShell>
                <div className="min-w-0">
                  <p className="text-sm font-black text-text-primary">{areaMeta.shortLabel}</p>
                  <p className="truncate text-xs font-semibold text-text-secondary">{areaMeta.eyebrow}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      <SurfaceCard className="p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-brand-primary-dark">Refinar acervo</p>
            <p className="text-sm text-text-secondary">Busque por título, resumo, autoria, fonte, tag, ano ou referência.</p>
          </div>
          {activeFilterCount > 0 && (
            <button
              className="ui-btn-ghost"
              onClick={() => { setSearch(""); setTagFilter(""); setYearFilter(""); setSourceTypeFilter(""); setFeaturedOnly(false); }}
              type="button"
            >
              Limpar {activeFilterCount} filtro{activeFilterCount > 1 ? "s" : ""}
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_repeat(3,minmax(0,0.8fr))_auto]">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.18em] text-text-secondary">Busca</span>
            <input
              className="motion-focus min-h-[3rem] w-full rounded-2xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary outline-none"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ex.: poluição 2024 ou DOI"
              type="search"
              value={search}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.18em] text-text-secondary">Tag</span>
            <select
              className="motion-focus min-h-[3rem] w-full rounded-2xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary outline-none"
              onChange={(e) => setTagFilter(e.target.value)}
              value={tagFilter}
            >
              <option value="">Todas</option>
              {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.18em] text-text-secondary">Ano</span>
            <select
              className="motion-focus min-h-[3rem] w-full rounded-2xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary outline-none"
              onChange={(e) => setYearFilter(e.target.value)}
              value={yearFilter}
            >
              <option value="">Todos</option>
              {allYears.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.18em] text-text-secondary">Fonte</span>
            <select
              className="motion-focus min-h-[3rem] w-full rounded-2xl border border-border-subtle bg-surface-1 px-4 text-base text-text-primary outline-none"
              onChange={(e) => setSourceTypeFilter(e.target.value)}
              value={sourceTypeFilter}
            >
              <option value="">Todas</option>
              {allSourceTypes.map((t) => <option key={t} value={t}>{SOURCE_TYPE_LABELS[t] || t}</option>)}
            </select>
          </label>
          <div className="flex flex-col justify-end">
            <label className="flex min-h-[3rem] cursor-pointer items-center gap-2 rounded-2xl border border-border-subtle bg-surface-1 px-4">
              <input
                checked={featuredOnly}
                className="size-4 rounded border-border-subtle bg-white text-brand-primary focus:ring-brand-primary"
                onChange={(e) => setFeaturedOnly(e.target.checked)}
                type="checkbox"
              />
              <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Apenas destaques</span>
            </label>
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4 mt-4">
            <span className="text-xs font-black uppercase tracking-[0.16em] text-text-secondary">Tags Populares:</span>
            <div className="flex flex-wrap gap-1.5 max-h-[80px] overflow-y-auto">
              {allTags.slice(0, 15).map((tag) => {
                const isActive = tagFilter === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(isActive ? "" : tag)}
                    aria-pressed={isActive}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                      isActive
                        ? "border-brand-primary bg-brand-primary text-white shadow-md shadow-brand-primary/10"
                        : "border-border-subtle bg-surface-2 text-text-secondary hover:border-brand-primary/30 hover:text-text-primary"
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-gradient-to-r from-surface-1 to-brand-primary-soft/35 px-5 py-4">
          <div>
            <h2 className="text-xl font-black tracking-tight text-text-primary">
              Resultados
            </h2>
          </div>
          <span className="ui-seal">{meta.shortLabel}</span>
        </div>
        <div className="px-5 pt-4 text-sm text-text-secondary" role="status" aria-atomic="true">
          {status && <p>{status}</p>}
          {current?.state === "complete" && <p>{filtered.length} de {items.length} publicações</p>}
          {current?.state === "partial" && <p>{filtered.length} de {items.length} itens recebidos</p>}
        </div>
        {(current?.state === "partial" || current?.state === "error") && (
          <button className="ui-btn-ghost mx-5 mt-3" type="button" onClick={() => setAttempt(value => value + 1)}>
            Tentar novamente
          </button>
        )}
        {loading ? (
          <div className="grid gap-5 p-5 lg:grid-cols-2" aria-hidden="true">
            <BrandTextureSkeleton className="h-56 rounded-[1.6rem]" lines={4} />
            <BrandTextureSkeleton className="h-56 rounded-[1.6rem]" lines={4} />
          </div>
        ) : !current || current.state === "error" ? null : filtered.length === 0 && current.state === "complete" ? (
          <div className="p-5">
            <BrandIllustratedEmptyState
              title={items.length === 0 ? `Nenhum item publicado em ${meta.label} ainda.` : "Nenhum resultado para os filtros aplicados."}
              description="Ajuste os filtros ou volte depois para acompanhar novas entradas da biblioteca viva do SEMEAR."
              icon={<span className="text-2xl" aria-hidden="true">📭</span>}
            />
          </div>
        ) : (
          <ul className="grid gap-4 p-5 lg:grid-cols-2">
            {filtered.map((item) => (
              <li key={item.id} className="min-w-0">
                <article className="flex h-full flex-col gap-3 rounded-[1.65rem] border border-border-subtle bg-white p-5 [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-text-secondary">
                    <span>{ACERVO_KIND_LABELS[item.kind]}</span>
                    {item.featured && <span className="ui-seal">Destaque</span>}
                    <span>{item.year ?? "Ano não informado"}</span>
                  </div>
                  <h3 className="text-xl font-black leading-tight text-text-primary">
                    <Link className="motion-focus hover:underline" to={"/acervo/item/" + item.slug}>{item.title}</Link>
                  </h3>
                  <p className="text-sm text-text-secondary">{item.authors?.trim() || "Autoria não informada"}</p>
                  <p className="text-sm text-text-secondary">{item.source_name?.trim() || "Fonte não informada"}</p>
                  {item.excerpt && <p className="line-clamp-3 text-sm leading-relaxed text-text-secondary">{item.excerpt}</p>}
                  <p className="text-sm text-text-secondary"><AcervoReference value={item.doi} /></p>
                  {item.tags.length > 0 && (
                    <div className="mt-auto flex flex-wrap gap-1.5">
                      {item.tags.slice(0, 5).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className="motion-focus min-h-8 max-w-full rounded-full border border-border-subtle bg-surface-2 px-2.5 text-xs font-semibold text-text-secondary hover:underline"
                          onClick={() => setTagFilter(tag)}
                          aria-label={"Filtrar por " + tag}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              </li>
            ))}

          </ul>
        )}
      </SurfaceCard>
    </section>
  );
}
