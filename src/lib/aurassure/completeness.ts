import { instrumentCapability } from "./instrumentCapabilities.ts";

/** Fixed, aggregate-only evidence from the read-only audit; never live telemetry. */
export const AUDIT_WINDOW = Object.freeze({
  startUtc: "2026-11-19T00:00:00Z",
  endUtcExclusive: "2026-11-26T00:00:00Z",
  intervalSeconds: 900,
  expectedSlots: 672,
  evidence: "https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7204766413",
  reconciliationEvidence: "https://github.com/alexandrevrabandonada-oss/territoriosuff/issues/6#issuecomment-7205055372",
  approvedSnapshotUtc: "2026-11-26T22:32:00Z",
});

export const SOURCE_AUDIT = Object.freeze({ snapshots: 668, verifiedHashes: 668, verifiedMirrors: 668, linkedRows: 1775, matchedPm25: 1775, filledAqi: 1675, emptyAqiObjects: 100, criaadPm25NumericZeros: 16 });

export const VARIABLES = ["PM1", "PM2,5", "PM10", "NO₂", "SO₂", "CO", "O₃", "CO₂", "Temperatura", "Umidade", "TVOC", "AQI"] as const;
export type AuditVariable = typeof VARIABLES[number];
export type AuditStation = { id: number; name: string; present: number; aqiFilled: number; pm25Zeros: number | null };
export const AUDIT_STATIONS: readonly AuditStation[] = [
  { id: 46560, name: "UFF", present: 660, aqiFilled: 660, pm25Zeros: null },
  { id: 46561, name: "IFRJ", present: 536, aqiFilled: 483, pm25Zeros: null },
  { id: 46562, name: "CRIAAD", present: 579, aqiFilled: 532, pm25Zeros: 16 },
];

export function auditCell(station: AuditStation, variable: AuditVariable) {
  const capability = instrumentCapability(station.id, variable);
  const applicable = capability === "reported_unverified";
  const filled = !applicable ? null : variable === "AQI" ? station.aqiFilled : station.present;
  return {
    capability,
    expected: applicable ? AUDIT_WINDOW.expectedSlots : null,
    present: station.present,
    missingIntervals: AUDIT_WINDOW.expectedSlots - station.present,
    filled,
    unavailableWithinPresent: filled === null ? null : station.present - filled,
    // A missing zero count is unknown, not evidence that no zero occurred.
    zeros: variable === "PM2,5" ? station.pm25Zeros : variable === "PM10" && station.id === 46562 ? 0 : null,
  };
}
