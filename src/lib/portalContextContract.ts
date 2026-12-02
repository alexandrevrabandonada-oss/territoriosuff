import { VOLTA_REDONDA_NEIGHBORHOOD_NAMES } from "../data/volta-redonda-neighborhood-names";

export interface PortalContextState {
  municipio: string;
  bairro: string | null;
  estacao: string | null;
  indicador: string | null;
  periodo: string | null;
  tema: string | null;
  estudo: string | null;
}

export type ContextFieldKey = "bairro" | "estacao" | "indicador" | "periodo" | "tema" | "estudo";

export const CONTEXT_QUERY_KEYS: readonly ContextFieldKey[] = [
  "bairro",
  "estacao",
  "indicador",
  "periodo",
  "tema",
  "estudo"
];

export const DEFAULT_PORTAL_CONTEXT: PortalContextState = {
  municipio: "Volta Redonda",
  bairro: null,
  estacao: null,
  indicador: null,
  periodo: null,
  tema: null,
  estudo: null
};

export interface CanonicalStationMeta {
  id: string;
  label: string;
  shortLabel: string;
  neighborhood: string;
  network: "inea" | "inea_meteo" | "uff";
}

export const CANONICAL_STATIONS: Record<string, CanonicalStationMeta> = {
  "69": {
    id: "69",
    label: "INEA · VR - Belmonte",
    shortLabel: "VR - Belmonte",
    neighborhood: "Belmonte",
    network: "inea"
  },
  "70": {
    id: "70",
    label: "INEA · VR - Retiro",
    shortLabel: "VR - Retiro",
    neighborhood: "Retiro",
    network: "inea"
  },
  "71": {
    id: "71",
    label: "INEA · VR - Santa Cecília",
    shortLabel: "VR - Santa Cecília",
    neighborhood: "Vila Santa Cecília",
    network: "inea"
  },
  "72": {
    id: "72",
    label: "INEA · Ilha das Águas Cruas (Meteorologia)",
    shortLabel: "Ilha das Águas Cruas",
    neighborhood: "Brasilândia",
    network: "inea_meteo"
  },
  "46560": {
    id: "46560",
    label: "UFF/Aurassure · Vila Santa Cecília",
    shortLabel: "UFF · Vila Santa Cecília",
    neighborhood: "Vila Santa Cecília",
    network: "uff"
  },
  "46561": {
    id: "46561",
    label: "UFF/Aurassure · IFRJ (N. S. das Graças)",
    shortLabel: "UFF · IFRJ",
    neighborhood: "N. S. das Graças",
    network: "uff"
  },
  "46562": {
    id: "46562",
    label: "UFF/Aurassure · CRIAAD (Vila Mury)",
    shortLabel: "UFF · CRIAAD",
    neighborhood: "Vila Mury",
    network: "uff"
  }
};

export const INEA_AIR_STATION_IDS = ["69", "70", "71"] as const;
export const UFF_STATION_IDS = ["46560", "46561", "46562"] as const;

export const INDICATOR_TO_INEA_POLLUTANT: Record<string, string> = {
  pm10: "18",
  pm25: "20",
  so2: "23",
  co: "3"
};

export const INEA_POLLUTANT_TO_INDICATOR: Record<string, string> = {
  "18": "pm10",
  "20": "pm25",
  "23": "so2",
  "3": "co"
};

export const CANONICAL_INDICATORS: Record<string, string> = {
  pm10: "PM10 (partículas inaláveis)",
  pm25: "PM2.5 (partículas finas)",
  so2: "SO₂ (dióxido de enxofre)",
  co: "CO (monóxido de carbono)",
  sih_respiratorias: "Internações respiratórias (SIH-SUS)",
  cnes: "Estabelecimentos de saúde (CNES)",
  saneamento: "Saneamento básico (IBGE 2022)",
  arborizacao: "Arborização urbana (IBGE 2022)",
  renda: "Rendimento do responsável (IBGE 2022)"
};

const CANONICAL_THEMES: Record<string, string> = {
  ar: "ar",
  clima: "ar",
  ambiente: "ar",
  territorio: "territorio",
  bairros: "territorio",
  saude: "saude",
  conhecimento: "conhecimento",
  estudos: "conhecimento",
  participacao: "participacao"
};

