import { Link } from "react-router-dom";

import { usePortalContext } from "../../contexts/PortalContext";

export type PortalAreaKey = "ambiente" | "territorios" | "saude" | "conhecimento" | "participacao";

interface NextStepsStripProps {
  currentArea: PortalAreaKey;
  heading?: string;
}

const NEIGHBORHOOD_TO_INEA_STATION: Record<string, { stationId: string; stationName: string }> = {
  belmonte: { stationId: "69", stationName: "VR - Belmonte" },
  retiro: { stationId: "70", stationName: "VR - Retiro" },
  "vila santa cecília": { stationId: "71", stationName: "VR - Santa Cecília" },
  "vila santa cecilia": { stationId: "71", stationName: "VR - Santa Cecília" }
};

export function NextStepsStrip({
  currentArea,
  heading = "Próximos passos nesta investigação"
}: NextStepsStripProps) {
  const { context, buildContextualLink } = usePortalContext();
  const bairroKey = (context.bairro || "").trim().toLowerCase();
  const matchedStation = bairroKey ? NEIGHBORHOOD_TO_INEA_STATION[bairroKey] : undefined;

  const allSteps: Array<{ key: PortalAreaKey; to: string; label: string; detail: string }> = [
    {
      key: "ambiente",
      to: buildContextualLink(
        "/ambiente",
        matchedStation ? { estacao: matchedStation.stationId } : undefined
      ),
      label: matchedStation
        ? `Qualidade do ar em ${matchedStation.stationName}`
        : context.estacao
          ? "Explorar estação e séries históricas do ar"
          : "Monitoramento do ar e meteorologia",
      detail: context.bairro
        ? `Veja estações e dados oficiais próximos sem sair do recorte (${context.bairro}).`
        : "Consulte o mapa das estações, disponibilidade real e séries 2020–2026."
    },
    {
      key: "territorios",
      to: buildContextualLink("/territorios"),
      label: context.bairro
        ? `Perfil e infraestrutura de ${context.bairro}`
        : "Explorar os 58 bairros no atlas",
      detail: "Saneamento, renda, arborização, estabelecimentos de saúde e comparador."
    },
    {
      key: "saude",
      to: buildContextualLink("/saude"),
      label: "Saúde coletiva em Volta Redonda",
      detail: "Internações hospitalares pelo SUS de residentes (SIH-SUS 2020–2026) e rede CNES."
    },
    {
      key: "conhecimento",
      to: buildContextualLink("/conhecimento"),
      label: "Estudos reproduzíveis e fontes",
      detail: "Leia as perguntas de pesquisa, evidências e baixe os datasets oficiais."
    },
    {
      key: "participacao",
      to: buildContextualLink("/participacao"),
      label: context.bairro
        ? `Registrar percepção ou relato em ${context.bairro}`
        : "Participação social e escuta no território",
      detail: "Relatos ambientais cidadãos, rodas de conversa e agenda pública."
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
          <span className="text-xs font-semibold text-slate-600">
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
            <strong className="block text-sm font-bold text-brand-primary">{step.label} →</strong>
            <span className="mt-1 block text-xs leading-relaxed text-slate-700">{step.detail}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
