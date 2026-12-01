import { useEffect, useMemo, useState } from "react";
import { ATTENTION_EPISODES } from "../../data/air/attention-episodes-2020-2026";
import { PARTICULATE_TIMELINE } from "../../data/air/particulate-timeline-2020-2026";
import { buildMonthlyEnvironmentSeries } from "../../lib/healthEnvironmentIntegration";
import {
  buildNeighborhoodSocioenvironmentalProfiles,
  buildReproducibleAnalysisRecord,
  evaluateCrossDomainCompatibility,
  exportAnalysisRecordAsMarkdown,
  PRIORITY_RESEARCH_QUESTIONS,
  runIntegratedEnvironmentHealthAnalysis,
  type DomainIndicatorContract,
} from "../../lib/socioenvironmentalIntelligence";
import type { NeighborhoodAgeProfile, TerritoryAtlasRecord } from "../../lib/territorialComparison";

type SihKey = "resp_j00_j99" | "pneumonia_j12_j18" | "dpoc_j40_j44" | "asma_j45_j46" | "circ_i00_i99";

interface HealthPayload {
  extractedAt: string;
  latestSihProcessMonth: string;
  coverageSummary?: {
    firstMonth: string | null;
    lastMonth: string | null;
    calendarSpanMonths: number;
    reportedMonths: number;
    provisionalMonthsCount: number;
  };
  monthlySeries: Array<{
    month: string;
    status: "consolidated" | "provisional";
    sihHospitalizations: Record<SihKey, { value: number | null; suppressed: boolean }>;
  }>;
}

interface CnesPayload {
  extractedAt: string;
  summary: {
    totalFacilities: number;
    susOrPublicEstimated: number;
    ubsOrPostoCount: number;
    hospitalCount: number;
    upaOrProntoSocorroCount: number;
    georeferencedCount: number;
  };
  limitations: string[];
}

const DOMAIN_PRESETS: DomainIndicatorContract[] = [
  {
    id: "sih-sus-internacoes-vr",
    label: "SIH-SUS · Internações respiratórias (Município · Mensal 2020–2026)",
    domain: "saude-exposicao",
    temporalScale: "monthly",
    geographicScale: "municipality",
    methodologicalNature: "measured",
    populationScale: "sus_aih_events",
    periodStart: "2020-01",
    periodEnd: "2026-09",
    coveragePct: 100,
  },
  {
    id: "inea-pm10-retiro",
    label: "INEA · PM10 Estação Retiro (Estação Pontual · Mensal 2020–2026)",
    domain: "qualidade-ar",
    temporalScale: "monthly",
    geographicScale: "point_station",
    methodologicalNature: "measured",
    populationScale: "none",
    periodStart: "2020-01",
    periodEnd: "2026-09",
    coveragePct: 82,
  },
  {
    id: "ibge-atlas-bairros-2022",
    label: "IBGE Censo 2022 · Perfis dos 58 bairros (Bairro · Retrato 2022)",
    domain: "territorio-socioambiental",
    temporalScale: "census_snapshot",
    geographicScale: "neighborhood",
    methodologicalNature: "measured",
    populationScale: "residents_neighborhood",
    periodStart: "2022-01",
    periodEnd: "2022-12",
    coveragePct: 100,
  },
  {
    id: "cnes-estrutura-vr",
    label: "CNES/MS · Estrutura assistencial SUS (Município · Cadastro 2026)",
    domain: "saude-exposicao",
    temporalScale: "annual",
    geographicScale: "municipality",
    methodologicalNature: "measured",
    populationScale: "residents_municipality",
    periodStart: "2026-01",
    periodEnd: "2026-12",
    coveragePct: 100,
  },
];

