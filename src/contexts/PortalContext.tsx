import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";

export type PedagogyLevel = 1 | 2 | 3;

export interface PortalContextState {
  municipio: string;
  bairro: string | null;
  estacao: string | null;
  indicador: string | null;
  periodo: string | null;
  tema: string | null;
  estudo: string | null;
}

interface UpdateOptions {
  replace?: boolean;
}

interface PortalContextValue {
  context: PortalContextState;
  pedagogyLevel: PedagogyLevel;
  hasActiveContext: boolean;
  setContextField: <K extends keyof PortalContextState>(
    key: K,
    value: PortalContextState[K],
    options?: UpdateOptions
  ) => void;
  updateContext: (patch: Partial<PortalContextState>, options?: UpdateOptions) => void;
  clearContext: () => void;
  setPedagogyLevel: (level: PedagogyLevel) => void;
  buildContextualLink: (pathname: string, overrides?: Partial<PortalContextState>) => string;
}

const CONTEXT_STORAGE_KEY = "semear-portal-context-v1";
const PEDAGOGY_STORAGE_KEY = "semear-pedagogy-level-v1";

const DEFAULT_STATE: PortalContextState = {
  municipio: "Volta Redonda",
  bairro: null,
  estacao: null,
  indicador: null,
  periodo: null,
  tema: null,
  estudo: null
};

const PortalContext = createContext<PortalContextValue | null>(null);

function sanitizeParam(raw: string | null, maxLen = 80): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : null;
}

