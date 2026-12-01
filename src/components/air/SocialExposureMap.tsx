import { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { GeoJSON as LeafletGeoJSON } from "leaflet";
import { GeoJSON, MapContainer, CircleMarker, Tooltip } from "react-leaflet";
import { Link } from "react-router-dom";
import "leaflet/dist/leaflet.css";

import { facilitiesFor, infrastructureUrl, metricRate, structuralMetrics, type Infrastructure, type StructuralMetric } from "../../data/territorialInfrastructure";
import neighborhoods from "../../data/volta-redonda-bairros-2022.json";
import { AURASSURE_STATION_REFERENCES } from "../../lib/aurassure/stationReferenceLocations";

import { TerritorialServices } from "./TerritorialServices";

type Properties = {
  code: string;
  name?: string;
  neighborhoodCode?: string | null;
  population: number | null;
  dwellings?: number | null;
  occupiedPrivateDwellings?: number | null;
  ageUniverse?: number | null;
  children0to4?: number | null;
  age60Plus?: number | null;
};
type NeighborhoodProfile = Pick<Properties, "dwellings" | "occupiedPrivateDwellings"> & { ageUniverse: number | null; children0to4: number | null; age60Plus: number | null };

type LayerData = FeatureCollection<Polygon | MultiPolygon, Properties>;
const boroughs = neighborhoods as LayerData;
const boroughNames = new Map(boroughs.features.map(({ properties }) => [properties.code, properties.name ?? properties.code]));
const normalize = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const label = (p: Properties) => p.name ?? `${p.code} · ${boroughNames.get(p.neighborhoodCode ?? "") ?? "Sem código de bairro"}`;
const format = (value: number | null | undefined) => value == null ? "Indisponível" : value.toLocaleString("pt-BR");
const datasetUrl = "/data/geografia/volta-redonda-setores-2022.geojson";

export function SocialExposureMap() {
  const [infrastructure, setInfrastructure] = useState<Infrastructure | null>(null);
  const [infrastructureState, setInfrastructureState] = useState("loading");
  const [orderBy, setOrderBy] = useState<StructuralMetric | "name">("name");
  const [ascending, setAscending] = useState(false);
  const [comparison, setComparison] = useState("");
  const [profiles, setProfiles] = useState<Record<string, NeighborhoodProfile>>({});
  const [mode, setMode] = useState<"bairros" | "setores">("bairros");
  const [sectors, setSectors] = useState<LayerData | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [code, setCode] = useState("");
  const [references, setReferences] = useState(false);
  const mapLayer = useRef<LeafletGeoJSON>(null);
  const layer = mode === "bairros" ? boroughs : sectors;
  const filtered = useMemo(() => layer?.features.filter(({ properties }) =>
    normalize(label(properties)).includes(normalize(query.trim()))) ?? [], [layer, query]);
  const filteredLayer: LayerData = { type: "FeatureCollection", features: filtered };
  const selected = filtered.find(({ properties }) => properties.code === code)?.properties;
  const comparisonTerritory = layer?.features.find(item => item.properties.code === comparison && comparison !== code)?.properties;
  const metrics = mode === "setores" ? infrastructure?.sectorMetrics : infrastructure?.neighborhoodMetrics;
  const ordered = orderBy === "name" ? filtered : [...filtered].sort((a, b) => {
    const left = metricRate(metrics?.[a.properties.code]?.[orderBy]);
    const right = metricRate(metrics?.[b.properties.code]?.[orderBy]);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return ascending ? left - right : right - left;
  });
  const coverage = mode === "setores" ? infrastructure?.coverage.sector : infrastructure?.coverage.neighborhood;
  const selectedFacilities = infrastructure && selected ? facilitiesFor(infrastructure, selected.code, mode === "setores") : [];
  const profile = mode === "bairros" ? profiles[code] : undefined;
  const neighborhoodName = selected?.name ?? boroughNames.get(selected?.neighborhoodCode ?? "");
  const neighborhoodReferences = neighborhoodName ? AURASSURE_STATION_REFERENCES.filter(station =>
    normalize(station.neighborhood) === normalize(neighborhoodName)) : [];

  useEffect(() => {
    const request = new AbortController();
    fetch(infrastructureUrl, { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<Infrastructure>;
    }).then(data => {
      if (!Array.isArray(data.facilities) || !data.coverage) throw new Error("Formato inválido");
      if (!request.signal.aborted) setInfrastructure(data);
    }).catch(() => {
      if (!request.signal.aborted) setInfrastructureState("error");
    });
    return () => request.abort();
  }, []);

  useEffect(() => {
    const request = new AbortController();
    fetch("/data/geografia/volta-redonda-bairros-perfil-2022.json", { signal: request.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data && !request.signal.aborted) setProfiles(data); })
      .catch(() => { /* The map and basic list remain available. */ });
    return () => request.abort();
  }, []);

  useEffect(() => {
    if (mode !== "setores" || sectors) return;
    const request = new AbortController();
    fetch(datasetUrl, { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<LayerData>;
    }).then(data => {
      if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) throw new Error("Formato inválido");
      setSectors(data);
    }).catch(() => {
      if (!request.signal.aborted) setError(true);
    });
    return () => request.abort();
  }, [attempt, mode, sectors]);

  useEffect(() => {
    mapLayer.current?.setStyle(feature => {
      const active = feature?.properties.code === code;
      return { color: active ? "#713f12" : "#155e75", weight: active ? 4 : 1, fillOpacity: active ? 0.55 : 0.18 };
    });
  }, [code, layer, query]);

  function exportRows() {
    const codesToCompare = comparisonTerritory && selected ? [selected.code, comparisonTerritory.code] : null;
    const rowsToExport = codesToCompare ? layer?.features.filter(row => codesToCompare.includes(row.properties.code)) ?? [] : ordered;
    const metricColumns = structuralMetrics.flatMap(({ key }) => [key + "_numerador", key + "_universo", key + "_percentual"]);
    const csv = [["codigo;bairro;populacao;domicilios;domicilios_particulares_ocupados;universo_etario;criancas_0_a_4;idosos_60_mais", ...metricColumns].join(";"),
      ...rowsToExport.map(({ properties: p }) => [
        p.code, p.name ?? boroughNames.get(p.neighborhoodCode ?? "") ?? "",
        p.population ?? "", p.dwellings ?? profiles[p.code]?.dwellings ?? "",
        p.occupiedPrivateDwellings ?? profiles[p.code]?.occupiedPrivateDwellings ?? "",
        p.ageUniverse ?? profiles[p.code]?.ageUniverse ?? "", p.children0to4 ?? profiles[p.code]?.children0to4 ?? "", p.age60Plus ?? profiles[p.code]?.age60Plus ?? "",
        ...structuralMetrics.flatMap(({ key }) => {
          const value = metrics?.[p.code]?.[key];
          return [value?.[0] ?? "", value?.[1] ?? "", metricRate(value) ?? ""];
        })
      ].join(";"))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `volta-redonda-${mode}-censo-2022.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-labelledby="territorial-atlas-title" className="min-w-0 space-y-4 rounded-xl border border-slate-300 bg-white px-[clamp(8px,3vw,16px)] py-4 text-slate-900 [overflow-wrap:anywhere]">
      <h3 id="territorial-atlas-title" className="text-xl font-bold">Atlas territorial de Volta Redonda</h3>
      <p className="text-sm">IBGE, Censo 2022. A lista oferece a mesma seleção que o mapa.</p>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">Recorte territorial
          <select className="mt-1 block min-h-11 w-full rounded border border-slate-500 bg-white p-2" value={mode}
            onChange={event => { setMode(event.target.value === "setores" ? "setores" : "bairros"); setCode(""); setComparison(""); setQuery(""); setError(false); }}>
            <option value="bairros">Bairros</option><option value="setores">Setores censitários</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">Buscar por nome de bairro ou código
          <input className="mt-1 block min-h-11 w-full rounded border border-slate-500 bg-white p-2" value={query}
            onChange={event => { setQuery(event.target.value); setCode(""); }} />
        </label>
      </div>
      {error ? (
        <p role="status">Malha de setores indisponível. <button type="button" className="min-h-11 underline" onClick={() => { setError(false); setAttempt(value => value + 1); }}>Tentar novamente</button></p>
      ) : !layer ? <p role="status">Carregando setores censitários…</p> : (
        <>
          {infrastructure && <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm font-medium">Ordenar territórios por indicador
              <select value={orderBy} onChange={event => setOrderBy(event.target.value as StructuralMetric | "name")} className="block min-h-11 w-full rounded border border-slate-500 bg-white p-2">
                <option value="name">Ordem da base</option>
                {structuralMetrics.map(metric => <option key={metric.key} value={metric.key}>{metric.title}</option>)}
              </select>
            </label>
            {orderBy !== "name" && <label className="text-sm font-medium">Sentido da ordem
              <select value={ascending ? "asc" : "desc"} onChange={event => setAscending(event.target.value === "asc")} className="block min-h-11 w-full rounded border border-slate-500 bg-white p-2">
                <option value="desc">Maior primeiro</option><option value="asc">Menor primeiro</option>
              </select>
            </label>}
          </div>}
          <label className="block min-w-0 text-sm font-medium">Selecionar território na lista
            <select className="mt-1 block min-h-11 w-full rounded border border-slate-500 bg-white p-2" value={code}
              onChange={event => setCode(event.target.value)}>
              <option value="">Selecione um território</option>
              {ordered.map(({ properties }) => {
                const rate = orderBy === "name" ? null : metricRate(metrics?.[properties.code]?.[orderBy]);
                return <option key={properties.code} value={properties.code}>{label(properties)}{orderBy !== "name" &&
                  (rate == null ? " · Indisponível" : " · " + rate.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%")}</option>;
              })}
            </select>
          </label>
          <p aria-live="polite" className="text-sm">{filtered.length} territórios no recorte.</p>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={references} onChange={event => setReferences(event.target.checked)} />
            Mostrar referências Aurassure e unidades CNES do território selecionado
          </label>
          <div aria-label="Mapa dos territórios" className="relative isolate">
            <MapContainer className="h-80 rounded bg-slate-100" center={[-22.51, -44.1]} zoom={12} scrollWheelZoom={false} attributionControl={false}>
              <GeoJSON key={mode + query} ref={mapLayer} data={filteredLayer}
                onEachFeature={(feature, featureLayer) => featureLayer.on("click", () => setCode(feature.properties.code))}
                style={feature => ({ className: `ibge-territory-${feature?.properties.code}` })} />
              {references && AURASSURE_STATION_REFERENCES.map(station => station.coordinates && (
                <CircleMarker key={station.id} center={station.coordinates} radius={7} pathOptions={{ color: "#78350f", fillOpacity: 1 }}>
                  <Tooltip>{station.name} · referência institucional</Tooltip>
                </CircleMarker>
              ))}
              {references && selectedFacilities.map(facility => facility.coordinates && (
                <CircleMarker key={facility.id} center={facility.coordinates} radius={6} pathOptions={{ color: "#164e63", fillOpacity: 0.9 }}>
                  <Tooltip>{facility.name} · CNES {facility.id}</Tooltip>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
          {references && <ul className="space-y-1 text-sm">
            {AURASSURE_STATION_REFERENCES.map(station => <li key={station.id}>{station.name} · {station.neighborhood} · {station.coordinates ? "referência institucional" : "sem ponto validado"}</li>)}
          </ul>}
          {selected && (
            <dl aria-live="polite" className="space-y-1 break-words text-sm">
              <dt className="font-bold">Território</dt><dd>{label(selected)}</dd>
              <dt className="font-bold">População residente</dt><dd>{format(selected.population)}</dd>
              <dt className="font-bold">Total de domicílios</dt><dd>{format(selected.dwellings ?? profile?.dwellings)}</dd>
              <dt className="font-bold">Domicílios particulares ocupados</dt><dd>{format(selected.occupiedPrivateDwellings ?? profile?.occupiedPrivateDwellings)}</dd>
              <dt className="font-bold">Moradores no universo do agregado etário</dt><dd>{format(selected.ageUniverse ?? profile?.ageUniverse)}</dd>
              <dt className="font-bold">Crianças de 0 a 4 anos</dt><dd>{format(selected.children0to4 ?? profile?.children0to4)}</dd>
              <dt className="font-bold">Pessoas de 60 anos ou mais</dt><dd>{format(selected.age60Plus ?? profile?.age60Plus)}</dd>
            </dl>
          )}
          {neighborhoodReferences.length > 0 && <div className="space-y-1 text-sm">
            <p>Endereços institucionais informados para este bairro: {neighborhoodReferences.map(station => station.name).join(", ")}.</p>
            <Link className="inline-flex min-h-11 items-center underline" to="/mapa">Consultar operação das estações Aurassure</Link>
          </div>}
          <button type="button" className="min-h-11 rounded border border-slate-500 px-3 font-semibold" onClick={exportRows} disabled={!filtered.length}>{comparisonTerritory && selected ? "Exportar comparação CSV" : "Exportar recorte CSV"}</button>
        </>
      )}
      {infrastructure && selected && coverage && (
        <section aria-labelledby="territorial-structure-title" className="min-w-0 space-y-4 border-t border-slate-300 pt-4">
          <h4 id="territorial-structure-title" className="text-lg font-bold">Condições de vida e serviços</h4>
          <label className="block min-w-0 text-sm font-medium">Comparar com outro território
            <select value={comparison} onChange={event => setComparison(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded border border-slate-500 bg-white p-2">
              <option value="">Sem comparação</option>
              {layer?.features.filter(item => item.properties.code !== code).map(({ properties }) =>
                <option key={properties.code} value={properties.code}>{label(properties)}</option>)}
            </select>
          </label>
          {comparisonTerritory && <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {[selected, comparisonTerritory].map(row => (
              <div key={row.code} className="min-w-0 rounded border border-slate-300 p-2">
                <dt className="font-bold">{label(row)}</dt>
                <dd>População residente: {format(row.population)}</dd>
                <dd>Total de domicílios: {format(row.dwellings ?? profiles[row.code]?.dwellings)}</dd>
                <dd>Pessoas de 60 anos ou mais: {format(row.age60Plus ?? profiles[row.code]?.age60Plus)}</dd>
              </div>
            ))}
          </dl>}
          <div className="grid min-w-0 gap-2">
            {structuralMetrics.map(({ key, title, universe }) => (
              <div key={key} className="min-w-0 rounded border border-slate-300 p-2">
                <h5 className="font-bold">{title}</h5>
                <p className="text-sm">Universo: {universe}.</p>
                <dl className="text-sm">
                  {[selected, comparisonTerritory].filter(row => row != null).map(row => {
                    const measure = metrics?.[row.code]?.[key];
                    const rate = metricRate(measure);
                    return <div key={row.code} className="mt-1">
                      <dt className="font-semibold">{label(row)}</dt>
                      <dd>{rate == null ? "Indisponível" : rate.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%"}
                        {measure?.[1] != null
                          ? <> · {format(measure[0])} de {format(measure[1])}</>
                          : measure?.[2] != null ? " · percentual publicado, sem denominador no extrato" : null}
                      </dd>
                    </div>;
                  })}
                </dl>
                <p className="mt-2 text-sm">Disponibilidade no recorte municipal: {format(coverage.residentsInAreasWithIndicator[key])} de {format(coverage.populationBasis)} moradores vivem em áreas com indicador disponível.</p>
              </div>
            ))}
          </div>
          <details className="rounded border border-slate-300 p-2">
            <summary className="min-h-11 cursor-pointer font-bold">Equipamentos públicos de saúde localizados (CNES)</summary>
            <p className="text-sm">Competência setembro de 2026. Contagem de unidades localizadas, sem estimativa de população atendida, capacidade ou acesso.</p>
            <p className="text-sm">{label(selected)}: {selectedFacilities.length} no recorte.
              {comparisonTerritory && <> {label(comparisonTerritory)}: {facilitiesFor(infrastructure, comparisonTerritory.code, mode === "setores").length} no recorte.</>}
            </p>
            <ul className="mt-2 space-y-2 text-sm">
              {selectedFacilities.map(facility => <li key={facility.id}>
                <strong>{facility.name}</strong> · {facility.type} · CNES {facility.id}. {facility.address}
              </li>)}
            </ul>
            <p className="mt-2 text-sm">{infrastructure.facilities.filter(facility => facility.sector == null).length} cadastros municipais ativos e públicos ficaram sem associação a um único setor.</p>
          </details>
          <p className="text-sm">A cobertura temporal das estações é consultada separadamente no Radar. Proximidade industrial não entra nesta comparação e não representa exposição.</p>
          <a className="inline-flex min-h-11 items-center underline" href="/data/geografia/volta-redonda-infraestrutura.manifest.json">Fontes e denominadores dos indicadores</a>
        </section>
      )}
      {infrastructure && <TerritorialServices health={infrastructure.facilities} code={selected?.code ?? null} isSector={mode === "setores"} />}
      {selected && !infrastructure && <p role="status" className="text-sm">{infrastructureState === "error" ? "Indicadores e cadastros complementares indisponíveis." : "Carregando indicadores e cadastros complementares…"}</p>}
      <p className="text-sm">O agregado etário tem seu próprio total de moradores. Campos indisponíveis permanecem em branco no CSV.</p>
      <p className="text-sm">Pontos de referência indicam endereços institucionais. A posição dos sensores, a cobertura ambiental e a exposição individual exigem evidências próprias.</p>
      <ul className="flex flex-wrap gap-x-4 text-sm">
        <li><a className="underline" href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/26565-malhas-de-setores-censitarios-divisoes-intramunicipais.html">Malhas do IBGE</a></li>
        <li><a className="underline" href="/data/geografia/volta-redonda-setores-2022.manifest.json">Proveniência dos setores</a></li>
        <li><Link className="underline" to="/mapa">Atlas integrado e indicadores por tema</Link></li>
      </ul>
    </section>
  );
}
