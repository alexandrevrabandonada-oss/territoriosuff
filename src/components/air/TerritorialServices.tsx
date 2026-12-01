import { useEffect, useState } from "react";

import type { Facility } from "../../data/territorialInfrastructure";

type DirectoryEntry = {
  name: string;
  category: string;
  source: string;
  url: string;
  address: string | null;
  declaredNeighborhood: string | null;
  neighborhood: string | null;
  sector: string | null;
  coordinates: [number, number] | null;
  locationQuality: string;
};

type Directories = Record<"education" | "assistance", DirectoryEntry[]>;
type Category = "health" | keyof Directories;
const categories = { health: "Saúde", education: "Educação", assistance: "Assistência social" };
const quality: Record<string, string> = {
  cnefe_endereco_historico_2022: "Localização histórica CNEFE 2022",
  endereco_nao_conciliado: "Endereço publicado sem ponto verificado",
  endereco_indisponivel: "Endereço indisponível",
  cnefe_ambiguo: "Correspondência histórica ambígua",
  cnefe_conflito_bairro: "Bairro divergente da localização histórica",
  coordenada_cadastral_no_setor: "Coordenada cadastral CNES associada a setor",
  fora_do_recorte: "Coordenada cadastral fora do recorte",
  sem_coordenada: "Sem coordenada no cadastro",
};

function csv(value: string | null) {
  const text = value ?? "";
  return '"' + (/^\s*[=+\-@]/.test(text) ? "'" + text : text).replace(/"/g, '""') + '"';
}

export function TerritorialServices({ health, code, isSector }: { health: Facility[]; code: string | null; isSector: boolean }) {
  const [category, setCategory] = useState<Category>("health");
  const [scope, setScope] = useState("municipality");
  const [page, setPage] = useState(0);
  const [directories, setDirectories] = useState<Directories | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    fetch("/data/geografia/volta-redonda-diretorios.json", { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error("Diretórios indisponíveis");
      return response.json() as Promise<Directories>;
    }).then(data => {
      if (!Array.isArray(data.education) || !Array.isArray(data.assistance)) throw new Error("Diretório inválido");
      if (!request.signal.aborted) setDirectories(data);
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => request.abort();
  }, []);
  const entries = category === "health" ? health.map(f => ({
    name: f.name, category: f.type, source: "CNES " + f.id, address: f.address,
    declaredNeighborhood: null, sector: f.sector, neighborhood: f.neighborhood, coordinates: f.coordinates,
    locationQuality: f.locationQuality, url: "https://cnes.datasus.gov.br/",
  })) : directories?.[category];
  const filtered = entries?.filter(entry => !code || scope === "municipality" || (isSector ? entry.sector : entry.neighborhood) === code);
  const count = filtered?.length ?? 0;
  const located = filtered?.filter(entry => entry.coordinates != null).length ?? 0;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(count / 10) - 1));

  function exportDirectory() {
    if (!filtered?.length) return;
    const rows = filtered.map(entry => [entry.name, entry.category, entry.source, entry.url, entry.address, entry.neighborhood, entry.sector,
      quality[entry.locationQuality] ?? "Localização não confirmada"].map(csv).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFFnome;categoria;fonte;url;endereco;bairro_ibge;setor_ibge;qualidade_localizacao\r\n", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `volta-redonda-${category}-diretorio.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-labelledby="territorial-services-title" className="min-w-0 space-y-3 border-t border-slate-300 pt-4">
      <h4 id="territorial-services-title" className="text-lg font-bold">Diretórios de equipamentos</h4>
      <p className="text-sm">Cadastros CNES ativos na competência 09/2026 e listagens municipais de educação e assistência. As listagens não confirmam situação atual nem indicam quantas pessoas recebem atendimento.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-medium">Categoria de equipamento
          <select value={category} onChange={event => { setCategory(event.target.value as Category); setPage(0); }} className="block min-h-11 w-full rounded border border-slate-500 bg-white p-2">
            {Object.entries(categories).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">Abrangência dos equipamentos
          <select value={code ? scope : "municipality"} onChange={event => { setScope(event.target.value); setPage(0); }} className="block min-h-11 w-full rounded border border-slate-500 bg-white p-2">
            <option value="municipality">Todo o município</option>
            {code && <option value="selected">Território selecionado</option>}
          </select>
        </label>
      </div>
      {!filtered ? <p role="status">{failed ? "Diretório indisponível." : "Carregando diretório…"}</p> : <>
        <p aria-live="polite" className="text-sm">{count} registros no recorte · {located} com ponto cadastral ou histórico identificado.</p>
        {count > 0 && <>
          <ul className="space-y-2 text-sm">
            {filtered.slice(currentPage * 10, currentPage * 10 + 10).map(entry => (
              <li key={entry.source + entry.name + entry.address} className="rounded border border-slate-300 p-2">
                <p><strong>{entry.name}</strong> · {entry.category}</p>
                <p>{entry.address ?? "Endereço indisponível"}</p>
                <p>{quality[entry.locationQuality] ?? "Localização não confirmada"}{entry.sector && <> · setor {entry.sector}</>}</p>
                <a className="inline-flex min-h-11 items-center underline" href={entry.url}>Fonte de {entry.name} ({entry.source})</a>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button type="button" className="min-h-11 underline disabled:no-underline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Página anterior</button>
            <span>Página {currentPage + 1} de {Math.ceil(count / 10)}</span>
            <button type="button" className="min-h-11 underline disabled:no-underline" disabled={(currentPage + 1) * 10 >= count}
              onClick={() => setPage(currentPage + 1)}>Próxima página</button>
          </div>
          <button type="button" className="min-h-11 rounded border border-slate-500 px-3 font-semibold" onClick={exportDirectory}>Exportar diretório CSV</button>
        </>}
      </>}
      <a className="inline-flex min-h-11 items-center underline" href="/data/geografia/volta-redonda-diretorios.manifest.json">Proveniência dos diretórios municipais</a>
    </section>
  );
}
