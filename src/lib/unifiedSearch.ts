import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import type { TerritoryAtlasRecord } from "./territorialComparison";

export type UnifiedSearchCategory =
  | "bairros"
  | "estacoes"
  | "indicadores"
  | "estudos"
  | "areas";

export interface UnifiedSearchEntry {
  id: string;
  category: UnifiedSearchCategory;
  categoryLabel: string;
  title: string;
  description: string;
  href: string;
  keywords: string[];
}

export const UNIFIED_CATEGORY_LABELS: Record<UnifiedSearchCategory, string> = {
  bairros: "Bairros de Volta Redonda",
  estacoes: "Estações de Monitoramento",
  indicadores: "Indicadores Científicos",
  estudos: "Estudos e Relatórios Reproduzíveis",
  areas: "Áreas e Ferramentas do Portal"
};

const SYNONYM_GROUPS: Array<{ triggers: string[]; expands: string[] }> = [
  {
    triggers: ["poluicao", "poeira", "fumaca", "ar", "respirar", "particulado", "pm10", "pm25", "pm2.5", "qualidade"],
    expands: ["qualidade do ar", "pm10", "pm2.5", "inea", "estacao", "ambiente", "rel-34-a"]
  },
  {
    triggers: ["hospital", "posto", "ubs", "upa", "clinica", "medico", "saude", "sus", "cnes", "leito"],
    expands: ["saude", "cnes", "rede assistencial", "sih-sus", "rel-34-d"]
  },
  {
    triggers: ["asma", "pneumonia", "dpoc", "bronquite", "respiratorio", "respiratoria", "internacao", "internacoes", "doenca"],
    expands: ["saude", "sih-sus", "internacoes", "respiratorias", "cid-10", "rel-34-b"]
  },
  {
    triggers: ["esgoto", "agua", "saneamento", "arvore", "arborizacao", "renda", "pobreza", "desigualdade", "bairro", "morador"],
    expands: ["territorios", "atlas", "ibge", "saneamento", "arborizacao", "rel-34-c"]
  },
  {
    triggers: ["chuva", "vento", "clima", "tempo", "inverno", "temperatura", "meteorologia"],
    expands: ["ambiente", "meteorologia", "chuva", "vento", "sazonalidade"]
  },
  {
    triggers: ["relato", "denuncia", "participar", "oficina", "reuniao", "roda", "conversa", "agenda", "evento"],
    expands: ["participacao", "como participar", "conversar", "agenda", "escuta"]
  }
];

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ATLAS_NEIGHBORHOODS: TerritoryAtlasRecord[] = (
  (atlasSource as unknown as { neighborhoods: TerritoryAtlasRecord[] }).neighborhoods || []
).filter((n) => Boolean(n.name));