export function normalizeAsciiKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const NEIGHBORHOOD_LOOKUP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const name of VOLTA_REDONDA_NEIGHBORHOOD_NAMES) {
    map.set(normalizeAsciiKey(name), name);
  }
  // Known official/public aliases resolved to canonical IBGE 2022 name
  map.set("nossa senhora das gracas", "N. S. das Graças");
  map.set("n s das gracas", "N. S. das Graças");
  map.set("ns das gracas", "N. S. das Graças");
  map.set("santa cecilia", "Vila Santa Cecília");
  map.set("249", "Duzentos e Quarenta e Nove");
  return map;
})();

export function normalizeCanonicalNeighborhood(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = normalizeAsciiKey(raw.slice(0, 80));
  if (!key) return null;
  return NEIGHBORHOOD_LOOKUP.get(key) ?? null;
}

export function normalizeCanonicalStation(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 32);
  if (!trimmed) return null;
  if (CANONICAL_STATIONS[trimmed]) return trimmed;
  const key = normalizeAsciiKey(trimmed);
  if (key.includes("belmonte")) return "69";
  if (key.includes("retiro")) return "70";
  if (key.includes("santa cecilia") && !key.includes("uff")) return "71";
  if (key.includes("ilha") || key.includes("aguas cruas")) return "72";
  if (key === "uff" || key.includes("uff/aurassure · vila")) return "46560";
  if (key.includes("ifrj")) return "46561";
  if (key.includes("criaad")) return "46562";
  return null;
}

export function normalizeCanonicalIndicator(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 48);
  if (!trimmed) return null;
  if (INEA_POLLUTANT_TO_INDICATOR[trimmed]) {
    return INEA_POLLUTANT_TO_INDICATOR[trimmed];
  }
  const key = normalizeAsciiKey(trimmed).replace(/[.\s-]+/g, "_");
  if (key === "pm2_5" || key === "pm25") return "pm25";
  if (key === "pm10") return "pm10";
  if (key === "so2") return "so2";
  if (key === "co") return "co";
  if (CANONICAL_INDICATORS[key]) return key;
  if (CANONICAL_INDICATORS[trimmed.toLowerCase()]) return trimmed.toLowerCase();
  return null;
}

export function normalizeCanonicalPeriod(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, 24);
  if (!trimmed) return null;
  if (/^(201[3-9]|202[0-6])$/.test(trimmed)) return trimmed;
  if (/^(201[3-9]|202[0-6])-(0[1-9]|1[0-2])$/.test(trimmed)) return trimmed;
  const rangeMatch = trimmed.match(/^(201[3-9]|202[0-6])-(201[3-9]|202[0-6])$/);
  if (rangeMatch && Number(rangeMatch[1]) <= Number(rangeMatch[2])) {
    return trimmed;
  }
  return null;
}

export function normalizeCanonicalTheme(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = normalizeAsciiKey(raw.slice(0, 32));
  return CANONICAL_THEMES[key] ?? null;
}

export function normalizeCanonicalStudy(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase().slice(0, 64);
  return /^[a-z0-9][a-z0-9-]{1,62}$/.test(trimmed) ? trimmed : null;
}

export function sanitizePortalContext(
  raw: Partial<Record<keyof PortalContextState, string | null | undefined>> | null | undefined
): PortalContextState {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_PORTAL_CONTEXT };
  }
  return {
    municipio: "Volta Redonda",
    bairro: normalizeCanonicalNeighborhood(raw.bairro),
    estacao: normalizeCanonicalStation(raw.estacao),
    indicador: normalizeCanonicalIndicator(raw.indicador),
    periodo: normalizeCanonicalPeriod(raw.periodo),
    tema: normalizeCanonicalTheme(raw.tema),
    estudo: normalizeCanonicalStudy(raw.estudo)
  };
}

export function readContextFromSearchParams(params: URLSearchParams): Partial<PortalContextState> {
  const out: Partial<PortalContextState> = {};
  if (params.has("bairro")) out.bairro = normalizeCanonicalNeighborhood(params.get("bairro"));
  if (params.has("estacao") || params.has("station")) {
    out.estacao = normalizeCanonicalStation(params.get("estacao") ?? params.get("station"));
  }
  if (params.has("indicador")) out.indicador = normalizeCanonicalIndicator(params.get("indicador"));
  if (params.has("periodo")) out.periodo = normalizeCanonicalPeriod(params.get("periodo"));
  if (params.has("tema")) out.tema = normalizeCanonicalTheme(params.get("tema"));
  if (params.has("estudo")) out.estudo = normalizeCanonicalStudy(params.get("estudo"));
  return out;
}

