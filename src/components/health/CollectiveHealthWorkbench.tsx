import { useEffect, useMemo, useState } from "react";
import { ATTENTION_EPISODES } from "../../data/air/attention-episodes-2020-2026";
import { PARTICULATE_TIMELINE } from "../../data/air/particulate-timeline-2020-2026";
import {
  DATASUS_OFFICIAL_PREPARATION_CATALOG,
  type DatasusSourceId,
  evaluateHealthIndicatorContract,
  type HealthLocationBasis,
} from "../../lib/collectiveHealthContracts";
import {
  buildMonthlyEnvironmentSeries,
  directAgeStandardizedRate,
  evaluateEpidemiologicalDiagnostics,
  exploratoryMonthlyAssociation,
  MAX_HEALTH_CSV_BYTES,
  MIN_PAIRED_MONTHS,
  type MunicipalAgeDenominators,
  parseMonthlyHealthCsv,
  summarizeMunicipalAgeDenominators,
  WHO_3GROUP_STANDARD_WEIGHTS,
} from "../../lib/healthEnvironmentIntegration";

type SihGroupKey = "resp_j00_j99" | "pneumonia_j12_j18" | "dpoc_j40_j44" | "asma_j45_j46" | "circ_i00_i99";

interface PublicHealthCell {
  value: number | null;
  suppressed: boolean;
  suppressionReason: string;
}

interface PublicHealthDataset {
  extractedAt: string;
  latestSihProcessMonth: string;
  coverageSummary?: {
    firstMonth: string | null;
    lastMonth: string | null;
    calendarSpanMonths: number;
    reportedMonths: number;
    missingCalendarMonths: string[];
    provisionalMonthsCount: number;
    byIndicator: Record<SihGroupKey, { published: number; suppressed: number; missing: number; totalMonths: number }>;
  };
  inclusionCriteria: {
    unitOfAnalysis: string;
    primaryDiagnosisNote: string;
    nonAdditiveWarning: string;
    dpocGroupingNote: string;
    provisionalDefinition: string;
  };
  populationByYear: Record<string, number>;
  monthlySeries: Array<{
    month: string;
    status: "consolidated" | "provisional";
    sihHospitalizations: Record<SihGroupKey, PublicHealthCell>;
  }>;
  annualHospitalizationsByAge?: {
    resp_j00_j99?: Array<{
      year: number;
      total: PublicHealthCell;
      ageGroups: Array<{ label: string } & PublicHealthCell>;
    }>;
  };
}

const SIH_GROUPS: Array<{ key: SihGroupKey; label: string; cid: string }> = [
  { key: "resp_j00_j99", label: "Aparelho respiratório (total do capítulo)", cid: "CID-10 J00–J99" },
  { key: "pneumonia_j12_j18", label: "Pneumonias (subgrupo)", cid: "CID-10 J12–J18" },
  { key: "dpoc_j40_j44", label: "Bronquite, enfisema e outras DPOC (subgrupo TabNet)", cid: "CID-10 J40–J44" },
  { key: "asma_j45_j46", label: "Asma (subgrupo)", cid: "CID-10 J45–J46" },
  { key: "circ_i00_i99", label: "Aparelho circulatório (capítulo IX)", cid: "CID-10 I00–I99" },
];

const CONFOUNDER_OPTIONS = [
  "Sazonalidade viral (influenza/VSR)",
  "Fluxo hospitalar regional (Volta Redonda como polo)",
  "Estrutura etária da população",
  "Tabagismo e exposição ocupacional",
  "Variação na oferta de leitos (CNES)",
] as const;

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const fmt3 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });

export function CollectiveHealthWorkbench() {
  const stationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of PARTICULATE_TIMELINE) {
      if (!map.has(row.station_id)) map.set(row.station_id, row.station_name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, []);

  const [dataset, setDataset] = useState<PublicHealthDataset | null>(null);
  const [datasetError, setDatasetError] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<SihGroupKey>("resp_j00_j99");
  const [ageDenom, setAgeDenom] = useState<MunicipalAgeDenominators | null>(null);
  const [ageDenomError, setAgeDenomError] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/data/saude/volta-redonda-saude-coletiva.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: PublicHealthDataset) => {
        if (!active || !data?.monthlySeries) return;
        setDataset(data);
        setDatasetError(false);
      })
      .catch(() => {
        if (!active) return;
        setDatasetError(true);
      });
    fetch("/data/geografia/volta-redonda-bairros-perfil-2022.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: Record<string, { ageUniverse: number; children0to4: number; age60Plus: number }>) => {
        if (!active || !data || typeof data !== "object") return;
        setAgeDenom(summarizeMunicipalAgeDenominators(data));
        setAgeDenomError(false);
      })
      .catch(() => {
        if (!active) return;
        setAgeDenomError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Environmental pairing controls
  const [stationId, setStationId] = useState(stationOptions[0]?.id ?? "69");
  const [pollutant, setPollutant] = useState<"PM10" | "PM2.5">("PM10");
  const [envMetric, setEnvMetric] = useState<"who_exceedance_days" | "max_hourly_value">("who_exceedance_days");
  const [lagMonths, setLagMonths] = useState(0);

  // Optional custom CSV controls
  const [source, setSource] = useState<DatasusSourceId>("SIH_SUS");
  const [icd10, setIcd10] = useState("CID-10 J00-J99");
  const [locationBasis, setLocationBasis] = useState<HealthLocationBasis>("residence_municipality");
  const [confounders, setConfounders] = useState<string[]>([CONFOUNDER_OPTIONS[0], CONFOUNDER_OPTIONS[1]]);
  const [csvText, setCsvText] = useState("");
  const [uploadStatus, setUploadStatus] = useState("Opcional: carregue uma exportação TabNet local (até 256 KB) apenas em memória.");
  const [cases0to4, setCases0to4] = useState("");
  const [cases5to59, setCases5to59] = useState("");
  const [cases60Plus, setCases60Plus] = useState("");

  const groupMeta = SIH_GROUPS.find((g) => g.key === selectedGroup) ?? SIH_GROUPS[0];

  const officialRows = useMemo(() => {
    if (!dataset) return [];
    return dataset.monthlySeries.map((r) => {
      const cell = r.sihHospitalizations[selectedGroup];
      return {
        month: r.month,
        status: r.status,
        cases: cell.value,
        suppressed: cell.suppressed,
        pop: dataset.populationByYear[r.month.slice(0, 4)] ?? 261563,
      };
    });
  }, [dataset, selectedGroup]);

  const officialSummary = useMemo(() => {
    const valid = officialRows.filter((r) => r.cases !== null);
    const total = valid.reduce((s, r) => s + (r.cases ?? 0), 0);
    const suppressedCount = officialRows.filter((r) => r.suppressed).length;
    const peak = valid.reduce<(typeof valid)[number] | null>(
      (best, cur) => (!best || (cur.cases ?? 0) > (best.cases ?? 0) ? cur : best),
      null
    );
    return {
      totalMonths: officialRows.length,
      validMonths: valid.length,
      suppressedCount,
      totalCases: total,
      peak,
    };
  }, [officialRows]);

  const envSeries = useMemo(
    () => buildMonthlyEnvironmentSeries(ATTENTION_EPISODES, stationId, pollutant, envMetric),
    [stationId, pollutant, envMetric]
  );

  const officialAssociation = useMemo(() => {
    if (officialRows.length === 0) return null;
    return exploratoryMonthlyAssociation(officialRows, envSeries, lagMonths, 75);
  }, [officialRows, envSeries, lagMonths]);

  const officialDiagnostics = useMemo(() => {
    if (officialRows.length === 0) return null;
    return evaluateEpidemiologicalDiagnostics(officialRows, envSeries, lagMonths);
  }, [officialRows, envSeries, lagMonths]);

  async function handleCsvUpload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_HEALTH_CSV_BYTES) {
      setUploadStatus("Arquivo rejeitado: excede o limite seguro de 256 KB para processamento local em memória.");
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setUploadStatus(`Arquivo “${file.name}” lido apenas em memória (${fmtInt.format(file.size)} bytes); nenhum dado foi enviado ou armazenado.`);
    } catch {
      setUploadStatus("Não foi possível ler o arquivo selecionado no navegador.");
    }
  }

  const parsedCustom = useMemo(() => (csvText.trim() ? parseMonthlyHealthCsv(csvText) : null), [csvText]);
  const customAssessment = useMemo(() => {
    if (!parsedCustom) return null;
    const valid = parsedCustom.rows.filter((r) => r.cases !== null);
    const months = parsedCustom.rows.map((r) => r.month).sort();
    return evaluateHealthIndicatorContract({
      source,
      icd10ChapterOrGroup: icd10.trim(),
      municipalityIbgeCode: "3306305",
      locationBasis,
      periodStart: months[0] ? `${months[0]}-01` : "2020-01-01",
      periodEnd: months[months.length - 1] ? `${months[months.length - 1]}-28` : "2026-12-31",
      caseCount: valid.length ? valid.reduce((s, r) => s + (r.cases ?? 0), 0) : null,
      populationDenominator: ageDenom?.ageUniverseTotal ?? 261563,
      denominatorSource: ageDenom ? "IBGE Censo 2022 (58 bairros)" : "IBGE Censo 2022",
      rateBasis: "crude_per_100k",
      confoundersDocumented: confounders,
    });
  }, [parsedCustom, source, icd10, locationBasis, ageDenom, confounders]);

  const customAssociation = useMemo(() => {
    if (!parsedCustom || !customAssessment?.allowedForExploratoryDisplay) return null;
    return exploratoryMonthlyAssociation(parsedCustom.rows, envSeries, lagMonths);
  }, [parsedCustom, customAssessment, envSeries, lagMonths]);

  const standardizedRate = useMemo(() => {
    if (!ageDenom) return null;
    if (!cases0to4.trim() && !cases5to59.trim() && !cases60Plus.trim()) return null;
    const parseNonNeg = (raw: string) => (/^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null);
    return directAgeStandardizedRate([
      { label: "0–4 anos", cases: parseNonNeg(cases0to4), population: ageDenom.children0to4, standardWeight: WHO_3GROUP_STANDARD_WEIGHTS.children0to4 },
      { label: "5–59 anos", cases: parseNonNeg(cases5to59), population: ageDenom.age5to59, standardWeight: WHO_3GROUP_STANDARD_WEIGHTS.age5to59 },
      { label: "60+ anos", cases: parseNonNeg(cases60Plus), population: ageDenom.age60Plus, standardWeight: WHO_3GROUP_STANDARD_WEIGHTS.age60Plus },
    ]);
  }, [ageDenom, cases0to4, cases5to59, cases60Plus]);

  return (
    <section
      aria-labelledby="collective-health-32-title"
      className="mx-auto max-w-7xl space-y-6 rounded-3xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          Saúde Coletiva × Ambiente · DATASUS SIH/SUS &amp; IBGE (SEMEAR 3.2)
        </p>
        <h2 id="collective-health-32-title" className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Internações hospitalares do SUS por residência em Volta Redonda (3306305)
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
          Séries mensais oficiais de internações aprovadas pelo SUS (AIH) para residentes em Volta Redonda, com supressão automática de células pequenas (&lt; 5 casos) e separação entre registros consolidados e provisórios.
        </p>
      </div>

      {dataset ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 text-xs font-bold text-slate-950 lg:col-span-2" htmlFor="health32-group">
              Agravo / capítulo CID-10 (diagnóstico principal)
              <select
                id="health32-group"
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value as SihGroupKey)}
                className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                {SIH_GROUPS.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} — {g.cid}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-station">
              Estação INEA (pareamento exploratório)
              <select
                id="health32-station"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                {stationOptions.map((st) => (
                  <option key={st.id} value={st.id}>{st.name}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-lag">
              Poluente e defasagem (t−k)
              <div className="flex gap-2">
                <select
                  aria-label="Poluente INEA"
                  value={pollutant}
                  onChange={(e) => setPollutant(e.target.value as "PM10" | "PM2.5")}
                  className="min-h-11 w-1/2 rounded-xl border border-slate-400 bg-white px-2 py-2 text-sm font-medium text-slate-950"
                >
                  <option value="PM10">PM10</option>
                  <option value="PM2.5">PM2.5</option>
                </select>
                <select
                  id="health32-lag"
                  value={lagMonths}
                  onChange={(e) => setLagMonths(Number(e.target.value))}
                  className="min-h-11 w-1/2 rounded-xl border border-slate-400 bg-white px-2 py-2 text-sm font-medium text-slate-950"
                >
                  <option value={0}>Lag 0m</option>
                  <option value={1}>Lag 1m</option>
                  <option value={2}>Lag 2m</option>
                  <option value={3}>Lag 3m</option>
                </select>
              </div>
            </label>
          </div>

          <dl className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-bold text-slate-700">Total observado ({groupMeta.cid})</dt>
              <dd className="text-lg font-black text-slate-950">{fmtInt.format(officialSummary.totalCases)} AIH</dd>
              <dd className="text-xs text-slate-700">
                Em {officialSummary.validMonths}/{officialSummary.totalMonths} meses ({dataset.coverageSummary ? `${dataset.coverageSummary.firstMonth} a ${dataset.coverageSummary.lastMonth}, ${dataset.coverageSummary.reportedMonths}/${dataset.coverageSummary.calendarSpanMonths} meses calendário` : "série SIH"})
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Mês de maior frequência</dt>
              <dd className="text-lg font-black text-slate-950">
                {officialSummary.peak ? `${officialSummary.peak.month} (${officialSummary.peak.cases} AIH)` : "Indisponível"}
              </dd>
              <dd className="text-xs text-slate-700">
                Suprimidos (&lt; 5/compl.): {officialSummary.suppressedCount} · Ausentes: {dataset.coverageSummary?.byIndicator[selectedGroup]?.missing ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Sazonalidade média (seca vs chuvosa)</dt>
              <dd className="text-sm font-black text-slate-950">
                Seca: {officialDiagnostics?.dryMonthsMeanCases ?? "—"} · Chuvosa: {officialDiagnostics?.wetMonthsMeanCases ?? "—"} AIH/mês
              </dd>
              <dd className="text-xs text-slate-700">Autocorr. lag-1 saúde: {officialDiagnostics?.healthAutocorrLag1 ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-700">Associação Spearman exploratória (cov ≥ 75%)</dt>
              <dd className="text-sm font-black text-slate-950">
                {officialAssociation?.allowed && officialAssociation.spearman !== null
                  ? `ρ = ${fmt3.format(officialAssociation.spearman)} (n = ${officialAssociation.pairedMonths}m)`
                  : `Bloqueada (n = ${officialAssociation?.pairedMonths ?? 0}m)`}
              </dd>
              <dd className="text-xs text-slate-700">
                Sensibilidade: {officialDiagnostics?.coverageSensitivity.map((s) => `${s.minCoveragePct}%:${s.spearman ?? "—"}`).join(" | ")}
              </dd>
            </div>
          </dl>

          {officialDiagnostics && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <p><strong>O que os dados NÃO permitem concluir:</strong> {dataset.inclusionCriteria.nonAdditiveWarning} {officialDiagnostics.multipleComparisonsNote}</p>
              <p className="mt-1"><strong>Limites do SUS &amp; DATASUS:</strong> {dataset.inclusionCriteria.unitOfAnalysis} {dataset.inclusionCriteria.dpocGroupingNote} {dataset.inclusionCriteria.provisionalDefinition}</p>
            </div>
          )}

          <div
            tabIndex={0}
            role="region"
            aria-label={`Tabela mensal oficial de internações (${groupMeta.label}) em Volta Redonda`}
            className="max-h-96 overflow-auto rounded-2xl border border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            <table className="w-full min-w-[34rem] border-collapse text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase tracking-wide text-slate-900">
                <tr>
                  <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Mês</th>
                  <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Internações (AIH)</th>
                  <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Taxa bruta / 100 mil hab.</th>
                  <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Pop. IBGE (ano)</th>
                  <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-black">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {[...officialRows].reverse().map((row) => {
                  const rate = row.cases !== null && row.pop > 0 ? (row.cases / row.pop) * 100000 : null;
                  return (
                    <tr key={row.month}>
                      <th scope="row" className="px-3 py-2 font-bold text-slate-950">{row.month}</th>
                      <td className="px-3 py-2 text-slate-900">
                        {row.cases !== null ? fmtInt.format(row.cases) : row.suppressed ? "Suprimido (< 5 ou complementar)" : "Ausente"}
                      </td>
                      <td className="px-3 py-2 text-slate-900">
                        {rate !== null ? fmt1.format(rate) : "—"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{fmtInt.format(row.pop)}</td>
                      <td className="px-3 py-2 text-xs font-semibold text-slate-800">
                        {row.status === "consolidated" ? "Consolidado" : "Provisório"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          {datasetError
            ? "Série epidemiológica oficial indisponível nesta sessão offline; a calculadora local e o carregamento manual de CSV continuam disponíveis abaixo."
            : "Carregando série oficial do SIH/SUS para Volta Redonda…"}
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        {DATASUS_OFFICIAL_PREPARATION_CATALOG.map((entry) => (
          <article key={entry.source} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800">
            <h3 className="text-sm font-black text-slate-950">{entry.source} — {entry.officialName}</h3>
            <p><strong>Granularidade:</strong> {entry.availableGranularity}</p>
            <p><strong>Viés / confundidor:</strong> {entry.keyBiasOrConfounder}</p>
            <p><strong>Privacidade:</strong> {entry.privacyRule}</p>
          </article>
        ))}
      </div>

      <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800">
        <h3 className="text-sm font-black text-slate-950">
          Denominadores etários oficiais de Volta Redonda (IBGE Censo 2022)
        </h3>
        {ageDenom ? (
          <>
            <dl className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs font-bold text-slate-700">Universo etário ({ageDenom.neighborhoodCount} bairros)</dt>
                <dd className="font-black text-slate-950">{fmtInt.format(ageDenom.ageUniverseTotal)} hab.</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-slate-700">Crianças (0–4 anos)</dt>
                <dd className="font-black text-slate-950">{fmtInt.format(ageDenom.children0to4)}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-slate-700">População (5–59 anos)</dt>
                <dd className="font-black text-slate-950">{fmtInt.format(ageDenom.age5to59)}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-slate-700">Idosos (60+ anos)</dt>
                <dd className="font-black text-slate-950">{fmtInt.format(ageDenom.age60Plus)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-slate-700">{ageDenom.note}</p>
          </>
        ) : (
          <p className="mt-1 text-slate-700">
            {ageDenomError
              ? "Perfil etário complementar indisponível nesta sessão offline; usando total municipal de referência (261.563 hab.)."
              : "Carregando denominadores oficiais do IBGE Censo 2022…"}
          </p>
        )}
      </article>

      <details className="rounded-2xl border border-slate-300 bg-white p-4">
        <summary className="cursor-pointer text-sm font-black text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
          Analisar CSV agregado personalizado em memória (`month,cases`) e taxa padronizada OMS
        </summary>
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-source">
              Fonte DATASUS
              <select id="health32-source" value={source} onChange={(e) => setSource(e.target.value as DatasusSourceId)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950">
                <option value="SIH_SUS">SIH/SUS (Internações)</option>
                <option value="SIM">SIM (Mortalidade)</option>
                <option value="CNES">CNES (Capacidade)</option>
                <option value="ESUS_APS">e-SUS APS</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-icd10">
              Agrupamento CID-10
              <input id="health32-icd10" value={icd10} maxLength={40} onChange={(e) => setIcd10(e.target.value)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950" />
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-location">
              Base territorial
              <select id="health32-location" value={locationBasis} onChange={(e) => setLocationBasis(e.target.value as HealthLocationBasis)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950">
                <option value="residence_municipality">Residência (MUN_RES)</option>
                <option value="attendance_municipality">Atendimento (MUN_MOV — bloqueado)</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-metric">
              Indicador ambiental
              <select id="health32-metric" value={envMetric} onChange={(e) => setEnvMetric(e.target.value as "who_exceedance_days" | "max_hourly_value")} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950">
                <option value="who_exceedance_days">Dias acima da diretriz OMS</option>
                <option value="max_hourly_value">Pico horário mensal (µg/m³)</option>
              </select>
            </label>
          </div>

          <fieldset className="rounded-xl border border-slate-200 p-3">
            <legend className="px-1 text-xs font-bold text-slate-950">Confundidores documentados (mínimo: 2)</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CONFOUNDER_OPTIONS.map((item) => (
                <label key={item} className="flex min-h-11 items-center gap-2 text-xs text-slate-900">
                  <input
                    type="checkbox"
                    checked={confounders.includes(item)}
                    onChange={(e) => setConfounders((prev) => (e.target.checked ? [...prev, item] : prev.filter((x) => x !== item)))}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-csv-file">
              Carregar CSV agregado oficial (até 256 KB)
              <input id="health32-csv-file" type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void handleCsvUpload(f); }} className="min-h-11 max-w-full rounded-xl border border-slate-400 bg-white p-2 text-xs font-normal text-slate-950" />
            </label>
            <div className="flex items-end">
              <button type="button" onClick={() => { setCsvText(""); setUploadStatus("Conteúdo limpo da memória local."); }} className="min-h-11 rounded-xl border border-slate-600 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-950 underline underline-offset-2 hover:bg-slate-100">
                Limpar dados da memória
              </button>
            </div>
          </div>

          <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="health32-csv-text">
            Ou cole CSV agregado (`month,cases`)
            <textarea id="health32-csv-text" rows={3} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder={"month,cases\n2023-01,48\n2023-02,-"} className="rounded-xl border border-slate-400 bg-white p-3 font-mono text-xs font-normal text-slate-950" />
          </label>
          <p role="status" aria-live="polite" className="text-xs font-semibold text-slate-700">{uploadStatus}</p>

          {parsedCustom && customAssessment && (
            <div className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900">
              {customAssessment.blockingReasons.length > 0 ? (
                <p className="font-bold text-red-950">Bloqueado: {customAssessment.blockingReasons.join("; ")}</p>
              ) : customAssociation ? (
                <p className="font-bold">
                  Spearman (CSV próprio, lag {customAssociation.lagMonths}m):{" "}
                  {customAssociation.allowed && customAssociation.spearman !== null
                    ? `ρ = ${fmt3.format(customAssociation.spearman)} (n = ${customAssociation.pairedMonths}m)`
                    : `Bloqueada (${customAssociation.reasons.join("; ")}; mínimo ${MIN_PAIRED_MONTHS}m)`}
                </p>
              ) : null}
            </div>
          )}

          <div className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="std-0-4">
              Casos (0–4 anos · peso 8,86%)
              <input id="std-0-4" inputMode="numeric" value={cases0to4} onChange={(e) => setCases0to4(e.target.value)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-normal text-slate-950" />
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="std-5-59">
              Casos (5–59 anos · peso 79,59%)
              <input id="std-5-59" inputMode="numeric" value={cases5to59} onChange={(e) => setCases5to59(e.target.value)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-normal text-slate-950" />
            </label>
            <label className="grid gap-1 text-xs font-bold text-slate-950" htmlFor="std-60-plus">
              Casos (60+ anos · peso 11,55%)
              <input id="std-60-plus" inputMode="numeric" value={cases60Plus} onChange={(e) => setCases60Plus(e.target.value)} className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-normal text-slate-950" />
            </label>
          </div>
          {standardizedRate && (
            <p role="status" aria-live="polite" className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs font-semibold text-slate-950">
              {standardizedRate.ratePer100k !== null
                ? `Taxa padronizada direta (OMS 2000–2025): ${fmt2.format(standardizedRate.ratePer100k)} por 100 mil hab.`
                : `Não calculável: ${standardizedRate.reasons.join("; ")}.`}
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
