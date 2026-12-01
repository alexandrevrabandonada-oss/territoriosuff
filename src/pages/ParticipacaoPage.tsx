import { Link } from "react-router-dom";

import { PortalPageShell } from "../components/portal";
import { ScientificPedagogyLayer } from "../components/science/ScientificPedagogyLayer";
import { usePortalContext } from "../contexts/PortalContext";

const PARTICIPATION_PATHS = [
  {
    to: "/como-participar",
    badge: "Relato cidadão",
    title: "Registrar percepção ou relato ambiental",
    description:
      "Envie relatos sobre poeira, fumaça, odor ou eventos no seu bairro com proteção antispam (Turnstile) e garantia de privacidade (LGPD).",
    cta: "Abrir formulário de participação"
  },
  {
    to: "/conversar",
    badge: "Escuta pública",
    title: "Rodas de conversa e atividades no território",
    description:
      "Acompanhe os registros de campo, oficinas comunitárias, escutas públicas e ações presenciais do projeto UFF SEMEAR.",
    cta: "Ver conversas e atividades"
  },
  {
    to: "/agenda",
    badge: "Encontros",
    title: "Agenda pública de reuniões e oficinas",
    description:
      "Confira as próximas datas de reuniões abertas, seminários, visitas técnicas e atividades de extensão universitária.",
    cta: "Consultar agenda"
  },
  {
    to: "/inscricoes",
    badge: "Extensão UFF",
    title: "Inscrições em oficinas e atividades",
    description:
      "Participe como morador, estudante, pesquisador ou representante comunitário nas atividades abertas do SEMEAR.",
    cta: "Ver inscrições abertas"
  }
];

export function ParticipacaoPage() {
  const { buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="participacao-title" className="space-y-8 pb-12">
      <header className="semear-card p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-ok">Área 5 · Participação Popular</span>
          <span className="semear-badge semear-badge-neutral">Ciência Cidadã · UFF Volta Redonda</span>
        </div>
        <h1 id="participacao-title" className="mt-3 text-3xl font-black text-slate-900 md:text-4xl">
          Participação social e escuta no território
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
          O SEMEAR é um observatório construído junto com os moradores de Volta Redonda. Relate ocorrências ambientais,
          participe das rodas de conversa e acompanhe a agenda aberta de atividades.
        </p>
      </header>

      <ScientificPedagogyLayer
        title="Como sua participação fortalece o observatório"
        understand={
          <p>
            Moradores percebem no cotidiano episódios de poeira, fumaça, odores e problemas de infraestrutura que nem
            sempre aparecem imediatamente nos sensores fixos. Compartilhar seu relato ajuda a orientar pesquisas,
            oficinas e prioridades de monitoramento.
          </p>
        }
        explore={
          <p>
            Escolha abaixo o canal mais adequado: enviar um relato ambiental, conhecer os registros das rodas de
            conversa já realizadas, consultar a agenda ou inscrever-se em oficinas da UFF.
          </p>
        }
        methodology={
          <p>
            Relatos cidadãos passam por moderação editorial e proteção de dados pessoais (LGPD): nomes, contatos e
            endereços residenciais nunca são publicados. Relatos não substituem denúncias formais aos órgãos
            ambientais ou atendimento de emergência médica.{" "}
            <Link to="/privacidade-lgpd" className="font-bold text-brand-primary underline">
              Ler política de privacidade e LGPD
            </Link>
            .
          </p>
        }
      />

      <section aria-labelledby="canais-participacao-heading">
        <h2 id="canais-participacao-heading" className="mb-4 text-xl font-black text-slate-900">
          Canais de participação pública
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PARTICIPATION_PATHS.map((item) => (
            <article key={item.to} className="semear-card semear-card-interactive flex flex-col justify-between p-6">
              <div>
                <span className="semear-badge semear-badge-info">{item.badge}</span>
                <h3 className="mt-3 text-lg font-black text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{item.description}</p>
              </div>
              <div className="mt-5">
                <Link to={buildContextualLink(item.to)} className="ui-btn text-xs">
                  {item.cta}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </PortalPageShell>
  );
}
