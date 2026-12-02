import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ATTENTION_EPISODES } from "../../data/air/attention-episodes-2020-2026";
import { PARTICULATE_TIMELINE } from "../../data/air/particulate-timeline-2020-2026";
import { DATASUS_OFFICIAL_PREPARATION_CATALOG } from "../../lib/collectiveHealthContracts";
import {
  compareHourlyWeatherModels,
  compareStationPeriods,
  type HourlyWeatherModelRow,
  summarizeStationSeasonality,
} from "../../lib/scientificIntegration";

interface IneaDailyRainRow {
  date: string;
  expected: number;
  usable: number;
  rainfallMm: number | null;
  complete: boolean;
}

interface IneaDailyRainPayload {
  station?: string;
  municipality?: string;
  rows?: IneaDailyRainRow[];
}

interface WeatherModelsPayload {
  sources?: Array<{
    id?: string;
    label?: string;
    rows?: HourlyWeatherModelRow[];
  }>;
}

const fmt1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const fmt3 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

export function EnvironmentalExploratoryPanel({ context = "analytics" }: { context?: "analytics" | "radar" }) {
  const stationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of PARTICULATE_TIMELINE) {
      if (!map.has(row.station_id)) map.set(row.station_id, row.station_name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, []);

  const [stationId, setStationId] = useState(stationOptions[0]?.id ?? "69");
  const [pollutant, setPollutant] = useState<"PM10" | "PM2.5">("PM10");

  const availableYears = useMemo(() => {
    return Array.from(
      new Set(
        PARTICULATE_TIMELINE.filter((r) => r.station_id === stationId && r.pollutant === pollutant).map((r) => r.year)
      )
    ).sort((a, b) => a - b);
  }, [stationId, pollutant]);

  const [yearA, setYearA] = useState<number>(() => availableYears[availableYears.length - 3] ?? availableYears[0] ?? 2024);
  const [yearB, setYearB] = useState<number>(() => availableYears[availableYears.length - 2] ?? availableYears[availableYears.length - 1] ?? 2025);

  useEffect(() => {
    if (!availableYears.includes(yearA) && availableYears.length > 0) {
      setYearA(availableYears[Math.max(0, availableYears.length - 2)]);
    }
    if (!availableYears.includes(yearB) && availableYears.length > 0) {
      setYearB(availableYears[availableYears.length - 1]);
    }
  }, [availableYears, yearA, yearB]);

  const [weatherState, setWeatherState] = useState<{
    status: "loading" | "ready" | "error";
    data: ReturnType<typeof compareHourlyWeatherModels> | null;
  }>({ status: "loading", data: null });

  useEffect(() => {
    let active = true;
    fetch("/data/meteorologia/modelos-202611.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((payload: WeatherModelsPayload) => {
        if (!active) return;
        const nasa = payload.sources?.find((s) => s.id === "nasa")?.rows;
        const ecmwf = payload.sources?.find((s) => s.id === "ecmwf")?.rows;
        if (!Array.isArray(nasa) || !Array.isArray(ecmwf)) {
          setWeatherState({ status: "error", data: null });
          return;
        }
        setWeatherState({ status: "ready", data: compareHourlyWeatherModels(nasa, ecmwf) });
      })
      .catch(() => {
        if (!active) return;
        setWeatherState({ status: "error", data: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const [rainSummary, setRainSummary] = useState<{
    station: string;
    municipality: string;
    completeDays: number;
    totalDays: number;
    accumulatedMm: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/data/meteorologia/inea-fazenda-escola-diario-2026.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((payload: IneaDailyRainPayload) => {
        if (!active || !Array.isArray(payload.rows)) return;
        const completeRows = payload.rows.filter((r) => r.complete && typeof r.rainfallMm === "number");
        const accumulatedMm = completeRows.reduce((s, r) => s + (r.rainfallMm ?? 0), 0);
        setRainSummary({
          station: payload.station ?? "Fazenda Escola UBM",
          municipality: payload.municipality ?? "Barra Mansa",
          completeDays: completeRows.length,
          totalDays: payload.rows.length,
          accumulatedMm: Number(accumulatedMm.toFixed(1)),
        });
      })
      .catch(() => {
        if (!active) return;
        setRainSummary(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const periodCmp = useMemo(
    () => compareStationPeriods(PARTICULATE_TIMELINE, stationId, pollutant, yearA, yearB),
    [stationId, pollutant, yearA, yearB]
  );

  const seasonal = useMemo(
    () => summarizeStationSeasonality(ATTENTION_EPISODES, stationId, pollutant),
    [stationId, pollutant]
  );

  const panelId = `exploratory-env-panel-${context}`;

  return (
    <section
      aria-labelledby={panelId}
      className="mx-auto max-w-7xl space-y-6 rounded-3xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          Motor de inteligência ambiental integrada · SEMEAR 3.1
        </p>
        <h2 id={panelId} className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Séries históricas, sazonalidade e cruzamento meteorológico exploratório
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
          Contratos executáveis separam dados <strong>medidos em estação pontual</strong> de séries <strong>modeladas em grade</strong>, preservam lacunas sem convertê-las em zero e explicitam autocorrelação e fatores de confusão.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor={`${panelId}-station`}>
          Estação INEA
          <select
            id={`${panelId}-station`}
            value={stationId}
            onChange={(e) => setStationId(e.target.value)}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {stationOptions.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor={`${panelId}-pollutant`}>
          Poluente particulado
          <select
            id={`${panelId}-pollutant`}
            value={pollutant}
            onChange={(e) => setPollutant(e.target.value as "PM10" | "PM2.5")}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            <option value="PM10">PM10 (partículas inaláveis, µg/m³)</option>
            <option value="PM2.5">PM2.5 (partículas finas, µg/m³)</option>
          </select>
        </label>

        <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor={`${panelId}-year-a`}>
          Período A (referência)
          <select
            id={`${panelId}-year-a`}
            value={yearA}
            onChange={(e) => setYearA(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor={`${panelId}-year-b`}>
          Período B (comparado)
          <select
            id={`${panelId}-year-b`}
            value={yearB}
            onChange={(e) => setYearB(Number(e.target.value))}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-950">
              1. Comparador de períodos ({periodCmp.stationName} · {pollutant})
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                periodCmp.directlyComparable
                  ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                  : "border-amber-400 bg-amber-50 text-amber-950"
              }`}
            >
              {periodCmp.directlyComparable ? "Equivalência anual válida (>=75%)" : "Comparação cautelar"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-bold text-slate-700">Média {periodCmp.yearA}</dt>
              <dd className="font-black text-slate-950">
                {periodCmp.meanA !== null ? `${fmt2.format(periodCmp.meanA)} µg/m³` : "Ausente"}
              </dd>
              <dd className="text-xs text-slate-700">Cobertura: {fmt1.format(periodCmp.coverageA)}%</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Média {periodCmp.yearB}</dt>
              <dd className="font-black text-slate-950">
                {periodCmp.meanB !== null ? `${fmt2.format(periodCmp.meanB)} µg/m³` : "Ausente"}
              </dd>
              <dd className="text-xs text-slate-700">Cobertura: {fmt1.format(periodCmp.coverageB)}%</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Variação ({periodCmp.yearB} − {periodCmp.yearA})</dt>
              <dd className="font-black text-slate-950">
                {periodCmp.deltaMean !== null
                  ? `${periodCmp.deltaMean > 0 ? "+" : ""}${fmt2.format(periodCmp.deltaMean)} µg/m³`
                  : "Não calculável"}
              </dd>
              <dd className="text-xs text-slate-700">
                {periodCmp.deltaPct !== null ? `(${periodCmp.deltaPct > 0 ? "+" : ""}${fmt1.format(periodCmp.deltaPct)}%)` : "Sem base equivalente"}
              </dd>
            </div>
          </dl>
          {periodCmp.warnings.length > 0 && (
            <ul className="list-disc space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-3 pl-7 text-xs text-amber-950">
              {periodCmp.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </article>

        <article className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-950">
              2. Distribuição sazonal e persistência (2020–2026)
            </h3>
            <span className="rounded-full border border-slate-400 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
              n = {seasonal.validMonths} meses válidos
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-bold text-slate-700">Mediana do pico horário</dt>
              <dd className="font-black text-slate-950">
                {seasonal.peakHourlyMedian !== null ? `${fmt1.format(seasonal.peakHourlyMedian)} µg/m³` : "Ausente"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Percentil 90 (P90)</dt>
              <dd className="font-black text-slate-950">
                {seasonal.peakHourlyP90 !== null ? `${fmt1.format(seasonal.peakHourlyP90)} µg/m³` : "Ausente"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Autocorrelação lag-1</dt>
              <dd className="font-black text-slate-950">
                {seasonal.monthlyAutocorrLag1 !== null ? `r₁ = ${fmt3.format(seasonal.monthlyAutocorrLag1)}` : "n < 10 meses"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Seca (abr–set · dias OMS/mês)</dt>
              <dd className="font-bold text-slate-950">
                {seasonal.drySeasonWhoDaysPerValidMonth !== null ? fmt2.format(seasonal.drySeasonWhoDaysPerValidMonth) : "Amostra < 3m"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Chuvosa (out–mar · dias OMS/mês)</dt>
              <dd className="font-bold text-slate-950">
                {seasonal.wetSeasonWhoDaysPerValidMonth !== null ? fmt2.format(seasonal.wetSeasonWhoDaysPerValidMonth) : "Amostra < 3m"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Chuva regional INEA (2026)</dt>
              <dd className="text-xs font-semibold text-slate-900">
                {rainSummary
                  ? `${fmt1.format(rainSummary.accumulatedMm)} mm em ${rainSummary.completeDays}/${rainSummary.totalDays} dias completos (${rainSummary.municipality})`
                  : "Resumo pluviométrico regional indisponível nesta sessão"}
              </dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-slate-700">{seasonal.classificationNote}</p>
        </article>
      </div>

      <article className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wide text-slate-950">
            3. Intercomparação horária de modelos em grade (NASA POWER × ECMWF IFS)
          </h3>
          <span className="rounded-full border border-sky-400 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-950">
            Dado modelado · leitura exploratória
          </span>
        </div>

        {weatherState.status === "loading" && (
          <p className="text-sm text-slate-700">Carregando séries horárias meteorológicas…</p>
        )}
        {weatherState.status === "error" && (
          <p className="text-sm text-amber-950">
            Série horária complementar de modelos indisponível nesta sessão offline; nenhuma estimativa foi preenchida artificialmente.
          </p>
        )}
        {weatherState.status === "ready" && weatherState.data && (
          <>
            <div
              tabIndex={0}
              role="region"
              aria-label="Tabela exploratória de intercomparação NASA POWER versus ECMWF IFS"
              className="overflow-x-auto rounded-xl border border-slate-300 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              <table className="w-full min-w-[34rem] border-collapse text-left text-xs sm:text-sm">
                <thead className="bg-slate-100 text-[11px] uppercase tracking-wide text-slate-900">
                  <tr>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Variável (grade)</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">n comum</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Viés (NASA−ECMWF)</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">r (lag-0)</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">r (lag-1)</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Autocorr. lag-1</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {weatherState.data.results.map((r) => (
                    <tr key={r.variable}>
                      <th scope="row" className="px-3 py-2.5 font-bold text-slate-950">
                        {r.label} ({r.unit})
                      </th>
                      <td className="px-3 py-2.5 text-slate-900">
                        {r.nCommonHours}/{r.expectedHours}h ({fmt1.format(r.completenessPct)}%)
                      </td>
                      <td className="px-3 py-2.5 text-slate-900">
                        {r.meanBiasNasaMinusEcmwf !== null ? `${r.meanBiasNasaMinusEcmwf > 0 ? "+" : ""}${fmt2.format(r.meanBiasNasaMinusEcmwf)}` : "N/A"}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-950">
                        {r.lag0Correlation !== null ? fmt3.format(r.lag0Correlation) : "Insuficiente"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-900">
                        {r.lag1Correlation !== null ? fmt3.format(r.lag1Correlation) : "Insuficiente"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">
                        NASA {r.nasaLag1Autocorr !== null ? fmt3.format(r.nasaLag1Autocorr) : "—"} · ECMWF {r.ecmwfLag1Autocorr !== null ? fmt3.format(r.ecmwfLag1Autocorr) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-slate-700">
              {weatherState.data.cautions.join(" ")}
            </p>
          </>
        )}
      </article>

      <details className="rounded-2xl border border-slate-300 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800">
        <summary className="cursor-pointer text-sm font-black text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
          Preparação metodológica para Saúde Coletiva (DATASUS · ciclo SEMEAR 3.2)
        </summary>
        <p className="mt-2">
          Nenhuma série clínica ou hospitalar sintética é exibida no portal. A futura integração 3.2 prepara contratos estruturais com base oficial (<strong>{DATASUS_OFFICIAL_PREPARATION_CATALOG.map((c) => c.source).join(", ")}</strong>), exigindo obrigatoriamente separação entre <em>município de residência</em> e <em>município de atendimento</em>, denominadores demográficos reconciliados do IBGE (Censo 2022), padronização etária e supressão de células pequenas (&lt; 5 casos).
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/investigacao" className="font-bold text-emerald-950 underline underline-offset-2">
            Abrir Caderno de investigação científica
          </Link>
          <Link to="/qualidade-ar/inea/metodologia" className="font-bold text-slate-900 underline underline-offset-2">
            Consultar contrato de dados e metodologia
          </Link>
        </div>
      </details>
    </section>
  );
}
