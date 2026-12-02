export type WindRow = { windSpeed: number | null; windDirection: number | null };
export const windLabels = ["N","NNE","NE","ENE","L","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"];
export function summarizeWind(rows: readonly WindRow[]) {
  const sectors = windLabels.map(label => ({ label, speeds: [0, 0, 0] }));
  let calm = 0, missing = 0, x = 0, y = 0, directed = 0;
  for (const row of rows) {
    const speed = row.windSpeed, direction = row.windDirection;
    if (speed == null || !Number.isFinite(speed) || speed < 0) { missing++; continue; }
    if (speed < 0.5) { calm++; continue; }
    if (direction == null || !Number.isFinite(direction) || direction < 0 || direction > 360) { missing++; continue; }
    const angle = direction % 360;
    const index = Math.floor((angle + 11.25) / 22.5) % 16;
    sectors[index].speeds[speed < 2 ? 0 : speed < 5 ? 1 : 2]++;
    x += Math.cos(angle * Math.PI / 180);
    y += Math.sin(angle * Math.PI / 180);
    directed++;
  }
  const resultant = directed ? Math.hypot(x, y) / directed : null;
  return { sectors, calm, missing, directed, expected: rows.length, resultant,
    mean: resultant != null && resultant > 0.01 ? (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 : null };
}

// The export and accessible table consume the same computed summary.
export function windSummaryCsv(summary: ReturnType<typeof summarizeWind>, source: string, day: string) {
  const cell = (value: string | number) => '"' + String(value).replace(/"/g, '""') + '"';
  const header = ['fonte','data_utc','setor','faixa_05_a_menos_2_ms','faixa_2_a_menos_5_ms','faixa_5_ou_mais_ms','horas_direcionais','calmarias','indisponiveis','horas_no_recorte'];
  return [header.join(';'), ...summary.sectors.map(sector => [source, day, sector.label, ...sector.speeds, summary.directed, summary.calm, summary.missing, summary.expected].map(cell).join(';'))].join('\r\n');
}
