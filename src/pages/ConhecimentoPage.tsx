import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { ScientificPedagogyLayer } from "../components/science/ScientificPedagogyLayer";
import { usePortalContext } from "../contexts/PortalContext";

const KnowledgeCenterPanel = lazy(() =>
  import("../components/science/KnowledgeCenterPanel").then((m) => ({
    default: m.KnowledgeCenterPanel
  }))
);

export function ConhecimentoPage() {
  const { buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="conhecimento-title" className="space-y-8 pb-12">
      <header className="semear-card p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-info">Área 4 · Conhecimento</span>
          <span className="semear-badge semear-badge-neutral">Estudos, Acervo e Governança Científica</span>
        </div>
        <h1 id="conhecimento-title" className="mt-3 text-3xl font-black text-slate-900 md:text-4xl">
          Central de conhecimento científico
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
          Consulte estudos reproduzíveis sobre ar, território e saúde coletiva em Volta Redonda, explore o acervo
          documental da UFF, baixe conjuntos de dados públicos com hash de integridade e verifique nossa metodologia.
        </p>

        <nav aria-label="Atalhos da Central de Conhecimento" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/relatorios"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Relatórios e notas técnicas</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Publicações oficiais, boletins e anexos revisados do SEMEAR.
            </span>
          </Link>
          <Link
            to="/acervo"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Acervo e linha do tempo</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Documentos históricos, marcos ambientais e memória territorial.
            </span>
          </Link>
          <Link
            to="/investigacao"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Caderno de investigação</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Área privada local no navegador para organizar hipóteses e dossiês.
            </span>
          </Link>
          <Link
            to="/transparencia"
            className="semear-card-interactive rounded-xl border border-slate-200 bg-slate-50 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Transparência e governança</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Proveniência das fontes, política editorial e status operacional.
            </span>
          </Link>
        </nav>
      </header>

      <ScientificPedagogyLayer
        title="Como os estudos do SEMEAR são produzidos"
        understand={
          <p>
            Cada estudo reúne uma pergunta clara, as fontes oficiais consultadas (<GlossaryTerm term="INEA" />,{" "}
            <GlossaryTerm term="IBGE" />, <GlossaryTerm term="SIH-SUS" />, <GlossaryTerm term="CNES" />), os
            resultados principais em linguagem acessível e o que os dados <strong>não</strong> permitem concluir.
          </p>
        }
        explore={
          <p>
            No painel interativo abaixo você pode escolher qualquer um dos 5 estudos reproduzíveis (qualidade do ar,
            internações respiratórias, desigualdades territoriais, rede assistencial e análise exploratória integrada),
            alternar entre 4 níveis de leitura e exportar em Markdown, JSON, CSV ou versão imprimível.
          </p>
        }
        methodology={
          <p>
            Os estudos trazem hash SHA-256 dos datasets utilizados, contraevidências, explicações alternativas e status
            editorial explícito (rascunho em revisão pública ou versão homologada). Nenhum dado pessoal ou nota privada
            é exposto nos pacotes públicos.{" "}
            <Link to={buildContextualLink("/governanca")} className="font-bold text-brand-primary underline">
              Consultar governança científica
            </Link>
            .
          </p>
        }
      />

      <section aria-labelledby="estudos-reproduziveis-heading" className="space-y-3">
        <h2 id="estudos-reproduziveis-heading" className="text-xl font-black text-slate-900">
          Estudos científicos reproduzíveis (SEMEAR)
        </h2>
        <Suspense fallback={<LoadingCard message="Carregando Central de Conhecimento..." />}>
          <KnowledgeCenterPanel />
        </Suspense>
      </section>
    </PortalPageShell>
  );
}