export function hasAnyContextParam(params: URLSearchParams): boolean {
  return (
    params.has("bairro") ||
    params.has("estacao") ||
    params.has("station") ||
    params.has("indicador") ||
    params.has("periodo") ||
    params.has("tema") ||
    params.has("estudo")
  );
}

/**
 * Resolve contexto com precedência determinística:
 * 1) Parâmetros válidos presentes na URL vencem sempre sobre o histórico local.
 * 2) Em navegação Back/Forward (POP) ou quando a rota atual recebeu mudança na URL sem parâmetros,
 *    a ausência de parâmetros na URL limpa filtros anteriores (não mantém filtro fantasma).
 * 3) Apenas na montagem inicial sem parâmetros na URL, hidrata a preferência opcional salva no localStorage.
 */
export function resolveContextSync({
  searchParams,
  storedRaw,
  isInitialMount,
  navigationType,
  previousSearch
}: {
  searchParams: URLSearchParams;
  storedRaw: Partial<Record<keyof PortalContextState, string | null | undefined>> | null;
  isInitialMount: boolean;
  navigationType: "POP" | "PUSH" | "REPLACE";
  previousSearch?: string;
}): PortalContextState {
  const currentSearch = searchParams.toString();
  const urlHasAny = hasAnyContextParam(searchParams);

  if (urlHasAny) {
    const fromUrl = readContextFromSearchParams(searchParams);
    return {
      ...DEFAULT_PORTAL_CONTEXT,
      ...fromUrl
    };
  }

  if (isInitialMount) {
    return sanitizePortalContext(storedRaw);
  }

  // If URL changed without any context params (e.g., Back button to a clean route, or explicit reset link)
  if (navigationType === "POP" || currentSearch !== previousSearch) {
    return { ...DEFAULT_PORTAL_CONTEXT };
  }

  return sanitizePortalContext(storedRaw);
}

export function contextsAreEqual(a: PortalContextState, b: PortalContextState): boolean {
  return (
    a.municipio === b.municipio &&
    a.bairro === b.bairro &&
    a.estacao === b.estacao &&
    a.indicador === b.indicador &&
    a.periodo === b.periodo &&
    a.tema === b.tema &&
    a.estudo === b.estudo
  );
}

export function serializePortalContextParams(
  state: PortalContextState,
  overrides?: Partial<PortalContextState>
): URLSearchParams {
  const merged = sanitizePortalContext({ ...state, ...overrides });
  const params = new URLSearchParams();
  if (merged.bairro) params.set("bairro", merged.bairro);
  if (merged.estacao) params.set("estacao", merged.estacao);
  if (merged.indicador) params.set("indicador", merged.indicador);
  if (merged.periodo) params.set("periodo", merged.periodo);
  if (merged.tema) params.set("tema", merged.tema);
  if (merged.estudo) params.set("estudo", merged.estudo);
  return params;
}

export function buildContextualHref(
  pathname: string,
  state: PortalContextState,
  overrides?: Partial<PortalContextState>
): string {
  const [pathAndQuery, hashFragment] = pathname.split("#");
  const [basePath, existingQuery] = pathAndQuery.split("?");
  const params = new URLSearchParams(existingQuery ?? "");
  const contextParams = serializePortalContextParams(state, overrides);

  const isIneaTarget = basePath.startsWith("/qualidade-ar/inea") || (basePath.startsWith("/ambiente") && params.get("aba") !== "uff");
  contextParams.forEach((value, key) => {
    if (params.has(key)) return;
    // Prevent silently propagating an incompatible UFF station into an INEA historical URL
    if (key === "estacao" && isIneaTarget && CANONICAL_STATIONS[value]?.network === "uff") {
      return;
    }
    params.set(key, value);
  });

  const qs = params.toString();
  const baseWithQuery = qs ? `${basePath}?${qs}` : basePath;
  return hashFragment ? `${baseWithQuery}#${hashFragment}` : baseWithQuery;
}

export function stationDisplayLabel(stationId: string | null | undefined): string | null {
  if (!stationId) return null;
  return CANONICAL_STATIONS[stationId]?.label ?? null;
}

