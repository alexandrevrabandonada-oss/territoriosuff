import { useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { SurfaceCard } from "../../components/BrandSystem";
import { AurassureCompleteness } from "../../components/AurassureCompleteness";
import { AurassureDailyCoverage } from "../../components/AurassureDailyCoverage";
import { usePageMetadata } from "../../hooks/usePageMetadata";
import { supabase } from "../../lib/supabase/client";
import { formatAurassureLocalTime, stationCollectionLabel, stationCollectionTone, stationMeasurementAgeLabel, useAurassureStationStatus } from "../../hooks/useAurassureStationStatus";

const STATIONS = [
  { id: 46560, name: "UFF", neighborhood: "Vila Santa Cecília", detail: "Campus da UFF" },
  { id: 46561, name: "IFRJ", neighborhood: "Nossa Senhora das Graças", detail: "Estação IFRJ" },
  { id: 46562, name: "CRIAAD", neighborhood: "Vila Mury", detail: "Estação CRIAAD" }
] as const;

type PublicMeasurement = {
  station_id: number;
  measured_at: string;
  averaging_period_seconds: number;
  pm25_ug_m3: number | null;
  pm10_ug_m3: number | null;
  temperature_c: number | null;
  relative_humidity_pct: number | null;
  published_at: string | null;
  source_response_sha256: string;
  reviewer_reference: string | null;
  unit_validation_reference: string | null;
  methodology_reference: string | null;
};

type Pollutant = "pm25_ug_m3" | "pm10_ug_m3";
const POLLUTANT_LABELS: Record<Pollutant, string> = {
  pm25_ug_m3: "PM2,5",
  pm10_ug_m3: "PM10"
};
const DAYS = [1, 7, 30] as const;
type Days = typeof DAYS[number];

const DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
});
const NUMBER_FORMAT = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const PAGE_SIZE = 500;
const MAX_PAGES = 10;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "horário indisponível" : DATE_FORMAT.format(date);
}

function formatNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? NUMBER_FORMAT.format(value) : "—";
}

function csvCell(value: string | number | null | undefined) {
  const literal = String(value ?? "");
  const sanitized = typeof value === "string" && /^(?:\s*[=+@-]|[\t\r\n])/.test(literal) ? "'" + literal : literal;
  return '"' + sanitized.replace(/"/g, '""') + '"';
}

function buildSegments(points: PublicMeasurement[], pollutant: Pollutant, timeFrom: number, timeTo: number, maxValue: number) {
  const left = 62;
  const top = 24;
  const width = 868;
  const height = 240;
  const paths: string[] = [];
  let current: string[] = [];
  let lastTime: number | null = null;
  for (const point of points) {
    const time = new Date(point.measured_at).getTime();
    const value = point[pollutant];
    if (!Number.isFinite(time) || value === null || !Number.isFinite(value)) {
      if (current.length) paths.push(current.join(" "));
      current = [];
      lastTime = null;
      continue;
    }
    if (lastTime !== null && time - lastTime > 90 * 60_000) {
      if (current.length) paths.push(current.join(" "));
      current = [];
    }
    const x = left + ((time - timeFrom) / Math.max(timeTo - timeFrom, 1)) * width;
    const y = top + (1 - value / Math.max(maxValue, 1)) * height;
    current.push((current.length ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2));
    lastTime = time;
  }
  if (current.length) paths.push(current.join(" "));
  return paths;
}

function TrendChart({ points, pollutant }: { points: PublicMeasurement[]; pollutant: Pollutant }) {
  const gradientId = useId();
  const valid = useMemo(
    () => points.filter((point) => {
      const value = point[pollutant];
      return value !== null && Number.isFinite(value) && Number.isFinite(new Date(point.measured_at).getTime());
    }),
    [points, pollutant]
  );
  if (valid.length < 2) {
    return (
      <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center">
        <span className="text-3xl" aria-hidden="true">◌</span>
        <p className="max-w-md font-semibold text-slate-800">Ainda não há uma série aprovada para este recorte.</p>
        <p className="max-w-md text-sm text-slate-600">
          A integração já recebe informações da Aurassure, mas a publicação de concentrações depende de revisão técnica, unidades e metodologia verificadas.
        </p>
      </div>
    );
  }
  const minTime = new Date(valid[0].measured_at).getTime();
  const maxTime = new Date(valid[valid.length - 1].measured_at).getTime();
  const maxValue = Math.max(...valid.map((point) => point[pollutant] || 0), 1) * 1.12;
  // Keep null readings in the sequence so they split the line instead of
  // joining observations across an unmeasured slot.
  const segments = buildSegments(points, pollutant, minTime, maxTime, maxValue);
  const last = valid[valid.length - 1];
  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox="0 0 960 325" className="min-w-[540px] w-full" role="img"
        aria-label={"Série temporal aprovada de " + POLLUTANT_LABELS[pollutant] + " em microgramas por metro cúbico"}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#047857" />
            <stop offset="100%" stopColor="#0891b2" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = 264 - fraction * 240;
          return (
            <g key={fraction}>
              <line x1="62" x2="930" y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={fraction === 0 ? undefined : "3 7"} />
              <text x="54" y={y + 5} textAnchor="end" fontSize="13" fill="#64748b">{formatNumber(maxValue * fraction)}</text>
            </g>
          );
        })}
        {segments.map((path, index) => (
          <path key={index} d={path} fill="none" stroke={"url(#" + gradientId + ")"}
            strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        ))}
        <text x="62" y="307" fill="#475569" fontSize="14">{formatDate(valid[0].measured_at)}</text>
        <text x="930" y="307" textAnchor="end" fill="#475569" fontSize="14">{formatDate(last.measured_at)}</text>
        <text x="62" y="15" fill="#475569" fontSize="12">µg/m³ · médias do período informado</text>
      </svg>
    </div>
  );
}

