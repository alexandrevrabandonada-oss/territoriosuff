import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { STUDY_CATALOG } from "../data/scientific/studyCatalog";
import { usePortalContext } from "../contexts/PortalContext";

const KnowledgeCenterPanel = lazy(() =>
  import("../components/science/KnowledgeCenterPanel").then((m) => ({
    default: m.KnowledgeCenterPanel
  }))
);

export function ConhecimentoPage() {
  const { buildContextualLink } = usePortalContext();
  const [showFullReader, setShowFullReader] = useState(false);

  return (
    <PortalPageShell aria-labelledby="conhecimento-title" className="space-y-8 pb-14">
      <header className="border-b border-slate-300 pb-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-bold text-brand-primary">Central de Conhecimento Científico · SEMEAR</p>
            <h1 id="conhecimento-title" className="atlas-hero-title mt-1">
              Estudos abertos, perguntas e evidências
            </h1>
            <p className="atlas-muted mt-2 max-w-3xl">
              Cada estudo tem uma página própria e compartilhável com pergunta central, descobertas em português claro, gráficos interativos (<GlossaryTerm term="INEA" />, <GlossaryTerm term="IBGE" />, <GlossaryTerm term="SIH-SUS" />, <GlossaryTerm term="CNES" />), fontes e limitações.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/data/relatorios/semear-34-scientific-reports.json" download className="atlas-btn-secondary">
              Baixar estudos (JSON)
            </a>
            <Link to="/relatorios" className="atlas-btn-secondary">
              Relatórios técnicos
            </Link>
            <Link to="/acervo" className="atlas-btn-secondary">
              Acervo documental
            </Link>
          </div>
        </div>
      </header>

      {/* Índice editorial limpo sem códigos internos como título nem tabelas extensas iniciais */}
      <section aria-labelledby="estudos-temas-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="estudos-temas-heading" className="atlas-section-title">
            Escolha uma pergunta para ler o estudo completo
          </h2>
          <span className="rounded-md border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-bold text-slate-900">
            Estudos abertos SEMEAR
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {STUDY_CATALOG.map((study) => (
            <article key={study.slug} className="atlas-panel flex flex-col justify-between p-5">
              <div>
                <span className="text-xs font-bold text-brand-primary">{study.theme}</span>
                <h3 className="mt-1.5 text-xl font-black leading-snug text-slate-900">
                  {study.question}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{study.shortSynthesis}</p>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-sm">
                <Link
                  to={buildContextualLink(`/conhecimento/${study.slug}`)}
                  className="atlas-btn-primary text-xs"
                >
                  Ler estudo completo →
                </Link>
                <a href={study.downloadHref} download className="text-xs font-semibold text-slate-800 underline">
                  Baixar fonte de dados
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Leitor completo técnico e exportação (opcional sob demanda) */}
      <section aria-labelledby="leitor-reproduzivel-heading" className="atlas-band space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="leitor-reproduzivel-heading" className="text-lg font-black text-slate-900">
              Leitor técnico reproduzível e auditoria completa de fontes
            </h2>
            <p className="text-sm text-slate-700">
              Alterne níveis de leitura (cidadão, técnico, metodologia e tabela de evidências) e exporte em Markdown ou CSV.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFullReader((v) => !v)}
            aria-expanded={showFullReader}
            className="atlas-btn-secondary"
          >
            {showFullReader ? "Ocultar leitor técnico" : "Abrir leitor técnico completo"}
          </button>
        </div>

        {showFullReader && (
          <Suspense fallback={<LoadingCard message="Carregando leitor técnico..." />}>
            <KnowledgeCenterPanel />
          </Suspense>
        )}
      </section>

      {/* Caminhos complementares */}
      <section aria-labelledby="caminhos-ciencia-heading" className="atlas-band space-y-3">
        <h2 id="caminhos-ciencia-heading" className="text-lg font-black text-slate-900">
          Acervo histórico, governança e participação
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/acervo/linha" className="atlas-panel block p-4 no-underline hover:border-brand-primary">
            <strong className="block text-sm font-bold text-slate-900">Linha do tempo do acervo</strong>
            <span className="mt-1 block text-xs text-slate-700">Memória territorial e marcos históricos.</span>
          </Link>
          <Link to="/governanca" className="atlas-panel block p-4 no-underline hover:border-brand-primary">
            <strong className="block text-sm font-bold text-slate-900">Governança editorial</strong>
            <span className="mt-1 block text-xs text-slate-700">Critérios de revisão e publicação.</span>
          </Link>
          <Link to={buildContextualLink("/participacao")} className="atlas-panel block p-4 no-underline hover:border-brand-primary">
            <strong className="block text-sm font-bold text-brand-primary">Participação social →</strong>
            <span className="mt-1 block text-xs text-slate-700">Envie relatos e acompanhe rodas de conversa.</span>
          </Link>
          <Link to="/investigacao" className="atlas-panel block p-4 no-underline hover:border-brand-primary">
            <strong className="block text-sm font-bold text-slate-900">Caderno local de pesquisa</strong>
            <span className="mt-1 block text-xs text-slate-700">Notas locais privadas no navegador.</span>
          </Link>
        </div>
      </section>

      <NextStepsStrip currentArea="conhecimento" />
    </PortalPageShell>
  );
}
