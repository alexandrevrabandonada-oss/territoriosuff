import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import {
  formatAurassureLocalTime,
  stationCollectionLabel,
  stationCollectionTone,
  stationMeasurementAgeLabel,
  useAurassureStationStatus
} from "../hooks/useAurassureStationStatus";
import { AURASSURE_STATION_REFERENCES, stationAddressMapSearchUrl } from "../lib/aurassure/stationReferenceLocations";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

const DemographicAtlas = lazy(() => import("../components/DemographicAtlas").then((module) => ({ default: module.DemographicAtlas })));
const TerritorialComparator = lazy(() => import("../components/territory/TerritorialComparator").then((module) => ({ default: module.TerritorialComparator })));
const InteractiveMap = lazy(() => import("./MapaPage").then((module) => ({ default: module.MapaPage })));
import { IndicatorProvenancePanel } from "../components/scientific/IndicatorProvenancePanel";

export function MapaLandingPage() {
  const { stations, loading, error, savedAt } = useAurassureStationStatus();
  const [selectedStationId, setSelectedStationId] = useState(46560);
  const [mapRequested, setMapRequested] = useState(false);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const [atlasMounted, setAtlasMounted] = useState(false);
  useEffect(() => setAtlasMounted(true), []);
  const isOnline = useOnlineStatus();

  const selectedReference = AURASSURE_STATION_REFERENCES.find((reference) => reference.id === selectedStationId) ?? AURASSURE_STATION_REFERENCES[0];

  return (
    <section className="portal-stage space-y-7 md:space-y-9">
      <a href="#mapa-lista" className="inline-flex min-h-11 items-center rounded-full border border-emerald-900/20 bg-white px-4 py-2 text-sm font-bold text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
        Pular para a lista de estações
      </a>

      <header className="rounded-3xl border border-emerald-900/10 bg-gradient-to-br from-white via-white to-emerald-50 p-5 shadow-sm sm:p-8">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-800">Rede complementar UFF / Aurassure</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Mapa das três estações</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-700 sm:text-base">
          Consulte o estado de coleta, a última medição recebida e os endereços institucionais de referência. Os dados operacionais são preliminares e não validam concentrações nem a qualidade do ar.
        </p>
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-5 text-amber-950">
          Os pontos no mapa indicam endereços institucionais geocodificados, não a posição confirmada dos sensores. Nenhum resultado aqui classifica o ar como seguro, bom ou ruim.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {error} {savedAt ? `Exibindo dados salvos em ${formatAurassureLocalTime(savedAt)}, que podem estar desatualizados.` : "Os endereços e a lista continuam disponíveis."}
        </p>
      ) : null}

      <section aria-labelledby="estacoes-titulo" className="space-y-4">
        <div>
          <h2 id="estacoes-titulo" className="text-xl font-black text-slate-950">Estações e situação da coleta</h2>
          <p className="mt-1 text-sm text-slate-600">Selecione uma estação. A idade da medição é informativa e não representa validação metrológica.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3" role="group" aria-label="Selecionar estação do mapa Aurassure">
          {AURASSURE_STATION_REFERENCES.map((reference) => {
            const status = stations.find((station) => station.station_id === reference.id);
            const label = status
              ? stationCollectionLabel(status, Date.now(), Boolean(savedAt))
              : loading ? "Consultando situação" : error ? "Situação indisponível" : "Aguardando confirmação";
            return (
              <button
                key={reference.id}
                type="button"
                onClick={() => setSelectedStationId(reference.id)}
                aria-pressed={selectedStationId === reference.id}
                className={`min-h-40 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:border-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:p-5 ${selectedStationId === reference.id ? "border-emerald-800 ring-2 ring-emerald-700/20" : "border-slate-200"}`}
              >
                <span className="block text-xs font-black uppercase tracking-wider text-emerald-800">{reference.name} · {reference.neighborhood}</span>
                <span className={`mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-bold ${stationCollectionTone(status, Date.now(), Boolean(savedAt))}`}>
                  {label}
                </span>
                <span className="mt-3 block text-sm text-slate-700">
                  Última medição: {formatAurassureLocalTime(status?.last_measured_at)} · {stationMeasurementAgeLabel(status)}
                </span>
              </button>
            );
          })}
        </div>
        <p role="status" aria-live="polite" className="text-xs leading-5 text-slate-600">
          {savedAt
            ? `Estado consultado salvo em ${formatAurassureLocalTime(savedAt)}; pode estar desatualizado.`
            : loading ? "Consultando estado operacional público…" : "A operação informa apenas recebimento e atualidade da coleta."}
        </p>
      </section>

      {atlasMounted ? <Suspense fallback={<LoadingCard />}><DemographicAtlas /></Suspense> : <LoadingCard />}
      {atlasMounted ? <Suspense fallback={<LoadingCard />}><TerritorialComparator /></Suspense> : null}
      <IndicatorProvenancePanel
        compact
        indicatorIds={["ibge-censo2022-saneamento", "uff-aurassure-operacao", "exposicao-social-suscetibilidade"]}
        title="Origem e limites dos dados territoriais"
        subtitle="Consulte a natureza de cada dado (medido ou inferido), o universo censitário e as limitações de interpretação antes de comparar bairros."
      />
      <aside aria-label="Séries ambientais para consulta" className="rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-800">
        <p>Use o Atlas para contextualizar a população e a infraestrutura. A proximidade de uma estação não determina a exposição à poluição.</p>
        <ul className="mt-2 flex flex-wrap gap-x-4">
          <li><Link className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline" to="/qualidade-ar/inea">Histórico oficial do INEA</Link></li>
          <li><Link className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline" to="/dados">Leituras preliminares Aurassure</Link></li>
          <li><Link className="inline-flex min-h-11 items-center font-semibold text-emerald-900 underline" to="/como-ler-dados">Como interpretar os dados</Link></li>
        </ul>
      </aside>

      <section aria-labelledby="mapa-titulo" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-emerald-800">Referência geográfica</p>
            <h2 id="mapa-titulo" className="mt-1 text-xl font-black text-slate-950">{selectedReference.name} · {selectedReference.neighborhood}</h2>
            <p className="mt-1 text-sm text-slate-700">{selectedReference.address}</p>
          </div>
          <Link className="inline-flex min-h-11 items-center font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" to={`/qualidade-ar/uff?station=${selectedStationId}#historico`}>
            Abrir histórico da estação
          </Link>
        </div>

        {!selectedReference.coordinates ? (
          <p role="status" className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800">
            Ainda não há uma coordenada pública verificável para marcar este endereço. O estado, endereço e histórico permanecem disponíveis na lista.
          </p>
        ) : null}

        {!mapRequested ? (
          <button
            type="button"
            className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-emerald-900 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            onClick={() => { setTilesUnavailable(false); setMapRequested(true); }}
          >
            Carregar mapa interativo
          </button>
        ) : !isOnline ? (
          <p role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            Sem conexão: os tiles do mapa não estão disponíveis. A lista de estações e os dados salvos continuam visíveis.
          </p>
        ) : (
          <div className="mt-5">
            {tilesUnavailable ? (
              <p role="status" className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                O serviço cartográfico externo não carregou. Use a lista acessível e os links de endereço abaixo.
              </p>
            ) : null}
            <Suspense fallback={<LoadingCard message="Carregando o mapa…" />}>
              <InteractiveMap
                stations={stations}
                selectedStationId={selectedStationId}
                onSelectStation={setSelectedStationId}
                onTilesUnavailable={() => setTilesUnavailable(true)}
              />
            </Suspense>
          </div>
        )}
      </section>

      <section id="mapa-lista" tabIndex={-1} aria-labelledby="mapa-lista-titulo" className="scroll-mt-4">
        <h2 id="mapa-lista-titulo" className="text-xl font-black text-slate-950">Lista acessível das estações</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">A lista não depende do carregamento do mapa nem de tiles externos.</p>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {AURASSURE_STATION_REFERENCES.map((reference) => {
            const status = stations.find((station) => station.station_id === reference.id);
            return (
              <li key={reference.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-black uppercase tracking-wider text-emerald-800">{reference.name} · {reference.neighborhood}</p>
                <p className="mt-2 text-sm leading-5 text-slate-800">{reference.address}</p>
                <p className="mt-3 text-sm font-bold text-slate-900">{status ? stationCollectionLabel(status, Date.now(), Boolean(savedAt)) : loading ? "Consultando situação" : error ? "Situação indisponível" : "Aguardando confirmação"}</p>
                <p className="mt-1 text-sm text-slate-700">Última medição: {formatAurassureLocalTime(status?.last_measured_at)} · {stationMeasurementAgeLabel(status)}</p>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <a className="min-h-11 inline-flex items-center font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" href={reference.addressSourceUrl} target="_blank" rel="noreferrer">
                    Fonte do endereço: {reference.addressSourceLabel}
                  </a>
                  <a className="min-h-11 inline-flex items-center font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" href={stationAddressMapSearchUrl(reference)} target="_blank" rel="noreferrer">
                    Abrir endereço em mapa externo
                  </a>
                  {reference.coordinateSourceUrl ? (
                    <a className="min-h-11 inline-flex items-center font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" href={reference.coordinateSourceUrl} target="_blank" rel="noreferrer">
                      Conferir fonte da coordenada
                    </a>
                  ) : null}
                  <Link className="min-h-11 inline-flex items-center font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" to={`/qualidade-ar/uff?station=${reference.id}#historico`}>
                    Abrir histórico
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          Aurassure é a rede complementar e suas leituras permanecem preliminares. A situação da coleta não equivale à qualidade metrológica ou à validação para publicação. O histórico oficial do INEA é apresentado separadamente.
          {" "}<Link className="font-bold underline" to="/qualidade-ar/inea">Consultar histórico INEA</Link>.
        </p>
      </section>
    </section>
  );
}
