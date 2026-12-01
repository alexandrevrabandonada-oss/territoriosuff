export type AurassureCollectionState =
  | "awaiting"
  | "receiving"
  | "coverage_degraded"
  | "stale"
  | "no_measurements"
  | "clock_inconsistent"
  | "cached";

export type AurassurePublicStatusInput = {
  last_measured_at?: string | null;
  last_capture_at?: string | null;
  last_checked_at?: string | null;
  collection_status?: string | null;
};

export type AurassureStatusPresentation = {
  state: AurassureCollectionState;
  label: string;
  measurementAgeLabel: string;
  isCached: boolean;
};

const FUTURE_CLOCK_TOLERANCE_MS = 5 * 60_000;
const MAX_MEASUREMENT_AGE_MS = 90 * 60_000;
const MAX_STATUS_AGE_MS = 45 * 60_000;

function toTimestamp(value: string | null | undefined) {
  if (value == null || value === "") return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function ageLabel(measuredAt: number | null, now: number) {
  if (measuredAt === null) return "Sem medição disponível";
  if (Number.isNaN(measuredAt)) return "Horário da medição inconsistente";

  const age = now - measuredAt;
  if (age < 0) return "Horário ligeiramente à frente do relógio";
  if (age < 60_000) return "há menos de 1 min";
  if (age < 60 * 60_000) return `há ${Math.floor(age / 60_000)} min`;
  if (age < 24 * 60 * 60_000) {
    const hours = Math.floor(age / (60 * 60_000));
    const minutes = Math.floor((age % (60 * 60_000)) / 60_000);
    return minutes > 0 ? `há ${hours} h ${minutes} min` : `há ${hours} h`;
  }

  const days = Math.floor(age / (24 * 60 * 60_000));
  return days === 1 ? "há 1 dia" : `há ${days} dias`;
}

function labelFor(state: AurassureCollectionState, isCached: boolean, collectionStatus?: string | null) {
  if (state === "clock_inconsistent") return isCached ? "Consulta salva · horário inconsistente" : "Horário inconsistente";
  if (state === "no_measurements") return isCached ? "Consulta salva · sem medições" : "Sem medições";
  if (state === "stale") {
    const staleReason = collectionStatus === "stale" ? "medições atrasadas" : "situação desatualizada";
    return isCached ? `Consulta salva · ${staleReason}` : staleReason === "medições atrasadas" ? "Medições atrasadas" : "Situação desatualizada";
  }
  if (state === "coverage_degraded") return isCached ? "Consulta salva · cobertura incompleta" : "Cobertura incompleta";
  if (state === "cached") return "Consulta salva";
  if (state === "receiving") return "Recebendo medições";
  return "Aguardando confirmação";
}

/**
 * Turns public station telemetry into conservative copy. A saved response is
 * never described as live, and malformed or materially future timestamps fail closed.
 */
export function presentAurassurePublicStatus(
  status: AurassurePublicStatusInput | null | undefined,
  options: { now?: number; isCached?: boolean } = {}
): AurassureStatusPresentation {
  const now = options.now ?? Date.now();
  const isCached = options.isCached ?? false;

  if (!status) {
    return {
      state: "awaiting",
      label: "Aguardando confirmação",
      measurementAgeLabel: "Sem medição disponível",
      isCached
    };
  }

  const measuredAt = toTimestamp(status.last_measured_at);
  const capturedAt = toTimestamp(status.last_capture_at);
  const checkedAt = toTimestamp(status.last_checked_at);
  const hasInvalidTimestamp =
    Number.isNaN(measuredAt) ||
    Number.isNaN(capturedAt) ||
    Number.isNaN(checkedAt) ||
    checkedAt === null;

  if (hasInvalidTimestamp) {
    const state = "clock_inconsistent";
    return { state, label: labelFor(state, isCached), measurementAgeLabel: ageLabel(measuredAt, now), isCached };
  }

  const timestamps = [measuredAt, capturedAt, checkedAt].filter((value): value is number => value !== null);
  if (timestamps.some((value) => value > now + FUTURE_CLOCK_TOLERANCE_MS)) {
    const state = "clock_inconsistent";
    return { state, label: labelFor(state, isCached), measurementAgeLabel: "Horário futuro/inconsistente", isCached };
  }

  const measurementAge = measuredAt === null ? null : now - measuredAt;
  if (measuredAt === null || status.collection_status === "no_measurements") {
    const state = "no_measurements";
    return { state, label: labelFor(state, isCached), measurementAgeLabel: ageLabel(measuredAt, now), isCached };
  }

  const checkedAge = checkedAt === null ? Number.POSITIVE_INFINITY : now - checkedAt;
  const measurementIsStale = measurementAge !== null && measurementAge > MAX_MEASUREMENT_AGE_MS;
  const statusIsStale = status.collection_status === "stale" || checkedAge > MAX_STATUS_AGE_MS;
  if (measurementIsStale || statusIsStale) {
    const state = "stale";
    const labelStatus = measurementIsStale || status.collection_status === "stale" ? "stale" : status.collection_status;
    return { state, label: labelFor(state, isCached, labelStatus), measurementAgeLabel: ageLabel(measuredAt, now), isCached };
  }

  if (isCached) {
    const state = status.collection_status === "coverage_degraded" ? "coverage_degraded" : "cached";
    return { state, label: labelFor(state, true, status.collection_status), measurementAgeLabel: ageLabel(measuredAt, now), isCached };
  }

  const state = status.collection_status === "coverage_degraded"
    ? "coverage_degraded"
    : status.collection_status === "receiving"
      ? "receiving"
      : "awaiting";
  return { state, label: labelFor(state, false, status.collection_status), measurementAgeLabel: ageLabel(measuredAt, now), isCached };
}
