import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { GeoJSON, MapContainer, TileLayer } from "react-leaflet";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import bairros from "../data/volta-redonda-bairros-2022.json";
import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { AtlasSusceptibility, highSusceptibilityShare, type Topic } from "./AtlasSusceptibility";
import { loadSusceptibilityData, type SusceptibilityData } from "../data/atlasGeography";

const AtlasCommunities = lazy(() => import("./AtlasCommunities"));

type MeasureGroup = { [key: string]: number | null };
type AtlasRecord = {
  code: string;
  name: string;
  neighborhoodCode: string | null;
  population: number | null;
  water: {
    sourceCounts: MeasureGroup;
    sourceDenominator: number | null;
    networkConnection: { connectedUsingOther: number | null; notConnected: number | null };
    piped: { counts: MeasureGroup; denominator: number | null };
  };
  sewer: { householdCounts: MeasureGroup; householdDenominator: number | null };
  waste: { householdCounts: MeasureGroup; householdDenominator: number | null };
  income: { meanMonthlyNominalBRL: number | null; medianMonthlyNominalBRL: number | null };
  surroundings: { denominatorResidents: number | null; counts: MeasureGroup; sourcePercentages: MeasureGroup | null };
};
type AtlasData = {
  counts: { sectors: number; neighborhoods: number; sectorsWithoutNeighborhood: number; populationWithoutNeighborhood: number };
  municipality: { ibgeCode: string; name: string; censusYear: number };
  municipalReference: {
    households: {
      waterNetwork: { total: number; usesGeneralNetwork: number; connectedButMainlyOther: number; notConnected: number; url: string };
      pipedWater: { total: number; insideDwelling: number; onlyOnProperty: number; noPipedWater: number; url: string };
      sewer: { total: number; networkOrPluvial: number; networkOrConnectedSeptic: number; connectedSeptic: number; url: string };
    };
    residents: { garbage: { totalResidents: number; collectedTotal: number; collectedAtHome: number; communalContainer: number; url: string } };
  };
  sources: { definitions: Record<string, string> };
  neighborhoods: AtlasRecord[];
  sectors: AtlasRecord[];
};

const data = atlasSource as unknown as AtlasData;
const neighborhoodGeometry = bairros as FeatureCollection<Polygon | MultiPolygon, { code: string; name: string; population: number }>;
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

type MetricId =
  | "population" | "water-network" | "water-piped" | "sewer-network" | "sewer-connected"
  | "waste-collected" | "income-mean" | "income-median" | "paved" | "drain" | "sidewalk"
  | "sidewalk-clear" | "ramp" | "no-trees";
