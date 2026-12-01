import { ACERVO_DEMO_COLUMNS, isDemoRecord, isPublicAcervoRow } from "./content";

export const SEARCH_SOURCES = {
  acervo: "Acervo", blog: "Blog", relatorios: "Relatórios", dossies: "Dossiês territoriais", agenda: "Agenda", transparencia: "Transparência",
} as const;
export type SearchSource = keyof typeof SEARCH_SOURCES;
export type PublicSearchResult = { id: string; title: string; description: string | null; href: string; type: string };
type Row = Record<string, unknown>;
type SearchSourceResult = { source: SearchSource; items: PublicSearchResult[]; unavailable: boolean };

const acervoTypes: Record<string, string> = {
  artigo_cientifico: "Artigo científico", noticia: "Notícia", video: "Vídeo", foto: "Foto",
};

function isRow(value: unknown): value is Row {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

/** A literal ILIKE phrase, quoted for PostgREST; punctuation cannot become filter syntax. */
export function searchLiteral(phrase: string) {
  const escape = String.fromCharCode(92);
  const literal = phrase.split(escape).join(escape + escape).replace(/[%_]/g, value => escape + value);
  return JSON.stringify("%" + literal + "%");
}

const safeRef = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9][a-z0-9_-]*$/i.test(value);
const text = (value: unknown): string | null => typeof value === "string" && value.trim() ? value.trim() : null;
const dateIsPublic = (value: unknown, asOf: string) => value === null || (typeof value === "string" && Date.parse(value) <= Date.parse(asOf));

export function publicSearchRows(source: SearchSource, raw: unknown, asOf: string): PublicSearchResult[] {
  if (!Array.isArray(raw) || !raw.every(isRow)) throw Error("Formato inesperado da busca pública.");
  const items = new Map<string, PublicSearchResult>();
  for (const row of raw) {
    const title = text(row.title) ?? (source === "transparencia" ? text(row.description) : null);
    if (!title || (source !== "transparencia" && source !== "agenda" && !safeRef(row.slug))) continue;
    const id = text(row.id) ?? text(row.slug);
    if (!id || items.has(id)) continue;
    if (source === "acervo") {
      if (!isPublicAcervoRow(row, asOf)) continue;
    } else {
      if (isDemoRecord(row)) continue;
      const status = row.status;
      if ((source === "blog" && (status !== "published" || !dateIsPublic(row.publish_at, asOf)))
        || (source === "relatorios" && status !== "published")
        || (source === "dossies" && row.editorial_status !== "published")
        || (source === "agenda" && status !== "published" && status !== "completed")) continue;
    }
    const href = source === "acervo" ? "/acervo/item/" + row.slug
      : source === "blog" ? "/blog/" + row.slug
      : source === "relatorios" ? "/relatorios/" + row.slug
      : source === "dossies" ? "/dossies/" + row.slug
      : source === "agenda" ? "/agenda" : "/transparencia";
    items.set(id, { id, href, title, description: source === "transparencia" ? text(row.category) : text(row.summary ?? row.excerpt ?? row.description),
      type: source === "acervo" ? (acervoTypes[String(row.type)] ?? "Item do Acervo")
        : source === "dossies" ? "Dossiê territorial" : SEARCH_SOURCES[source] });
  }
  return [...items.values()];
}

const sources = Object.keys(SEARCH_SOURCES) as SearchSource[];

export async function settlePublicSearch(load: (source: SearchSource) => Promise<PublicSearchResult[]>): Promise<SearchSourceResult[]> {
  const result = await Promise.allSettled(sources.map(async source => load(source)));
  return result.map((entry, index) => ({
    source: sources[index], items: entry.status === "fulfilled" ? entry.value : [], unavailable: entry.status === "rejected",
  }));
}

export async function searchPublicPortal(phrase: string, signal: AbortSignal): Promise<SearchSourceResult[]> {
  const { assertAnonymousSupabase } = await import("../supabase/client");
  const asOf = new Date().toISOString();
  const client = assertAnonymousSupabase();
  const literal = searchLiteral(phrase);
  const publishTime = "publish_at.is.null,publish_at.lte." + asOf;
  const matchTitle = "title.ilike." + literal;
  const acervoCols = "id,type,title,slug,summary,source_name,source_url,status,publish_at," + ACERVO_DEMO_COLUMNS;
  const queries = {
    acervo: () => client.from("acervo_items").select(acervoCols)
      .eq("status", "published").or(publishTime).textSearch("search_vec", phrase, { config: "portuguese", type: "websearch" }),
    blog: () => client.from("blog_posts").select("id,slug,title,summary,status,publish_at")
      .eq("status", "published").or(publishTime).textSearch("search_vec", phrase, { config: "portuguese", type: "websearch" }),
    relatorios: () => client.from("reports").select("id,slug,title,summary,status")
      .eq("status", "published").or(matchTitle + ",summary.ilike." + literal),
    dossies: () => client.from("acervo_collections").select("id,slug,title,excerpt,editorial_status")
      .eq("editorial_status", "published").or(matchTitle + ",excerpt.ilike." + literal),
    agenda: () => client.from("events").select("id,title,description,status")
      .in("status", ["published", "completed"]).or(matchTitle + ",description.ilike." + literal),
    transparencia: () => client.from("expenses").select("id,category,description")
      .or("description.ilike." + literal + ",category.ilike." + literal),
  };
  return settlePublicSearch(async source => {
    const { data, error } = await queries[source]().order("id").limit(12).abortSignal(AbortSignal.any([signal, AbortSignal.timeout(8000)]));
    if (error) throw error;
    return publicSearchRows(source, data, asOf);
  });
}
