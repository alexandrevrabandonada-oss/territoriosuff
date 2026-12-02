import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";

const CollectiveHealthWorkbench = lazy(() =>
  import("../components/health/CollectiveHealthWorkbench").then((m) => ({
    default: m.CollectiveHealthWorkbench
  }))
);

type SaudeTabKey = "panorama" | "internacoes" | "rede" | "especializada" | "metodologia";

const TABS: Array<{ key: SaudeTabKey; label: string }> = [
  { key: "panorama", label: "Panorama" },
  { key: "internacoes", label: "Internações" },
  { key: "rede", label: "Rede assistencial (CNES)" },
  { key: "especializada", label: "Ambiente e saúde (análise)" },
  { key: "metodologia", label: "Fontes e metodologia" }
];

type GroupKey = "resp_j00_j99" | "pneumonia_j12_j18" | "dpoc_j40_j44" | "asma_j45_j46" | "circ_i00_i99";

const GROUP_OPTIONS: Array<{ key: GroupKey; label: string; plainNote: string }> = [
  {
    key: "resp_j00_j99",
    label: "Doenças respiratórias (totais)",
    plainNote: "Conjunto das internações hospitalares por causas respiratórias (Capítulo X da CID-10)."
  },
  {
    key: "pneumonia_j12_j18",
    label: "Pneumonias",
    plainNote: "Internações hospitalares por pneumonias em residentes de Volta Redonda."
  },
  {
    key: "asma_j45_j46",
    label: "Asma e estado de mal asmático",
    plainNote: "Internações hospitalares por asma; meses com menos de 5 casos são suprimidos para privacidade."
  },
  {
    key: "dpoc_j40_j44",
    label: "DPOC e bronquite crônica",
    plainNote: "Doenças pulmonares obstrutivas crônicas; possui supressão primária e complementar."
  },
  {
    key: "circ_i00_i99",
    label: "Doenças do aparelho circulatório",
    plainNote: "Internações hospitalares cardiovasculares (Capítulo IX da CID-10) como referência clínica."
  }
];

interface SihCell {
  value: number | null;
  suppressed: boolean;
  suppressionReason: string;
}

interface SihMonthEntry {
  month: string;
  status: "consolidated" | "provisional" | string;
  sihHospitalizations: Record<GroupKey, SihCell>;
}

interface HealthDataset {
  latestSihProcessMonth?: string;
  revisionNote?: string;
  coverageSummary?: {
    firstMonth: string;
    lastMonth: string;
    reportedMonths: number;
    calendarSpanMonths: number;
  };
  monthlySeries: SihMonthEntry[];
}