type Reading = { value: number | null; numerator?: number | null; denominator?: number | null; unit: "count" | "percent" | "currency" };
const metrics: { id: MetricId; label: string; unit: Reading["unit"]; source: string }[] = [
  { id: "population", label: "População residente", unit: "count", source: "Agregados básicos do IBGE, Censo 2022" },
  { id: "water-network", label: "Rede geral como principal abastecimento", unit: "percent", source: "IBGE, características dos domicílios 2 (17/04/2025)" },
  { id: "water-piped", label: "Água canalizada dentro do domicílio", unit: "percent", source: "IBGE, características dos domicílios 2 (17/04/2025)" },
  { id: "sewer-network", label: "Destino: rede geral ou pluvial", unit: "percent", source: "IBGE, características dos domicílios 2 (17/04/2025)" },
  { id: "sewer-connected", label: "Destino: fossa séptica ligada à rede", unit: "percent", source: "IBGE, características dos domicílios 2 (17/04/2025)" },
  { id: "waste-collected", label: "Lixo coletado em domicílio ou caçamba", unit: "percent", source: "IBGE, características dos domicílios 2 (17/04/2025)" },
  { id: "income-mean", label: "Rendimento nominal médio mensal do responsável com rendimento", unit: "currency", source: "IBGE, rendimento do responsável (08/05/2026)" },
  { id: "income-median", label: "Rendimento nominal mediano mensal do responsável com rendimento", unit: "currency", source: "IBGE, rendimento do responsável (08/05/2026)" },
  { id: "paved", label: "Moradores em domicílios com via pavimentada na face", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
  { id: "drain", label: "Moradores em domicílios com bueiro na face", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
  { id: "sidewalk", label: "Moradores em domicílios com calçada na face", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
  { id: "sidewalk-clear", label: "Moradores em domicílios com calçada sem obstáculo", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
  { id: "ramp", label: "Moradores em domicílios com rampa na face", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
  { id: "no-trees", label: "Moradores em domicílios sem árvores na face", unit: "percent", source: "IBGE, entorno dos domicílios — moradores" },
];
const palette = ["#dbeafe", "#93c5fd", "#60a5fa", "#2563eb", "#1e3a8a"];
const noDataColor = "#cbd5e1";

function readingFor(record: AtlasRecord, id: MetricId): Reading {
  const rate = (numerator: number | null | undefined, denominator: number | null | undefined, publishedRate?: number | null): Reading => ({
    value: typeof numerator === "number" && typeof denominator === "number" && denominator > 0
      ? (numerator / denominator) * 100
      : typeof numerator === "number" && denominator === null && typeof publishedRate === "number" ? publishedRate : null,
    numerator: numerator ?? null,
    denominator: denominator ?? null,
    unit: "percent",
  });
  switch (id) {
    case "population": return { value: record.population, unit: "count" };
    case "water-network": return rate(record.water.sourceCounts.V00111, record.water.sourceDenominator);
    case "water-piped": return rate(record.water.piped.counts.V00199, record.water.piped.denominator);
    case "sewer-network": return rate(record.sewer.householdCounts.V00309, record.sewer.householdDenominator);
    case "sewer-connected": return rate(record.sewer.householdCounts.V00310, record.sewer.householdDenominator);
    case "waste-collected": {
      const atHome = record.waste.householdCounts.V00397;
      const container = record.waste.householdCounts.V00398;
      return rate(atHome !== null && container !== null ? atHome + container : null, record.waste.householdDenominator);
    }
    case "income-mean": return { value: record.income.meanMonthlyNominalBRL, unit: "currency" };
    case "income-median": return { value: record.income.medianMonthlyNominalBRL, unit: "currency" };
    case "paved": return rate(record.surroundings.counts.v05206, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05206);
    case "drain": return rate(record.surroundings.counts.v05209, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05209);
    case "sidewalk": return rate(record.surroundings.counts.v05221, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05221);
    case "sidewalk-clear": return rate(record.surroundings.counts.v05225, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05225);
    case "ramp": return rate(record.surroundings.counts.v05227, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05227);
    case "no-trees": return rate(record.surroundings.counts.v05200_v05230, record.surroundings.denominatorResidents, record.surroundings.sourcePercentages?.v05200_v05230);
  }
}

function formatReading(reading: Reading): string {
  if (reading.value === null) return "Sem dado disponível no agregado";
  if (reading.unit === "percent") return `${percent.format(reading.value)}%`;
  if (reading.unit === "currency") return `${currency.format(reading.value)} / mês`;
  return number.format(reading.value);
}

function formatBreakdown(reading: Reading): string {
  if (reading.unit === "percent" && typeof reading.numerator === "number" && typeof reading.denominator === "number") {
    return `${number.format(reading.numerator)} de ${number.format(reading.denominator)} ${reading.denominator === 1 ? "unidade" : "unidades"} do universo informado`;
  }
  if (reading.unit === "percent" && typeof reading.numerator === "number" && typeof reading.value === "number") {
    return `${number.format(reading.numerator)} moradores; percentual publicado pelo IBGE. O extrato setorial não informa o denominador.`;
  }
  return reading.value === null ? "A fonte não publicou valor utilizável para esta área." : "";
}

function scaleBreaks(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return [];
  return [1, 2, 3, 4].map((part) => sorted[Math.min(sorted.length - 1, Math.floor((part / 5) * sorted.length))]);
}

function colorFor(value: number | null, breaks: number[]): string {
  if (value === null || breaks.length !== 4) return noDataColor;
  return palette[breaks.findIndex((limit) => value <= limit) < 0 ? 4 : breaks.findIndex((limit) => value <= limit)];
}

function formatLegend(value: number, unit: Reading["unit"]): string {
  if (unit === "percent") return `${percent.format(value)}%`;
  if (unit === "currency") return currency.format(value);
  return number.format(value);
}

function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export interface DemographicAtlasProps {
  selectedNeighborhoodName?: string | null;
  onSelectNeighborhood?: (name: string) => void;
  hideInternalNeighborhoodSearch?: boolean;
  embeddedInHub?: boolean;
}

function normKey(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function DemographicAtlas({
  selectedNeighborhoodName,
  onSelectNeighborhood,
  hideInternalNeighborhoodSearch = false,
  embeddedInHub = false
}: DemographicAtlasProps = {}) {
  const [query, setQuery] = useState("");
  const [geography, setGeography] = useState<"neighborhood" | "sector">("neighborhood");
  const [sectorContext, setSectorContext] = useState<"all" | "assigned" | "unassigned">("all");
  const [metricId, setMetricId] = useState<MetricId>("population");
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [showCommunities, setShowCommunities] = useState(false);
  const [sgbData, setSgbData] = useState<SusceptibilityData | null>(null);
  const [sgbLoadState, setSgbLoadState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [sgbLoadError, setSgbLoadError] = useState<string | null>(null);
  const sgbRequest = useRef<Promise<SusceptibilityData> | null>(null);
  const ensureSgbData = () => {
    if (sgbData) return Promise.resolve(sgbData);
    if (sgbRequest.current) return sgbRequest.current;
    setSgbLoadState("loading");
    setSgbLoadError(null);
    const request = loadSusceptibilityData().then((value) => {
      setSgbData(value);
      setSgbLoadState("ready");
      return value;
    }).catch((reason: unknown) => {
      setSgbLoadState("error");
      setSgbLoadError(reason instanceof Error ? reason.message : "Carta indisponível.");
      sgbRequest.current = null;
      throw reason;
    });
    sgbRequest.current = request;
    return request;
  };
  const metric = metrics.find((item) => item.id === metricId) ?? metrics[0];
  const sourceRows = geography === "neighborhood" ? data.neighborhoods : data.sectors;
  const normalizedQuery = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filtered = useMemo(() => sourceRows.filter((row) => {
    const isUnassigned = !row.neighborhoodCode;
    const contextMatches = geography !== "sector" || sectorContext === "all" || (sectorContext === "unassigned" ? isUnassigned : !isUnassigned);
    const textMatches = !normalizedQuery || `${row.name} ${row.code} ${row.neighborhoodCode ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(normalizedQuery);
    return contextMatches && textMatches;
  }), [sourceRows, geography, sectorContext, normalizedQuery]);
  const assignedSectors = useMemo(() => filtered.filter((row) => row.neighborhoodCode), [filtered]);
  const unassignedSectors = useMemo(() => filtered.filter((row) => !row.neighborhoodCode), [filtered]);
  const neighborhoodRows = useMemo(() => geography === "neighborhood" ? filtered : [], [geography, filtered]);
  const [mapTopic, setMapTopic] = useState<Topic | "indicator">("indicator");
  const mapUnit = mapTopic === "indicator" ? metric.unit : "percent";
  const choropleth = useMemo(() => {
    const byCode = new Map(neighborhoodRows.map((row) => [row.code, mapTopic === "indicator"
      ? readingFor(row, metricId).value : highSusceptibilityShare(sgbData, row.code, mapTopic)]));
    const values = [...byCode.values()].filter((value): value is number => value !== null);
    const breaks = scaleBreaks(values);
    const features = neighborhoodGeometry.features.filter((feature) => byCode.has(feature.properties.code)).map((feature) => ({
      ...feature,
      properties: { ...feature.properties, metricValue: byCode.get(feature.properties.code) ?? null },
    }));
    return { data: { type: "FeatureCollection" as const, features }, breaks, values };
  }, [neighborhoodRows, metricId, mapTopic, sgbData]);
  const comparisonChoices = filtered;
  const neighborhoodNames = useMemo(() => new Map(data.neighborhoods.map(({ code, name }) => [code, name])), []);
  const externalSelectedRecord = useMemo(() => {
    if (!selectedNeighborhoodName || geography !== "neighborhood") return undefined;
    const needle = normKey(selectedNeighborhoodName);
    return data.neighborhoods.find((row) => normKey(row.name) === needle);
  }, [selectedNeighborhoodName, geography]);
  const selectedA =
    (compareA ? comparisonChoices.find((row) => row.code === compareA) : undefined) ??
    externalSelectedRecord ??
    comparisonChoices[0];
  const selectedB = comparisonChoices.find((row) => row.code === compareB) ?? comparisonChoices[Math.min(1, comparisonChoices.length - 1)];
  const availableReadings = filtered.filter((row) => readingFor(row, metricId).value !== null).length;

  function exportCsv() {
    const rows = geography === "sector" && sectorContext === "all" ? [...assignedSectors, ...unassignedSectors] : filtered;
    const lines: (string | number | null)[][] = [["area_tipo", "codigo", "nome", "codigo_bairro", "indicador", "valor", "numerador", "denominador", "unidade", "fonte"]];
    for (const row of rows) {
      const reading = readingFor(row, metricId);
      lines.push([geography === "sector" ? "setor_censitario" : "bairro", row.code, row.name, row.neighborhoodCode ?? "sem_codigo_de_bairro", metric.label, reading.value, reading.numerator ?? "", reading.denominator ?? "", reading.unit, metric.source]);
    }
    const blob = new Blob([`\uFEFF${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `volta-redonda-atlas-${geography}-${metricId}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const firstReading = selectedA && readingFor(selectedA, metricId);
  const secondReading = selectedB && readingFor(selectedB, metricId);
  const [secondaryId, setSecondaryId] = useState<MetricId | "">("");
  const secondaryMetric = metrics.find(item => item.id === secondaryId && item.id !== metricId);
  const difference = firstReading && secondReading && firstReading.value !== null && secondReading.value !== null
    ? firstReading.value - secondReading.value : null;
  const comparisonText = (reading: Reading | undefined) => reading ? formatReading(reading) : "Selecione uma área";
  const renderRows = (rows: AtlasRecord[], caption: string) => (
    <div role="region" aria-label={caption} tabIndex={0} className="mt-3 max-h-[28rem] overflow-auto rounded-xl border border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <caption className="sticky top-0 bg-white p-2 text-left font-bold text-slate-900">{caption}</caption>
        <thead className="sticky top-9 bg-slate-100 text-slate-900"><tr>
          <th scope="col" className="p-2">Área</th><th scope="col" className="p-2">Código IBGE</th>
          <th scope="col" className="p-2">Bairro vinculado</th><th scope="col" className="p-2">População</th>
          <th scope="col" className="p-2">{metric.label}</th><th scope="col" className="p-2">Numerador / denominador</th>
        </tr></thead>
        <tbody>{rows.map((row) => {
          const reading = readingFor(row, metricId);
          return <tr key={row.code} className="border-t border-slate-200 align-top">
            <th scope="row" className="p-2 font-medium text-slate-900">{row.name}</th>
            <td className="p-2 font-mono text-xs">{row.code}</td>
            <td className="p-2">{row.neighborhoodCode ? neighborhoodNames.get(row.neighborhoodCode) ?? row.neighborhoodCode : geography === "sector" ? "Sem código de bairro" : "—"}</td>
            <td className="p-2">{row.population === null ? "Sem dado" : number.format(row.population)}</td>
            <td className="p-2">{formatReading(reading)}</td>
            <td className="p-2 text-xs text-slate-700">{formatBreakdown(reading)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  );

  return (
    <section aria-labelledby="atlas-titulo" className="min-w-0 max-w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 id="atlas-titulo" className="text-xl font-black text-slate-900">Atlas socioambiental de Volta Redonda</h2>
      <p className="mt-2 text-sm leading-6 text-slate-700">
        Censo 2022: indicadores territoriais de população, saneamento, rendimento do responsável e entorno dos domicílios. Explore por bairro ou setor; os 31 setores sem código de bairro permanecem em um grupo separado.
      </p>
      <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-5 text-amber-950">
        Estes agregados descrevem domicílios, moradores ou responsáveis conforme cada variável. Não medem exposição à poluição, qualidade do serviço, tratamento de esgoto, risco individual nem causalidade. Rendimento do responsável não é renda per capita. Dados ausentes não equivalem a zero.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-sm font-bold text-slate-900">Área do Atlas
          <select aria-label="Área do Atlas" value={geography} onChange={(event) => { setGeography(event.target.value as "neighborhood" | "sector"); setCompareA(""); setCompareB(""); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-slate-900">
            <option value="neighborhood">Bairros (58)</option><option value="sector">Setores censitários (739)</option>
          </select>
        </label>
        <label className="block text-sm font-bold text-slate-900">Indicador
          <select aria-label="Indicador" value={metricId} onChange={(event) => setMetricId(event.target.value as MetricId)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-slate-900">
            {metrics.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {geography === "sector" ? <label className="block text-sm font-bold text-slate-900">Contexto de bairro
          <select aria-label="Contexto de bairro" value={sectorContext} onChange={(event) => setSectorContext(event.target.value as "all" | "assigned" | "unassigned")} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-slate-900">
            <option value="all">Todos os setores</option><option value="assigned">Com código de bairro</option><option value="unassigned">Sem código de bairro (31)</option>
          </select>
        </label> : null}
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {!(hideInternalNeighborhoodSearch && geography === "neighborhood") ? (
          <div className="w-full sm:max-w-md">
            <label htmlFor="atlas-filtro" className="block text-sm font-bold text-slate-900">Filtrar {geography === "sector" ? "setor, código ou bairro" : "bairro"}</label>
            <input id="atlas-filtro" value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 px-3 text-slate-900" />
          </div>
        ) : (
          <p className="text-xs font-semibold text-slate-700">
            {selectedNeighborhoodName
              ? `Bairro selecionado no mapa: ${selectedNeighborhoodName}. Clique em qualquer outro polígono para trocar.`
              : "Clique em um bairro no mapa ou use o seletor principal acima."}
          </p>
        )}
        <button type="button" onClick={exportCsv} disabled={filtered.length === 0} className="min-h-11 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">
          Exportar CSV filtrado
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 text-sm text-slate-700">
        {geography === "sector" ? `${filtered.length} setores exibidos; ${availableReadings} com valor disponível para este indicador; ${data.counts.sectorsWithoutNeighborhood} setores sem código de bairro no total (${number.format(data.counts.populationWithoutNeighborhood)} moradores na base básica).` : `${filtered.length} de ${data.counts.neighborhoods} bairros encontrados; ${availableReadings} com valor disponível para este indicador.`}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">
        O CSV contém o indicador e as áreas exibidas pelo filtro, com a fonte e o denominador quando disponíveis.
        Campo vazio indica valor indisponível no agregado. Zero é um valor informado.
      </p>

      {geography === "neighborhood" ? <>
        <label className="mt-4 block text-sm font-semibold text-slate-900">Camada temática do mapa
          <select className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-2 sm:max-w-md" value={mapTopic} onChange={event => { const selected = event.target.value as Topic | "indicator"; setMapTopic(selected); if (selected !== "indicator") void ensureSgbData().catch(() => undefined); }}>
            <option value="indicator">Indicador do IBGE selecionado</option>
            <option value="flood">Inundação · área com suscetibilidade alta (SGB 2017)</option>
            <option value="mass">Movimentos de massa · área com suscetibilidade alta (SGB 2017)</option>
          </select>
        </label>
        {mapTopic !== "indicator" && sgbLoadState === "loading" && <p role="status" className="mt-2 text-sm text-slate-700">Carregando dados geográficos SGB…</p>}
        {mapTopic !== "indicator" && sgbLoadState === "error" && <p role="alert" className="mt-2 text-sm text-red-800">A camada SGB não foi carregada. Conecte-se e tente novamente.</p>}
        {mapTopic !== "indicator" && <p className="mt-2 text-sm text-slate-700">A cor indica a porcentagem da área total do bairro na classe alta da carta de 2017. Cinza indica bairro sem área classificada na carta para esse processo. A tabela do IBGE continua mostrando o indicador selecionado.</p>}
        <div className="mt-4 h-80 overflow-hidden rounded-xl border border-slate-300" role="region" aria-label={mapTopic === "indicator" ? "Mapa temático dos bairros; a tabela abaixo contém os valores acessíveis" : "Mapa de suscetibilidade dos bairros; consulte a comparação e o CSV SGB abaixo"}>
          <MapContainer center={[-22.52, -44.1]} zoom={12} scrollWheelZoom={false} className="h-full w-full">
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <GeoJSON key={`${mapTopic}-${metricId}-${normalizedQuery}-${selectedNeighborhoodName ?? ""}`} data={choropleth.data as FeatureCollection<Polygon | MultiPolygon, { code: string; name: string; population: number; metricValue: number | null }>}
              style={(feature?: Feature) => {
                const props = feature?.properties as { name?: string; metricValue?: number | null } | undefined;
                const isActive = Boolean(selectedNeighborhoodName && props?.name && normKey(props.name) === normKey(selectedNeighborhoodName));
                return {
                  color: isActive ? "#005daa" : "#334155",
                  weight: isActive ? 3 : 1,
                  fillColor: colorFor(props?.metricValue ?? null, choropleth.breaks),
                  fillOpacity: isActive ? 0.88 : 0.72
                };
              }}
              onEachFeature={(feature, layer) => {
                const properties = feature.properties as { name: string; metricValue: number | null };
                const popup = document.createElement("div");
                popup.textContent = `${properties.name}: ${properties.metricValue === null ? "sem dado" : formatLegend(properties.metricValue, mapUnit)}`;
                layer.bindPopup(popup);
                layer.on("click", () => {
                  onSelectNeighborhood?.(properties.name);
                });
              }} />
          </MapContainer>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700" aria-label="Legenda do mapa">
          <span className="font-bold">Legenda:</span>
          {choropleth.breaks.length ? palette.map((color, index) => <span key={`${color}-${index}`} className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 rounded-sm border border-slate-500" style={{ backgroundColor: color }} />{index === 0 ? `≤ ${formatLegend(choropleth.breaks[0], mapUnit)}` : index === 4 ? `> ${formatLegend(choropleth.breaks[3], mapUnit)}` : `${formatLegend(choropleth.breaks[index - 1], mapUnit)}–${formatLegend(choropleth.breaks[index], mapUnit)}`}</span>) : <span>Sem valores para classificar</span>}
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 rounded-sm border border-slate-500" style={{ backgroundColor: noDataColor }} />Sem dado</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-600">Mapa temático apenas por bairro. A classificação em cinco faixas é visual e recalculada para o filtro atual; não representa limiar de risco ou avaliação de qualidade.</p>
      </> : <p className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm leading-5 text-slate-700">
        A geometria nesta versão é exibida no nível de bairro. Os valores setoriais permanecem na tabela com o código IBGE integral, inclusive os 31 setores sem código de bairro; nenhum desses setores é redistribuído ou atribuído a um bairro.
      </p>}

      {!embeddedInHub && (
        <>
          <section aria-labelledby="atlas-comparacao" className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
            <h3 id="atlas-comparacao" className="font-bold text-slate-900">Comparar duas áreas</h3>
            <p className="mt-1 text-xs text-slate-700">A comparação usa o indicador e o universo publicados para cada área; não estima valores ausentes.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-sm font-semibold text-slate-900">Área A
                <select aria-label="Área A" value={selectedA?.code ?? ""} onChange={(event) => setCompareA(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3">
                  {comparisonChoices.map((row) => <option key={row.code} value={row.code}>{row.name} · {row.code}</option>)}
                </select><span className="mt-1 block text-sm">{comparisonText(firstReading)}</span>
              </label>
              <label className="min-w-0 text-sm font-semibold text-slate-900">Área B
                <select aria-label="Área B" value={selectedB?.code ?? ""} onChange={(event) => setCompareB(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3">
                  {comparisonChoices.map((row) => <option key={row.code} value={row.code}>{row.name} · {row.code}</option>)}
                </select><span className="mt-1 block text-sm">{comparisonText(secondReading)}</span>
              </label>
            </div>
            <dl className="mt-3 space-y-1 text-sm text-slate-800" aria-live="polite">
              <dt className="font-semibold">Diferença entre áreas (A − B)</dt>
              <dd>{difference === null ? "Indisponível para as áreas selecionadas" :
                metric.unit === "percent" ? `${percent.format(difference)} pontos percentuais` :
                metric.unit === "currency" ? `${currency.format(difference)} / mês` : number.format(difference)}</dd>
              {firstReading && formatBreakdown(firstReading) && <><dt className="font-semibold">Base da área A</dt><dd>{formatBreakdown(firstReading)}</dd></>}
              {secondReading && formatBreakdown(secondReading) && <><dt className="font-semibold">Base da área B</dt><dd>{formatBreakdown(secondReading)}</dd></>}
            </dl>
            <p className="mt-2 text-xs text-slate-700">Diferenças entre áreas descrevem o indicador selecionado. Elas não estimam risco, exposição ou causa.</p>
            <label className="mt-4 block text-sm font-semibold text-slate-900">Outro indicador para as mesmas áreas
              <select className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-2" value={secondaryMetric?.id ?? ""} onChange={event => setSecondaryId(event.target.value as MetricId | "")}>
                <option value="">Nenhum</option>
                {metrics.filter(item => item.id !== metricId).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            {secondaryMetric && <section aria-label="Segundo indicador" className="mt-3 rounded-lg border border-slate-300 bg-white p-3 text-sm">
              <h4 className="font-bold text-slate-950">{secondaryMetric.label}</h4>
              <p className="my-2 text-slate-700">Fonte: {secondaryMetric.source}. Os universos dos dois indicadores podem ser diferentes.</p>
              <dl className="grid gap-3 sm:grid-cols-2">
                {([["A", selectedA], ["B", selectedB]] as const).map(([label, row]) => {
                  const reading = row && readingFor(row, secondaryMetric.id);
                  return <div key={label}>
                    <dt className="font-semibold">Área {label}{row ? ` · ${row.name}` : ""}</dt>
                    <dd>{comparisonText(reading)}</dd>
                    {reading && <dd className="text-slate-700">{formatBreakdown(reading)}</dd>}
                  </div>;
                })}
              </dl>
              <p className="mt-2 text-slate-700">A comparação usa a escala selecionada no Atlas. O CSV filtrado exporta o indicador principal.</p>
            </section>}
          </section>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-bold text-slate-900">Comunidades classificadas pelo IBGE</h3>
            <p className="mt-1 text-sm leading-5 text-slate-700">Veja os polígonos e a população agregada por setores do Censo 2022. Esse recorte tem códigos próprios e não substitui bairros ou setores sem vínculo.</p>
            <button type="button" aria-expanded={showCommunities} aria-controls="atlas-fcu-panel" onClick={() => setShowCommunities((visible) => !visible)} className="mt-3 min-h-11 rounded-lg border border-emerald-900 px-4 py-2 font-semibold text-emerald-950 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
              {showCommunities ? "Ocultar camada FCU" : "Explorar Favelas e Comunidades Urbanas"}
            </button>
          </div>
          {showCommunities && <div id="atlas-fcu-panel"><Suspense fallback={<p role="status" className="mt-3 text-sm text-slate-700">Preparando a camada geográfica…</p>}><AtlasCommunities /></Suspense></div>}

          <AtlasSusceptibility geography={geography} first={selectedA} second={selectedB} rows={filtered} source={sgbData} loadState={sgbLoadState} loadError={sgbLoadError} onRequestLoad={() => { void ensureSgbData().catch(() => undefined); }} />
          {geography === "sector" && sectorContext === "all" ? <>
            <h3 className="mt-5 text-lg font-black text-slate-900">Setores com código de bairro ({assignedSectors.length})</h3>
            {renderRows(assignedSectors, "Agregados por setor com vínculo oficial a bairro")}
            <h3 className="mt-5 text-lg font-black text-slate-900">Setores sem código de bairro ({unassignedSectors.length})</h3>
            <p className="mt-1 text-sm leading-5 text-slate-700">Grupo territorial separado. A ausência do código não identifica assentamento, área informal ou qualquer classificação territorial adicional.</p>
            {renderRows(unassignedSectors, "Agregados por setor sem código de bairro")}
          </> : renderRows(filtered, geography === "sector" ? "Setores censitários" : "Indicadores por bairro")}
        </>
      )}

      <details className="mt-5 rounded-xl border border-slate-200 p-3">
        <summary className="cursor-pointer font-bold text-slate-900">Referências municipais e notas metodológicas</summary>
        <p className="mt-2 text-sm leading-6 text-slate-700">Os totais do SIDRA abaixo são referências municipais independentes, não a soma automática das áreas exibidas. As diferenças de versão e cobertura permanecem explícitas no relatório técnico. Domicílios, moradores e responsáveis não são denominadores intercambiáveis. No entorno por setor, o arquivo publica percentuais oficiais, mas não inclui o denominador; esses percentuais são exibidos sem recomputação ou agregação.</p>
        <div tabIndex={0} role="region" aria-label="Referências municipais oficiais do Censo 2022" className="mt-3 overflow-x-auto rounded-lg border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <caption className="p-2 text-left font-bold">Referências municipais oficiais — Censo 2022</caption>
            <thead className="bg-slate-100"><tr><th scope="col" className="p-2">Tema e universo</th><th scope="col" className="p-2">Total</th><th scope="col" className="p-2">Valor de referência</th></tr></thead>
            <tbody>
              <tr className="border-t"><th scope="row" className="p-2">Domicílios — abastecimento total</th><td className="p-2">{number.format(data.municipalReference.households.waterNetwork.total)}</td><td className="p-2">SIDRA 6803</td></tr>
              <tr className="border-t"><th scope="row" className="p-2">Domicílios — usam rede geral como forma principal</th><td className="p-2">{number.format(data.municipalReference.households.waterNetwork.total)}</td><td className="p-2">{number.format(data.municipalReference.households.waterNetwork.usesGeneralNetwork)}</td></tr>
              <tr className="border-t"><th scope="row" className="p-2">Domicílios — água canalizada dentro do domicílio</th><td className="p-2">{number.format(data.municipalReference.households.pipedWater.total)}</td><td className="p-2">{number.format(data.municipalReference.households.pipedWater.insideDwelling)}</td></tr>
              <tr className="border-t"><th scope="row" className="p-2">Domicílios — esgoto em rede geral ou pluvial</th><td className="p-2">{number.format(data.municipalReference.households.sewer.total)}</td><td className="p-2">{number.format(data.municipalReference.households.sewer.networkOrPluvial)}</td></tr>
              <tr className="border-t"><th scope="row" className="p-2">Moradores — lixo coletado (casa ou caçamba)</th><td className="p-2">{number.format(data.municipalReference.residents.garbage.totalResidents)}</td><td className="p-2">{number.format(data.municipalReference.residents.garbage.collectedTotal)}</td></tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-700">
          <li><a className="underline" href={data.municipalReference.households.waterNetwork.url}>SIDRA 6803 — abastecimento e ligação à rede, domicílios</a></li>
          <li><a className="underline" href={data.municipalReference.households.pipedWater.url}>SIDRA 6804 — água canalizada, domicílios</a></li>
          <li><a className="underline" href={data.municipalReference.households.sewer.url}>SIDRA 6805 — destino do esgoto, domicílios</a></li>
          <li><a className="underline" href={data.municipalReference.residents.garbage.url}>SIDRA 9541 — destino do lixo, moradores</a></li>
          <li><a className="underline" href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/">Agregados e dicionários oficiais do Censo 2022</a></li>
        </ul>
        <p className="mt-2 text-xs leading-5 text-slate-600">{data.sources.definitions.sewer} {data.sources.definitions.income} {data.sources.definitions.surroundings}</p>
      </details>
      <details className="mt-4 rounded-xl border border-slate-300 p-4"><summary className="cursor-pointer font-semibold">Referências ambientais e meteorológicas</summary><p className="mt-2">UFF: Vila Santa Cecília; IFRJ: Nossa Senhora das Graças; CRIAAD: Vila Mury. Os endereços são referências institucionais e não coordenadas aferidas dos sensores.</p><p>NASA POWER: ponto solicitado −22,52°, −44,10°; ECMWF IFS via Open-Meteo: ponto de grade informado −22,530756°, −44,066376°. São estimativas modeladas de área ampla, não estações instrumentais.</p><p>Não se atribuem concentrações, exposição ou risco aos bairros pela proximidade desses pontos. <a className="underline" href="/qualidade-ar/inea?modo=tempo">Consultar meteorologia e metodologia no Radar</a>.</p></details>
      <p className="mt-4 text-xs leading-5 text-slate-600">Fonte geográfica: malha de bairros do IBGE, Censo 2022. Os limites e indicadores não medem exposição à poluição nem cobertura das estações ambientais.</p>
    </section>
  );
}
