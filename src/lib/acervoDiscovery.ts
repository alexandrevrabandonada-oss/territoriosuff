/** Presentation-only helpers. Input must already be filtered by public API/RLS. */
export type DiscoveryItem = {
  title: string; excerpt?: string | null; authors?: string | null;
  doi?: string | null; source_name?: string | null; source_url?: string | null;
  tags?: readonly string[] | null; year?: number | null;
};
export type Reference =
  | { kind: 'doi'; value: string; url: string }
  | { kind: 'other'; value: string }
  | { kind: 'missing' };

export function classifyReference(input: unknown): Reference {
  if (typeof input !== 'string') return { kind: 'missing' };
  const original = input.trim();
  if (!original || /^(?:n[aã]o\s+(?:tem|informado)|sem\s+doi|n\/?a|[-–—]+)$/iu.test(original)) return { kind: 'missing' };
  let value = original.replace(/^d\.?\s*o\.?\s*i\.?\s*:\s*/iu, '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//iu, '');
  // Only decode percent escapes in an explicitly supplied resolver URL.
  if (/https?:\/\/(?:dx\.)?doi\.org\//iu.test(original)) {
    if (/[?#]/.test(value)) return { kind: 'other', value: original };
    try { value = decodeURIComponent(value); } catch { return { kind: 'other', value: original }; }
  }
  if (!/^10\.\d{4,9}\/[^\s\p{Cc}\p{Cf}]+$/u.test(value)) return { kind: 'other', value: original };
  // No dot-segment navigation, including URL parser normalization.
  const segments = value.split('/');
  if (segments.some(s => s === '.' || s === '..')) return { kind: 'other', value: original };
  try {
    const url = 'https://doi.org/' + segments.map(s => encodeURIComponent(s)).join('/');
    return { kind: 'doi', value, url };
  } catch { return { kind: 'other', value: original }; }
}

export function publicSourceUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim()) || /[\p{Cc}\p{Cf}]/u.test(value)) return null;
  try {
    const url = new URL(value.trim());
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function foldSearch(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim() : '';
}

/** Every literal query term must appear; terms may span bibliographic fields. No regex from user input. */
export function matchesAcervo(item: DiscoveryItem, query: string): boolean {
  const terms = foldSearch(query).split(' ').filter(Boolean);
  if (!terms.length) return true;
  const ref = classifyReference(item.doi);
  const searchable = [item.title, item.excerpt, item.authors, item.source_name, item.source_url,
    ref.kind === 'missing' ? null : ref.value, ref.kind === 'doi' ? ref.url : null,
    ...(Array.isArray(item.tags) ? item.tags : []), typeof item.year === 'number' ? String(item.year) : null]
    .map(foldSearch).filter(Boolean).join(' ');
  return terms.every(t => searchable.includes(t));
}

/** The supplied loader must paginate the raw PUBLIC query before local filtering, with stable order. */
export async function collectPublicPages<T extends {id: string}>(
  load: (offset: number, limit: number) => Promise<{ rows: readonly T[]; rawCount: number }>,
  options: {pageSize?: number; maxPages?: number} = {}
): Promise<{items: T[]; complete: boolean}> {
  const {pageSize = 100, maxPages = 30} = options;
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || !Number.isSafeInteger(maxPages) || maxPages < 1) throw new RangeError('INVALID_PAGE_LIMIT');
  const seen = new Map<string, T>();
  for (let page = 0; page < maxPages; page++) {
    const {rows, rawCount} = await load(page * pageSize, pageSize);
    if (!Number.isSafeInteger(rawCount) || rawCount < rows.length || rawCount < 0 || rawCount > pageSize) throw new Error('INVALID_RAW_PAGE_COUNT');
    let overlap = false;
    for (const row of rows) {
      if (typeof row.id !== 'string' || !row.id) throw new Error('INVALID_PUBLIC_ID');
      if (seen.has(row.id)) overlap = true;
      else seen.set(row.id, row);
    }
    // Concurrent change or unstable ordering: never claim complete on overlap.
    if (overlap) return {items: [...seen.values()], complete: false};
    if (rawCount < pageSize) return {items: [...seen.values()], complete: true};
  }
  return {items: [...seen.values()], complete: false};
}
