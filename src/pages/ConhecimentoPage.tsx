import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";

import { LoadingCard } from "../components/LoadingCard";
import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";

const KnowledgeCenterPanel = lazy(() =>
  import("../components/science/KnowledgeCenterPanel").then((m) => ({
    default: m.KnowledgeCenterPanel
  }))
);

const THEMATIC_STUDIES = [
  {
    id: "qualidade-ar",
    refLabel: "Estudo aberto · Ar",
    theme: "Qualidade do ar",
    question: "Como evoluiu a qualidade do ar em Volta Redonda entre 2020 e 2026?",
    finding:
      "Mostra maior concentração de partículas no período seco e lacunas de cobertura que exigem leitura cautelosa por estação.",
    exploreTo: "/ambiente?aba=series&indicador=pm10&tema=ar",
    exploreLabel: "Ver séries e mapa no Ambiente",
    downloadHref: "/data/air/particulate-timeline-2020-2026.csv"
  },
  {
    id: "internacoes-respiratorias",
    refLabel: "Estudo aberto · Saúde",
    theme: "Saúde coletiva",
    question: "Como evoluíram as internações respiratórias de residentes no SUS (2020–2026)?",
    finding:
      "Acompanha a série mensal contínua de internações pelo SUS (jan/2020 a set/2026), destacando picos sazonais e supressão estatística para privacidade.",
    exploreTo: "/saude?aba=internacoes&tema=saude&indicador=sih_respiratorias",
    exploreLabel: "Explorar internações em Saúde",
    downloadHref: "/data/saude/volta-redonda-saude-coletiva.json"
  },
  {
    id: "desigualdades-territoriais",
    refLabel: "Estudo aberto · Territórios",
    theme: "Desigualdades urbanas",
    question: "Quais desigualdades de saneamento, arborização e renda aparecem nos 58 bairros?",
    finding:
      "Compara infraestrutura domiciliar e de entorno do Censo IBGE 2022 com numeradores e denominadores explícitos.",
    exploreTo: "/territorios?aba=comparar&tema=territorio&indicador=saneamento",
    exploreLabel: "Comparar bairros em Territórios",
    downloadHref: "/data/relatorios/semear-34-scientific-reports.json"
  },
  {
    id: "rede-assistencial",
    refLabel: "Estudo aberto · Rede SUS",
    theme: "Acesso à saúde",
    question: "Como se distribui a rede de estabelecimentos de saúde (CNES) na cidade?",
    finding:
      "Analisa a distribuição territorial entre atenção básica (UBS e postos), hospitais públicos e consultórios particulares cadastrados.",
    exploreTo: "/saude?aba=rede&tema=saude&indicador=cnes",
    exploreLabel: "Explorar rede assistencial em Saúde",
    downloadHref: "/data/saude/volta-redonda-cnes-estrutura.json"
  },
  {
    id: "ambiente-saude",
    refLabel: "Estudo aberto · Síntese exploratória",
    theme: "Ambiente e saúde",
    question: "Que cuidados são necessários ao cruzar PM10 e internações respiratórias?",
    finding:
      "Analisa associação ecológica exploratória na escala municipal sob contratos de compatibilidade, sem inferir causalidade individual.",
    exploreTo: "/saude?aba=especializada&tema=saude",
    exploreLabel: "Abrir painel especializado",
    downloadHref: "/data/relatorios/semear-34-scientific-reports.json"
  }
];

