/**
 * SEMEAR 3.2 — Privacidade epidemiológica e supressão primária/complementar.
 *
 * Impede reidentificação de células pequenas (1..4 casos) tanto diretamente
 * quanto por aritmética reversa (Total − soma dos subgrupos visíveis, ou por
 * comparação de faixas etárias / séries temporais).
 */

export const SMALL_CELL_THRESHOLD = 5;

export interface SuppressedCell {
  value: number | null;
  suppressed: boolean;
  suppressionReason: "none" | "primary_small_cell" | "complementary_cell_suppression" | "missing_source";
}

export function suppressPrimaryCount(value: number | null): SuppressedCell {
  if (value === null || !Number.isFinite(value)) {
    return { value: null, suppressed: false, suppressionReason: "missing_source" };
  }
  if (value > 0 && value < SMALL_CELL_THRESHOLD) {
    return { value: null, suppressed: true, suppressionReason: "primary_small_cell" };
  }
  return { value, suppressed: false, suppressionReason: "none" };
}

/**
 * Supressão complementar em vetores com total conhecido (ex.: faixas etárias de um ano,
 * ou subgrupos dentro de um capítulo quando exatamente 1 célula foi suprimida).
 * Se houver exatamente 1 célula primariamente suprimida, suprime também a menor
 * célula positiva restante (>= 5) para impedir recuperação por diferença (Total - soma).
 */
export function applyComplementaryRowSuppression(
  rawCells: readonly (number | null)[],
  hasKnownTotal = true
): SuppressedCell[] {
  const out = rawCells.map((v) => suppressPrimaryCount(v));
  if (!hasKnownTotal) return out;

  const primaryIndexes: number[] = [];
  for (let i = 0; i < out.length; i++) {
    if (out[i].suppressionReason === "primary_small_cell") primaryIndexes.push(i);
  }
  if (primaryIndexes.length !== 1) return out;

  // Find smallest visible non-zero cell to co-suppress
  let minIdx = -1;
  let minVal = Infinity;
  for (let i = 0; i < out.length; i++) {
    const val = out[i].value;
    if (!out[i].suppressed && val !== null && val > 0 && val < minVal) {
      minVal = val;
      minIdx = i;
    }
  }
  if (minIdx >= 0) {
    out[minIdx] = {
      value: null,
      suppressed: true,
      suppressionReason: "complementary_cell_suppression",
    };
  }
  return out;
}

/**
 * Verifica se algum total publicado permite recuperar exatamente um subtotal
 * suprimido (quando existe 1 único subgrupo suprimido dentro de um grupo com total
 * e os demais subgrupos são visíveis). Caso positivo, aplica supressão complementar
 * ao menor subgrupo visível positivo ou, se não houver outro positivo, ao total.
 */
export function applyComplementarySubtotalSuppression(
  groupTotal: SuppressedCell,
  subgroups: readonly SuppressedCell[]
): { total: SuppressedCell; subgroups: SuppressedCell[] } {
  const nextSubs = subgroups.map((s) => ({ ...s }));
  const nextTotal = { ...groupTotal };
  const suppressedIdx = nextSubs
    .map((s, i) => (s.suppressed ? i : -1))
    .filter((i) => i >= 0);

  if (nextTotal.value !== null && suppressedIdx.length === 1) {
    let minIdx = -1;
    let minVal = Infinity;
    for (let i = 0; i < nextSubs.length; i++) {
      const v = nextSubs[i].value;
      if (!nextSubs[i].suppressed && v !== null && v > 0 && v < minVal) {
        minVal = v;
        minIdx = i;
      }
    }
    if (minIdx >= 0) {
      nextSubs[minIdx] = {
        value: null,
        suppressed: true,
        suppressionReason: "complementary_cell_suppression",
      };
    } else {
      return {
        total: { value: null, suppressed: true, suppressionReason: "complementary_cell_suppression" },
        subgroups: nextSubs,
      };
    }
  }
  return { total: nextTotal, subgroups: nextSubs };
}

/**
 * Audita um objeto JSON público serializado para garantir que não vaza metadados
 * internos, CPF, paths de máquina local ou células pequenas (1..4) não suprimidas.
 */
export function auditPublicHealthPayload(payload: unknown): string[] {
  const issues: string[] = [];
  const raw = JSON.stringify(payload);
  if (/[A-Za-z]:\\|\/reports\/internal|\bCPF\b|\bCNS\b/i.test(raw)) {
    issues.push("Conteúdo sensível ou caminho interno detectado no payload público.");
  }

  function visit(node: unknown, pathLabel: string) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => visit(item, `${pathLabel}[${idx}]`));
      return;
    }
    const rec = node as Record<string, unknown>;
    if ("suppressed" in rec && rec.suppressed === true && rec.value !== null) {
      issues.push(`Célula suprimida ainda expõe valor numérico em ${pathLabel}.`);
    }
    if ("cases" in rec && typeof rec.cases === "number" && rec.cases > 0 && rec.cases < SMALL_CELL_THRESHOLD) {
      issues.push(`Contagem < ${SMALL_CELL_THRESHOLD} exposta sem supressão em ${pathLabel}.`);
    }
    if ("value" in rec && "suppressionReason" in rec && typeof rec.value === "number" && rec.value > 0 && rec.value < SMALL_CELL_THRESHOLD) {
      issues.push(`Valor < ${SMALL_CELL_THRESHOLD} exposto em ${pathLabel}.`);
    }
    for (const [k, v] of Object.entries(rec)) {
      visit(v, `${pathLabel}.${k}`);
    }
  }
  visit(payload, "root");
  return issues;
}
