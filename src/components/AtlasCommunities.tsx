import { useEffect, useMemo, useState } from "react";
import { GeoJSON, MapContainer, TileLayer } from "react-leaflet";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { loadFcuGeography, type FcuCollection, type FcuProperties } from "../data/atlasGeography";

const count = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export default function AtlasCommunities() {
  const [collection, setCollection] = useState<FcuCollection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sectorizationFilter, setSectorizationFilter] = useState<"all" | "setorizada" | "nao_setorizada">("all");
  const [selectedCode, setSelectedCode] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    loadFcuGeography().then((value) => {
      if (active) setCollection(value);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Camada indisponível.");
    });
    return () => { active = false; };
  }, [retryCount]);

  const features = collection?.features ?? [];
  const filtered = useMemo(() => {
    const normalized = query.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return features.filter(({ properties }) => {
      const matchesType = sectorizationFilter === "all" || properties.sectorization === sectorizationFilter;
      const matchesText = !normalized || `${properties.name} ${properties.fcuCode}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(normalized);
      return matchesType && matchesText;
    });
  }, [features, query, sectorizationFilter]);
  const sectorized = features.filter((feature) => feature.properties.sectorization === "setorizada");
  const unsectorized = features.filter((feature) => feature.properties.sectorization === "nao_setorizada");
  const totalPopulation = sectorized.reduce((sum, feature) => sum + (feature.properties.residentPopulation2022 ?? 0), 0);
  const totalSectors = sectorized.reduce((sum, feature) => sum + (feature.properties.sectorCount ?? 0), 0);

  function exportCsv() {
    const rows = [
      ["codigo_municipio", "codigo_fcu", "nome_ibge", "setorizacao", "setores_vinculados", "populacao_residente_censo_2022", "fonte"],
      ...filtered.map(({ properties }) => ["3306305", properties.fcuCode, properties.name, properties.sectorization, properties.sectorCount === null ? "" : String(properties.sectorCount), properties.residentPopulation2022 === null ? "" : String(properties.residentPopulation2022), "IBGE Censo 2022; setores FCU 17/04/2025; polígonos não setorizados 10/04/2026; SIDRA 9887"]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const objectUrl = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "volta-redonda-fcu-ibge-2022.csv";
    link.hidden = true;
    document.body.append(link);
    link.click();
    window.setTimeout(() => { URL.revokeObjectURL(objectUrl); link.remove(); }, 1000);
  }

  return <section aria-labelledby="atlas-fcu-title" className="mt-5 rounded-xl border border-slate-300 bg-white p-4">
    <h3 id="atlas-fcu-title" className="text-lg font-black text-slate-950">Favelas e Comunidades Urbanas · IBGE</h3>
    <p className="mt-2 text-sm leading-6 text-slate-700">
      Recorte censitário do Censo 2022, com polígonos da edição 2024 e vínculo de setores revisado em 17/04/2025. FCU é uma classificação estatística própria do IBGE, distinta dos bairros administrativos. Uma área não classificada como FCU não indica ausência de ocupação.
    </p>
    {error && <div role="alert" className="mt-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"><p>A camada não foi carregada: {error}. Após um carregamento online, o arquivo também fica disponível offline neste dispositivo.</p><button type="button" className="mt-2 min-h-11 font-semibold underline" onClick={() => { setError(null); setRetryCount((value) => value + 1); }}>Tentar carregar novamente</button></div>}
    {!collection && !error && <p role="status" className="mt-3 text-sm text-slate-700">Carregando polígonos e agregados FCU do IBGE…</p>}
    {collection && <>
      <p role="status" className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-800">
        {features.length} polígonos: {sectorized.length} setorizados e {unsectorized.length} não setorizados. Só os setorizados têm agregados por setor: {count.format(totalSectors)} setores e {count.format(totalPopulation)} residentes. Esta soma coincide com o total municipal divulgado na SIDRA 9887 para FCU.
      </p>
      <p className="mt-2 text-xs leading-5 text-slate-600">A população foi agregada pelos códigos oficiais dos setores, sem rateio espacial. Para as áreas não setorizadas, população e domicílios não foram divulgados neste conjunto e aparecem como ausentes, não zero. Os dados não permitem atribuir exposição individual, qualidade de serviços ou risco atual.</p>
      <div className="mt-3 h-80 overflow-hidden rounded-xl border border-slate-300" role="region" aria-label="Polígonos oficiais das FCU; use a tabela acessível abaixo">
        <MapContainer center={[-22.52, -44.1]} zoom={12} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <GeoJSON key={selectedCode || "all-fcu"} data={collection as FeatureCollection<Polygon | MultiPolygon, FcuProperties>}
            style={(feature?: Feature) => {
              const properties = feature?.properties as FcuProperties | undefined;
              const selected = properties?.fcuCode === selectedCode;
              const hasSectorLink = properties?.sectorization === "setorizada";
              return { color: selected ? "#0f172a" : hasSectorLink ? "#115e59" : "#92400e", weight: selected ? 3 : 1.4, fillColor: hasSectorLink ? "#2dd4bf" : "#fbbf24", fillOpacity: selected ? 0.42 : hasSectorLink ? 0.2 : 0.12, dashArray: hasSectorLink ? undefined : "5 4" };
            }}
            onEachFeature={(feature, layer) => {
              const p = feature.properties as FcuProperties;
              const popup = document.createElement("div");
              popup.textContent = p.residentPopulation2022 === null
                ? `${p.name} · FCU não setorizada · população não divulgada`
                : `${p.name} · ${count.format(p.residentPopulation2022)} residentes · ${p.sectorCount} setores`;
              layer.bindPopup(popup);
            }} />
        </MapContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-700" aria-label="Legenda das FCU">
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 border border-teal-800 bg-teal-400/40" />FCU setorizada, com agregados por setor</span>
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 border border-amber-800 border-dashed bg-amber-300/30" />FCU não setorizada, sem agregado associado</span>
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="block w-full text-sm font-semibold text-slate-900 sm:max-w-md">Filtrar comunidade ou código IBGE
          <input value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 px-3" />
        </label>
        <label className="block w-full text-sm font-semibold text-slate-900 sm:max-w-xs">Vínculo com setores censitários
          <select value={sectorizationFilter} onChange={(event) => setSectorizationFilter(event.target.value as typeof sectorizationFilter)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3">
            <option value="all">Todas as FCU</option><option value="setorizada">Setorizadas (59)</option><option value="nao_setorizada">Não setorizadas (88)</option>
          </select>
        </label>
        <button type="button" onClick={exportCsv} disabled={!filtered.length} className="min-h-11 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50">Exportar FCU filtradas (CSV)</button>
      </div>
      <div role="region" aria-label="Tabela de população por FCU" tabIndex={0} className="mt-3 max-h-[28rem] overflow-auto rounded-xl border border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
        <table aria-label="Tabela de população por FCU" className="w-full min-w-[42rem] text-left text-sm">
          <caption className="sticky top-0 bg-white p-2 text-left font-bold text-slate-900">IBGE Censo 2022 · códigos de FCU vinculados a setores</caption>
          <thead className="sticky top-9 bg-slate-100 text-slate-900"><tr><th scope="col" className="p-2">Comunidade</th><th scope="col" className="p-2">Código FCU</th><th scope="col" className="p-2">Classificação</th><th scope="col" className="p-2">Setores vinculados</th><th scope="col" className="p-2">População residente</th></tr></thead>
          <tbody>{filtered.map(({ properties }) => <tr key={properties.fcuCode} className="border-t border-slate-200">
            <th scope="row" className="p-2 font-medium"><button type="button" onClick={() => setSelectedCode(properties.fcuCode)} aria-pressed={selectedCode === properties.fcuCode} className="min-h-10 text-left underline decoration-dotted underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">{properties.name}</button></th>
            <td className="p-2 font-mono text-xs">{properties.fcuCode}</td><td className="p-2">{properties.sectorization === "setorizada" ? "Setorizada" : "Não setorizada"}</td><td className="p-2">{properties.sectorCount === null ? "Sem vínculo divulgado" : properties.sectorCount}</td><td className="p-2">{properties.residentPopulation2022 === null ? "Não divulgado" : count.format(properties.residentPopulation2022)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <ul className="mt-3 list-inside list-disc space-y-1 text-xs text-slate-600">
        <li><a className="underline" href="https://www.ibge.gov.br/geociencias/todos-os-produtos-geociencias/15788-favelas-e-comunidades-urbanas.html">Polígonos oficiais e documentação do IBGE</a></li>
        <li><a className="underline" href="https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Favelas_e_comunidades_urbanas_Resultados_do_universo/Anexos/FavelaseComunidadesUrbanas2022Setores_20250417.xlsx">Correspondência FCU–setores (revisão 17/04/2025)</a></li>
        <li><a className="underline" href="https://apisidra.ibge.gov.br/values/t/9887/n6/3306305/v/9612,9909/p/2022/c3/59993,59998">Totais municipais de validação · SIDRA tabela 9887</a></li>
      </ul>
    </>}
  </section>;
}