const STATIC_ENTRIES: UnifiedSearchEntry[] = [
  // Estações oficiais INEA & UFF/Aurassure
  {
    id: "st-inea-69",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação INEA · VR - Belmonte",
    description: "Estação automática oficial do INEA no bairro Belmonte (série histórica PM10/PM2.5).",
    href: "/qualidade-ar/inea/estacoes/69?estacao=69&bairro=Belmonte",
    keywords: ["inea", "belmonte", "estacao", "pm10", "pm2.5", "qualidade do ar", "69"]
  },
  {
    id: "st-inea-70",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação INEA · VR - Retiro",
    description: "Estação automática oficial do INEA no bairro Retiro (série histórica PM10/PM2.5).",
    href: "/qualidade-ar/inea/estacoes/70?estacao=70&bairro=Retiro",
    keywords: ["inea", "retiro", "estacao", "pm10", "pm2.5", "qualidade do ar", "70"]
  },
  {
    id: "st-inea-71",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação INEA · VR - Santa Cecília",
    description: "Estação automática oficial do INEA na Vila Santa Cecília (série histórica PM10/PM2.5).",
    href: "/qualidade-ar/inea/estacoes/71?estacao=71&bairro=Vila%20Santa%20Cec%C3%ADlia",
    keywords: ["inea", "santa cecilia", "vila santa cecilia", "estacao", "pm10", "pm2.5", "qualidade do ar", "71"]
  },
  {
    id: "st-uff-46560",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação UFF/Aurassure · Vila Santa Cecília",
    description: "Estação universitária UFF em coleta operacional (concentrações em validação metrológica).",
    href: "/qualidade-ar/uff?station=46560",
    keywords: ["uff", "aurassure", "vila santa cecilia", "estacao", "coleta", "46560"]
  },
  {
    id: "st-uff-46561",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação UFF/Aurassure · IFRJ (N. Sra. das Graças)",
    description: "Estação universitária UFF no IFRJ em coleta operacional (concentrações em validação metrológica).",
    href: "/qualidade-ar/uff?station=46561",
    keywords: ["uff", "aurassure", "ifrj", "nossa senhora das gracas", "estacao", "coleta", "46561"]
  },
  {
    id: "st-uff-46562",
    category: "estacoes",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estacoes,
    title: "Estação UFF/Aurassure · CRIAAD (Vila Mury)",
    description: "Estação universitária UFF no CRIAAD em coleta operacional (concentrações em validação metrológica).",
    href: "/qualidade-ar/uff?station=46562",
    keywords: ["uff", "aurassure", "criaad", "vila mury", "estacao", "coleta", "46562"]
  },

  // Indicadores científicos
  {
    id: "ind-pm10",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Material Particulado PM10",
    description: "Partículas inaláveis até 10 micrômetros na série histórica oficial do INEA (2020–2026).",
    href: "/ambiente?indicador=pm10&tema=ar",
    keywords: ["pm10", "particulado", "poeira", "poluicao", "qualidade do ar", "oms", "inea"]
  },
  {
    id: "ind-pm25",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Material Particulado Fino PM2.5",
    description: "Partículas finas até 2,5 micrômetros comparadas às diretrizes da OMS (AQG 2021).",
    href: "/ambiente?indicador=pm25&tema=ar",
    keywords: ["pm2.5", "pm25", "particulado fino", "fumaca", "poluicao", "qualidade do ar", "oms"]
  },
  {
    id: "ind-sih",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Internações Respiratórias e Circulatórias (SIH-SUS)",
    description: "Série mensal municipal (81/81 meses, 2020–2026) por CID-10 com proteção estatística.",
    href: "/saude?indicador=sih_respiratorias&tema=saude",
    keywords: ["sih-sus", "aih", "cid-10", "internacoes", "respiratorias", "asma", "pneumonia", "dpoc", "saude"]
  },
  {
    id: "ind-cnes",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Rede Assistencial de Saúde (CNES v2)",
    description: "1.227 estabelecimentos cadastrados (1.119 ativos, 115 públicos) em Volta Redonda.",
    href: "/saude?indicador=cnes&tema=saude",
    keywords: ["cnes", "hospitais", "ubs", "upa", "clinicas", "rede assistencial", "saude"]
  },
  {
    id: "ind-saneamento",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Saneamento, Arborização e Renda por Bairro (IBGE 2022)",
    description: "Indicadores socioambientais comparáveis nos 58 bairros de Volta Redonda.",
    href: "/territorios?indicador=saneamento&tema=territorio",
    keywords: ["ibge", "censo 2022", "saneamento", "esgoto", "arborizacao", "renda", "desigualdade", "bairros"]
  },
  {
    id: "ind-clima",
    category: "indicadores",
    categoryLabel: UNIFIED_CATEGORY_LABELS.indicadores,
    title: "Meteorologia: Chuva, Vento e Sazonalidade",
    description: "Condições atmosféricas, períodos secos de inverno e dispersão de poluentes.",
    href: "/qualidade-ar/inea/analises?tema=clima",
    keywords: ["meteorologia", "chuva", "vento", "sazonalidade", "inverno", "clima"]
  },

  // Estudos reproduzíveis (perguntas e títulos naturais)
  {
    id: "study-a",
    category: "estudos",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estudos,
    title: "Evolução histórica da qualidade do ar em Volta Redonda (2020–2026)",
    description: "Estudo aberto sobre série histórica INEA, episódios de atenção e cobertura por estação.",
    href: "/conhecimento?tema=ar&estudo=qualidade-ar",
    keywords: ["rel-34-a", "estudo", "qualidade do ar", "inea", "pm10", "pm2.5", "relatorio"]
  },
  {
    id: "study-b",
    category: "estudos",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estudos,
    title: "Internações respiratórias de residentes no SUS (2020–2026)",
    description: "Estudo aberto da evolução mensal municipal no SIH-SUS com proteção estatística e limites metodológicos.",
    href: "/conhecimento?tema=saude&estudo=internacoes-respiratorias",
    keywords: ["rel-34-b", "estudo", "saude", "internacoes", "respiratorias", "sih-sus", "relatorio"]
  },
  {
    id: "study-c",
    category: "estudos",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estudos,
    title: "Desigualdades territoriais de saneamento, arborização e renda",
    description: "Perfil socioambiental dos 58 bairros de Volta Redonda a partir do Censo IBGE 2022.",
    href: "/conhecimento?tema=territorio&estudo=desigualdades-territoriais",
    keywords: ["rel-34-c", "estudo", "desigualdade", "territorio", "saneamento", "arborizacao", "ibge", "relatorio"]
  },
  {
    id: "study-d",
    category: "estudos",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estudos,
    title: "Distribuição da rede assistencial de saúde (CNES)",
    description: "Diagnóstico da estrutura hospitalar, UBS, UPAs e limitações do cadastro CNES.",
    href: "/conhecimento?tema=saude&estudo=rede-assistencial",
    keywords: ["rel-34-d", "estudo", "cnes", "rede assistencial", "hospitais", "ubs", "saude", "relatorio"]
  },
  {
    id: "study-e",
    category: "estudos",
    categoryLabel: UNIFIED_CATEGORY_LABELS.estudos,
    title: "Cuidados ao cruzar PM10 e internações respiratórias na escala municipal",
    description: "Associação ecológica exploratória (não causal) sob contratos de compatibilidade científica.",
    href: "/conhecimento?tema=saude&estudo=ambiente-saude",
    keywords: ["rel-34-e", "estudo", "integrada", "ambiente", "saude", "exploratoria", "relatorio"]
  },

  // Áreas principais do portal
  {
    id: "area-ambiente",
    category: "areas",
    categoryLabel: UNIFIED_CATEGORY_LABELS.areas,
    title: "Ambiente — Qualidade do Ar e Meteorologia",
    description: "Hub unificado com rede UFF/Aurassure, estações oficiais INEA e análises climáticas.",
    href: "/ambiente",
    keywords: ["ambiente", "ar", "qualidade do ar", "meteorologia", "inea", "aurassure"]
  },
  {
    id: "area-territorios",
    category: "areas",
    categoryLabel: UNIFIED_CATEGORY_LABELS.areas,
    title: "Territórios — Bairros, Atlas e Comparador",
    description: "Explore os 58 bairros de Volta Redonda, compare infraestrutura e abra o mapa interativo.",
    href: "/territorios",
    keywords: ["territorios", "bairros", "mapa", "atlas", "comparador", "volta redonda"]
  },
  {
    id: "area-saude",
    category: "areas",
    categoryLabel: UNIFIED_CATEGORY_LABELS.areas,
    title: "Saúde Coletiva — SIH-SUS e CNES",
    description: "Internações respiratórias municipais (2020–2026) e estrutura assistencial de Volta Redonda.",
    href: "/saude",
    keywords: ["saude", "saude coletiva", "sih-sus", "cnes", "hospitais", "internacoes"]
  },
  {
    id: "area-conhecimento",
    category: "areas",
    categoryLabel: UNIFIED_CATEGORY_LABELS.areas,
    title: "Conhecimento — Estudos, Acervo e Governança",
    description: "Central de estudos reproduzíveis, relatórios oficiais, acervo histórico e metodologia.",
    href: "/conhecimento",
    keywords: ["conhecimento", "estudos", "relatorios", "acervo", "metodologia", "governanca"]
  },
  {
    id: "area-participacao",
    category: "areas",
    categoryLabel: UNIFIED_CATEGORY_LABELS.areas,
    title: "Participação Popular — Relatos, Rodas de Conversa e Agenda",
    description: "Envie relatos ambientais, acompanhe oficinas comunitárias e consulte a agenda aberta.",
    href: "/participacao",
    keywords: ["participacao", "relatos", "escuta", "conversar", "agenda", "inscricoes", "comunidade"]
  }
];

