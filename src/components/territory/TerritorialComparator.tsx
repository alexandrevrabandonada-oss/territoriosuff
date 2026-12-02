import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import atlasSource from "../../data/volta-redonda-atlas-integrado-2022.json";
import {
  compareNeighborhoods,
  type NeighborhoodAgeProfile,
  type TerritorialComparisonRow,
  type TerritoryAtlasRecord,
} from "../../lib/territorialComparison";

const neighborhoods: TerritoryAtlasRecord[] = (
  (atlasSource as unknown as { neighborhoods: TerritoryAtlasRecord[] }).neighborhoods || []
)
  .filter((n) => Boolean(n.name))
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtPct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function formatMetricValue(row: TerritorialComparisonRow, value: number | null, num: number | null, den: number | null) {
  if (value === null) return "Dado ausente";
  if (row.unit === "count") return `${fmtInt.format(value)} hab.`;
  if (row.unit === "currency") return fmtBrl.format(value);
  const ratio = num !== null && den !== null ? ` (${fmtInt.format(num)}/${fmtInt.format(den)})` : "";
  return `${fmtPct.format(value)}%${ratio}`;
}

function formatDelta(row: TerritorialComparisonRow) {
  if (!row.comparable || row.delta === null) return "Não comparável";
  const sign = row.delta > 0 ? "+" : "";
  if (row.unit === "count") return `${sign}${fmtInt.format(row.delta)} hab.`;
  if (row.unit === "currency") return `${sign}${fmtBrl.format(row.delta)}`;
  return `${sign}${fmtPct.format(row.delta)} p.p.`;
}

export interface TerritorialComparatorProps {
  primaryNeighborhoodName?: string | null;
  onPrimaryNeighborhoodChange?: (name: string) => void;
}