export function neighborhoodToIneaStationId(neighborhood: string | null | undefined): string | null {
  const canonical = normalizeCanonicalNeighborhood(neighborhood);
  if (!canonical) return null;
  if (canonical === "Belmonte") return "69";
  if (canonical === "Retiro") return "70";
  if (canonical === "Vila Santa Cecília") return "71";
  return null;
}

export function indicatorToIneaPollutant(indicador: string | null | undefined): string {
  const canonical = normalizeCanonicalIndicator(indicador);
  if (canonical && INDICATOR_TO_INEA_POLLUTANT[canonical]) {
    return INDICATOR_TO_INEA_POLLUTANT[canonical];
  }
  return "18";
}

export function extractYearFromPeriod(periodo: string | null | undefined, fallback = "2025"): string {
  const canonical = normalizeCanonicalPeriod(periodo);
  if (!canonical) return fallback;
  const match = canonical.match(/^(\d{4})/);
  if (!match) return fallback;
  if (canonical.includes("-") && canonical.length === 9) {
    // Range like 2020-2026: prefer upper bound year unless fallback requested
    return canonical.slice(5, 9);
  }
  return match[1];
}

export interface ContextCompatibilityNotice {
  id: string;
  severity: "warning" | "info";
  message: string;
  actionLabel?: string;
  actionPatch?: Partial<PortalContextState>;
  actionHref?: string;
}

export function evaluateContextCompatibility(
  state: PortalContextState,
  routePathname: string,
  activeAmbienteTab?: string
): ContextCompatibilityNotice[] {
  const notices: ContextCompatibilityNotice[] = [];
  const stationMeta = state.estacao ? CANONICAL_STATIONS[state.estacao] : undefined;
  const isIneaScope =
    routePathname.startsWith("/qualidade-ar/inea") ||
    (routePathname.startsWith("/ambiente") && activeAmbienteTab !== "uff");

  // 1) UFF station vs INEA historical air universe
  if (isIneaScope && stationMeta?.network === "uff") {
    notices.push({
      id: "uff-station-in-inea-scope",
      severity: "warning",
      message: `A estação ${stationMeta.label} pertence à rede universitária UFF/Aurassure (monitoramento operacional de coleta, sem séries históricas validadas de concentração). Para séries históricas oficiais, selecione Belmonte, Retiro ou Santa Cecília.`,
      actionLabel: "Alternar para aba Rede UFF/Aurassure",
      actionHref: `/ambiente?aba=uff&estacao=${encodeURIComponent(stationMeta.id)}${state.bairro ? `&bairro=${encodeURIComponent(state.bairro)}` : ""}`
    });
  }

  // 2) PM2.5 unavailable before 2021 in INEA series
  const activeYear = Number(extractYearFromPeriod(state.periodo, "2025"));
  if (state.indicador === "pm25" && !Number.isNaN(activeYear) && activeYear < 2021) {
    notices.push({
      id: "pm25-before-2021",
      severity: "warning",
      message: `A série histórica pública de PM2.5 do INEA começa em 2021 (indisponível para ${activeYear}). Ajuste o período para 2025 ou alterne para PM10.`,
      actionLabel: "Usar PM10 neste período",
      actionPatch: { indicador: "pm10" }
    });
  }

  // 3) Station 72 (meteorology only) selected while air particulate indicator active
  if (
    stationMeta?.network === "inea_meteo" &&
    (state.indicador === "pm10" || state.indicador === "pm25" || state.indicador === "so2" || state.indicador === "co")
  ) {
    notices.push({
      id: "meteo-station-particulate-mismatch",
      severity: "warning",
      message: `A estação ${stationMeta.label} registra variáveis meteorológicas e não mede poluentes atmosféricos. Selecione Belmonte, Retiro ou Santa Cecília para material particulado.`,
      actionLabel: "Ver estação Retiro (PM10)",
      actionPatch: { estacao: "70", bairro: "Retiro" }
    });
  }

  // 4) Neighborhood without official INEA station in Ambiente
  if (isIneaScope && state.bairro && !neighborhoodToIneaStationId(state.bairro)) {
    notices.push({
      id: "bairro-without-fixed-inea-station",
      severity: "info",
      message: `O bairro ${state.bairro} não possui estação fixa do INEA instalada no local. As medições exibidas referem-se à estação oficial selecionada e não equivalem à exposição individual no bairro.`
    });
  }

  return notices;
}