function buildAllEntries(): UnifiedSearchEntry[] {
  const neighborhoodEntries: UnifiedSearchEntry[] = ATLAS_NEIGHBORHOODS.map((n) => ({
    id: `bairro-${normalizeSearchText(n.name).replace(/\s+/g, "-")}`,
    category: "bairros",
    categoryLabel: UNIFIED_CATEGORY_LABELS.bairros,
    title: n.name,
    description: `Perfil socioambiental no Censo IBGE 2022${
      typeof n.population === "number" ? ` · ${n.population.toLocaleString("pt-BR")} habitantes` : ""
    }.`,
    href: `/territorios?bairro=${encodeURIComponent(n.name)}&tema=territorio`,
    keywords: ["bairro", "territorio", "volta redonda", "atlas", "ibge", n.name]
  }));
  return [...neighborhoodEntries, ...STATIC_ENTRIES];
}

const ALL_ENTRIES = buildAllEntries();

export function expandNaturalQueryTerms(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const tokens = normalized.split(" ").filter((t) => t.length >= 2);
  const expanded = new Set<string>([normalized, ...tokens]);

  for (const group of SYNONYM_GROUPS) {
    const matched = group.triggers.some(
      (trigger) => normalized.includes(trigger) || tokens.includes(trigger)
    );
    if (matched) {
      for (const extra of group.expands) {
        expanded.add(normalizeSearchText(extra));
      }
    }
  }

  return Array.from(expanded);
}