export function serializePortalContextParams(
  state: PortalContextState,
  overrides?: Partial<PortalContextState>
): URLSearchParams {
  const merged: PortalContextState = { ...state, ...overrides };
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
  const [basePath, existingQuery] = pathname.split("?");
  const params = new URLSearchParams(existingQuery ?? "");
  const contextParams = serializePortalContextParams(state, overrides);
  contextParams.forEach((value, key) => {
    if (!params.has(key)) {
      params.set(key, value);
    }
  });
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function PortalProvider({ children }: PropsWithChildren) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [context, setContext] = useState<PortalContextState>(DEFAULT_STATE);
  const [pedagogyLevel, setPedagogyLevelState] = useState<PedagogyLevel>(1);

  // Hydrate optional preferences after mount (SSR-safe)
  useEffect(() => {
    try {
      const savedLevel = Number(window.localStorage.getItem(PEDAGOGY_STORAGE_KEY));
      if (savedLevel === 1 || savedLevel === 2 || savedLevel === 3) {
        setPedagogyLevelState(savedLevel);
      }
      const rawCtx = window.localStorage.getItem(CONTEXT_STORAGE_KEY);
      if (rawCtx) {
        const parsed = JSON.parse(rawCtx) as Partial<PortalContextState>;
        setContext((prev) => ({
          municipio: "Volta Redonda",
          bairro: prev.bairro ?? sanitizeParam(parsed.bairro ?? null),
          estacao: prev.estacao ?? sanitizeParam(parsed.estacao ?? null),
          indicador: prev.indicador ?? sanitizeParam(parsed.indicador ?? null),
          periodo: prev.periodo ?? sanitizeParam(parsed.periodo ?? null),
          tema: prev.tema ?? sanitizeParam(parsed.tema ?? null),
          estudo: prev.estudo ?? sanitizeParam(parsed.estudo ?? null)
        }));
      }
    } catch {
      // Personalization is optional
    }
  }, []);

  // Keep context synchronized with URL changes (including Browser Back / Forward)
  useEffect(() => {
    const urlBairro = sanitizeParam(searchParams.get("bairro"));
    const urlEstacao = sanitizeParam(searchParams.get("estacao") ?? searchParams.get("station"));
    const urlIndicador = sanitizeParam(searchParams.get("indicador"));
    const urlPeriodo = sanitizeParam(searchParams.get("periodo"));
    const urlTema = sanitizeParam(searchParams.get("tema"));
    const urlEstudo = sanitizeParam(searchParams.get("estudo"));

    if (urlBairro || urlEstacao || urlIndicador || urlPeriodo || urlTema || urlEstudo) {
      setContext((prev) => {
        const next: PortalContextState = {
          municipio: "Volta Redonda",
          bairro: urlBairro ?? prev.bairro,
          estacao: urlEstacao ?? prev.estacao,
          indicador: urlIndicador ?? prev.indicador,
          periodo: urlPeriodo ?? prev.periodo,
          tema: urlTema ?? prev.tema,
          estudo: urlEstudo ?? prev.estudo
        };
        try {
          window.localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    }
  }, [searchParams]);

  const syncUrlParams = useCallback(
    (next: PortalContextState, replace = false) => {
      const updated = new URLSearchParams(searchParams);
      (["bairro", "estacao", "indicador", "periodo", "tema", "estudo"] as const).forEach((key) => {
        const value = next[key];
        if (value) updated.set(key, value);
        else updated.delete(key);
      });
      setSearchParams(updated, { replace });
    },
    [searchParams, setSearchParams]
  );

  const updateContext = useCallback(
    (patch: Partial<PortalContextState>, options?: UpdateOptions) => {
      setContext((prev) => {
        const next: PortalContextState = {
          ...prev,
          ...patch,
          municipio: "Volta Redonda"
        };
        try {
          window.localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        syncUrlParams(next, options?.replace ?? false);
        return next;
      });
    },
    [syncUrlParams]
  );

  const setContextField = useCallback(
    <K extends keyof PortalContextState>(key: K, value: PortalContextState[K], options?: UpdateOptions) => {
      updateContext({ [key]: value } as Partial<PortalContextState>, options);
    },
    [updateContext]
  );

  const clearContext = useCallback(() => {
    setContext(DEFAULT_STATE);
    try {
      window.localStorage.removeItem(CONTEXT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    syncUrlParams(DEFAULT_STATE, false);
  }, [syncUrlParams]);

  const setPedagogyLevel = useCallback((level: PedagogyLevel) => {
    setPedagogyLevelState(level);
    try {
      window.localStorage.setItem(PEDAGOGY_STORAGE_KEY, String(level));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const buildContextualLink = useCallback(
    (pathname: string, overrides?: Partial<PortalContextState>) =>
      buildContextualHref(pathname, context, overrides),
    [context]
  );

  const hasActiveContext = Boolean(
    context.bairro ||
      context.estacao ||
      context.indicador ||
      context.periodo ||
      context.tema ||
      context.estudo
  );

  const value = useMemo<PortalContextValue>(
    () => ({
      context,
      pedagogyLevel,
      hasActiveContext,
      setContextField,
      updateContext,
      clearContext,
      setPedagogyLevel,
      buildContextualLink
    }),
    [context, pedagogyLevel, hasActiveContext, setContextField, updateContext, clearContext, setPedagogyLevel, buildContextualLink]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortalContext(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    return {
      context: DEFAULT_STATE,
      pedagogyLevel: 1,
      hasActiveContext: false,
      setContextField: () => {},
      updateContext: () => {},
      clearContext: () => {},
      setPedagogyLevel: () => {},
      buildContextualLink: (pathname, overrides) => buildContextualHref(pathname, DEFAULT_STATE, overrides)
    };
  }
  return ctx;
}

const STATION_LABELS: Record<string, string> = {
  "69": "INEA · VR - Belmonte",
  "70": "INEA · VR - Retiro",
  "71": "INEA · VR - Santa Cecília",
  "46560": "UFF/Aurassure · Vila Santa Cecília",
  "46561": "UFF/Aurassure · IFRJ",
  "46562": "UFF/Aurassure · CRIAAD"
};

export function PortalContextStrip() {
  const { context, hasActiveContext, clearContext, buildContextualLink } = usePortalContext();
  const location = useLocation();

  if (!hasActiveContext) return null;

  return (
    <aside
      aria-label="Contexto ativo de exploração"
      className="atlas-panel mb-4 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs text-slate-800"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-bold text-brand-primary">Recorte ativo:</span>
        {context.bairro && <span className="semear-badge semear-badge-info">Bairro: {context.bairro}</span>}
        {context.estacao && (
          <span className="semear-badge semear-badge-ok">
            Estação: {STATION_LABELS[context.estacao] ?? context.estacao}
          </span>
        )}
        {context.indicador && <span className="semear-badge semear-badge-neutral">Indicador: {context.indicador}</span>}
        {context.periodo && <span className="semear-badge semear-badge-neutral">Período: {context.periodo}</span>}
        {context.tema && <span className="semear-badge semear-badge-neutral">Tema: {context.tema}</span>}
        {context.estudo && <span className="semear-badge semear-badge-neutral">Estudo: {context.estudo}</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 font-semibold">
        {!location.pathname.startsWith("/ambiente") && (
          <Link to={buildContextualLink("/ambiente")} className="text-brand-primary underline">
            Ambiente
          </Link>
        )}
        {!location.pathname.startsWith("/territorios") && (
          <Link to={buildContextualLink("/territorios")} className="text-brand-primary underline">
            Territórios
          </Link>
        )}
        {!location.pathname.startsWith("/saude") && (
          <Link to={buildContextualLink("/saude")} className="text-brand-primary underline">
            Saúde
          </Link>
        )}
        {!location.pathname.startsWith("/conhecimento") && (
          <Link to={buildContextualLink("/conhecimento")} className="text-brand-primary underline">
            Estudos
          </Link>
        )}
        <button
          type="button"
          onClick={clearContext}
          className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-800 hover:border-slate-500 hover:bg-slate-100"
        >
          Limpar contexto
        </button>
      </div>
    </aside>
  );
}
