import { Link } from "react-router-dom";

import { usePortalContext } from "../../contexts/PortalContext";
import { CANONICAL_STATIONS, neighborhoodToIneaStationId } from "../../lib/portalContextContract";

export type PortalAreaKey = "ambiente" | "territorios" | "saude" | "conhecimento" | "participacao";

interface NextStepsStripProps {
  currentArea: PortalAreaKey;
  heading?: string;
}

export function NextStepsStrip({
  currentArea,
  heading = "Próximos passos nesta investigação"
}: NextStepsStripProps) {
  const { context, buildContextualLink } = usePortalContext();
  const matchedStationId = neighborhoodToIneaStationId(context.bairro);
  const matchedStationMeta = matchedStationId ? CANONICAL_STATIONS[matchedStationId] : undefined;

  const knowledgeOverride =
    currentArea === "ambiente"
      ? { tema: "ar", estudo: "qualidade-ar" }
      : currentArea === "territorios"
        ? { tema: "territorio", estudo: "desigualdades-territoriais" }
        : currentArea === "saude"
          ? { tema: "saude", estudo: "ambiente-saude" }
          : undefined;

  const allSteps: Array<{ key: PortalAreaKey; to: string; label: string; detail: string }> = [
    {
      key: "ambiente",
      to: buildContextualLink(
        "/ambiente",
        matchedStationId ? { estacao: matchedStationId, tema: "ar" } : { tema: "ar" }
      ),
      label: matchedStationMeta
        ? `Qualidade do ar na estação ${matchedStationMeta.shortLabel}`
        : context.estacao && CANONICAL_STATIONS[context.estacao]
          ? `Explorar estação ${CANONICAL_STATIONS[context.estacao].shortLabel}`
          : "Monitoramento do ar e meteorologia",
      detail: matchedStationMeta
        ? `O bairro ${context.bairro} sedia esta estação oficial INEA (séries de PM10 e PM2.5).`
        : context.bairro
          ? `Consulte a estação oficial de referência sem inferir exposição individual em ${context.bairro}.`
          : "Explore o mapa das estações oficiais, séries 2020–2026 e cobertura real."
    },
    {
      key: "territorios",
      to: buildContextualLink("/territorios", { tema: "territorio" }),
      label: context.bairro
        ? `Perfil e infraestrutura de ${context.bairro}`
        : "Explorar os bairros no Atlas Territorial",
      detail: context.bairro
        ? `Compare ${context.bairro} com outros bairros em saneamento, renda, arborização e unidades de saúde.`
        : "Saneamento, renda, arborização, estabelecimentos de saúde e comparador de bairros."
    },
    {
      key: "saude",
      to: buildContextualLink(
        currentArea === "ambiente" ? "/saude?aba=especializada" : "/saude",
        { tema: "saude" }
      ),
      label:
        currentArea === "ambiente"
          ? "Cruzar ar e internações (painel especializado)"
          : "Saúde coletiva em Volta Redonda",
      detail: "Série municipal de internações pelo SUS (residentes, 2020–2026) e rede assistencial sem atribuição por bairro."
    },
    {
      key: "conhecimento",
      to: buildContextualLink("/conhecimento", knowledgeOverride),
      label: "Estudos relacionados, fontes e metodologia",
      detail:
        currentArea === "saude"
          ? "Consulte os cuidados ao cruzar qualidade do ar e internações hospitalares e baixe os dados."
          : "Leia perguntas de pesquisa, evidências e metodologias com links de retorno ao recorte."
    },
    {
      key: "participacao",
      to: buildContextualLink("/participacao", { tema: "participacao" }),
      label: context.bairro
        ? `Relatos e escuta cidadã em ${context.bairro}`
        : "Participação social e ciência cidadã",
      detail: "Registre percepções de poeira ou infraestrutura urbana e acompanhe a agenda pública da UFF."
    }
  ];

  const steps = allSteps.filter((item) => item.key !== currentArea);

  return (
    <section aria-labelledby="next-steps-heading" className="atlas-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="next-steps-heading" className="text-base font-black text-slate-900">
          {heading}
        </h2>
        {context.bairro && (
          <span className="text-xs font-semibold text-slate-700">
            Recorte preservado: <strong>{context.bairro}</strong>
          </span>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <Link
            key={step.key}
            to={step.to}
            className="semear-card semear-card-interactive block p-3.5 no-underline"
          >
            <strong className="block text-sm font-bold text-brand-primary">{step.label}{"\u00A0"}→</strong>
            <span className="mt-1 block text-xs leading-relaxed text-slate-700 no-underline">{step.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
