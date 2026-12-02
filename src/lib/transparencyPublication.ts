/** Public monthly transparency: fail closed. Never merge bundled data with the authority. */
export type PublicationRow = {
  month_key?: unknown; status?: unknown; public_version_confirmed?: unknown;
  activities_review_confirmed?: unknown; privacy_review_confirmed?: unknown;
  published_at?: unknown;
};
export type PublicationResult<T> = {state: 'ready'; reports: T[]} | {state: 'empty' | 'unavailable' | 'loading'; reports: []};
export const validMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export function publicMonthlyRows<T extends PublicationRow>(rows: readonly T[], now = Date.now()): T[] {
  if (!Number.isFinite(now)) return [];
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row || !validMonth(row.month_key)) continue;
    const group = groups.get(row.month_key) ?? [];
    group.push(row); groups.set(row.month_key, group);
  }
  const approved: T[] = [];
  for (const group of groups.values()) {
    // Multiple versions of the same month are ambiguous; do not pick an arbitrary winner.
    if (group.length !== 1) continue;
    const row = group[0];
    if (row.status !== 'published' || row.public_version_confirmed !== true || row.activities_review_confirmed !== true || row.privacy_review_confirmed !== true) continue;
    if (typeof row.published_at !== 'string' || !Number.isFinite(Date.parse(row.published_at)) || Date.parse(row.published_at) > now) continue;
    approved.push(row);
  }
  return approved.sort((a,b) => String(b.month_key).localeCompare(String(a.month_key)));
}
export function monthlyPublication<T extends PublicationRow>(result: {status:'loading'} | {status:'rejected'} | {status:'fulfilled'; value: readonly T[]}, now = Date.now()): PublicationResult<T> {
  if (result.status === 'loading') return {state:'loading',reports:[]};
  if (result.status === 'rejected') return {state:'unavailable',reports:[]};
  if (!Array.isArray(result.value)) return {state:'unavailable',reports:[]};
  const reports = publicMonthlyRows(result.value,now);
  if (result.value.length > 0 && reports.length === 0) return {state:'unavailable',reports:[]};
  return reports.length ? {state:'ready',reports} : {state:'empty',reports:[]};
}
export function consecutiveMonths(newer: unknown, older: unknown): boolean {
  if (!validMonth(newer) || !validMonth(older)) return false;
  const monthNumber = (s:string) => Number(s.slice(0,4))*12 + Number(s.slice(5,7));
  return monthNumber(newer)-monthNumber(older) === 1;
}
export function reportedCount(value: unknown): number | null {
  // SQL numeric values may be serialized as strings. Null/blank/boolean are not zero.
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export function reportedCoverage(value: unknown, coverageState: unknown, individualCount: unknown): number | null {
  if (coverageState !== 'reported' || reportedCount(individualCount) === 0) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const n=Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}