export function ConhecimentoPage() {
  const { buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="conhecimento-title" className="space-y-5 pb-10">
      <header className="atlas-panel atlas-accent-conhecimento p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-blue-800">Área 4 · Central de Conhecimento Científico</p>
            <h1 id="conhecimento-title" className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
              Perguntas de pesquisa, descobertas e acervo
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-700">
              Cada estudo conecta uma pergunta clara às visualizações exploratórias (<GlossaryTerm term="INEA" />,{" "}
              <GlossaryTerm term="IBGE" />, <GlossaryTerm term="SIH-SUS" />, <GlossaryTerm term="CNES" />) e aos dados
              públicos que sustentam as conclusões.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link to="/relatorios" className="atlas-action-link">
              Relatórios oficiais
            </Link>
            <Link to="/acervo" className="atlas-action-link">
              Acervo e linha do tempo
            </Link>
            <Link to="/transparencia" className="atlas-action-link">
              Transparência
            </Link>
          </div>
        </div>
      </header>

      {/* Estudos organizados por temas, perguntas e descobertas */}
      <section aria-labelledby="estudos-temas-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="estudos-temas-heading" className="text-lg font-black text-slate-900">
            Explore os estudos por pergunta e tema
          </h2>
          <a href="/data/relatorios/semear-34-scientific-reports.json" download className="atlas-action-link">
            Baixar pacote de estudos (JSON)
          </a>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {THEMATIC_STUDIES.map((study) => (
            <article key={study.id} className="semear-card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="semear-badge semear-badge-info">{study.theme}</span>
                  <span className="text-[11px] font-semibold text-slate-500">{study.refLabel}</span>
                </div>
                <h3 className="mt-2.5 text-base font-black leading-snug text-slate-900">{study.question}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{study.finding}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-3 text-xs">
                <Link to={buildContextualLink(study.exploreTo)} className="font-bold text-brand-primary underline">
                  {study.exploreLabel} →
                </Link>
                <a href={study.downloadHref} download className="font-semibold text-slate-700 underline">
                  Baixar fonte
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ContextualExplainer
        limitation="Estudos publicados no SEMEAR explicitam contraevidências e explicações alternativas, evitando transformar correlações ecológicas em causalidade individual. Rascunhos internos permanecem privados e isolados."
        meaning={
          <p>
            Você pode ler cada estudo completo abaixo em linguagem cidadã, técnica, metodológica ou em tabelas de
            evidências estruturadas, e exportar o conteúdo em Markdown, JSON, CSV ou página imprimível.
          </p>
        }
        calculation={
          <p>
            Cada relatório reproduzível registra versão dos motores científicos, parâmetros usados, período analisado e
            hash SHA-256 dos datasets públicos correspondentes.
          </p>
        }
        sources={
          <p>
            Fontes oficiais integradas: INEA-RJ (WebLakes), IBGE (Censo 2022), DATASUS (SIH-SUS e CNES) e registros
            documentais do Projeto UFF SEMEAR.
          </p>
        }
      />

      {/* Leitor reproduzível completo */}
      <section aria-labelledby="leitor-reproduzivel-heading" className="space-y-3">
        <h2 id="leitor-reproduzivel-heading" className="text-lg font-black text-slate-900">
          Leitor completo e exportação dos estudos
        </h2>
        <Suspense fallback={<LoadingCard message="Carregando Central de Conhecimento..." />}>
          <KnowledgeCenterPanel />
        </Suspense>
      </section>

      {/* Caminhos entre ciência, acervo, governança, investigação privada e participação */}
      <section className="atlas-panel p-5" aria-labelledby="caminhos-ciencia-heading">
        <h2 id="caminhos-ciencia-heading" className="text-base font-black text-slate-900">
          Da pesquisa científica à participação e governança
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="/acervo/linha" className="semear-card semear-card-interactive block p-3.5 no-underline">
            <strong className="block text-sm font-bold text-slate-900">Linha do tempo do acervo</strong>
            <span className="mt-1 block text-xs text-slate-600">Memória territorial e marcos históricos de Volta Redonda.</span>
          </Link>
          <Link to="/governanca" className="semear-card semear-card-interactive block p-3.5 no-underline">
            <strong className="block text-sm font-bold text-slate-900">Governança e política editorial</strong>
            <span className="mt-1 block text-xs text-slate-600">Critérios de publicação, revisão e separação de rascunhos.</span>
          </Link>
          <Link to={buildContextualLink("/participacao")} className="semear-card semear-card-interactive block p-3.5 no-underline">
            <strong className="block text-sm font-bold text-brand-primary">Conectar com participação social →</strong>
            <span className="mt-1 block text-xs text-slate-600">Leve dúvidas ou evidências para rodas de conversa e relatos.</span>
          </Link>
          <Link to="/investigacao" className="semear-card semear-card-interactive block p-3.5 no-underline">
            <strong className="block text-sm font-bold text-slate-900">Caderno local de pesquisa (privado)</strong>
            <span className="mt-1 block text-xs text-slate-600">Rascunhos locais no navegador, sem envio público nem indexação.</span>
          </Link>
        </div>
      </section>

      <NextStepsStrip currentArea="conhecimento" />
    </PortalPageShell>
  );
}