interface CnesStructure {
  extractedAt?: string;
  summary?: {
    totalFacilities: number;
    activeFacilities: number;
    disabledFacilities: number;
    publicAdministrationCount: number;
    susOrPublicEstimated: number;
    ubsOrPostoCount: number;
    hospitalCount: number;
    upaOrProntoSocorroCount: number;
    isolatedClinicCount: number;
  };
  byType?: Array<{
    code: number;
    label: string;
    total: number;
    active: number;
    publicAdmin: number;
    susAmbulatoryDeclared: number;
  }>;
  byNeighborhood?: Array<{
    neighborhood: string;
    totalFacilities: number;
    publicAdmin: number;
    susAmbulatoryDeclared: number;
    ubsOrPosto: number;
    hospitalOrUrgency: number;
  }>;
}

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtDec = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function SaudePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, buildContextualLink } = usePortalContext();

  const rawTab = searchParams.get("aba");
  const initialTab: SaudeTabKey = TABS.some((t) => t.key === rawTab)
    ? (rawTab as SaudeTabKey)
    : "panorama";
  const [activeTab, setActiveTab] = useState<SaudeTabKey>(initialTab);
  const [selectedGroup, setSelectedGroup] = useState<GroupKey>("resp_j00_j99");
  const [healthData, setHealthData] = useState<HealthDataset | null>(null);
  const [cnesData, setCnesData] = useState<CnesStructure | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get("aba");
    if (paramTab && TABS.some((t) => t.key === paramTab)) {
      setActiveTab(paramTab as SaudeTabKey);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/data/saude/volta-redonda-saude-coletiva.json").then((r) => (r.ok ? r.json() : null)),
      fetch("/data/saude/volta-redonda-cnes-estrutura.json").then((r) => (r.ok ? r.json() : null))
    ])
      .then(([sih, cnes]: [HealthDataset | null, CnesStructure | null]) => {
        if (!active) return;
        if (sih) setHealthData(sih);
        if (cnes) setCnesData(cnes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function selectTab(next: SaudeTabKey) {
    setActiveTab(next);
    const updated = new URLSearchParams(searchParams);
    updated.set("aba", next);
    setSearchParams(updated, { replace: false });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = TABS[(idx + 1) % TABS.length].key;
      selectTab(next);
      document.getElementById(`saude-tab-${next}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length].key;
      selectTab(prev);
      document.getElementById(`saude-tab-${prev}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      selectTab(TABS[0].key);
      document.getElementById(`saude-tab-${TABS[0].key}`)?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = TABS[TABS.length - 1].key;
      selectTab(last);
      document.getElementById(`saude-tab-${last}`)?.focus();
    }
  }

  const seriesSummary = useMemo(() => {
    const rows = healthData?.monthlySeries || [];
    const valid = rows
      .map((m) => ({
        month: m.month,
        status: m.status,
        cell: m.sihHospitalizations?.[selectedGroup]
      }))
      .filter((r) => r.cell && !r.cell.suppressed && typeof r.cell.value === "number");
    const total = valid.reduce((acc, r) => acc + (r.cell?.value ?? 0), 0);
    const mean = valid.length > 0 ? total / valid.length : null;
    const peak = valid.reduce<{ month: string; value: number } | null>((best, cur) => {
      const val = cur.cell?.value ?? 0;
      if (!best || val > best.value) return { month: cur.month, value: val };
      return best;
    }, null);
    const suppressedCount = rows.filter((m) => m.sihHospitalizations?.[selectedGroup]?.suppressed).length;
    const provisionalCount = rows.filter((m) => m.status === "provisional").length;
    const maxVal = Math.max(1, ...valid.map((v) => v.cell?.value ?? 0));
    return { rows, valid, total, mean, peak, suppressedCount, provisionalCount, maxVal };
  }, [healthData, selectedGroup]);

  const groupInfo = GROUP_OPTIONS.find((g) => g.key === selectedGroup) ?? GROUP_OPTIONS[0];

  return (
    <PortalPageShell aria-labelledby="saude-title" className="space-y-5 pb-10">
      {/* Cabeçalho compacto com distinção MUN_RES vs MUN_MOV */}
      <header className="atlas-panel atlas-accent-saude p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-teal-800">Área 3 · Observatório de Saúde Coletiva</p>
            <h1 id="saude-title" className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
              Saúde coletiva em Volta Redonda
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-700">
              Internações hospitalares pelo SUS de <strong>residentes em Volta Redonda</strong> (
              <GlossaryTerm term="SIH-SUS" expandFirst />) entre 2020 e 2026, e estrutura da rede assistencial (
              <GlossaryTerm term="CNES" />).
            </p>
          </div>
          <a
            href="/data/saude/volta-redonda-saude-coletiva.json"
            download
            className="atlas-action-link shrink-0"
          >
            Baixar série SIH-SUS (JSON)
          </a>
        </div>

        <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs leading-relaxed text-amber-950">
          <strong>Escala municipal por residência:</strong> os registros contabilizam apenas{" "}
          <strong>moradores de Volta Redonda (município de residência)</strong>, sem misturar atendimentos de outros
          municípios vizinhos, e <strong>não são atribuídos a bairros individuais</strong>
          {context.bairro ? ` (incluindo ${context.bairro})` : ""}.
        </p>
      </header>

      {/* Abas exploratórias */}
      <div role="tablist" aria-label="Modos de exploração de saúde coletiva" className="atlas-tablist">
        {TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`saude-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`saude-panel-${tab.key}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectTab(tab.key)}
              onKeyDown={(event) => onTabKeyDown(event, idx)}
              className={`atlas-tab ${isSelected ? "atlas-tab-active" : ""}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Painel ativo */}
      <div id={`saude-panel-${activeTab}`} role="tabpanel" aria-labelledby={`saude-tab-${activeTab}`} className="space-y-4">
        {activeTab === "panorama" && (
          <div className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="atlas-kpi">
                <dt className="text-xs font-semibold text-slate-600">Internações acumuladas (2020–2026)</dt>
                <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                  {healthData ? `${fmtInt.format(seriesSummary.total)} AIH` : "Carregando…"}
                </dd>
                <dd className="text-[11px] text-slate-600">
                  {groupInfo.label} · residentes em Volta Redonda
                </dd>
              </div>
              <div className="atlas-kpi">
                <dt className="text-xs font-semibold text-slate-600">Média mensal e pico histórico</dt>
                <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                  {seriesSummary.mean !== null ? `${fmtDec.format(seriesSummary.mean)} / mês` : "—"}
                </dd>
                <dd className="semear-num text-[11px] text-slate-600">
                  {seriesSummary.peak ? `Pico: ${seriesSummary.peak.month} (${seriesSummary.peak.value} AIH)` : "—"}
                </dd>
              </div>
              <div className="atlas-kpi">
                <dt className="text-xs font-semibold text-slate-600">Cobertura temporal da série</dt>
                <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                  {healthData?.coverageSummary
                    ? `${healthData.coverageSummary.reportedMonths}/${healthData.coverageSummary.calendarSpanMonths} meses`
                    : "81/81 meses"}
                </dd>
                <dd className="text-[11px] text-slate-600">
                  {healthData?.coverageSummary
                    ? `${healthData.coverageSummary.firstMonth} a ${healthData.coverageSummary.lastMonth} (${seriesSummary.provisionalCount} provisórios)`
                    : "Janeiro de 2020 a setembro de 2026"}
                </dd>
              </div>
              <div className="atlas-kpi">
                <dt className="text-xs font-semibold text-slate-600">Rede assistencial (CNES v2)</dt>
                <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                  {cnesData?.summary ? `${fmtInt.format(cnesData.summary.activeFacilities)} ativos` : "1.119 ativos"}
                </dd>
                <dd className="semear-num text-[11px] text-slate-600">
                  {cnesData?.summary
                    ? `${cnesData.summary.publicAdministrationCount} públicos · ${cnesData.summary.ubsOrPostoCount} UBS/postos · ${cnesData.summary.hospitalCount} hospitais`
                    : "Administração pública e conveniada"}
                </dd>
              </div>
            </dl>

            {/* Gráfico SVG acessível da série histórica (2020-2026) */}
            <section className="atlas-panel p-5" aria-labelledby="saude-chart-title">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 id="saude-chart-title" className="text-lg font-black text-slate-900">
                    Evolução mensal: {groupInfo.label} (2020–2026)
                  </h2>
                  <p className="text-xs text-slate-600">
                    {groupInfo.plainNote} Barras em destaque âmbar indicam meses ainda provisórios sujeitos a revisão do DATASUS.
                  </p>
                </div>
                <button type="button" onClick={() => selectTab("internacoes")} className="atlas-action-link shrink-0">
                  Filtrar agravos e ver tabela →
                </button>
              </div>

              {seriesSummary.rows.length > 0 ? (
                <div className="mt-4">
                  <svg
                    role="img"
                    aria-label={`Gráfico mensal de ${groupInfo.label} em residentes de Volta Redonda entre 2020 e 2026`}
                    viewBox="0 0 810 180"
                    className="h-44 w-full rounded-md border border-slate-200 bg-slate-50 p-2"
                  >
                    {seriesSummary.rows.map((entry, idx) => {
                      const cell = entry.sihHospitalizations?.[selectedGroup];
                      const val = cell && !cell.suppressed && typeof cell.value === "number" ? cell.value : 0;
                      const height = Math.round((val / seriesSummary.maxVal) * 140);
                      const isProv = entry.status === "provisional";
                      const x = idx * 10 + 2;
                      const y = 155 - height;
                      return (
                        <rect
                          key={entry.month}
                          x={x}
                          y={cell?.suppressed ? 148 : y}
                          width={7}
                          height={cell?.suppressed ? 7 : Math.max(2, height)}
                          fill={cell?.suppressed ? "#94a3b8" : isProv ? "#b45309" : "#0f766e"}
                          rx={1}
                        >
                          <title>
                            {entry.month}:{" "}
                            {cell?.suppressed ? "Suprimido (< 5 casos / privacidade)" : `${val} internações`} (
                            {isProv ? "provisório" : "consolidado"})
                          </title>
                        </rect>
                      );
                    })}
                    <line x1="0" y1="156" x2="810" y2="156" stroke="#cbd5e1" strokeWidth="1" />
                    <text x="6" y="172" fontSize="10" fill="#334155">2020-01</text>
                    <text x="240" y="172" fontSize="10" fill="#334155">2022-01</text>
                    <text x="480" y="172" fontSize="10" fill="#334155">2024-01</text>
                    <text x="748" y="172" fontSize="10" fill="#334155">2026-09</text>
                  </svg>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-3 w-3 rounded-sm bg-[#0f766e]" aria-hidden="true" />
                      Consolidado
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-3 w-3 rounded-sm bg-[#b45309]" aria-hidden="true" />
                      Provisório (em atualização no SUS)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-3 w-3 rounded-sm bg-[#94a3b8]" aria-hidden="true" />
                      Suprimido por privacidade
                    </span>
                  </div>
                </div>
              ) : (
                <LoadingCard message="Carregando série mensal SIH-SUS..." />
              )}
            </section>
          </div>
        )}

        {activeTab === "internacoes" && (
          <section className="atlas-panel p-5 space-y-4" aria-labelledby="internacoes-heading">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="internacoes-heading" className="text-lg font-black text-slate-900">
                  Série mensal de internações (<GlossaryTerm term="AIH" /> · residentes em Volta Redonda)
                </h2>
                <p className="text-xs text-slate-600">{groupInfo.plainNote}</p>
              </div>
              <div>
                <label htmlFor="saude-agravo-select" className="block text-xs font-bold text-slate-700">
                  Escolha o tipo de internação:
                </label>
                <select
                  id="saude-agravo-select"
                  value={selectedGroup}
                  onChange={(e) => setSelectedGroup(e.target.value as GroupKey)}
                  className="mt-1 min-h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
                >
                  {GROUP_OPTIONS.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label={`Tabela mensal de ${groupInfo.label} (2020 a 2026)`}
              className="max-h-96 overflow-x-auto overflow-y-auto rounded-lg border border-slate-300"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-900">
                  <tr>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Mês</th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">
                      Internações de residentes (AIH)
                    </th>
                    <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Situação do registro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {[...seriesSummary.rows].reverse().map((row) => {
                    const cell = row.sihHospitalizations?.[selectedGroup];
                    const isSup = cell?.suppressed;
                    return (
                      <tr key={row.month}>
                        <th scope="row" className="semear-num px-3 py-2 font-bold text-slate-900">
                          {row.month}
                        </th>
                        <td className="semear-num px-3 py-2 text-slate-800">
                          {isSup
                            ? "Suprimido (< 5 ou complementar)"
                            : typeof cell?.value === "number"
                              ? fmtInt.format(cell.value)
                              : "Dado ausente"}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {row.status === "provisional" ? "Provisório (sujeito a revisão)" : "Consolidado"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "rede" && (
          <section className="atlas-panel p-5 space-y-5" aria-labelledby="rede-cnes-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="rede-cnes-heading" className="text-lg font-black text-slate-900">
                  Estrutura da rede assistencial de Volta Redonda (<GlossaryTerm term="CNES" />)
                </h2>
                <p className="text-xs text-slate-600">
                  Retrato institucional dos estabelecimentos cadastrados no Ministério da Saúde (sem monitoramento de fila ou lotação).
                </p>
              </div>
              <a
                href="/data/saude/volta-redonda-cnes-estrutura.json"
                download
                className="atlas-action-link"
              >
                Baixar base CNES (JSON)
              </a>
            </div>

            {cnesData?.byType && (
              <div
                tabIndex={0}
                role="region"
                aria-label="Distribuição por tipo de estabelecimento no CNES"
                className="overflow-x-auto rounded-lg border border-slate-300"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-100 text-slate-900">
                    <tr>
                      <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Tipo de estabelecimento</th>
                      <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Total</th>
                      <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Ativos</th>
                      <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Admin. pública</th>
                      <th scope="col" className="border-b border-slate-300 px-3 py-2.5 font-bold">Atende SUS ambul.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {cnesData.byType.slice(0, 10).map((t) => (
                      <tr key={t.code}>
                        <th scope="row" className="px-3 py-2 font-bold text-slate-900">{t.label}</th>
                        <td className="semear-num px-3 py-2">{fmtInt.format(t.total)}</td>
                        <td className="semear-num px-3 py-2">{fmtInt.format(t.active)}</td>
                        <td className="semear-num px-3 py-2">{fmtInt.format(t.publicAdmin)}</td>
                        <td className="semear-num px-3 py-2">{fmtInt.format(t.susAmbulatoryDeclared)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {cnesData?.byNeighborhood && (
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Bairros com maior concentração de estabelecimentos (clique para abrir o perfil do bairro)
                </h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {cnesData.byNeighborhood.slice(0, 9).map((b) => (
                    <Link
                      key={b.neighborhood}
                      to={`/territorios?bairro=${encodeURIComponent(b.neighborhood)}&tema=territorio`}
                      className="semear-card semear-card-interactive block p-3 text-xs no-underline"
                    >
                      <strong className="block text-slate-900">{b.neighborhood}</strong>
                      <span className="semear-num text-slate-700">
                        {b.totalFacilities} total · {b.publicAdmin} públicos · {b.ubsOrPosto} UBS/posto
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === "especializada" && (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs text-slate-700">
              <strong>Análise epidemiológica especializada:</strong> ferramenta para pesquisadores e controle social
              explorarem agrupamentos <GlossaryTerm term="CID-10" />, defasagens mensais (lag 0–3), correlações
              ecológicas de Spearman sob contrato de cobertura mínima (≥ 75%), taxas padronizadas por idade e upload local CSV.
            </div>
            <Suspense fallback={<LoadingCard message="Carregando painel especializado de saúde coletiva..." />}>
              <CollectiveHealthWorkbench />
            </Suspense>
          </div>
        )}

        {activeTab === "metodologia" && (
          <section className="atlas-panel p-5 space-y-4 text-sm leading-relaxed text-slate-800" aria-labelledby="saude-met-title">
            <h2 id="saude-met-title" className="text-lg font-black text-slate-900">
              Fontes oficiais, critério de residência e privacidade estatística
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-black text-slate-900">Residência (MUN_RES) vs. Atendimento (MUN_MOV)</h3>
                <p className="mt-1.5 text-xs text-slate-700">
                  Volta Redonda é polo hospitalar regional no Médio Paraíba e recebe pacientes de cidades vizinhas. Para
                  não distorcer a leitura epidemiológica com fluxos intermunicipais, o SEMEAR utiliza estritamente
                  registros filtrados por <strong>município de residência (Volta Redonda · IBGE 3306305)</strong>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-black text-slate-900">Supressão primária, complementar e meses provisórios</h3>
                <p className="mt-1.5 text-xs text-slate-700">
                  Células mensais com 1 a 4 internações recebem supressão primária, e séries que permitem recomposição
                  por subtração recebem supressão complementar. Meses recentes com processamento ainda em aberto no
                  DATASUS permanecem sinalizados como <strong>provisórios</strong>.
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600">
              Nota de revisão oficial: {healthData?.revisionNote || "Série mensal de 81 meses (2020-01 a 2026-09)."}
            </p>
          </section>
        )}

        <ContextualExplainer
          limitation="Internações hospitalares do SUS refletem residentes em Volta Redonda atendidos na rede pública/conveniada (escala municipal). Não substituem diagnóstico médico, não incluem rede privada não conveniada e não devem ser atribuídas a bairros individuais."
          meaning={
            <p>
              Acompanhar a série de 2020 a 2026 ajuda a enxergar picos sazonais de doenças respiratórias (especialmente no
              outono e inverno) e a distribuição física da rede pública e conveniada de saúde no município.
            </p>
          }
          calculation={
            <p>
              Contagem mensal de <GlossaryTerm term="AIH" /> aprovadas para residentes do código IBGE 3306305, agrupadas
              por capítulos da <GlossaryTerm term="CID-10" />, com proteção estatística para contagens &lt; 5.
            </p>
          }
          sources={
            <p>
              DATASUS / Ministério da Saúde (<GlossaryTerm term="SIH-SUS" /> · competências 2020-01 a 2026-09) e
              Cadastro Nacional de Estabelecimentos de Saúde (<GlossaryTerm term="CNES" /> v2).
            </p>
          }
          downloadHref="/data/saude/volta-redonda-saude-coletiva.json"
          downloadLabel="Baixar dados de saúde (JSON)"
          exploreTo={buildContextualLink("/conhecimento", { tema: "saude" })}
          exploreLabel="Ler estudos de saúde"
        />
      </div>

      <NextStepsStrip currentArea="saude" />
    </PortalPageShell>
  );
}
