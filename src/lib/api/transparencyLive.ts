import { monthlyPublication, reportedCount, reportedCoverage } from "../transparencyPublication";
import {
  getSupabase,
  toAppError,
  type LiveTransparencyCountItem,
  type LiveTransparencyMonthlyReport
} from "./core";

export type { LiveTransparencyCountItem, LiveTransparencyMonthlyReport } from "./core";

function normalizeCountItems(value: unknown): LiveTransparencyCountItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const label = item && typeof item === "object" && "label" in item ? String(item.label ?? "").trim() : "";
      const countValue = item && typeof item === "object" && "count" in item ? Number(item.count ?? 0) : 0;
      return {
        label,
        count: Number.isFinite(countValue) ? countValue : 0
      };
    })
    .filter((item) => item.label.length > 0);
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

function rowToLiveTransparencyReport(row: Record<string, unknown>): LiveTransparencyMonthlyReport {
  const territorialStatus = String(row.territorial_status ?? "atencao");
  const status = String(row.status ?? "draft");

  return {
    id: String(row.id),
    month_key: String(row.month_key ?? ""),
    month_label: String(row.month_label ?? ""),
    source_asset_id: typeof row.source_asset_id === "string" ? row.source_asset_id : null,
    source_url: typeof row.source_url === "string" ? row.source_url : null,
    source_label: typeof row.source_label === "string" ? row.source_label : null,
    exported_at: typeof row.exported_at === "string" ? row.exported_at : null,
    actions_count: Number(row.actions_count ?? 0),
    hearings_count: Number(row.hearings_count ?? 0),
    territorial_coverage_pct: Number(row.territorial_coverage_pct ?? 0),
    territorial_status:
      territorialStatus === "critica" || territorialStatus === "adequada" ? territorialStatus : "atencao",
    executive_summary: String(row.executive_summary ?? ""),
    methodological_alert: String(row.methodological_alert ?? ""),
    operational_recommendation: String(row.operational_recommendation ?? ""),
    dominant_themes: normalizeStringArray(row.dominant_themes),
    action_territories: normalizeStringArray(row.action_territories),
    hearing_territories: normalizeStringArray(row.hearing_territories),
    grouped_priorities: normalizeCountItems(row.grouped_priorities),
    qualitative_signals: normalizeCountItems(row.qualitative_signals),
    recommended_next_steps: normalizeStringArray(row.recommended_next_steps),
    actions_performed: normalizeStringArray(row.actions_performed),
    review_pending: String(row.review_pending ?? ""),
    status: status === "published" || status === "archived" ? status : "draft",
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? "")
  };
}

export async function listLiveTransparencyReports(includeDrafts = false): Promise<LiveTransparencyMonthlyReport[]> {
  try {
    const supabase = await getSupabase();
    let query = supabase
      .from("transparency_live_reports")
      .select("*")
      .order("month_key", { ascending: false });

    if (!includeDrafts) {
      query = query.eq("status", "published");
    }

    const { data, error } = await query;
    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(rowToLiveTransparencyReport);
  } catch (error) {
    throw toAppError("Falha ao listar fechamentos de transparencia viva", error);
  }
}

export type PublicTransparencyReport = Omit<LiveTransparencyMonthlyReport,
  "actions_count" | "hearings_count" | "territorial_coverage_pct"> & {
  actions_count: number | null;
  hearings_count: number | null;
  territorial_coverage_pct: number | null;
  measurement_kind: string | null;
  individual_listenings_count: number | null;
  round_reports_count: number | null;
};

const PUBLIC_COLUMNS = [
  "id", "month_key", "month_label", "source_url", "source_label", "exported_at",
  "actions_count", "hearings_count", "territorial_coverage_pct", "territorial_status",
  "executive_summary", "methodological_alert", "operational_recommendation",
  "dominant_themes", "action_territories", "hearing_territories", "grouped_priorities",
  "qualitative_signals", "recommended_next_steps", "actions_performed", "status",
  "published_at", "public_version_confirmed", "activities_review_confirmed",
  "privacy_review_confirmed", "measurement_kind", "territorial_coverage_state",
  "individual_listenings_count", "round_reports_count"
].join(",");

function publicSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export async function listPublicTransparencyReports(signal?: AbortSignal): Promise<PublicTransparencyReport[]> {
  const supabase = await getSupabase();
  const query = supabase.from("transparency_live_reports").select(PUBLIC_COLUMNS)
    .eq("status", "published").order("month_key", { ascending: false });
  const { data, error } = await (signal ? query.abortSignal(signal) : query);
  if (error) throw error;
  const raw: unknown = data;
  const isRow = (row: unknown): row is Record<string, unknown> =>
    Boolean(row && typeof row === "object" && !Array.isArray(row));
  if (!Array.isArray(raw) || !raw.every(isRow)) {
    throw new Error("Invalid public transparency response");
  }
  const result = monthlyPublication({ status: "fulfilled", value: raw });
  if (result.state === "unavailable") throw new Error("Unverified public transparency response");
  return result.reports.map((row) => ({
    ...rowToLiveTransparencyReport(row),
    source_url: publicSourceUrl(row.source_url),
    actions_count: reportedCount(row.actions_count),
    hearings_count: reportedCount(row.hearings_count),
    territorial_coverage_pct: reportedCoverage(row.territorial_coverage_pct, row.territorial_coverage_state, row.individual_listenings_count),
    measurement_kind: typeof row.measurement_kind === "string" ? row.measurement_kind : null,
    individual_listenings_count: reportedCount(row.individual_listenings_count),
    round_reports_count: reportedCount(row.round_reports_count),
    grouped_priorities: publicCountItems(row.grouped_priorities),
    qualitative_signals: publicCountItems(row.qualitative_signals),
  }));
}

function publicCountItems(value: unknown): LiveTransparencyCountItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (!item || typeof item !== "object" || !("label" in item) || !("count" in item)) return [];
    const count = reportedCount(item.count);
    return typeof item.label === "string" && item.label.trim() && count !== null
      ? [{ label: item.label.trim(), count }]
      : [];
  });
}
