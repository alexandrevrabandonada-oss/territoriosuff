import type { Locale } from "./i18n";

export interface MyTerritoryPreferences {
  savedNeighborhood: string | null;
  savedThemes: string[];
  locale: Locale;
}

const STORAGE_KEY = "semear-my-territory-v1";

export const DEFAULT_MY_TERRITORY: MyTerritoryPreferences = {
  savedNeighborhood: null,
  savedThemes: [],
  locale: "pt-BR"
};

export function readMyTerritoryPreferences(): MyTerritoryPreferences {
  if (typeof window === "undefined") return DEFAULT_MY_TERRITORY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MY_TERRITORY;
    const parsed = JSON.parse(raw) as Partial<MyTerritoryPreferences>;
    const locale: Locale =
      parsed.locale === "en" || parsed.locale === "es" || parsed.locale === "pt-BR"
        ? parsed.locale
        : "pt-BR";
    const savedThemes = Array.isArray(parsed.savedThemes)
      ? parsed.savedThemes.filter((x): x is string => typeof x === "string").slice(0, 6)
      : [];
    const savedNeighborhood =
      typeof parsed.savedNeighborhood === "string" && parsed.savedNeighborhood.trim()
        ? parsed.savedNeighborhood.trim().slice(0, 80)
        : null;
    return { savedNeighborhood, savedThemes, locale };
  } catch {
    return DEFAULT_MY_TERRITORY;
  }
}

export function writeMyTerritoryPreferences(next: MyTerritoryPreferences): MyTerritoryPreferences {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Optional local preference
    }
  }
  return next;
}
