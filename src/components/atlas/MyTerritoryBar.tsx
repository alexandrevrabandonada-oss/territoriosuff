import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { SUPPORTED_LOCALES, translateAtlas, type Locale } from "../../lib/i18n";
import {
  DEFAULT_MY_TERRITORY,
  readMyTerritoryPreferences,
  writeMyTerritoryPreferences,
  type MyTerritoryPreferences
} from "../../lib/myTerritoryPrefs";

interface MyTerritoryBarProps {
  currentNeighborhood: string | null;
  onSelectNeighborhood?: (neighborhood: string) => void;
  locale: Locale;
  onLocaleChange?: (locale: Locale) => void;
}

export function MyTerritoryBar({
  currentNeighborhood,
  onSelectNeighborhood,
  locale,
  onLocaleChange
}: MyTerritoryBarProps) {
  const [prefs, setPrefs] = useState<MyTerritoryPreferences>(DEFAULT_MY_TERRITORY);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setPrefs(readMyTerritoryPreferences());
  }, []);

  function saveCurrent() {
    if (!currentNeighborhood) return;
    const next = writeMyTerritoryPreferences({
      ...prefs,
      savedNeighborhood: currentNeighborhood,
      locale
    });
    setPrefs(next);
  }

  function clearSaved() {
    const next = writeMyTerritoryPreferences({
      ...prefs,
      savedNeighborhood: null,
      locale
    });
    setPrefs(next);
  }

  function switchLocale(nextLocale: Locale) {
    const next = writeMyTerritoryPreferences({
      ...prefs,
      locale: nextLocale
    });
    setPrefs(next);
    onLocaleChange?.(nextLocale);
  }

  const saved = mounted ? prefs.savedNeighborhood : null;
  const isPinned = Boolean(saved && currentNeighborhood && saved === currentNeighborhood);

  return (
    <section
      aria-label={translateAtlas(locale, "atlas.myTerritory.title")}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-slate-100 px-2 py-0.5 font-extrabold text-slate-900">
          Meu Território
        </span>
        {saved ? (
          <>
            <span className="text-slate-800">
              Salvo localmente:{" "}
              {onSelectNeighborhood ? (
                <button
                  type="button"
                  onClick={() => onSelectNeighborhood(saved)}
                  className="font-black text-brand-primary underline"
                >
                  {saved}
                </button>
              ) : (
                <Link
                  to={`/atlas?modo=explorar&bairro=${encodeURIComponent(saved)}&tema=territorio`}
                  className="font-black text-brand-primary underline"
                >
                  {saved}
                </Link>
              )}
            </span>
            {currentNeighborhood && !isPinned && (
              <button
                type="button"
                onClick={saveCurrent}
                className="min-h-8 rounded-md border border-brand-primary bg-blue-50 px-2 py-1 font-bold text-brand-primary hover:bg-blue-100"
              >
                Trocar para {currentNeighborhood}
              </button>
            )}
            <button
              type="button"
              onClick={clearSaved}
              className="min-h-8 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-semibold text-slate-900 hover:bg-slate-100"
            >
              {translateAtlas(locale, "atlas.myTerritory.clear")}
            </button>
          </>
        ) : (
          <>
            <span className="hidden text-slate-700 sm:inline">
              {currentNeighborhood
                ? `Acompanhe ${currentNeighborhood} sem cadastro.`
                : translateAtlas(locale, "atlas.myTerritory.none")}
            </span>
            {currentNeighborhood && (
              <button
                type="button"
                onClick={saveCurrent}
                className="min-h-8 rounded-md border border-brand-primary bg-brand-primary px-2.5 py-1 font-bold text-white hover:opacity-95"
              >
                Fixar {currentNeighborhood}
              </button>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5" role="group" aria-label="Idioma da interface">
        <span className="sr-only">Selecionar idioma</span>
        {SUPPORTED_LOCALES.map((loc) => {
          const active = locale === loc.id;
          return (
            <button
              key={loc.id}
              type="button"
              onClick={() => switchLocale(loc.id)}
              aria-pressed={active}
              title={loc.label}
              className={`min-h-8 rounded-md border px-2 py-1 text-xs font-bold ${
                active
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100"
              }`}
            >
              {loc.shortLabel}
            </button>
          );
        })}
      </div>
    </section>
  );
}
