import { Link } from "react-router-dom";

import { PortalPageShell } from "../components/portal";
import { ContextualExplainer } from "../components/science/ContextualExplainer";
import { NextStepsStrip } from "../components/science/NextStepsStrip";
import { usePortalContext } from "../contexts/PortalContext";

const PARTICIPATION_PATHS = [
  {
    to: "/como-participar",
    badge: "Relato cidadão",
    title: "Registrar percepção ou ocorrência ambiental",
    description:
      "Informe episódios de poeira, fumaça, odores ou problemas urbanos no seu bairro com proteção antispam (Turnstile) e garantia de anonimato público (LGPD).",
    cta: "Enviar relato ambiental"
  },
  {
    to: "/conversar",
    badge: "Escuta pública",
    title: "Rodas de conversa e registros de campo",
    description:
      "Leia devolutivas de oficinas comunitárias, visitas técnicas e ações presenciais do projeto UFF SEMEAR nos bairros.",
    cta: "Ver conversas e atividades"
  },
  {
    to: "/agenda",
    badge: "Calendário aberto",
    title: "Agenda pública de encontros e oficinas",
    description:
      "Confira próximas datas de reuniões abertas, seminários e atividades de extensão universitária em Volta Redonda.",
    cta: "Consultar agenda pública"
  },
  {
    to: "/inscricoes",
    badge: "Extensão UFF",
    title: "Inscrições em oficinas e formações",
    description:
      "Inscreva-se como morador, estudante, docente ou integrante de coletivo nas atividades abertas do observatório.",
    cta: "Ver inscrições disponíveis"
  }
];

export function ParticipacaoPage() {
  const { context, buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="participacao-title" className="space-y-5 pb-10">
      <header className="atlas-panel atlas-accent-participacao p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold text-amber-900">Área 5 · Participação Popular e Controle Social</p>
            <h1 id="participacao-title" className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">
              Ciência cidadã e escuta nos bairros
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-700">
              Conecte o que você observa no cotidiano de Volta Redonda com os dados oficiais do observatório e
              participe das rodas de conversa e oficinas da UFF.
            </p>
          </div>
          <Link to="/privacidade-lgpd" className="atlas-action-link shrink-0">
            Privacidade e LGPD
          </Link>
        </div>

        {context.bairro && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs text-slate-800">
            <span>
              Você veio explorando <strong>{context.bairro}</strong>. Deseja comparar seu relato com o perfil territorial
              ou verificar se há estação próxima?
            </span>
            <div className="flex gap-3 font-bold">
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

      <section aria-labelledby="canais-participacao-heading">
        <h2 id="canais-participacao-heading" className="mb-3 text-lg font-black text-slate-900">
          Canais de participação e escuta pública
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PARTICIPATION_PATHS.map((item) => (
            <article key={item.to} className="semear-card flex flex-col justify-between p-5">
              <div>
                <span className="semear-badge semear-badge-info">{item.badge}</span>
                <h3 className="mt-2.5 text-base font-black text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{item.description}</p>
              </div>
              <div className="mt-4">
                <Link to={buildContextualLink(item.to)} className="ui-btn !rounded-md text-xs">
                  {item.cta}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ContextualExplainer
        limitation="Relatos cidadãos passam por moderação editorial e proteção de dados pessoais (LGPD): nomes, contatos e endereços residenciais não são expostos. Relatos não substituem denúncias formais ao INEA/Defesa Civil nem atendimento médico de urgência."
        meaning={
          <p>
            A observação comunitária ajuda a identificar episódios locais de poeira, odores ou falta de infraestrutura
            que sensores fixos distantes não captam sozinhos, orientando estudos e oficinas da UFF.
          </p>
        }
        sources={
          <p>
            Formulário público protegido por Turnstile (antispam), registros públicos de campo em <code>/conversar</code>{" "}
            e política de transparência em <code>/transparencia</code>.
          </p>
        }
        exploreTo={buildContextualLink("/conhecimento")}
        exploreLabel="Ver estudos científicos relacionados"
      />

      <NextStepsStrip currentArea="participacao" />
    </PortalPageShell>
  );
}
