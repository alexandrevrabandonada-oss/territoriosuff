import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";

export type SusceptibilityTopic = "flood" | "mass";
export type SusceptibilityCoverage = {
  classifiedM2: number;
  withoutClassM2: number;
  overlapM2: number;
  classM2: { low: number; medium: number; high: number };
};
export type SusceptibilityTerritory = {
  areaM2: number;
  flood: SusceptibilityCoverage;
  mass: SusceptibilityCoverage;
};
export type SusceptibilityData = {
  year: number;
  metricCrs: string | number;
  source: string;
  neighborhoods: Record<string, SusceptibilityTerritory>;
  sectors: Record<string, SusceptibilityTerritory>;
};
export type FcuProperties = {
  fcuCode: string;
  name: string;
  municipalityCode: string;
  sectorization: "setorizada" | "nao_setorizada";
  sectorCount: number | null;
  residentPopulation2022: number | null;
  mappedSectorCodes: string[];
};
export type FcuCollection = FeatureCollection<Polygon | MultiPolygon, FcuProperties>;

const sgbUrl = "/data/geografia/volta-redonda-sgb-suscetibilidade-2017.json?rev=faa9813b0d1e";
const fcuUrl = "/data/geografia/volta-redonda-fcu-2022-20260410.geojson?rev=cf19320108f7";
let sgbPromise: Promise<SusceptibilityData> | undefined;
let fcuPromise: Promise<FcuCollection> | undefined;

async function fetchJson<T>(url: string, label: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${label} indisponível (HTTP ${response.status})`);
  return response.json() as Promise<T>;
}

export function loadSusceptibilityData(): Promise<SusceptibilityData> {
  sgbPromise ??= fetchJson<SusceptibilityData>(sgbUrl, "Carta SGB").catch((error: unknown) => {
    sgbPromise = undefined;
    throw error;
  });
  return sgbPromise;
}

export function loadFcuGeography(): Promise<FcuCollection> {
  fcuPromise ??= fetchJson<FcuCollection>(fcuUrl, "Camada FCU do IBGE").catch((error: unknown) => {
    fcuPromise = undefined;
    throw error;
  });
  return fcuPromise;
}