async function fetchApproved(stationId: number, days: Days, asOf: number, signal: AbortSignal) {
  if (!supabase) throw new Error("Cliente de dados indisponível.");
  const from = new Date(asOf - days * 86_400_000).toISOString();
  const result: PublicMeasurement[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const start = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("aurassure_public_measurements")
      .select("station_id,measured_at,averaging_period_seconds,pm25_ug_m3,pm10_ug_m3,temperature_c,relative_humidity_pct,published_at,source_response_sha256,reviewer_reference,unit_validation_reference,methodology_reference")
      .eq("station_id", stationId)
      .eq("averaging_period_seconds", 900)
      .gte("measured_at", from)
      .lte("measured_at", new Date(asOf).toISOString())
      .not("published_at", "is", null)
      .lte("published_at", new Date(asOf).toISOString())
      .order("measured_at", { ascending: true })
      .range(start, start + PAGE_SIZE - 1)
      .abortSignal(signal);
    if (error) throw new Error("Não foi possível carregar a série pública revisada.");
    const pageRows = (data || []) as PublicMeasurement[];
    result.push(...pageRows);
    if (pageRows.length < PAGE_SIZE) return { rows: result, complete: true };
  }
  return { rows: result, complete: false };
}

export function AurassureUffPage() {
  usePageMetadata({
    title: "Leituras SEMEAR UFF e Aurassure | SEMEAR",
    description: "Acompanhe a rede complementar de três estações em Volta Redonda, o estágio de validação e, quando liberadas, as séries revisadas de qualidade do ar."
  });
  const [searchParams] = useSearchParams();
  const { stations: operationalStations, loading: statusLoading, error: statusError, savedAt: statusSavedAt } = useAurassureStationStatus();
  const [stationId, setStationId] = useState<number>(() => {
    const requestedStation = Number(searchParams.get("station"));
    return STATIONS.some((station) => station.id === requestedStation) ? requestedStation : 46560;
  });
  const [pollutant, setPollutant] = useState<Pollutant>("pm25_ug_m3");
  const [days, setDays] = useState<Days>(1);
  const [rows, setRows] = useState<PublicMeasurement[]>([]);
  const [loading, setLoading] = useState(true);
  const [complete, setComplete] = useState(true);
  const [asOf, setAsOf] = useState<number | null>(null);
  const [comparison, setComparison] = useState<number | null>(null);
  const [compared, setCompared] = useState<{ rows: PublicMeasurement[]; complete: boolean } | "loading" | "unavailable" | null>(null);
  const [tablePage, setTablePage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const time = Date.now();
    setAsOf(time);
    setTablePage(0);
    setLoading(true);
    setError(null);
    setRows([]);
    void fetchApproved(stationId, days, time, controller.signal)
      .then(({ rows: data, complete }) => {
        if (!controller.signal.aborted) { setRows(data); setComplete(complete); }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Não foi possível consultar a série.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [stationId, days, retry]);

  useEffect(() => {
    if (comparison === null || comparison === stationId || loading || asOf === null) {
      setCompared(null);
      return;
    }
    const controller = new AbortController();
    setCompared("loading");
    void fetchApproved(comparison, days, asOf, controller.signal).then(result => {
      if (!controller.signal.aborted) setCompared(result);
    }, () => {
      if (!controller.signal.aborted) setCompared("unavailable");
    });
    return () => controller.abort();
  }, [asOf, comparison, days, loading, stationId]);

  const selectedStation = STATIONS.find((station) => station.id === stationId) || STATIONS[0];
  const lastStatusUpdate = operationalStations[0]?.last_checked_at ?? null;
  const latest = rows.length ? rows[rows.length - 1] : undefined;
  const valid = useMemo(() => rows.filter(row => Number.isFinite(row[pollutant])), [rows, pollutant]);
  const comparisonValues = useMemo(() => compared && typeof compared !== "string"
    ? compared.rows.flatMap(row => { const value = row[pollutant]; return value !== null && Number.isFinite(value) ? [value] : []; }) : [], [compared, pollutant]);
  const peak = valid.length ? Math.max(...valid.map((row) => row[pollutant] || 0)) : null;
  const average = valid.length ? valid.reduce((sum, row) => sum + (row[pollutant] || 0), 0) / valid.length : null;
  const isStale = latest ? (Date.now() - new Date(latest.measured_at).getTime() > 2 * 3600_000) : true;

  function resetSeries() {
    setRows([]);
    setCompared(null);
    setError(null);
    setLoading(true);
  }

  function exportCsv() {
    if (!rows.length || loading || !complete) return;
    const header = ["estacao","medido_em_utc","periodo_segundos","pm25_ug_m3","pm10_ug_m3","temperatura_c","umidade_pct","publicado_em_utc","sha256_fonte","referencia_revisao","referencia_unidades","referencia_metodologia"];
    const values = rows.map((row) => [
      row.station_id,row.measured_at,row.averaging_period_seconds,row.pm25_ug_m3 ?? "",
      row.pm10_ug_m3 ?? "",row.temperature_c ?? "",row.relative_humidity_pct ?? "",row.published_at ?? "",
      row.source_response_sha256,row.reviewer_reference ?? "",row.unit_validation_reference ?? "",row.methodology_reference ?? ""
     ].map(csvCell).join(","));
    const blob = new Blob(["\uFEFF" + [header.map(csvCell).join(","), ...values].join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "semear-uff-aurassure-aprovado-" + stationId + "-" + days + "d.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="portal-stage space-y-8 md:space-y-10">
      <SurfaceCard className="relative overflow-hidden border border-emerald-900 bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 p-7 text-white md:p-10">
        <div className="relative z-10 max-w-4xl space-y-5">
          <p className="text-xs font-black uppercase tracking-[0.23em] text-emerald-200">LEITURAS SEMEAR · UFF / AURASSURE · REDE COMPLEMENTAR</p>
          <h1 className="max-w-3xl text-3xl font-black leading-tight tracking-tight md:text-5xl">
            O ar do território, observado por três estações.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-emerald-50/90">
            Conexão técnica entre SEMEAR, UFF e a plataforma Aurassure. Dados capturados e auditados por estação, com publicação condicionada à revisão das unidades, do método e da qualidade de cada leitura.
          </p>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full border border-emerald-300/40 bg-white/10 px-3 py-2">Três estações com coleta integrada</span>
            <span className="rounded-full border border-emerald-300/40 bg-white/10 px-3 py-2">Coleta programada a cada 15 min</span>
            <span className="rounded-full border border-amber-200/40 bg-amber-300/10 px-3 py-2 text-amber-100">Concentrações em revisão técnica</span>
          </div>
        </div>
      </SurfaceCard>

      <section className="space-y-3" aria-label="Disponibilidade real das três estações">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black text-slate-900">Disponibilidade da rede integrada</h2>
            <p className="mt-1 text-sm text-slate-600">Informações operacionais do Supabase, atualizadas após a coleta. Não representam classificação da qualidade do ar.</p>
          </div>
          <p className="text-xs text-slate-500" role="status">
            {statusSavedAt ? "Consulta salva em " + formatAurassureLocalTime(statusSavedAt) + (lastStatusUpdate ? "; última conferência registrada em " + formatAurassureLocalTime(lastStatusUpdate) : "") : lastStatusUpdate ? "Conferido em " + formatAurassureLocalTime(lastStatusUpdate) : statusLoading ? "Consultando estados da rede…" : "Sem atualização disponível"}
          </p>
        </div>
        {statusError ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{statusError} {statusSavedAt ? `Exibindo consulta salva em ${formatAurassureLocalTime(statusSavedAt)}, que pode estar desatualizada.` : ""} Os dados de concentração permanecem sob revisão.</p> : null}
        <div className="grid gap-4 md:grid-cols-3" role="group" aria-label="Selecionar estação da rede UFF">
        {STATIONS.map((station) => {
          const status = operationalStations.find((row) => row.station_id === station.id);
          const rawCoverage = status?.coverage_24h_percent;
          const coverage = rawCoverage == null || rawCoverage === "" ? null : Number(rawCoverage);
          const readings = typeof status?.readings_last_24h === "number" && Number.isFinite(status.readings_last_24h)
            ? `${status.readings_last_24h} de 96 horários com medição`
            : "Contagem de horários indisponível";
          return (
            <button key={station.id} type="button" onClick={() => {
              if (station.id === stationId) return;
              resetSeries();
              if (comparison === station.id) setComparison(null);
              setStationId(station.id);
            }}
              aria-pressed={station.id === stationId}
              className={"min-h-56 rounded-2xl border p-5 text-left shadow-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 " +
                (station.id === stationId ? "border-emerald-700 bg-emerald-50 shadow-md" : "border-slate-200 bg-white hover:border-emerald-300")}>
              <span className="mb-2 block text-xs font-black uppercase tracking-widest text-emerald-800">{station.name} · #{station.id}</span>
              <strong className="block text-xl font-black text-slate-900">{station.neighborhood}</strong>
              <span className={"mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-semibold " + stationCollectionTone(status, Date.now(), Boolean(statusSavedAt))}>
                {stationCollectionLabel(status, Date.now(), Boolean(statusSavedAt))}
              </span>
              <div className="mt-4 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">Cobertura operacional provisória · 24h</span>
                <strong className="text-xl font-black tabular-nums text-slate-900">
                  {coverage !== null && Number.isFinite(coverage) ? coverage.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—"}
                </strong>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                <div className={"h-full rounded-full " + (status?.collection_status === "receiving" ? "bg-emerald-600" : "bg-amber-500")}
                  style={{ width: Math.max(0, Math.min(100, coverage ?? 0)) + "%" }} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                {status ? readings : "Aguardando consulta operacional"}
              </p>
              <p className="mt-1 text-xs text-slate-500">Última medição recebida: {formatAurassureLocalTime(status?.last_measured_at)} · {stationMeasurementAgeLabel(status)}</p>
            </button>
          );
        })}
        </div>
        <p className="text-xs leading-relaxed text-slate-600">
          A cobertura é provisória até a correção da contagem de horários repetidos. Mede presença de registros de 15 minutos, não confiabilidade metrológica nem situação sanitária do ar.
          Em caso de lacuna ou contagem indisponível, não presumimos concentração zero.
        </p>
      </section>

      <AurassureCompleteness />
      <AurassureDailyCoverage />
      <SurfaceCard id="historico" className="overflow-hidden border border-slate-200 bg-white p-5 md:p-8">
        <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-black uppercase tracking-widest text-emerald-700">Série revisada · {selectedStation.neighborhood}</p>
            <h2 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">Histórico das partículas</h2>
            <p className="max-w-xl text-sm leading-relaxed text-slate-600">
              A rede está conectada e sua disponibilidade acima é consultada diretamente no banco. O gráfico apresenta exclusivamente concentrações que já passaram pela aprovação técnica para divulgação.
              A ausência de pontos não significa ausência de poluição.
            </p>
          </div>
          <button type="button" onClick={() => { resetSeries(); setRetry(value => value + 1); }}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">
            Atualizar consulta
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Poluente do gráfico">
            {(["pm25_ug_m3","pm10_ug_m3"] as const).map((key) => (
              <button type="button" key={key} onClick={() => setPollutant(key)} aria-pressed={pollutant === key}
                className={"rounded-xl px-4 py-2.5 text-sm font-bold transition-colors " +
                  (pollutant === key ? "bg-emerald-800 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
                {POLLUTANT_LABELS[key]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Intervalo do histórico">
            {DAYS.map((period) => (
              <button type="button" key={period} onClick={() => { if (period !== days) { resetSeries(); setDays(period); } }} aria-pressed={days === period}
                className={"rounded-xl px-3 py-2.5 text-sm font-bold " +
                  (days === period ? "border border-emerald-700 bg-emerald-50 text-emerald-900" : "border border-slate-200 text-slate-600 hover:bg-slate-50")}>
                {period === 1 ? "24h" : period === 7 ? "7 dias" : "30 dias"}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
            Não foi possível carregar dados revisados: {error}
          </div>
        ) : loading ? (
          <div className="flex min-h-72 items-center justify-center rounded-2xl bg-slate-50 text-sm font-semibold text-slate-600" role="status">
            Consultando registros aprovados…
          </div>
        ) : (
          <TrendChart points={rows} pollutant={pollutant} />
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Média do recorte</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{formatNumber(average)} <span className="text-xs font-semibold text-slate-500">µg/m³</span></p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Maior média de 15 min</p>
            <p className="mt-1 text-2xl font-black text-slate-900">{formatNumber(peak)} <span className="text-xs font-semibold text-slate-500">µg/m³</span></p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Último registro aprovado</p>
            <p className="mt-2 text-sm font-bold text-slate-900">{latest ? formatDate(latest.measured_at) : error ? "Consulta indisponível" : loading ? "Consultando…" : "Nenhum registro aprovado no recorte"}</p>
            {latest && isStale ? <p className="mt-1 text-xs text-amber-700">O registro não é recente.</p> : null}
          </div>
        </div>
        {!loading && !error && !complete && <p role="status" className="mt-4 text-sm text-amber-900">Série parcial. O limite da consulta foi atingido. Reduza o período para exportar.</p>}
        {!loading && !error && rows.length > 0 && (
          <details className="mt-5 rounded-xl border border-slate-200 p-3">
            <summary className="motion-focus cursor-pointer py-2 font-semibold">Tabela de medições · {POLLUTANT_LABELS[pollutant]} (µg/m³)</summary>
            <table className="w-full text-left text-sm">
              <caption className="text-left text-slate-700">Médias de 15 minutos. Horário de Brasília. “—” indica valor ausente.</caption>
              <thead><tr><th scope="col" className="p-2">Horário</th><th scope="col" className="p-2">Concentração (µg/m³)</th></tr></thead>
              <tbody>{rows.slice(tablePage * 25, tablePage * 25 + 25).map(row => (
                <tr key={row.measured_at} className="border-t border-slate-200"><td className="p-2"><time dateTime={row.measured_at}>{formatDate(row.measured_at)}</time></td><td className="p-2">{formatNumber(row[pollutant])}</td></tr>
              ))}</tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button type="button" className="ui-btn-secondary" disabled={!tablePage} onClick={() => setTablePage(page => page - 1)}>Anterior</button>
              <span role="status">{tablePage + 1} de {Math.ceil(rows.length / 25)}</span>
              <button type="button" className="ui-btn-secondary" disabled={(tablePage + 1) * 25 >= rows.length} onClick={() => setTablePage(page => page + 1)}>Próxima</button>
            </div>
          </details>
        )}
        <div className="mt-6 border-t border-slate-200 pt-4">
          <label className="block text-sm font-semibold" htmlFor="compare-aurassure">Comparar com outra estação UFF/Aurassure</label>
          <select id="compare-aurassure" className="motion-focus mt-2 max-w-full rounded-lg border border-slate-300 p-2"
            value={comparison ?? ""} onChange={event => { setCompared(null); setComparison(event.target.value ? Number(event.target.value) : null); }}>
            <option value="">Selecionar estação</option>
            {STATIONS.filter(station => station.id !== stationId).map(station => <option key={station.id} value={station.id}>{station.name}</option>)}
          </select>
          {comparison !== null && (
            <div className="mt-3 space-y-2 text-sm text-slate-700" role="status">
              {compared === null || compared === "loading" ? <p>Consultando estação de comparação…</p>
                : compared === "unavailable" ? <p>Comparação indisponível.</p>
                : <>
                  <p>{POLLUTANT_LABELS[pollutant]} em µg/m³, médias de 15 minutos no mesmo recorte de {days} dia(s).</p>
                  <p>{selectedStation.name}: {formatNumber(average)} · {valid.length} valores disponíveis.</p>
                  <p>{STATIONS.find(station => station.id === comparison)?.name}: {formatNumber(comparisonValues.length
                    ? comparisonValues.reduce((sum, value) => sum + value, 0) / comparisonValues.length : null)} · {comparisonValues.length} valores disponíveis.</p>
                  <p>As médias usam os valores disponíveis de cada estação. A cobertura e os horários podem diferir.</p>
                  {(!complete || !compared.complete) && <p>Comparação parcial. Reduza o período.</p>}
                </>}
            </div>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>{error ? "Contagem indisponível." : loading ? "Contagem em consulta." : rows.length.toLocaleString("pt-BR") + " registros aprovados exibidos neste recorte."}
            {latest ? " Origem auditável · SHA-256 " + latest.source_response_sha256.slice(0, 16) + "…" : ""}
          </span>
          <button type="button" onClick={exportCsv} disabled={!rows.length || loading || !complete}
            className="rounded-lg border border-slate-200 px-3 py-2 font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-50">
            Exportar CSV aprovado
          </button>
        </div>
      </SurfaceCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SurfaceCard className="border border-slate-200 bg-white p-6">
          <p className="text-xs font-black uppercase tracking-widest text-emerald-700">Proveniência e método</p>
          <h2 className="mt-2 text-xl font-black text-slate-900">O que é medido e o que pode ser publicado</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A integração armazena respostas originais da Aurassure em área protegida, preserva a origem de cada medição e trata duplicações.
            Só concentrações com unidade e método verificados podem ser liberadas nesta interface.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            A leitura de sensores complementares não equivale à rede regulatória do INEA e não determina, isoladamente, a fonte da poluição.
          </p>
        </SurfaceCard>
        <SurfaceCard className="border border-slate-200 bg-white p-6">
          <p className="text-xs font-black uppercase tracking-widest text-cyan-700">Entenda a diferença</p>
          <h2 className="mt-2 text-xl font-black text-slate-900">Duas fontes, duas metodologias</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            O Radar INEA apresenta dados oficiais históricos. Esta página trata exclusivamente das três estações UFF integradas via Aurassure.
            Não transformamos automaticamente o AQI do fornecedor em IQAr brasileiro.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/qualidade-ar/inea" className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">
              Abrir Radar INEA
            </Link>
            <Link to="/qualidade-ar" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
              Voltar às redes
            </Link>
          </div>
        </SurfaceCard>
      </div>
    </section>
  );
}
