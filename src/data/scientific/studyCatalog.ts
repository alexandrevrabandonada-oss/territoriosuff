export interface StudyCatalogEntry {
  slug: string;
  code: string;
  reportId: string;
  theme: string;
  question: string;
  shortSynthesis: string;
  exploreHref: string;
  exploreLabel: string;
  downloadHref: string;
  relatedSlugs: string[];
}

export const STUDY_CATALOG: StudyCatalogEntry[] = [
  {
    slug: "qualidade-do-ar",
    code: "REL-34-A",
    reportId: "semear-34-relatorio-a-qualidade-ar",
    theme: "Qualidade do ar",
    question: "Como evoluiu a qualidade do ar em Volta Redonda entre 2020 e 2026?",
    shortSynthesis:
      "As 3 estações oficiais do INEA somaram 304 estação-dias (PM10) e 466 estação-dias (PM2.5) acima da referência OMS 2021 — unidade que soma estações e não equivale a dias distintos.",
    exploreHref: "/ambiente?aba=series&indicador=pm10&tema=ar",
    exploreLabel: "Abrir mapa e séries no Ambiente",
    downloadHref: "/data/air/attention-episodes-2020-2026.csv",
    relatedSlugs: ["ambiente-e-saude-exploratorio", "desigualdades-territoriais"]
  },
  {
    slug: "internacoes-respiratorias",
    code: "REL-34-B",
    reportId: "semear-34-relatorio-b-internacoes-respiratorias",
    theme: "Saúde coletiva",
    question: "Como evoluíram as internações respiratórias de residentes no SUS (2020–2026)?",
    shortSynthesis:
      "Entre jan/2020 e set/2026 (81 meses contínuos), moradores de Volta Redonda somaram 12.069 internações respiratórias aprovadas pelo SUS, incluindo 21 meses recentes provisórios.",
    exploreHref: "/saude?aba=internacoes&tema=saude&indicador=sih_respiratorias",
    exploreLabel: "Explorar gráfico e tabela em Saúde",
    downloadHref: "/data/saude/volta-redonda-saude-coletiva.json",
    relatedSlugs: ["ambiente-e-saude-exploratorio", "rede-assistencial-cnes"]
  },
  {
    slug: "desigualdades-territoriais",
    code: "REL-34-C",
    reportId: "semear-34-relatorio-c-desigualdades-territoriais",
    theme: "Desigualdades urbanas",
    question: "Quais desigualdades de saneamento, arborização e renda aparecem nos 58 bairros?",
    shortSynthesis:
      "O Censo IBGE 2022 registra renda mediana variando de R$ 1.212 (Belo Horizonte) a R$ 6.000 (Jardim Suíça), com 8 bairros abaixo de 90% de esgoto e 31 bairros com 40% ou mais dos moradores sem árvores na via.",
    exploreHref: "/territorios?tema=territorio&indicador=saneamento",
    exploreLabel: "Explorar atlas de bairros",
    downloadHref: "/data/relatorios/semear-34-scientific-reports.json",
    relatedSlugs: ["qualidade-do-ar", "rede-assistencial-cnes"]
  },
  {
    slug: "rede-assistencial-cnes",
    code: "REL-34-D",
    reportId: "semear-34-relatorio-d-rede-assistencial-cnes",
    theme: "Rede SUS (CNES)",
    question: "Como se distribui a rede de estabelecimentos cadastrados no CNES em Volta Redonda?",
    shortSynthesis:
      "De 1.227 registros no CNES (1.119 cadastrados como ativos; 108 desabilitados), 814 são consultórios isolados e 115 pertencem à administração pública — cadastro administrativo não comprova capacidade de atendimento.",
    exploreHref: "/saude?aba=rede&tema=saude&indicador=cnes",
    exploreLabel: "Ver distribuição CNES em Saúde",
    downloadHref: "/data/saude/volta-redonda-cnes-estrutura.json",
    relatedSlugs: ["internacoes-respiratorias", "desigualdades-territoriais"]
  },
  {
    slug: "ambiente-e-saude-exploratorio",
    code: "REL-34-E",
    reportId: "semear-34-relatorio-e-exploratorio-ambiente-saude",
    theme: "Ambiente e saúde",
    question: "Que cuidados são necessários ao cruzar PM10 e internações respiratórias?",
    shortSynthesis:
      "Na comparação mensal entre a estação VR - Belmonte e as internações respiratórias da cidade, sazonalidade de inverno e viroses influenciam os dois indicadores juntos — correlação ecológica não prova causalidade individual.",
    exploreHref: "/saude?aba=especializada&tema=saude",
    exploreLabel: "Abrir painel integrado em Saúde",
    downloadHref: "/data/relatorios/semear-34-scientific-reports.json",
    relatedSlugs: ["qualidade-do-ar", "internacoes-respiratorias"]
  }
];

export function resolveStudyEntry(slugOrId?: string): StudyCatalogEntry | undefined {
  if (!slugOrId) return undefined;
  const needle = slugOrId.toLowerCase().trim();
  return STUDY_CATALOG.find(
    (entry) =>
      entry.slug === needle ||
      entry.code.toLowerCase() === needle ||
      entry.reportId.toLowerCase() === needle
  );
}