const fmtInt = new Intl.NumberFormat("pt-BR");
const fmtMoney = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function SocioenvironmentalWorkbench() {
  const [questionId, setQuestionId] = useState(PRIORITY_RESEARCH_QUESTIONS[0].id);
  const [contractAId, setContractAId] = useState(DOMAIN_PRESETS[0].id);
  const [contractBId, setContractBId] = useState(DOMAIN_PRESETS[1].id);
  const [healthKey, setHealthKey] = useState<SihKey>("resp_j00_j99");
  const [pollutant, setPollutant] = useState<"PM10" | "PM2.5">("PM10");
  const [stationId, setStationId] = useState("69");
  const [onlyUnmonitored, setOnlyUnmonitored] = useState(true);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [healthData, setHealthData] = useState<HealthPayload | null>(null);
  const [cnesData, setCnesData] = useState<CnesPayload | null>(null);
  const [atlasNeighborhoods, setAtlasNeighborhoods] = useState<TerritoryAtlasRecord[]>([]);
  const [ageProfiles, setAgeProfiles] = useState<Record<string, NeighborhoodAgeProfile>>({});

  useEffect(() => {
    let active = true;
    fetch("/data/saude/volta-redonda-saude-coletiva.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j) setHealthData(j as HealthPayload);
      })
      .catch(() => {});

    fetch("/data/saude/volta-redonda-cnes-estrutura.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j) setCnesData(j as CnesPayload);
      })
      .catch(() => {});

    import("../../data/volta-redonda-atlas-integrado-2022.json")
      .then((mod) => {
        if (!active) return;
        const data = (mod.default ?? mod) as { neighborhoods?: TerritoryAtlasRecord[] };
        if (Array.isArray(data.neighborhoods)) setAtlasNeighborhoods(data.neighborhoods);
      })
      .catch(() => {});

    import("../../data/volta-redonda-bairros-2022.json")
      .then((mod) => {
        if (!active) return;
        const raw = (mod.default ?? mod) as { features?: Array<{ properties?: Record<string, unknown> }> };
        const map: Record<string, NeighborhoodAgeProfile> = {};
        for (const f of raw.features ?? []) {
          const p = f.properties;
          if (!p || typeof p.CD_BAIRRO !== "string") continue;
          const ageUniverse = Number(p.POP_TOTAL ?? 0);
          map[p.CD_BAIRRO] = {
            dwellings: Number(p.DOMICILIOS ?? 0),
            occupiedPrivateDwellings: Number(p.DOM_PART_OCUP ?? 0),
            ageUniverse,
            children0to4: Number(p.POP_0_4 ?? 0),
            age60Plus: Number(p.POP_60_MAIS ?? 0),
          };
        }
        setAgeProfiles(map);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const selectedQuestion = PRIORITY_RESEARCH_QUESTIONS.find((q) => q.id === questionId) ?? PRIORITY_RESEARCH_QUESTIONS[0];
  const contractA = DOMAIN_PRESETS.find((c) => c.id === contractAId) ?? DOMAIN_PRESETS[0];
  const contractB = DOMAIN_PRESETS.find((c) => c.id === contractBId) ?? DOMAIN_PRESETS[1];

  const compatibility = useMemo(
    () => evaluateCrossDomainCompatibility(contractA, contractB),
    [contractA, contractB]
  );

  const territorial = useMemo(
    () => buildNeighborhoodSocioenvironmentalProfiles(atlasNeighborhoods, ageProfiles),
    [atlasNeighborhoods, ageProfiles]
  );

  const visibleProfiles = useMemo(() => {
    const base = onlyUnmonitored ? territorial.profiles.filter((p) => p.monitoringGapFlag) : territorial.profiles;
    return base.slice(0, 12);
  }, [territorial.profiles, onlyUnmonitored]);

  const stationName = useMemo(() => {
    const found = PARTICULATE_TIMELINE.find((s) => s.station_id === stationId);
    return found?.station_name ?? `Estação ${stationId}`;
  }, [stationId]);

  const envHealth = useMemo(() => {
    if (!healthData) return null;
    const healthRows = healthData.monthlySeries.map((m) => ({
      month: m.month,
      cases: m.sihHospitalizations[healthKey].value,
      suppressed: m.sihHospitalizations[healthKey].suppressed,
    }));
    const envRows = buildMonthlyEnvironmentSeries(
      ATTENTION_EPISODES,
      stationId,
      pollutant,
      "who_exceedance_days"
    );
    return runIntegratedEnvironmentHealthAnalysis({
      healthRows,
      envRows,
      pollutant,
      healthGroupLabel: healthKey,
      stationName,
      minCoveragePct: 75,
    });
  }, [healthData, healthKey, stationId, pollutant, stationName]);

  function handleExport(format: "md" | "json") {
    const record = buildReproducibleAnalysisRecord({
      question: selectedQuestion.title,
      sources: [
        "DATASUS TabNet SIH/SUS Volta Redonda (2020-01 a 2026-09)",
        "IBGE Censo Demográfico 2022 (58 bairros)",
        "INEA Rede Automática de Qualidade do Ar (2020–2026)",
        "Ministério da Saúde API Dados Abertos CNES (330630)",
      ],
      parameters: {
        contractA: contractA.id,
        contractB: contractB.id,
        healthGroup: healthKey,
        pollutant,
        stationId,
        minCoveragePct: 75,
      },
      methodology: [
        "Validação executável de compatibilidade temporal, geográfica, metodológica e populacional.",
        "Perfis descritivos por bairro sem criação de índices compostos ou rankings arbitrários.",
        "Associação ecológica Spearman (defasagens 0–3m) com ajuste de Bonferroni (α = 0,0125) e exclusão de células suprimidas (< 5) sem conversão para zero.",
      ],
      compatibilityVerdict: compatibility.verdict,
      resultsSummary: [
        `Veredito de compatibilidade (${contractA.id} × ${contractB.id}): ${compatibility.verdict}.`,
        `Cobertura territorial de estações fixas INEA: ${territorial.monitoredNeighborhoodCount} de ${territorial.profiles.length} bairros com estação; ${territorial.unmonitoredNeighborhoodCount} sem estação fixa.`,
        cnesData
          ? `CNES Volta Redonda: ${cnesData.summary.totalFacilities} estabelecimentos (${cnesData.summary.susOrPublicEstimated} SUS/públicos; ${cnesData.summary.ubsOrPostoCount} UBS/Postos; ${cnesData.summary.hospitalCount} hospitais; ${cnesData.summary.upaOrProntoSocorroCount} UPA/PS).`
          : "CNES não carregado nesta sessão.",
        envHealth
          ? `Ambiente × Saúde (${pollutant} ${stationName} × ${healthKey}): status ${envHealth.status}; meses suprimidos excluídos=${envHealth.suppressedMonthsExcluded}, ausentes=${envHealth.missingMonthsExcluded}.`
          : "Análise Ambiente × Saúde aguardando dataset local.",
      ],
      limitations: [
        ...compatibility.reasons,
        "Dados municipais do SIH-SUS representam AIH aprovadas/pagas pelo SUS e não podem ser atribuídos a bairros individuais.",
        "SIM (mortalidade) e SIH circulatório por faixa etária permanecem marcados como indisponíveis por timeout no TabNet.",
      ],
      counterevidence: [
        "Coincidência sazonal entre meses secos de inverno e circulação viral respiratória pode produzir correlações espúrias.",
        "Estações pontuais não representam exposição individual nem concentração uniforme em todo o município.",
      ],
      alternativeHypotheses: envHealth?.alternativeExplanations ?? [
        "Variações de oferta hospitalar e circulação viral respiratória explicam parte substancial da sazonalidade.",
      ],
      datasetVersions: [
        {
          id: "volta-redonda-saude-coletiva.json",
          versionOrPeriod: `${healthData?.coverageSummary?.firstMonth ?? "2020-01"}..${healthData?.coverageSummary?.lastMonth ?? "2026-09"}`,
          reference: healthData?.extractedAt ?? "local",
        },
        {
          id: "volta-redonda-cnes-estrutura.json",
          versionOrPeriod: `${cnesData?.summary.totalFacilities ?? 0} estabelecimentos`,
          reference: cnesData?.extractedAt ?? "local",
        },
      ],
    });

    const content = format === "md" ? exportAnalysisRecordAsMarkdown(record) : JSON.stringify(record, null, 2);
    const mime = format === "md" ? "text/markdown;charset=utf-8" : "application/json;charset=utf-8";
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${record.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setExportStatus(`Registro reproduzível exportado localmente como ${record.id}.${format} (rascunho não publicado).`);
  }

  return (
    <section
      aria-labelledby="semear33-workbench-heading"
      className="min-w-0 space-y-6 rounded-3xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          SEMEAR 3.3 · Inteligência Socioambiental Integrada
        </p>
        <h2 id="semear33-workbench-heading" className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Bancada Científica Integrada (Território × Ambiente × Saúde Coletiva)
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
          Cruza contratos executáveis de compatibilidade entre domínios, perfis socioambientais dos 58 bairros (IBGE 2022), estrutura assistencial (CNES/MS) e séries reais 2020–2026 (INEA + SIH-SUS), exportando sínteses reproduzíveis sem publicação automática.
        </p>
      </div>

      {/* 1. Perguntas prioritárias */}
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <label htmlFor="semear33-question" className="block text-xs font-bold uppercase tracking-wide text-slate-900">
          1. Pergunta investigativa prioritária
        </label>
        <select
          id="semear33-question"
          value={questionId}
          onChange={(e) => setQuestionId(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-950"
        >
          {PRIORITY_RESEARCH_QUESTIONS.map((q) => (
            <option key={q.id} value={q.id}>{q.title}</option>
          ))}
        </select>
        <p className="text-sm text-slate-800">{selectedQuestion.guidance}</p>
      </div>

      {/* 2. Contrato executável de compatibilidade */}
      <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
        <h3 className="text-base font-black text-slate-950">2. Contrato executável de compatibilidade entre domínios</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-bold text-slate-900" htmlFor="semear33-contract-a">
            Domínio / série A
            <select
              id="semear33-contract-a"
              value={contractAId}
              onChange={(e) => setContractAId(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950"
            >
              {DOMAIN_PRESETS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold text-slate-900" htmlFor="semear33-contract-b">
            Domínio / série B
            <select
              id="semear33-contract-b"
              value={contractBId}
              onChange={(e) => setContractBId(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-950"
            >
              {DOMAIN_PRESETS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-3 text-sm ${
            compatibility.verdict === "blocked"
              ? "border-rose-300 bg-rose-50 text-rose-950"
              : compatibility.verdict === "exploratory"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-emerald-300 bg-emerald-50 text-emerald-950"
          }`}
        >
          <p className="font-black uppercase tracking-wide">
            Veredito: {compatibility.verdict === "blocked" ? "Bloqueado cientificamente" : compatibility.verdict === "exploratory" ? "Exploratório (não causal)" : "Compatibilidade direta válida"}
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {compatibility.reasons.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
          <p className="mt-2 text-xs font-bold">Salvaguardas obrigatórias:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
            {compatibility.requiredSafeguards.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      </div>

      {/* 3. Desigualdades territoriais + lacunas de monitoramento + CNES */}
      <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-950">3. Desigualdades territoriais, lacunas de monitoramento e rede CNES</h3>
          <label className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-slate-900">
            <input
              type="checkbox"
              checked={onlyUnmonitored}
              onChange={(e) => setOnlyUnmonitored(e.target.checked)}
              className="h-4 w-4"
            />
            Destacar bairros sem estação fixa INEA ({territorial.unmonitoredNeighborhoodCount}/{territorial.profiles.length})
          </label>
        </div>

        {cnesData && (
          <dl className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
            <div>
              <dt className="font-bold text-slate-700">Estabelecimentos CNES</dt>
              <dd className="text-base font-black text-slate-950">{fmtInt.format(cnesData.summary.totalFacilities)}</dd>
            </div>
            <div>
              <dt className="font-bold text-slate-700">Atendimento SUS / Público</dt>
              <dd className="text-base font-black text-slate-950">{fmtInt.format(cnesData.summary.susOrPublicEstimated)}</dd>
            </div>
            <div>
              <dt className="font-bold text-slate-700">UBS / UBSF / Postos</dt>
              <dd className="text-base font-black text-slate-950">{fmtInt.format(cnesData.summary.ubsOrPostoCount)}</dd>
            </div>
            <div>
              <dt className="font-bold text-slate-700">Hospitais / UPA-PS</dt>
              <dd className="text-base font-black text-slate-950">{cnesData.summary.hospitalCount} / {cnesData.summary.upaOrProntoSocorroCount}</dd>
            </div>
          </dl>
        )}

        <p className="text-xs text-slate-700">{territorial.methodologicalNote}</p>

        <div
          className="overflow-x-auto rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
          tabIndex={0}
          role="region"
          aria-label="Tabela de perfis socioambientais dos bairros de Volta Redonda"
        >
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-slate-900">
                <th className="p-2">Bairro (IBGE 2022)</th>
                <th className="p-2">Pop.</th>
                <th className="p-2">Renda med.</th>
                <th className="p-2">Esgoto</th>
                <th className="p-2">Sem árv.</th>
                <th className="p-2">60+ anos</th>
                <th className="p-2">Estação INEA</th>
              </tr>
            </thead>
            <tbody>
              {visibleProfiles.map((p) => (
                <tr key={p.code} className="border-b border-slate-200">
                  <td className="p-2 font-bold text-slate-950">{p.name}</td>
                  <td className="p-2">{p.population !== null ? fmtInt.format(p.population) : "—"}</td>
                  <td className="p-2">{p.incomeMedianBRL !== null ? fmtMoney.format(p.incomeMedianBRL) : "—"}</td>
                  <td className="p-2">{p.sewerNetworkPct !== null ? `${p.sewerNetworkPct}%` : "—"}</td>
                  <td className="p-2">{p.noTreesPct !== null ? `${p.noTreesPct}%` : "—"}</td>
                  <td className="p-2">{p.elderly60PlusPct !== null ? `${p.elderly60PlusPct}%` : "—"}</td>
                  <td className="p-2">{p.hasOfficialAirStation ? p.stationNames.join(", ") : "Sem estação fixa"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Ambiente × Saúde 2020–2026 com Bonferroni e confundidores */}
      <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
        <h3 className="text-base font-black text-slate-950">4. Ambiente × Saúde (2020–2026) · Defasagens e múltiplas comparações</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-xs font-bold text-slate-900" htmlFor="semear33-health-key">
            Grupo CID-10 (SIH-SUS)
            <select
              id="semear33-health-key"
              value={healthKey}
              onChange={(e) => setHealthKey(e.target.value as SihKey)}
              className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-950"
            >
              <option value="resp_j00_j99">Respiratórias (J00–J99)</option>
              <option value="pneumonia_j12_j18">Pneumonias (J12–J18)</option>
              <option value="dpoc_j40_j44">DPOC/Bronquite (J40–J44)</option>
              <option value="asma_j45_j46">Asma (J45–J46)</option>
              <option value="circ_i00_i99">Circulatórias (I00–I99)</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold text-slate-900" htmlFor="semear33-station">
            Estação INEA
            <select
              id="semear33-station"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-950"
            >
              <option value="69">VR - Belmonte (69)</option>
              <option value="70">VR - Retiro (70)</option>
              <option value="71">VR - Santa Cecília (71)</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold text-slate-900" htmlFor="semear33-pollutant">
            Poluente
            <select
              id="semear33-pollutant"
              value={pollutant}
              onChange={(e) => setPollutant(e.target.value as "PM10" | "PM2.5")}
              className="min-h-11 rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-950"
            >
              <option value="PM10">PM10</option>
              <option value="PM2.5">PM2.5</option>
            </select>
          </label>
        </div>

        {envHealth && (
          <div className="space-y-2 text-xs">
            <p className="font-bold text-slate-900">
              Status: {envHealth.status === "blocked" ? "Bloqueado" : "Exploratório calculado"} · Suprimidos excluídos: {envHealth.suppressedMonthsExcluded} · Ausentes: {envHealth.missingMonthsExcluded} · Autocorr. lag-1 saúde: {envHealth.healthAutocorrLag1.r1 ?? "—"} · ambiente: {envHealth.envAutocorrLag1.r1 ?? "—"}
            </p>
            {envHealth.status === "blocked" ? (
              <p className="rounded-lg border border-rose-300 bg-rose-50 p-2 text-rose-950">{envHealth.blockReasons.join(" ")}</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-4">
                {envHealth.lagResults.map((l) => (
                  <div key={l.lagMonths} className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <p className="font-black text-slate-950">Lag {l.lagMonths}m (n={l.validPairs})</p>
                    <p>Spearman ρ: <strong>{l.spearmanRho ?? "—"}</strong></p>
                    <p>p aprox.: {l.approximateTwoSidedP ?? "—"} (Bonf. ≤ {l.bonferroniThreshold})</p>
                  </div>
                ))}
              </div>
            )}
            <p className="text-slate-700">{envHealth.causalDisclaimer}</p>
          </div>
        )}
      </div>

      {/* 5. Exportação reproduzível */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => handleExport("md")}
          className="min-h-11 rounded-xl bg-emerald-900 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
        >
          Exportar registro reproduzível (.md)
        </button>
        <button
          type="button"
          onClick={() => handleExport("json")}
          className="min-h-11 rounded-xl border border-slate-500 bg-white px-4 py-2 text-sm font-bold text-slate-950 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Exportar registro reproduzível (.json)
        </button>
        {exportStatus && (
          <p role="status" aria-live="polite" className="text-xs font-semibold text-emerald-900">
            {exportStatus}
          </p>
        )}
      </div>
    </section>
  );
}
