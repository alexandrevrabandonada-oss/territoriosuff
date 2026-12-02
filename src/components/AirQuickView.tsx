import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { formatAurassureLocalTime, stationCollectionLabel, stationMeasurementAgeLabel, useAurassureStationStatus } from "../hooks/useAurassureStationStatus";

const STATIONS = [
  { id: 46560, name: "UFF", neighborhood: "Vila Santa Cecília" },
  { id: 46561, name: "IFRJ", neighborhood: "Nossa Senhora das Graças" },
  { id: 46562, name: "CRIAAD", neighborhood: "Vila Mury" }
];
const FAVORITE_KEY = "semear-favorite-station-v1";
const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function formatOperationalCoverage(raw: number | string | null | undefined) {
  const value = typeof raw === "string" && raw.trim() ? Number(raw) : raw;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
    ? percent.format(value) + "%"
    : "indisponível";
}

export function AirQuickView() {
  const { stations, loading, savedAt } = useAurassureStationStatus();
  const [favorite, setFavorite] = useState(0);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(FAVORITE_KEY));
      if (STATIONS.some(({ id }) => id === saved)) setFavorite(saved);
    } catch { /* Personalization is optional. */ }
  }, []);

  function selectFavorite(id: number) {
    setFavorite(id);
    try {
      if (id) localStorage.setItem(FAVORITE_KEY, String(id));
      else localStorage.removeItem(FAVORITE_KEY);
    } catch { /* Selection still works for this visit. */ }
  }

  return (
    <section className="mb-5 rounded-2xl bg-white p-3 text-slate-900 ring-1 ring-slate-200 sm:p-5" aria-labelledby="quick-air-title">
      <h1 id="quick-air-title" className="text-xl font-black sm:text-3xl">Monitoramento do ar em Volta Redonda</h1>
      <p className="mt-1 text-sm text-slate-700">Rede UFF/Aurassure · situação da coleta e cobertura provisória nas últimas 24 h.</p>
      <ul className="mt-3 grid gap-2 md:grid-cols-3" aria-label="Indicadores das três estações">
        {STATIONS.map(({ id, name, neighborhood }) => {
          const status = stations.find((station) => station.station_id === id);
          return (
            <li key={id} className="rounded-xl border border-slate-300 p-2.5 text-sm">
              <h2 className="font-bold">{name} · {neighborhood}{favorite === id && <span className="ml-2 text-teal-800">Favorita</span>}</h2>
              <p>{status ? stationCollectionLabel(status, Date.now(), Boolean(savedAt)) : loading ? "Consultando operação…" : "Dados operacionais indisponíveis"}</p>
              <p className="text-slate-700">Cobertura provisória: {formatOperationalCoverage(status?.coverage_24h_percent)}</p>
              {status?.last_measured_at && <p className="text-slate-700">
                Última medição: <time dateTime={status.last_measured_at}>{formatAurassureLocalTime(status.last_measured_at)}</time> · {stationMeasurementAgeLabel(status)}
              </p>}
              <Link className="motion-focus inline-flex min-h-11 items-center font-semibold text-teal-800 underline" to={`/qualidade-ar/uff?station=${id}#historico`}>
                Histórico e dados de {name}
              </Link>
            </li>
          );
        })}
      </ul>
      {savedAt && <p className="mt-2 text-sm text-amber-900">Consulta salva em {formatAurassureLocalTime(savedAt)}. Os dados podem estar desatualizados.</p>}
      <p className="mt-2 text-sm text-slate-700"><strong>Qualidade do ar atual indisponível.</strong> A rede informa quando os registros chegam. Para publicar concentrações, ainda precisamos confirmar como os equipamentos medem e avaliar sua precisão.</p>
      <details className="mt-1 text-sm text-slate-700">
        <summary className="motion-focus min-h-11 cursor-pointer py-3 font-semibold">Como interpretar a cobertura</summary>
        <p>Uma cobertura de 0% indica que a fonte registrou zero para esse indicador. “Indisponível” indica que não temos um percentual utilizável. A contagem ainda pode incluir horários repetidos. Nenhum desses estados informa se o ar está limpo ou poluído.</p>
        <Link className="motion-focus inline-flex min-h-11 items-center font-semibold text-teal-800 underline" to="/como-ler-dados">Guia para leitura dos dados</Link>
      </details>
      <nav aria-label="Explorar dados do ar" className="flex flex-wrap gap-x-4 text-sm font-semibold text-teal-800">
        <Link className="inline-flex min-h-11 items-center underline" to="/mapa">Mapa das estações</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/mapa#atlas-titulo">Atlas socioambiental</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/qualidade-ar/inea?modo=tempo">Histórico oficial INEA</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/conversar">Ações do projeto</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/acervo">Acervo</Link>
      </nav>
      <details className="text-sm">
        <summary className="cursor-pointer py-2 font-semibold">Personalizar estação favorita</summary>
        <label htmlFor="quick-station" className="block">Sua estação favorita (opcional)</label>
        <select id="quick-station" value={favorite} onChange={(event) => selectFavorite(Number(event.target.value))} className="mt-1 min-h-11 max-w-full rounded-lg border border-slate-400 bg-white px-2">
          <option value={0}>Nenhuma estação favorita</option>
          {STATIONS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </details>
    </section>
  );
}
