import { useState } from "react";

type Series = { label: string; unit: string; values: readonly (number | null | undefined)[] };

export function AccessibleSeriesTable({ timestamps, series }: {
  timestamps: readonly string[];
  series: readonly Series[];
}) {
  const [page, setPage] = useState(0);
  const pageSize = 25;
  const lastPage = Math.max(0, Math.ceil(timestamps.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * pageSize;

  return <details className="mt-3 rounded-xl border border-slate-400 p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Consultar valores do gráfico em tabela</summary>
    <p className="mt-2">Horários em Brasília. Traço indica valor indisponível.</p>
    <div tabIndex={0} role="region" aria-label="Tabela de valores do recorte selecionado" className="mt-2 max-w-full overflow-x-auto rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
      <table className="w-full text-left">
        <caption className="text-left font-semibold">Valores do recorte selecionado</caption>
        <thead><tr><th scope="col">Data e hora</th>{series.map(item =>
          <th scope="col" key={item.label}>{item.label} ({item.unit})</th>)}</tr></thead>
        <tbody>{timestamps.slice(start, start + pageSize).map((timestamp, index) => {
          const date = new Date(timestamp);
          return <tr key={start + index}>
            <th scope="row">{Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</th>
            {series.map(item => <td key={item.label}>{item.values[start + index] == null ? "—" : item.values[start + index]?.toLocaleString("pt-BR")}</td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {timestamps.length === 0 && <p>Sem valores disponíveis neste recorte.</p>}
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button>
      <span>Página {currentPage + 1} de {lastPage + 1}</span>
      <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button>
    </div>
  </details>;
}
