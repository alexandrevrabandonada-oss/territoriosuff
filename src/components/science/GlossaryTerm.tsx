import { useEffect, useId, useRef, useState } from "react";

export interface GlossaryDefinition {
  term: string;
  fullName: string;
  plainExplanation: string;
  caution?: string;
}

export const SEMEAR_GLOSSARY: Record<string, GlossaryDefinition> = {
  PM10: {
    term: "PM10",
    fullName: "Material Particulado com diâmetro até 10 micrômetros",
    plainExplanation:
      "Poeira e partículas finas suspensas no ar que conseguem entrar pelo nariz e chegar às vias respiratórias.",
    caution: "Uma leitura pontual de estação não mede a exposição individual dentro de casa."
  },
  "PM2.5": {
    term: "PM2.5",
    fullName: "Material Particulado Fino com diâmetro até 2,5 micrômetros",
    plainExplanation:
      "Partículas microscópicas ainda menores que o PM10, capazes de atingir as partes mais profundas dos pulmões.",
    caution: "A OMS recomenda médias de referência mais rigorosas que os padrões nacionais vigentes."
  },
  AIH: {
    term: "AIH",
    fullName: "Autorização de Internação Hospitalar",
    plainExplanation:
      "Registro oficial usado pelo SUS para contabilizar internações hospitalares públicas ou conveniadas.",
    caution: "Representa internações pagas no SUS, não atendimentos ambulatoriais ou rede privada."
  },
  "SIH-SUS": {
    term: "SIH-SUS",
    fullName: "Sistema de Informações Hospitalares do SUS",
    plainExplanation:
      "Base pública do Ministério da Saúde (DATASUS) com registros mensais agregados de internações hospitalares.",
    caution: "No SEMEAR os dados referem-se ao município de residência (Volta Redonda), sem desagregação por bairro."
  },
  CNES: {
    term: "CNES",
    fullName: "Cadastro Nacional de Estabelecimentos de Saúde",
    plainExplanation:
      "Registro oficial do Ministério da Saúde com hospitais, UBS, UPA, policlínicas e consultórios cadastrados no município.",
    caution: "Informa estrutura formal cadastrada, não fila ou ocupação instantânea de atendimento."
  },
  "CID-10": {
    term: "CID-10",
    fullName: "Classificação Internacional de Doenças (10ª revisão)",
    plainExplanation:
      "Código padronizado usado para agrupar diagnósticos médicos em estatísticas de saúde pública (ex.: Capítulo X — doenças respiratórias)."
  },
  OMS: {
    term: "OMS",
    fullName: "Organização Mundial da Saúde",
    plainExplanation:
      "Agência da ONU que publica diretrizes científicas de qualidade do ar (AQG 2021) baseadas em evidências de proteção à saúde."
  },
  INEA: {
    term: "INEA",
    fullName: "Instituto Estadual do Ambiente (RJ)",
    plainExplanation:
      "Órgão ambiental do Estado do Rio de Janeiro responsável pelas estações oficiais de monitoramento do ar em Volta Redonda (Belmonte, Retiro e Santa Cecília)."
  },
  IBGE: {
    term: "IBGE",
    fullName: "Instituto Brasileiro de Geografia e Estatística",
    plainExplanation:
      "Órgão oficial responsável pelo Censo Demográfico 2022, usado no SEMEAR para caracterizar os 58 bairros de Volta Redonda."
  }
};

interface GlossaryTermProps {
  term: keyof typeof SEMEAR_GLOSSARY;
  label?: string;
  expandFirst?: boolean;
}

export function GlossaryTerm({ term, label, expandFirst = false }: GlossaryTermProps) {
  const entry = SEMEAR_GLOSSARY[term];
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!entry) return <span>{label ?? term}</span>;

  const displayLabel = label ?? (expandFirst ? `${entry.fullName} (${entry.term})` : entry.term);

  return (
    <span ref={wrapperRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${entry.term}: ${entry.fullName}. Ativar para ver definição.`}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[26px] min-w-[26px] items-center rounded px-1 py-0.5 font-semibold text-brand-primary underline decoration-dotted underline-offset-4 hover:bg-blue-50"
      >
        <span>{displayLabel}</span>
      </button>

      {open && (
        <span
          id={panelId}
          role="region"
          aria-label={`Definição de ${entry.term}`}
          className="absolute left-0 top-full z-30 mt-1.5 block w-72 max-w-[85vw] rounded-lg border border-slate-300 bg-white p-3.5 text-left text-xs leading-relaxed text-slate-800 shadow-lg"
        >
          <span className="block font-bold text-slate-900">
            {entry.term} — {entry.fullName}
          </span>
          <span className="mt-1.5 block text-slate-700">{entry.plainExplanation}</span>
          {entry.caution && (
            <span className="mt-2 block rounded border-l-2 border-amber-700 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-950">
              Atenção: {entry.caution}
            </span>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 min-h-[26px] px-1 text-[11px] font-bold text-brand-primary underline"
          >
            Fechar definição
          </button>
        </span>
      )}
    </span>
  );
}
