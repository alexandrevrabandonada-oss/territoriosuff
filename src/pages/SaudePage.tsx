import { Link } from "react-router-dom";

import { CollectiveHealthWorkbench } from "../components/health/CollectiveHealthWorkbench";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { ScientificPedagogyLayer } from "../components/science/ScientificPedagogyLayer";
import { usePortalContext } from "../contexts/PortalContext";

export function SaudePage() {
  const { context, buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="saude-title" className="space-y-8 pb-12">
      <header className="semear-card p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-info">Área 3 · Saúde Coletiva</span>
          <span className="semear-badge semear-badge-neutral">SIH-SUS 2020–2026 · CNES v2</span>
        </div>
        <h1 id="saude-title" className="mt-3 text-3xl font-black text-slate-900 md:text-4xl">
          Saúde coletiva em Volta Redonda
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
          Acompanhe a evolução mensal das internações hospitalares do SUS (<GlossaryTerm term="SIH-SUS" />,{" "}
          <GlossaryTerm term="AIH" />, <GlossaryTerm term="CID-10" />) e a estrutura da rede de estabelecimentos de
          saúde cadastrada no <GlossaryTerm term="CNES" />.
        </p>

        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Escala e limites científicos:</strong> os indicadores de internações hospitalares são agregados na
          escala <strong>municipal (Volta Redonda)</strong>, com proteção estatística de privacidade (supressão de
          células pequenas). Eles <strong>não são atribuídos a bairros individuais</strong>
          {context.bairro ? ` (incluindo ${context.bairro})` : ""} e não estabelecem causalidade individual isolada.
        </div>
      </header>

      <ScientificPedagogyLayer
        title="Como ler os indicadores de saúde coletiva"
        understand={
          <p>
            Esta área mostra quantas internações hospitalares pelo SUS ocorreram em Volta Redonda por doenças
            respiratórias (como pneumonia, asma e DPOC) e circulatórias entre janeiro de 2020 e setembro de 2026, além
            do mapa institucional de hospitais, UBS, UPAs e clínicas cadastradas no <GlossaryTerm term="CNES" />.
          </p>
        }
        explore={
          <p>
            Explore abaixo a série mensal completa (81/81 meses), filtre por grupo diagnóstico{" "}
            <GlossaryTerm term="CID-10" />, compare taxas padronizadas por idade e visualize a estrutura assistencial
            pública e privada cadastrada no município.
          </p>
        }
        methodology={
          <p>
            Fontes oficiais: DATASUS / <GlossaryTerm term="SIH-SUS" /> (81 meses, 2020-01 a 2026-09, com identificação
            explícita de meses provisórios) e <GlossaryTerm term="CNES" /> v2 (1.227 estabelecimentos, 1.119 ativos,
            115 públicos). Células com contagem abaixo do limiar de privacidade recebem supressão primária e
            complementar.{" "}
            <Link to={buildContextualLink("/conhecimento")} className="font-bold text-brand-primary underline">
              Consultar relatórios científicos de saúde
            </Link>
            .
          </p>
        }
      />

      <section aria-labelledby="saude-workbench-heading" className="space-y-3">
        <h2 id="saude-workbench-heading" className="sr-only">
          Painel interativo de saúde coletiva
        </h2>
        <CollectiveHealthWorkbench />
      </section>

      <section aria-labelledby="saude-continuar" className="semear-card p-6">
        <h2 id="saude-continuar" className="text-lg font-black text-slate-900">
          Relacionar com contexto ambiental e estudos
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Link
            to={buildContextualLink("/ambiente")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Qualidade do ar e clima</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Compare a sazonalidade de inverno com os registros históricos do INEA.
            </span>
          </Link>
          <Link
            to={buildContextualLink("/territorios")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Bairros e infraestrutura</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Examine saneamento, renda e demografia dos 58 bairros de Volta Redonda.
            </span>
          </Link>
          <Link
            to={buildContextualLink("/conhecimento")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Relatórios reproduzíveis</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Leia os estudos REL-34-B (internações) e REL-34-D (rede CNES).
            </span>
          </Link>
        </div>
      </section>
    </PortalPageShell>
  );
}
