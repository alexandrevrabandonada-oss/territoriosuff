import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import { Link, useLocation, useNavigationType, useSearchParams } from "react-router-dom";

import {
  CANONICAL_INDICATORS,
  CANONICAL_STATIONS,
  CONTEXT_QUERY_KEYS,
  DEFAULT_PORTAL_CONTEXT,
  buildContextualHref,
  contextsAreEqual,
  evaluateContextCompatibility,
  resolveContextSync,
  sanitizePortalContext,
  serializePortalContextParams,
  type ContextCompatibilityNotice,
  type ContextFieldKey,
  type PortalContextState
} from "../lib/portalContextContract";

export type PedagogyLevel = 1 | 2 | 3;
export type { ContextCompatibilityNotice, ContextFieldKey, PortalContextState };
export { buildContextualHref, serializePortalContextParams };

interface UpdateOptions {
  replace?: boolean;
}

interface PortalContextValue {
  context: PortalContextState;
  pedagogyLevel: PedagogyLevel;
  hasActiveContext: boolean;
  compatibilityNotices: ContextCompatibilityNotice[];
  setContextField: <K extends keyof PortalContextState>(
    key: K,
    value: PortalContextState[K],
    options?: UpdateOptions
  ) => void;
  removeContextField: (key: ContextFieldKey, options?: UpdateOptions) => void;
  updateContext: (patch: Partial<PortalContextState>, options?: UpdateOptions) => void;
  clearContext: () => void;
  setPedagogyLevel: (level: PedagogyLevel) => void;
  buildContextualLink: (pathname: string, overrides?: Partial<PortalContextState>) => string;
}

const CONTEXT_STORAGE_KEY = "semear-portal-context-v1";
const PEDAGOGY_STORAGE_KEY = "semear-pedagogy-level-v1";

const PortalContext = createContext<PortalContextValue | null>(null);

function readStoredContext(): Partial<PortalContextState> | null {
  try {
    const raw = window.localStorage.getItem(CONTEXT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PortalContextState>;
  } catch {
    return null;
  }
}

function writeStoredContext(next: PortalContextState): void {
  try {
    const hasAny = CONTEXT_QUERY_KEYS.some((key) => Boolean(next[key]));
    if (hasAny) {
      window.localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(CONTEXT_STORAGE_KEY);
    }
  } catch {
    // Personalization storage is optional
  }
}

export function PortalProvider({ children }: PropsWithChildren) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();

  const [context, setContext] = useState<PortalContextState>(() =>
    sanitizePortalContext(
      resolveContextSync({
        searchParams,
        storedRaw: typeof window !== "undefined" ? readStoredContext() : null,
        isInitialMount: true,
        navigationType: "POP",
        previousSearch: ""
      })
    )
  );
  const [pedagogyLevel, setPedagogyLevelState] = useState<PedagogyLevel>(1);

  const contextRef = useRef<PortalContextState>(context);
  contextRef.current = context;
  const isFirstEffectRef = useRef(true);
  const prevSearchRef = useRef(searchParams.toString());

  // Hydrate pedagogy level preference after mount
  useEffect(() => {
    try {
      const savedLevel = Number(window.localStorage.getItem(PEDAGOGY_STORAGE_KEY));
      if (savedLevel === 1 || savedLevel === 2 || savedLevel === 3) {
        setPedagogyLevelState(savedLevel);
      }
    } catch {
      // Optional preference
    }
  }, []);

  // Synchronize context deterministically with URL (including Back / Forward & cleared URL params)
  useEffect(() => {
    const currentSearch = searchParams.toString();
    const isInitialMount = isFirstEffectRef.current;
    isFirstEffectRef.current = false;

    const resolved = resolveContextSync({
      searchParams,
      storedRaw: readStoredContext(),
      isInitialMount,
      navigationType,
      previousSearch: prevSearchRef.current
    });

    prevSearchRef.current = currentSearch;

    if (!contextsAreEqual(resolved, contextRef.current)) {
      contextRef.current = resolved;
      setContext(resolved);
    }
    writeStoredContext(resolved);
  }, [searchParams, navigationType]);

  const applyNextContext = useCallback(
    (nextRaw: PortalContextState, options?: UpdateOptions) => {
      const next = sanitizePortalContext(nextRaw);
      contextRef.current = next;
      setContext(next);
      writeStoredContext(next);

      const updated = new URLSearchParams(searchParams);
      CONTEXT_QUERY_KEYS.forEach((key) => {
        const value = next[key];
        if (value) updated.set(key, value);
        else updated.delete(key);
      });
      updated.delete("station");
      prevSearchRef.current = updated.toString();
      setSearchParams(updated, { replace: options?.replace ?? false });
    },
    [searchParams, setSearchParams]
  );

  const updateContext = useCallback(
    (patch: Partial<PortalContextState>, options?: UpdateOptions) => {
      const current = contextRef.current;
      const merged: PortalContextState = {
        ...current,
        ...patch,
        municipio: "Volta Redonda"
      };
      applyNextContext(merged, options);
    },
    [applyNextContext]
  );

  const setContextField = useCallback(
    <K extends keyof PortalContextState>(key: K, value: PortalContextState[K], options?: UpdateOptions) => {
      updateContext({ [key]: value } as Partial<PortalContextState>, options);
    },
    [updateContext]
  );

  const removeContextField = useCallback(
    (key: ContextFieldKey, options?: UpdateOptions) => {
      updateContext({ [key]: null }, options);
    },
    [updateContext]
  );

  const clearContext = useCallback(() => {
    applyNextContext(DEFAULT_PORTAL_CONTEXT, { replace: false });
  }, [applyNextContext]);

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

  const activeAmbienteTab = searchParams.get("aba") || searchParams.get("modo") || undefined;
  const compatibilityNotices = useMemo(
    () => evaluateContextCompatibility(context, location.pathname, activeAmbienteTab),
    [context, location.pathname, activeAmbienteTab]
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
      compatibilityNotices,
      setContextField,
      removeContextField,
      updateContext,
      clearContext,
      setPedagogyLevel,
      buildContextualLink
    }),
    [
      context,
      pedagogyLevel,
      hasActiveContext,
      compatibilityNotices,
      setContextField,
      removeContextField,
      updateContext,
      clearContext,
      setPedagogyLevel,
      buildContextualLink
    ]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortalContext(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    return {
      context: DEFAULT_PORTAL_CONTEXT,
      pedagogyLevel: 1,
      hasActiveContext: false,
      compatibilityNotices: [],
      setContextField: () => {},
      removeContextField: () => {},
      updateContext: () => {},
      clearContext: () => {},
      setPedagogyLevel: () => {},
      buildContextualLink: (pathname, overrides) => buildContextualHref(pathname, DEFAULT_PORTAL_CONTEXT, overrides)
    };
  }
  return ctx;
}

