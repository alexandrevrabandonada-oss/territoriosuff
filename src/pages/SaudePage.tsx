import { lazy, Suspense, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import { MobileDisclosure } from "../components/atlas/MobileDisclosure";
import { PortalPageShell } from "../components/portal";
import { ScientificHealthChart } from "../components/health/ScientificHealthChart";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";

const CollectiveHealthWorkbench = lazy(() =>
  import("../components/health/CollectiveHealthWorkbench").then((m) => ({
    default: m.CollectiveHealthWorkbench
  }))
);

type SaudeTabKey = "internacoes" | "rede" | "especializada" | "metodologia";

const TABS: Array<{ key: SaudeTabKey; label: string }> = [
  { key: "internacoes", label: "Internações no SUS (2020–2026)" },
  { key: "rede", label: "Rede de saúde cadastrada (CNES)" },
  { key: "especializada", label: "Análise epidemiológica integrada" },
  { key: "metodologia", label: "Fontes e limites" }
];

type GroupKey = "resp_j00_j99" | "pneumonia_j12_j18" | "dpoc_j40_j44" | "asma_j45_j46" | "circ_i00_i99";

const GROUP_OPTIONS: Array<{ key: GroupKey; label: string; question: string; plainNote: string }> = [
  {
    key: "resp_j00_j99",
    label: "Doenças respiratórias (totais)",
    question: "Quantas internações respiratórias ocorreram em moradores da cidade?",
    plainNote: "Conjunto das internações hospitalares no SUS por causas respiratórias (Capítulo X da CID-10)."
  },
  {
    key: "pneumonia_j12_j18",
    label: "Pneumonias",
    question: "Qual o peso das pneumonias nas internações?",
    plainNote: "Internações hospitalares por pneumonias (CID-10 J12–J18) em residentes de Volta Redonda."
  },
  {
    key: "asma_j45_j46",
    label: "Asma e estado de mal asmático",
    question: "Como varia a asma ao longo dos meses?",
    plainNote: "Meses com menos de 5 casos recebem supressão primária ou complementar para proteção estatística."
  },
  {
    key: "dpoc_j40_j44",
    label: "DPOC e bronquite crônica",
    question: "Como se comporta a DPOC em moradores de Volta Redonda?",
    plainNote: "Doenças pulmonares obstrutivas crônicas (CID-10 J40–J44), com supressão quando < 5 casos."
  },
  {
    key: "circ_i00_i99",
    label: "Doenças circulatórias (referência)",
    question: "Como se comparam as causas cardiovasculares?",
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
    privateOrNonProfitWithSusCount?: number;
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

function mapParamToTab(rawTab: string | null): SaudeTabKey {
  if (rawTab === "rede" || rawTab === "especializada" || rawTab === "metodologia") return rawTab;
  return "internacoes";
}

export function SaudePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { context, buildContextualLink } = usePortalContext();

  const [activeTab, setActiveTab] = useState<SaudeTabKey>(() => mapParamToTab(searchParams.get("aba")));
  const [selectedGroup, setSelectedGroup] = useState<GroupKey>("resp_j00_j99");
  const [healthData, setHealthData] = useState<HealthDataset | null>(null);
  const [cnesData, setCnesData] = useState<CnesStructure | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get("aba");
    if (paramTab) {
      setActiveTab(mapParamToTab(paramTab));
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
    const points = rows.map((m) => ({
      month: m.month,
      status: m.status,
      cell: m.sihHospitalizations?.[selectedGroup] || { value: null, suppressed: false }
    }));
    const valid = points.filter((r) => !r.cell.suppressed && typeof r.cell.value === "number");
    const total = valid.reduce((acc, r) => acc + (r.cell.value ?? 0), 0);
    const mean = valid.length > 0 ? total / valid.length : null;
    const peak = valid.reduce<{ month: string; value: number } | null>((best, cur) => {
      const val = cur.cell.value ?? 0;
      if (!best || val > best.value) return { month: cur.month, value: val };
      return best;
    }, null);
    const suppressedCount = points.filter((p) => p.cell.suppressed).length;
    const provisionalCount = points.filter((p) => p.status === "provisional").length;
    return { rows, points, valid, total, mean, peak, suppressedCount, provisionalCount };
  }, [healthData, selectedGroup]);

  const groupInfo = GROUP_OPTIONS.find((g) => g.key === selectedGroup) ?? GROUP_OPTIONS[0];

  return (
    <PortalPageShell aria-labelledby="saude-title" className="space-y-6 pb-12">
      {/* Cabeçalho editorial direto */}
      <header className="border-b border-slate-300 pb-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-bold text-emerald-800">Saúde coletiva · Volta Redonda (IBGE 3306305)</p>
            <h1 id="saude-title" className="atlas-hero-title mt-1">
              Internações hospitalares no SUS e rede assistencial
            </h1>
            <p className="atlas-muted mt-2 max-w-3xl">
              Explore 81 meses contínuos de autorizações de internação (<GlossaryTerm term="SIH-SUS" expandFirst />) de{" "}
              <strong>moradores de Volta Redonda</strong> e a composição dos estabelecimentos cadastrados no{" "}
              <GlossaryTerm term="CNES" />.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/conhecimento/internacoes-respiratorias" className="atlas-btn-secondary">
              Ler estudo de internações
            </Link>
            <Link to="/conhecimento/rede-assistencial-cnes" className="atlas-btn-secondary">
              Ler estudo do CNES
            </Link>
          </div>
        </div>

        <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm leading-relaxed text-amber-950">
          <strong>Escala municipal obrigatória (MUN_RES):</strong> os números de internação referem-se ao{" "}
          <strong>município inteiro de residência</strong> (não misturam pacientes de cidades vizinhas e{" "}
          <strong>não são atribuídos a bairros individuais</strong>
          {context.bairro ? `, incluindo ${context.bairro}` : ""}).
        </p>
      </header>

      {/* Navegação de áreas em Saúde */}
      <div role="tablist" aria-label="Dimensões de saúde coletiva" className="atlas-tablist">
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
      <div id={`saude-panel-${activeTab}`} role="tabpanel" aria-labelledby={`saude-tab-${activeTab}`} className="space-y-6">
        {activeTab === "internacoes" && (
          <div className="space-y-6">
            {/* Perguntas / Indicadores prioritários orientados à população */}
            <section className="atlas-panel p-5" aria-labelledby="saude-pergunta-heading">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 id="saude-pergunta-heading" className="text-lg font-black text-slate-900">
                    Escolha o grupo de doenças para investigar
                  </h2>
                  <p className="text-sm text-slate-700">{groupInfo.question}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {GROUP_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSelectedGroup(opt.key)}
                      aria-pressed={selectedGroup === opt.key}
                      className={selectedGroup === opt.key ? "atlas-btn-primary text-xs" : "atlas-btn-secondary text-xs"}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <dl className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <dt className="text-xs font-bold text-slate-700">Total de internações SUS (2020–2026)</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {healthData ? `${fmtInt.format(seriesSummary.total)} internações` : "Carregando…"}
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">Autorizações hospitalares no SUS (AIH · não pessoas únicas)</dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <dt className="text-xs font-bold text-slate-700">Média mensal e pico histórico</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {seriesSummary.mean !== null ? `${fmtDec.format(seriesSummary.mean)} / mês` : "—"}
                  </dd>
                  <dd className="semear-num mt-0.5 text-xs text-slate-700">
                    {seriesSummary.peak ? `Pico: ${seriesSummary.peak.month} (${seriesSummary.peak.value} AIH)` : "—"}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <dt className="text-xs font-bold text-slate-700">Série mensal e provisórios</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {seriesSummary.rows.length || 81} meses
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">
                    {seriesSummary.provisionalCount} meses recentes provisórios · {seriesSummary.suppressedCount} suprimidos (&lt; 5)
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <dt className="text-xs font-bold text-slate-700">Rede pública cadastrada no CNES</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {cnesData?.summary ? `${fmtInt.format(cnesData.summary.publicAdministrationCount)} unidades públicas` : "Rede CNES"}
                  </dd>
                  <dd className="semear-num mt-0.5 text-xs text-slate-700">
                    {cnesData?.summary
                      ? `${fmtInt.format(cnesData.summary.activeFacilities)} cadastradas como ativas no CNES (total ${fmtInt.format(cnesData.summary.totalFacilities)})`
                      : "Administração pública + rede conveniada"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Gráfico científico completo e acessível (eixos, teclado, hachura, tabela) */}
            {seriesSummary.points.length > 0 ? (
              <ScientificHealthChart
                title={`Internações hospitalares no SUS: ${groupInfo.label}`}
                subtitle={`${groupInfo.plainNote} Barras hachuradas indicam meses provisórios sujeitos a atualização.`}
                unitLabel="AIH aprovadas por mês (residentes)"
                points={seriesSummary.points}
              />
            ) : (
              <LoadingCard message="Carregando série científica de internações SIH-SUS..." />
            )}
          </div>
        )}

        {activeTab === "rede" && (
          <section className="atlas-panel space-y-5 p-6" aria-labelledby="rede-cnes-heading">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 id="rede-cnes-heading" className="text-xl font-black text-slate-900">
                  Estabelecimentos cadastrados no <GlossaryTerm term="CNES" /> em Volta Redonda
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  Diferencia estabelecimentos públicos (SUS), entidades privadas/filantrópicas com vínculo SUS declarado, consultórios particulares isolados e registros desabilitados.
                </p>
              </div>
              <a href="/data/saude/volta-redonda-cnes-estrutura.json" download className="atlas-btn-secondary">
                Baixar base CNES (JSON)
              </a>
            </div>

            {/* Nota obrigatória: cadastro ativo vs capacidade/funcionamento comprovado */}
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <strong>Distinção essencial (cadastro vs. atendimento comprovado):</strong> estar{" "}
              <strong>cadastrado como ativo no CNES</strong> ({cnesData?.summary ? fmtInt.format(cnesData.summary.activeFacilities) : "1.119"} de{" "}
              {cnesData?.summary ? fmtInt.format(cnesData.summary.totalFacilities) : "1.227"} registros; {cnesData?.summary?.disabledFacilities ?? 108} desabilitados){" "}
              <strong>não comprova capacidade assistencial, leitos operacionais, equipe completa ou funcionamento efetivo</strong>. Entre o total,{" "}
              {cnesData?.summary?.isolatedClinicCount ?? 814} são consultórios particulares isolados.
            </div>

            {cnesData?.summary && (
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-xs font-bold text-slate-700">Administração pública (SUS)</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-brand-primary">
                    {fmtInt.format(cnesData.summary.publicAdministrationCount)} unidades
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">
                    {cnesData.summary.ubsOrPostoCount} UBS/postos · {cnesData.summary.upaOrProntoSocorroCount} UPA/pronto-socorros
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-xs font-bold text-slate-700">Cadastrados como ativos no CNES</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {fmtInt.format(cnesData.summary.activeFacilities)} registros
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">
                    {fmtInt.format(cnesData.summary.disabledFacilities)} desabilitados no cadastro federal
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-xs font-bold text-slate-700">Consultórios privados isolados</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {fmtInt.format(cnesData.summary.isolatedClinicCount)} registros
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">Atendimento individual (tipo 22), majoritariamente sem vínculo SUS</dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-xs font-bold text-slate-700">Hospitais no cadastro</dt>
                  <dd className="semear-num mt-1 text-2xl font-black text-slate-900">
                    {fmtInt.format(cnesData.summary.hospitalCount)} unidades
                  </dd>
                  <dd className="mt-0.5 text-xs text-slate-700">Sem contagem de leitos disponíveis neste endpoint</dd>
                </div>
              </dl>
            )}

            {cnesData?.byType && (
              <div
                tabIndex={0}
                role="region"
                aria-label="Distribuição por tipo de estabelecimento no CNES"
                className="overflow-x-auto rounded-lg border border-slate-300"
              >
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-100 text-xs font-bold text-slate-900">
                    <tr>
                      <th scope="col" className="border-b border-slate-300 px-3.5 py-2.5">Tipo de estabelecimento</th>
                      <th scope="col" className="border-b border-slate-300 px-3.5 py-2.5">Total cadastrado</th>
                      <th scope="col" className="border-b border-slate-300 px-3.5 py-2.5">Cadastrados como ativos</th>
                      <th scope="col" className="border-b border-slate-300 px-3.5 py-2.5">Admin. pública</th>
                      <th scope="col" className="border-b border-slate-300 px-3.5 py-2.5">Vínculo SUS ambulatorial</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white text-slate-900">
                    {cnesData.byType.slice(0, 10).map((t) => (
                      <tr key={t.code} className="hover:bg-slate-50">
                        <th scope="row" className="px-3.5 py-2.5 font-bold">{t.label}</th>
                        <td className="semear-num px-3.5 py-2.5">{fmtInt.format(t.total)}</td>
                        <td className="semear-num px-3.5 py-2.5">{fmtInt.format(t.active)}</td>
                        <td className="semear-num px-3.5 py-2.5">{fmtInt.format(t.publicAdmin)}</td>
                        <td className="semear-num px-3.5 py-2.5">{fmtInt.format(t.susAmbulatoryDeclared)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {cnesData?.byNeighborhood && (
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Bairros com estabelecimentos públicos e coletivos (abra o perfil do bairro)
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {cnesData.byNeighborhood.slice(0, 9).map((b) => (
                    <Link
                      key={b.neighborhood}
                      to={`/territorios?bairro=${encodeURIComponent(b.neighborhood)}&tema=territorio`}
                      className="semear-card block p-4 text-sm text-slate-900 no-underline hover:border-brand-primary"
                    >
                      <strong className="block font-bold text-brand-primary">{b.neighborhood}</strong>
                      <span className="semear-num mt-1 block text-xs text-slate-700">
                        {b.publicAdmin} públicos · {b.ubsOrPosto} UBS/posto · {b.totalFacilities} registros CNES
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === "especializada" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 text-sm text-slate-800">
              <strong>Análise epidemiológica especializada:</strong> ferramenta para pesquisadores e controle social
              explorarem agrupamentos <GlossaryTerm term="CID-10" />, defasagens mensais (lag 0–3), correlações
              ecológicas de Spearman sob contrato de cobertura mínima (≥ 75%), taxas padronizadas por idade e análise local de arquivos CSV.
            </div>
            <Suspense fallback={<LoadingCard message="Carregando painel especializado de saúde coletiva..." />}>
              <CollectiveHealthWorkbench />
            </Suspense>
          </div>
        )}

        {activeTab === "metodologia" && (
          <section className="atlas-panel space-y-4 p-6 text-sm leading-relaxed text-slate-800" aria-labelledby="saude-met-title">
            <h2 id="saude-met-title" className="text-lg font-black text-slate-900">
              Fontes oficiais, critério de residência e privacidade estatística
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-black text-slate-900">Residência (MUN_RES) vs. Atendimento (MUN_MOV)</h3>
                <p className="mt-1.5 text-sm text-slate-700">
                  Volta Redonda é polo hospitalar regional e atende moradores de outras cidades. Para não distorcer a leitura local, os dados do SEMEAR filtram apenas <strong>residentes em Volta Redonda (IBGE 3306305)</strong>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-black text-slate-900">Supressão estatística e meses provisórios</h3>
                <p className="mt-1.5 text-sm text-slate-700">
                  Meses com 1 a 4 casos recebem supressão primária e complementar para impedir reidentificação, sem jamais substituir lacunas por zero. Meses recentes aparecem hachurados como provisórios.
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-700">
              Nota da base: {healthData?.revisionNote || "Série mensal de 81 meses (2020-01 a 2026-09)."}
            </p>
          </section>
        )}

        <MobileDisclosure
          title="Fontes SIH-SUS / CNES, privacidade estatística e próximos passos"
          summaryHint="Limites de série provisória, downloads JSON e continuidade"
          defaultOpenDesktop
        >
          <div className="space-y-5">
            <ContextualExplainer
              limitation="Internações hospitalares do SUS refletem residentes em Volta Redonda atendidos na rede pública/conveniada (escala municipal). Cadastro ativo no CNES não comprova funcionamento efetivo, leitos nem equipe."
              meaning={
                <p>
                  A série mensal de 2020 a 2026 revela padrões sazonais (como aumento de internações respiratórias no outono e inverno), sempre distinguindo registros consolidados dos 21 meses provisórios.
                </p>
              }
              calculation={
                <p>
                  Contagem mensal de <GlossaryTerm term="AIH" /> aprovadas para residentes do município 3306305, protegendo células pequenas (&lt; 5 casos).
                </p>
              }
              sources={
                <p>
                  DATASUS / Ministério da Saúde (<GlossaryTerm term="SIH-SUS" /> · jan/2020 a set/2026) e <GlossaryTerm term="CNES" />.
                </p>
              }
              downloadHref="/data/saude/volta-redonda-saude-coletiva.json"
              downloadLabel="Baixar dados de saúde (JSON)"
              exploreTo={buildContextualLink("/conhecimento/internacoes-respiratorias")}
              exploreLabel="Ler estudo completo de saúde"
            />
            <NextStepsStrip currentArea="saude" />
          </div>
        </MobileDisclosure>
      </div>
    </PortalPageShell>
  );
}
