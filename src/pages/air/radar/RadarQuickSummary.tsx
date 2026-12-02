import { RADAR_NO_DATA_NOT_CLEAN_AIR } from "../../../data/air/radar-copy";
import type { LatestResult, SummaryStats } from "./RadarTypes";

interface RadarQuickSummaryProps {
  loading: boolean;
  summary: SummaryStats | null;
  latest: LatestResult[] | null;
}

export function RadarQuickSummary({ loading, summary, latest }: RadarQuickSummaryProps) {
  const start = summary?.timeRange?.minDate?.slice(0, 4);
  const end = summary?.timeRange?.maxDate?.slice(0, 4);
  const count = latest?.filter((record) => record.measured_at !== null).length;

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-xl font-bold text-slate-950">O que os dados mostram?</h2>
      <div aria-live="polite" className="space-y-2 text-sm text-slate-700">
        {loading ? <p>Carregando o resumo e as últimas leituras do INEA…</p> : (
          <>
            {summary ? (
              <p>
                Base histórica do INEA: {summary.totalStations} estações e {summary.totalMeasurements.toLocaleString("pt-BR")} medições.
                {start && end ? ` Período: ${start}–${end}.` : " Período não informado."}
              </p>
            ) : <p>Resumo da base histórica indisponível.</p>}
            {count === undefined ? <p>Últimas leituras indisponíveis.</p> : (
              <p>{count === 0 ? "Nenhuma estação retornou uma leitura consolidada." :
                `${count} de ${latest?.length} estações retornaram leitura consolidada.`}</p>
            )}
          </>
        )}
      </div>
      <p className="text-sm font-semibold text-slate-800">{RADAR_NO_DATA_NOT_CLEAN_AIR}</p>
    </section>
  );
}
