/** Capability evidence is distinct from scientific validation and raw QA flags. */
export const CAPABILITY_SOURCE = "https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7204908759";
export type Capability = "not_applicable" | "reported_unverified" | "unknown";
const knownStations = new Set([46560, 46561, 46562]);
const observedFields = new Set(["PM2,5", "PM10", "NO₂", "SO₂", "CO", "O₃", "CO₂", "Temperatura", "Umidade", "TVOC", "AQI"]);

export function instrumentCapability(stationId: number, variable: string): Capability {
  if (!knownStations.has(stationId)) return "unknown";
  if (variable === "PM1") return "not_applicable";
  return observedFields.has(variable) ? "reported_unverified" : "unknown";
}

/** Interpret without mutating or deleting the original flags; all other flags retain their meaning. */
export function interpretHistoricalFlags(stationId: number, flags: readonly string[], pm1Value: number | null) {
  const capability = instrumentCapability(stationId, "PM1");
  return flags.map((flag) => ({
    flag,
    interpretation: flag !== "provider_pm1_missing" ? "unchanged" as const
      : capability !== "not_applicable" ? "unresolved" as const
      : pm1Value !== null ? "contradictory_value_review" as const
      : "not_applicable" as const,
  }));
}