export function searchUnifiedPortal(
  rawQuery: string,
  limitPerCategory = 8
): Array<{ category: UnifiedSearchCategory; label: string; items: UnifiedSearchEntry[] }> {
  const normalized = normalizeSearchText(rawQuery);
  if (normalized.length < 2) return [];

  const terms = expandNaturalQueryTerms(normalized);
  const scored: Array<{ entry: UnifiedSearchEntry; score: number }> = [];

  for (const entry of ALL_ENTRIES) {
    const titleNorm = normalizeSearchText(entry.title);
    const descNorm = normalizeSearchText(entry.description);
    const kwNorm = normalizeSearchText(entry.keywords.join(" "));
    let score = 0;

    if (titleNorm === normalized) score += 100;
    else if (titleNorm.startsWith(normalized)) score += 60;
    else if (titleNorm.includes(normalized)) score += 40;

    if (kwNorm.includes(normalized)) score += 25;
    if (descNorm.includes(normalized)) score += 15;

    for (const term of terms) {
      if (term === normalized) continue;
      if (titleNorm.includes(term)) score += 14;
      if (kwNorm.includes(term)) score += 10;
      if (descNorm.includes(term)) score += 6;
    }

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, "pt-BR"));

  const orderedCategories: UnifiedSearchCategory[] = [
    "areas",
    "bairros",
    "estacoes",
    "indicadores",
    "estudos"
  ];

  return orderedCategories
    .map((category) => ({
      category,
      label: UNIFIED_CATEGORY_LABELS[category],
      items: scored
        .filter((s) => s.entry.category === category)
        .slice(0, limitPerCategory)
        .map((s) => s.entry)
    }))
    .filter((group) => group.items.length > 0);
}