export function PortalContextStrip() {
  const {
    context,
    hasActiveContext,
    compatibilityNotices,
    removeContextField,
    updateContext,
    clearContext,
    buildContextualLink
  } = usePortalContext();
  const location = useLocation();

  if (!hasActiveContext) return null;

  const chips: Array<{ key: ContextFieldKey; label: string; value: string; toneClass: string }> = [];
  if (context.bairro) {
    chips.push({ key: "bairro", label: "Bairro", value: context.bairro, toneClass: "semear-badge-info" });
  }
  if (context.estacao) {
    chips.push({
      key: "estacao",
      label: "Estação",
      value: CANONICAL_STATIONS[context.estacao]?.label ?? context.estacao,
      toneClass: "semear-badge-ok"
    });
  }
  if (context.indicador) {
    chips.push({
      key: "indicador",
      label: "Indicador",
      value: CANONICAL_INDICATORS[context.indicador] ?? context.indicador,
      toneClass: "semear-badge-neutral"
    });
  }
  if (context.periodo) {
    chips.push({ key: "periodo", label: "Período", value: context.periodo, toneClass: "semear-badge-neutral" });
  }
  if (context.tema) {
    chips.push({ key: "tema", label: "Tema", value: context.tema, toneClass: "semear-badge-neutral" });
  }
  if (context.estudo) {
    chips.push({ key: "estudo", label: "Estudo", value: context.estudo, toneClass: "semear-badge-neutral" });
  }

  return (
    <aside
      aria-label="Filtros e recorte ativo de exploração"
      className="atlas-panel mb-4 space-y-2.5 px-3.5 py-2.5 text-xs text-slate-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-brand-primary">Recorte ativo:</span>
          {chips.map((chip) => (
            <span key={chip.key} className={`semear-badge ${chip.toneClass} pr-1`}>
              <span>
                {chip.label}: <strong>{chip.value}</strong>
              </span>
              <button
                type="button"
                onClick={() => removeContextField(chip.key)}
                aria-label={`Remover filtro ${chip.label}: ${chip.value}`}
                title={`Remover ${chip.label}`}
                className="ml-1 inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border border-slate-400/70 bg-white/90 text-xs font-black text-slate-900 hover:border-slate-800 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-primary"
              >
                ×
              </button>
            </span>
          ))}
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
            className="min-h-[30px] rounded-md border border-slate-400 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900 hover:border-slate-700 hover:bg-slate-100"
          >
            Limpar filtros
          </button>
        </div>
      </div>

      {compatibilityNotices.length > 0 && (
        <div role="status" aria-live="polite" className="space-y-1.5 border-t border-slate-200 pt-2">
          {compatibilityNotices.map((notice) => (
            <div
              key={notice.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs ${
                notice.severity === "warning"
                  ? "border-amber-400 bg-amber-50 text-amber-950"
                  : "border-sky-300 bg-sky-50 text-slate-900"
              }`}
            >
              <span>{notice.message}</span>
              {notice.actionLabel && notice.actionPatch && (
                <button
                  type="button"
                  onClick={() => updateContext(notice.actionPatch!)}
                  className="min-h-[28px] rounded border border-slate-700 bg-white px-2.5 py-0.5 font-bold text-slate-950 hover:bg-slate-100"
                >
                  {notice.actionLabel}
                </button>
              )}
              {notice.actionLabel && notice.actionHref && (
                <Link
                  to={notice.actionHref}
                  className="font-bold text-brand-primary underline hover:text-brand-primary-dark"
                >
                  {notice.actionLabel} →
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
