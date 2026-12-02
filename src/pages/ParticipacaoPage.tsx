import { Link } from "react-router-dom";

import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";

const PARTICIPATION_PATHS = [
  {
    to: "/como-participar",
    tag: "Relato cidadão",
    title: "Registrar percepção ou ocorrência ambiental",
    description:
      "Informe episódios de poeira, fumaça, odores ou problemas urbanos no seu bairro com proteção antispam e privacidade (LGPD).",
    cta: "Enviar relato ambiental"
  },
  {
    to: "/conversar",
    tag: "Escuta pública",
    title: "Rodas de conversa e registros de campo",
    description:
      "Leia devolutivas de oficinas comunitárias, visitas técnicas e ações presenciais do projeto UFF SEMEAR nos bairros.",
    cta: "Ver conversas e atividades"
  },
  {
    to: "/agenda",
    tag: "Calendário aberto",
    title: "Agenda pública de encontros e oficinas",
    description:
      "Confira datas de reuniões abertas, seminários e atividades de extensão universitária em Volta Redonda.",
    cta: "Consultar agenda pública"
  },
  {
    to: "/inscricoes",
    tag: "Extensão UFF",
    title: "Inscrições em oficinas e formações",
    description:
      "Participe como morador, estudante, docente ou integrante de coletivo nas formações abertas do observatório.",
    cta: "Ver inscrições disponíveis"
  }
];

export function ParticipacaoPage() {
  const { context, buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="participacao-title" className="space-y-6 pb-12">
      <header className="border-b border-slate-300 pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-bold text-amber-900">Participação Popular · Controle Social</p>
            <h1 id="participacao-title" className="atlas-hero-title mt-1">
              Ciência cidadã e escuta nos bairros
            </h1>
            <p className="atlas-muted mt-1.5 max-w-3xl">
              Conecte o que você observa no cotidiano de Volta Redonda com os dados oficiais e participe das oficinas e rodas de conversa da UFF.
            </p>
          </div>
          <Link to="/privacidade-lgpd" className="atlas-btn-secondary shrink-0">
            Privacidade e LGPD
          </Link>
        </div>

        {context.bairro && (
          <div className="atlas-context-bar mt-4 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
            <span>
              Explorando <strong>{context.bairro}</strong>: compare seu relato com o perfil territorial ou verifique estações próximas.
            </span>
            <div className="flex gap-4 font-bold">
              <Link to={buildContextualLink("/territorios")} className="text-brand-primary underline">
                Perfil de {context.bairro}
              </Link>
              <Link to={buildContextualLink("/ambiente")} className="text-brand-primary underline">
                Estações próximas
              </Link>
            </div>
          </div>
        )}
      </header>

      <section aria-labelledby="canais-participacao-heading" className="space-y-4">
        <h2 id="canais-participacao-heading" className="atlas-section-title">
          Canais de participação e escuta pública
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PARTICIPATION_PATHS.map((item) => (
            <article key={item.to} className="atlas-panel flex flex-col justify-between p-5">
              <div>
                <span className="text-xs font-bold text-brand-primary">{item.tag}</span>
                <h3 className="mt-1 text-lg font-black text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{item.description}</p>
              </div>
              <div className="mt-4">
                <Link to={buildContextualLink(item.to)} className="atlas-btn-primary text-xs">
                  {item.cta} →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ContextualExplainer
        limitation="Relatos cidadãos passam por moderação e proteção de dados pessoais (LGPD): nomes e contatos não são expostos. Relatos não substituem denúncias formais ao INEA/Defesa Civil nem atendimento médico de urgência."
        meaning={
          <p>
            A observação comunitária ajuda a identificar episódios locais de poeira, odores ou falta de infraestrutura que sensores fixos distantes não captam sozinhos.
          </p>
        }
        sources={
          <p>
            Formulário público com proteção Turnstile, registros de campo em <code>/conversar</code> e transparência em <code>/transparencia</code>.
          </p>
        }
        exploreTo={buildContextualLink("/conhecimento")}
        exploreLabel="Ver estudos científicos relacionados"
      />

      <NextStepsStrip currentArea="participacao" />
    </PortalPageShell>
  );
}
