import { useState } from "react";
import type { SusceptibilityData, SusceptibilityTopic } from "../data/atlasGeography";

export type Topic = SusceptibilityTopic;
type Area = { code: string; name: string };
const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const area = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const classes = [
  { key: "low", name: "Baixa" },
  { key: "medium", name: "Média" },
  { key: "high", name: "Alta" },
] as const;

export function highSusceptibilityShare(source: SusceptibilityData | null, code: string, topic: Topic) {
  const territory = source?.neighborhoods[code];
  const coverage = territory?.[topic];
  return coverage && coverage.classifiedM2 > 0 ? coverage.classM2.high / territory.areaM2 * 100 : null;
}

export function AtlasSusceptibility({ geography, first, second, rows, source, loadState, loadError, onRequestLoad }: {
  geography: "sector" | "neighborhood";
  first: Area | undefined;
  second: Area | undefined;
  rows: Area[];
  source: SusceptibilityData | null;
  loadState: "idle" | "loading" | "ready" | "error";
  loadError: string | null;
  onRequestLoad: () => void;
}) {
  const [topic, setTopic] = useState<Topic>("flood");
  const territories = source?.[geography === "sector" ? "sectors" : "neighborhoods"] ?? {};
  const displayed = [first, second];
  const quota = (value: number, denominator: number) => percent.format(100 * value / denominator) + "%";

  function exportIntersectionCsv() {
    const header = ["escala", "codigo_ibge", "nome", "processo", "ano_carta", "crs_epsg", "area_m2", "classificada_m2", "sem_classe_m2", "baixa_m2", "media_m2", "alta_m2", "sobreposicao_m2", "fonte"];
    const values = rows.flatMap(row => {
      const item = territories[row.code];
      if (!item) return [];
      const coverage = item[topic];
      return [[geography === "sector" ? "setor" : "bairro", row.code, row.name, topic === "flood" ? "inundacao" : "movimento_de_massa",
        source?.year ?? "", source?.metricCrs ?? "", item.areaM2, coverage.classifiedM2, coverage.withoutClassM2,
        coverage.classM2.low, coverage.classM2.medium, coverage.classM2.high, coverage.overlapM2, source?.source ?? ""]];
    });
    const csv = [header, ...values].map(row => row.map(cell => '"' + String(cell).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `volta-redonda-sgb-${geography}-${topic}-2017.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return <details onToggle={(event) => { if (event.currentTarget.open) onRequestLoad(); }} className="mt-5 rounded-xl border border-slate-300 bg-white p-4">
    <summary className="motion-focus cursor-pointer font-bold text-slate-950">Suscetibilidade do terreno · SGB 2017</summary>
    <p className="mt-3 text-sm text-slate-700">Compare as mesmas áreas A e B com a carta histórica do SGB. Os percentuais usam a área geométrica total de cada recorte do IBGE. A parte sem classe indica ausência de classificação nessa carta.</p>
    {loadState === "loading" && <p role="status" className="mt-2 text-sm text-slate-700">Carregando a carta geográfica…</p>}
    {loadState === "error" && <p role="alert" className="mt-2 text-sm text-red-800">{loadError ?? "A carta não está disponível. Conecte-se à internet e tente novamente."}</p>}
    <label className="mt-3 block text-sm font-semibold text-slate-950">Processo na carta de suscetibilidade
      <select className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 px-2 sm:max-w-xs" value={topic} onChange={event => setTopic(event.target.value as Topic)}>
        <option value="flood">Inundação</option>
        <option value="mass">Movimentos de massa</option>
      </select>
    </label>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {displayed.map((row, index) => {
        const item = row && territories[row.code];
        const coverage = item?.[topic];
        return <section className="min-w-0 rounded-lg border border-slate-200 p-3 text-sm" key={index} aria-label={`Suscetibilidade da área ${index === 0 ? "A" : "B"}`}>
          <h4 className="font-bold text-slate-950">{row?.name ?? "Sem área selecionada"}</h4>
          {item && coverage ? <>
            <p>Área do recorte: {area.format(item.areaM2 / 1e6)} km².</p>
            <dl className="mt-2 grid grid-cols-2 gap-1">
              <dt>Classificada</dt><dd>{quota(coverage.classifiedM2, item.areaM2)}</dd>
              <dt>Sem classe na carta</dt><dd>{quota(coverage.withoutClassM2, item.areaM2)}</dd>
              {coverage.classifiedM2 > 0 && classes.map(({key,name}) => <div className="contents" key={key}>
                <dt>{name}</dt><dd>{quota(coverage.classM2[key], item.areaM2)}</dd>
              </div>)}
            </dl>
            {coverage.classifiedM2 === 0 && <p className="mt-2 text-slate-700">A carta não atribui classe a este recorte.</p>}
          </> : <p>{loadState === "loading" ? "Aguardando a carta geográfica." : loadState === "error" ? "Carta indisponível nesta sessão." : "Sem recorte disponível."}</p>}
        </section>;
      })}
    </div>
    <p className="mt-3 text-sm text-slate-700">A carta não indica risco atual nem classifica imóveis. A área de interseção não estima quantos moradores estão expostos. Quando classes se sobrepõem, seus percentuais podem somar mais que a área classificada.</p>
    <div className="mt-2 flex flex-wrap gap-x-4 text-sm font-semibold text-teal-900">
      <a className="motion-focus inline-flex min-h-11 items-center underline" href={source?.source ?? "https://rigeo.sgb.gov.br/"}>Carta e arquivos oficiais do SGB</a>
      <button type="button" className="motion-focus min-h-11 underline disabled:opacity-50" onClick={exportIntersectionCsv} disabled={!rows.length || !source}>Exportar áreas filtradas (CSV SGB)</button>
    </div>
  </details>;
}