function normBairro(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function TerritorialComparator({
  primaryNeighborhoodName,
  onPrimaryNeighborhoodChange
}: TerritorialComparatorProps = {}) {
  const defaultA = neighborhoods.find((n) => /pinto da serra/i.test(n.name))?.code ?? neighborhoods[0]?.code ?? "";
  const defaultB = neighborhoods.find((n) => /s[aã]o jo[aã]o batista/i.test(n.name))?.code ?? neighborhoods[1]?.code ?? defaultA;

  const [codeA, setCodeA] = useState(defaultA);
  const [codeB, setCodeB] = useState(defaultB);
  const [profilesByCode, setProfilesByCode] = useState<Record<string, NeighborhoodAgeProfile> | undefined>(undefined);
  const [profileLoadNote, setProfileLoadNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/data/geografia/volta-redonda-bairros-perfil-2022.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: Record<string, NeighborhoodAgeProfile>) => {
        if (!active || !data || typeof data !== "object") return;
        setProfilesByCode(data);
        setProfileLoadNote(null);
      })
      .catch(() => {
        if (!active) return;
        setProfileLoadNote("Perfil etário complementar indisponível nesta sessão; exibindo apenas o núcleo integrado.");
      });
    return () => {
      active = false;
    };
  }, []);

  const externalPrimaryCode = useMemo(() => {
    if (!primaryNeighborhoodName) return null;
    const needle = normBairro(primaryNeighborhoodName);
    return neighborhoods.find((n) => normBairro(n.name) === needle)?.code ?? null;
  }, [primaryNeighborhoodName]);

  const effectiveCodeA = externalPrimaryCode ?? codeA;
  const recA = useMemo(() => neighborhoods.find((n) => n.code === effectiveCodeA) ?? neighborhoods[0], [effectiveCodeA]);
  const recB = useMemo(() => neighborhoods.find((n) => n.code === codeB) ?? neighborhoods[1] ?? neighborhoods[0], [codeB]);
  const rows = useMemo(() => (recA && recB ? compareNeighborhoods(recA, recB, profilesByCode) : []), [recA, recB, profilesByCode]);

  if (!recA || !recB) return null;

  return (
    <section
      aria-labelledby="territorial-comparator-title"
      className="rounded-3xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          Inteligência territorial · Censo 2022 (IBGE)
        </p>
        <h2 id="territorial-comparator-title" className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Compare dois bairros de Volta Redonda
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700 sm:text-base">
          Compare indicadores censitários oficiais apenas dentro do mesmo universo e denominador. Cada linha informa a fonte e o que o indicador não mede.
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-bold text-slate-950" htmlFor="compare-neighborhood-a">
          Bairro A
          <select
            id="compare-neighborhood-a"
            value={recA.code}
            onChange={(e) => {
              setCodeA(e.target.value);
              const found = neighborhoods.find((n) => n.code === e.target.value);
              if (found) onPrimaryNeighborhoodChange?.(found.name);
            }}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {neighborhoods.map((n) => (
              <option key={n.code} value={n.code}>
                {n.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-sm font-bold text-slate-950" htmlFor="compare-neighborhood-b">
          Bairro B
          <select
            id="compare-neighborhood-b"
            value={recB.code}
            onChange={(e) => setCodeB(e.target.value)}
            className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            {neighborhoods.map((n) => (
              <option key={n.code} value={n.code}>
                {n.name}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => {
            setCodeA(recB.code);
            setCodeB(recA.code);
            onPrimaryNeighborhoodChange?.(recB.name);
          }}
          className="min-h-11 rounded-xl border border-slate-600 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-950 underline underline-offset-2 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
        >
          Inverter bairros
        </button>
      </div>

      <p role="status" aria-live="polite" className="mt-3 text-xs font-semibold text-slate-700">
        Comparando {recA.name} (A) com {recB.name} (B) em {rows.length} indicadores oficiais do IBGE (Censo 2022).
      </p>

      <div
        tabIndex={0}
        role="region"
        aria-label={`Tabela comparativa entre ${recA.name} e ${recB.name}`}
        className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
      >
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-900">
            <tr>
              <th scope="col" className="border-b border-slate-300 px-3 py-3 font-black">Indicador e universo</th>
              <th scope="col" className="border-b border-slate-300 px-3 py-3 font-black">{recA.name} (A)</th>
              <th scope="col" className="border-b border-slate-300 px-3 py-3 font-black">{recB.name} (B)</th>
              <th scope="col" className="border-b border-slate-300 px-3 py-3 font-black">Diferença (A − B)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="px-3 py-3 align-top font-bold text-slate-950">
                  <span className="flex flex-wrap items-center gap-2">
                    <span>{row.label}</span>
                    {row.nonAdditiveMedian && (
                      <span className="rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                        Mediana não aditiva
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-700">
                    Universo: {row.universe} · Dado medido ({row.source})
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-slate-600">
                    Limite: {row.limitation}
                  </span>
                </th>
                <td className="px-3 py-3 align-top font-medium text-slate-900">
                  {formatMetricValue(row, row.valueA, row.numeratorA, row.denominatorA)}
                </td>
                <td className="px-3 py-3 align-top font-medium text-slate-900">
                  {formatMetricValue(row, row.valueB, row.numeratorB, row.denominatorB)}
                </td>
                <td className="px-3 py-3 align-top font-bold text-slate-950">
                  {formatDelta(row)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
        {profileLoadNote && (
          <p className="font-semibold text-amber-950">{profileLoadNote}</p>
        )}
        <p>
          <strong>Atenção metodológica sobre qualidade do ar e território:</strong> as 4 estações do INEA e as 3 referências UFF/Aurassure medem pontos específicos e <strong>não</strong> representam uma concentração uniforme por bairro. Não some percentuais de universos diferentes (domicílios vs moradores) nem calcule média aritmética de medianas de renda entre bairros. Para investigar hipóteses sobre desigualdades territoriais com registro de fontes e contraevidências, use o{" "}
          <Link to="/investigacao" className="font-bold underline underline-offset-2">
            Caderno de investigação local
          </Link>.
        </p>
        <details className="rounded-lg border border-amber-200 bg-white/80 p-2.5 text-slate-800">
          <summary className="cursor-pointer font-bold text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
            Regras de reconciliação territorial e limites do Censo 2022
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li><strong>Universos distintos:</strong> abastecimento de água e coleta de esgoto/lixo usam domicílios particulares ocupados; arborização e faixas etárias usam moradores (ou universo etário específico em bairros com domicílios coletivos).</li>
            <li><strong>Setores sem bairro oficial:</strong> setores censitários fora do polígono de bairros permanecem separados para não distorcer denominadores locais.</li>
            <li><strong>Base para Saúde Coletiva (3.2):</strong> percentuais de crianças (0–4) e idosos (60+) fornecem estrutura etária observada para futuras taxas padronizadas, sem inferir exposição ambiental a partir da distância euclidiana.</li>
          </ul>
        </details>
      </div>
    </section>
  );
}
