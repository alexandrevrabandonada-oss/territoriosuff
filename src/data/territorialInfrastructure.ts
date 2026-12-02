export type StructuralMetric = "water" | "sewer" | "paved" | "literacy";
type Measure = [number | null, number | null, number?];
type Metrics = Record<StructuralMetric, Measure>;
export type Facility = {
  id: string;
  name: string;
  type: string;
  legalNature: string;
  status: string;
  period: string;
  address: string;
  sector: string | null;
  neighborhood: string | null;
  coordinates: [number, number] | null;
  locationQuality: string;
  cnefe: string;
};
export type Infrastructure = {
  facilities: Facility[];
  sectorMetrics: Record<string, Metrics>;
  neighborhoodMetrics: Record<string, Metrics>;
  coverage: Record<"sector" | "neighborhood", {
    populationBasis: number;
    residentsInAreasWithIndicator: Record<StructuralMetric, number>;
  }>;
};

export const infrastructureUrl = "/data/geografia/volta-redonda-infraestrutura.json";

export const structuralMetrics: { key: StructuralMetric; title: string; universe: string }[] = [
  { key: "water", title: "Rede geral como fonte principal de água", universe: "domicílios com forma de abastecimento publicada" },
  { key: "sewer", title: "Esgoto destinado à rede geral ou pluvial", universe: "domicílios com destino de esgoto publicado" },
  { key: "paved", title: "Via pavimentada na face", universe: "moradores no universo do entorno" },
  { key: "literacy", title: "Alfabetização aos 15 anos ou mais", universe: "moradores de 15 anos ou mais com situação publicada" },
];

export function metricRate(reading?: Measure) {
  if (!reading) return null;
  const [numerator, denominator, officialPercentage] = reading;
  if (numerator != null && denominator != null && denominator > 0) return 100 * numerator / denominator;
  return officialPercentage ?? null;
}

export function facilitiesFor(data: Infrastructure, code: string, sector: boolean) {
  return data.facilities.filter(facility => (sector ? facility.sector : facility.neighborhood) === code);
}
