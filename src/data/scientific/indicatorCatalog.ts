export type IndicatorDataNature = "medido" | "estimado" | "modelado" | "inferido";
export type IndicatorDomain =
  | "qualidade-do-ar"
  | "meteorologia"
  | "territorio-saneamento"
  | "saude-exposicao";

export interface ScientificIndicatorSpec {
  id: string;
  title: string;
  domain: IndicatorDomain;
  nature: IndicatorDataNature;
  natureLabel: string;
  natureExplanation: string;
  source: string;
  unit: string;
  spatialCoverage: string;
  period: string;
  updateFrequency: string;
  methodology: string;
  limitations: string;
  uncertainties: string;
  context: string;
  history: string;
  relatedRoute: string;
}

export const NATURE_META: Record<IndicatorDataNature, { label: string; toneClass: string; summary: string }> = {
  medido: {
    label: "Dado medido",
    toneClass: "border-emerald-800 bg-emerald-50 text-emerald-950",
    summary: "Registro direto de instrumento de campo ou recenseamento oficial, sujeito a cobertura e calibração.",
  },
  estimado: {
    label: "Dado estimado",
    toneClass: "border-sky-800 bg-sky-50 text-sky-950",
    summary: "Valor obtido por amostragem, agregação estatística ou cálculo derivado com margem de erro.",
  },
  modelado: {
    label: "Dado modelado",
    toneClass: "border-indigo-800 bg-indigo-50 text-indigo-950",
    summary: "Saída de modelo numérico ou reanálise em grade espacial, sujeita a revisões retroativas.",
  },
  inferido: {
    label: "Indicador inferido",
    toneClass: "border-amber-800 bg-amber-50 text-amber-950",
    summary: "Cruzamento contextual entre camadas distintas; apoia priorização territorial sem comprovar causalidade.",
  },
};

export const SCIENTIFIC_INDICATOR_CATALOG: ScientificIndicatorSpec[] = [
  {
    id: "inea-iqar-historico",
    title: "Qualidade do ar histórica (IQAr e poluentes INEA)",
    domain: "qualidade-do-ar",
    nature: "medido",
    natureLabel: "Dado medido",
    natureExplanation: "Leituras das estações automáticas oficiais do INEA consolidadas em séries históricas públicas.",
    source: "INEA / Portal Dados Abertos RJ (qualidade_ar.xlsx e histórico consolidado)",
    unit: "IQAr (adimensional) e concentrações em µg/m³ ou ppm conforme poluente",
    spatialCoverage: "4 estações fixas em Volta Redonda (Belmonte, Retiro, Santa Cecília e Vila Mury)",
    period: "Séries históricas consolidadas 2020–2026 (conforme disponibilidade por estação)",
    updateFrequency: "Ingestão periódica em lotes assíncronos (não representa monitoramento ao vivo ou tempo real)",
    methodology: "Consolidação de registros oficiais do INEA com cálculo transparente de cobertura válida, episódios de atenção e subíndices IQAr.",
    limitations: "Estações pontuais não representam uniformemente todos os bairros; existem janelas sem coleta ou parâmetros ausentes.",
    uncertainties: "Lacunas de amostragem e variações microclimáticas impedem extrapolar leituras pontuais para exposição individual.",
    context: "Permite acompanhar padrões sazonais, episódios históricos e cobertura da rede oficial em Volta Redonda.",
    history: "Integrado ao Radar INEA desde o ciclo v1.x com downloads públicos abertos e auditoria de linguagem de frescor.",
    relatedRoute: "/qualidade-ar/inea",
  },
  {
    id: "uff-aurassure-operacao",
    title: "Cobertura operacional da rede cidadã UFF / Aurassure",
    domain: "qualidade-do-ar",
    nature: "medido",
    natureLabel: "Dado medido",
    natureExplanation: "Telemetria operacional direta de recebimento, horário e cobertura das três estações universitárias.",
    source: "Rede complementar UFF SEMEAR / Aurassure (UFF, IFRJ e CRIAAD)",
    unit: "Percentual de cobertura 24h (%) e carimbo temporal da última coleta (UTC / horário local)",
    spatialCoverage: "3 endereços institucionais de referência em Volta Redonda (UFF, IFRJ e CRIAAD)",
    period: "Monitoramento operacional contínuo com janela móvel de 24 horas",
    updateFrequency: "Atualização periódica da situação operacional via tabela pública revisada",
    methodology: "Registro automatizado de disponibilidade e integridade de envio; concentrações de poluentes passam por portão de revisão técnica antes de qualquer liberação.",
    limitations: "Os pontos no mapa indicam endereços institucionais de referência e concentrações não aprovadas permanecem retidas.",
    uncertainties: "Sensores de baixo custo exigem calibração e validação pós-interrupção; idade da coleta não equivale a validação metrológica.",
    context: "Oferece transparência sobre o funcionamento da rede complementar sem divulgar concentrações não validadas.",
    history: "Boletins preliminares de 29 e 30/10/2026 foram retirados de circulação pública para revisão metodológica na SEMEAR 2.8.1.",
    relatedRoute: "/dados",
  },
  {
    id: "ibge-censo2022-saneamento",
    title: "Demografia, saneamento e renda por bairro (Censo 2022)",
    domain: "territorio-saneamento",
    nature: "medido",
    natureLabel: "Dado medido",
    natureExplanation: "Contagens e agregados oficiais do recenseamento demográfico do IBGE por setor censitário e bairro.",
    source: "IBGE — Agregados por Setores Censitários e Bairros, Censo Demográfico 2022",
    unit: "Habitantes, domicílios, percentuais (%) sobre denominador explícito e reais (R$ nominais)",
    spatialCoverage: "Município de Volta Redonda (IBGE 3306305): bairros oficiais e setores censitários",
    period: "Referência Censo Demográfico 2022 (divulgações 2024–2026)",
    updateFrequency: "Decenal, com atualizações pontuais de notas técnicas e malhas pelo IBGE",
    methodology: "Agregação fiel aos universos do IBGE mantendo separados domicílios particulares permanentes ocupados, moradores e responsáveis com rendimento.",
    limitations: "Rede geral ou pluvial de esgoto é categoria distinta de fossa séptica ligada à rede e não comprova tratamento efetivo dos efluentes.",
    uncertainties: "Setores censitários sem bairro associado e alterações urbanas posteriores a 2022 não são refletidos nas contagens censitárias.",
    context: "Permite identificar contrastes estruturais entre bairros em água, esgoto, coleta de lixo, arborização e renda.",
    history: "Incorporado ao Atlas Territorial na SEMEAR 2.6 e ampliado com comparador lado a lado na SEMEAR 3.0.",
    relatedRoute: "/mapa",
  },
  {
    id: "meteorologia-inmet-cemaden-nasa",
    title: "Meteorologia de apoio (INMET, CEMADEN e NASA POWER)",
    domain: "meteorologia",
    nature: "modelado",
    natureLabel: "Dado modelado",
    natureExplanation: "Combina estações de superfície (INMET/CEMADEN, medidos) com reanálise em grade espacial (NASA POWER, modelado).",
    source: "INMET, CEMADEN e NASA POWER (GEOS-IT / MERRA-2)",
    unit: "mm (precipitação), °C (temperatura), m/s e graus (vento), % (umidade)",
    spatialCoverage: "Região de Volta Redonda e grade espacial de reanálise (~0,5° no NASA POWER)",
    period: "Séries de apoio histórico e janelas meteorológicas verificadas em contrato local",
    updateFrequency: "Periódica; NASA POWER documenta latência típica de 2 a 3 dias e revisões retroativas",
    methodology: "Separação explícita entre registros de estações de superfície e variáveis de reanálise, preservando zero observado distinto de ausência (null).",
    limitations: "Variáveis de grade de reanálise suavizam fenômenos locais de vale e microclima urbano; estações de superfície podem ter janelas HTTP 204/ausentes.",
    uncertainties: "Preenchimentos retroativos de latência em reanálise exigem congelamento de janela e hash dos bytes para reprodutibilidade.",
    context: "Apoia a interpretação da dispersão atmosférica e do efeito de lavagem de chuva sobre material particulado.",
    history: "Contratos de proveniência INMET/CEMADEN/INEA verificados automaticamente em scripts/meteorology-source-contract.mjs.",
    relatedRoute: "/qualidade-ar/inea?modo=tempo",
  },
  {
    id: "exposicao-social-suscetibilidade",
    title: "Exposição social e suscetibilidade territorial",
    domain: "saude-exposicao",
    nature: "inferido",
    natureLabel: "Indicador inferido",
    natureExplanation: "Síntese contextual que sobrepõe vulnerabilidade socioespacial, infraestrutura urbana e rede ambiental.",
    source: "Síntese SEMEAR sobre dados públicos do IBGE (Censo 2022), INEA e equipamentos públicos",
    unit: "Faixas contextuais e proporções sobre universos declarados (sem escore clínico individual)",
    spatialCoverage: "Bairros e recortes territoriais de Volta Redonda",
    period: "Cruzamento contextual baseado no Censo 2022 e séries históricas disponíveis",
    updateFrequency: "Atualizado por ciclo metodológico publicado do portal",
    methodology: "Organiza camadas socioambientais lado a lado com denominadores explícitos para priorização de escuta e vigilância cidadã.",
    limitations: "Não mede dose individual de poluentes, não diagnostica agravos de saúde e não substitui estudos epidemiológicos.",
    uncertainties: "Proximidade geográfica de uma estação ou via não comprova causalidade nem quantifica exposição respiratória individual.",
    context: "Facilita leitura integrada de desigualdades territoriais e orienta perguntas para investigação científica rigorosa.",
    history: "Evoluído a partir do mapa de exposição social do Radar INEA e conectado ao Caderno de Investigação na SEMEAR 3.0.",
    relatedRoute: "/investigacao",
  },
  {
    id: "sih-sus-internacoes-vr",
    title: "Internações hospitalares do SUS por residência (SIH-SUS)",
    domain: "saude-exposicao",
    nature: "medido",
    natureLabel: "Dado medido",
    natureExplanation: "Registros administrativos oficiais de Autorizações de Internação Hospitalar (AIH) aprovadas pelo SUS, filtrados por município de residência (330630).",
    source: "DATASUS TabNet · SIH/SUS (Morbidade Hospitalar por Local de Residência - RJ, nrrj.def) + IBGE 6579 / Censo 2022",
    unit: "Contagem mensal de internações (AIH) e taxas brutas/padronizadas por 100 mil hab.",
    spatialCoverage: "Município de Volta Redonda (IBGE 3306305 / 330630 — sem desagregação por bairro)",
    period: "Séries mensais de janeiro de 2020 ao último lote publicado (com últimos 3 meses marcados como provisórios)",
    updateFrequency: "Ingestão periódica reproduzível com verificação SHA-256 dos CSVs oficiais e detecção de revisões",
    methodology: "Agrupamento pelo diagnóstico principal (CID-10 J00–J99, J12–J18, J40–J44, J45–J46 e I00–I99) com supressão primária (< 5 casos) e complementar antes da publicação.",
    limitations: "Representa internações financiadas pelo SUS (não indivíduos distintos nem incidência geral na população, excluindo internações exclusivamente privadas sem AIH); na Lista de Morbidade CID-10 do TabNet, DPOC (J44) aparece agregada como J40–J44.",
    uncertainties: "Defasagem de processamento faturado nos últimos 3 meses de atendimento, sazonalidade viral, oferta de leitos e risco de falácia ecológica.",
    context: "Permite contextualizar a demanda hospitalar respiratória e circulatória residente junto às séries ambientais de Volta Redonda sem atribuir causalidade.",
    history: "Integrado na SEMEAR 3.2 via pipeline reproduzível scripts/datasus-health-ingest.mjs e auditado por supressão complementar.",
    relatedRoute: "/qualidade-ar/inea/analises",
  },
  {
    id: "sim-obitos-vr",
    title: "Óbitos por causas respiratórias e circulatórias (SIM/DATASUS)",
    domain: "saude-exposicao",
    nature: "medido",
    natureLabel: "Dado medido",
    natureExplanation: "Declarações de Óbito oficiais consolidadas pelo Sistema de Informações sobre Mortalidade (SIM), por município de residência (330630).",
    source: "DATASUS TabNet · SIM (Óbitos por Residência - RJ, obt10rj.def)",
    unit: "Contagem mensal de óbitos de residentes (CID-10 J00–J99 e I00–I99)",
    spatialCoverage: "Município de Volta Redonda (IBGE 3306305 / 330630)",
    period: "Séries mensais a partir de 2020 (2025–2026 marcados como preliminares conforme DATASUS)",
    updateFrequency: "Ingestão periódica com marcação explícita de consolidação vs preliminar",
    methodology: "Extração por ano/mês do óbito e capítulo CID-10 com supressão obrigatória de células pequenas (< 5 casos) para evitar reidentificação.",
    limitations: "Não reflete exposição aguda imediata sem controle etário, comorbidades e tabagismo; anos recentes sujeitos a revisão retrospectiva.",
    uncertainties: "Atraso de encerramento e revisão de causa básica no SIM nos anos mais recentes.",
    context: "Oferece referência epidemiológica municipal complementar às internações do SIH-SUS.",
    history: "Integrado na SEMEAR 3.2 com separação rigorosa entre base consolidada e preliminar.",
    relatedRoute: "/qualidade-ar/inea/analises",
  },
  {
    id: "cnes-estrutura-assistencial-vr",
    title: "Estrutura Assistencial de Saúde (CNES · Volta Redonda)",
    domain: "saude-exposicao",
    nature: "medido",
    natureLabel: "Medido (cadastro oficial CNES/MS)",
    natureExplanation: "Registro administrativo oficial de estabelecimentos de saúde no Cadastro Nacional de Estabelecimentos de Saúde (CNES/MS).",
    unit: "estabelecimentos cadastrados",
    source: "Ministério da Saúde — API Dados Abertos CNES (estabelecimentos · município 330630)",
    spatialCoverage: "Município de Volta Redonda (IBGE 3306305 / 330630), agregado por tipo de unidade e bairro cadastral",
    period: "Extração cadastral oficial (dez/2026 — 1.227 estabelecimentos, 158 SUS/públicos)",
    updateFrequency: "Ingestão reproduzível via scripts/cnes-health-ingest.mjs com hash SHA-256 por página",
    methodology: "Paginação integral da API Dados Abertos CNES com agregação institucional por tipo de unidade (UBS/UBSF, hospitais, UPA/pronto-socorro) e filtro explícito de atendimento ambulatorial/hospitalar SUS.",
    limitations: "Presença física de estabelecimento cadastrado não mede ocupação de leitos, tempo de espera nem acesso efetivo; nomes de bairros no CNES podem divergir da malha censitária de 58 bairros do IBGE 2022.",
    uncertainties: "Coordenadas geográficas são opcionais no CNES e podem estar ausentes ou aproximadas em parte dos cadastros.",
    context: "Contextualiza a oferta assistencial municipal e sua distribuição territorial frente a desigualdades socioambientais.",
    history: "Integrado na SEMEAR 3.3 via API Dados Abertos do Ministério da Saúde.",
    relatedRoute: "/investigacao",
  },
];

export function getIndicatorById(id: string): ScientificIndicatorSpec | undefined {
  return SCIENTIFIC_INDICATOR_CATALOG.find((item) => item.id === id);
}

export function checkIndicatorCrossDomainCompatibility(
  first: ScientificIndicatorSpec,
  second: ScientificIndicatorSpec
): { directlyComparable: boolean; guidance: string } {
  if (first.id === second.id) {
    return {
      directlyComparable: true,
      guidance: "Mesmo indicador e mesma definição metodológica; compare somente sobre recortes com denominador e período explícitos.",
    };
  }
  if (first.domain === second.domain && first.nature === second.nature) {
    return {
      directlyComparable: false,
      guidance: "Mesmo domínio, mas fontes/unidades distintas. Use como contexto complementar sem somar ou fundir as séries.",
    };
  }
  return {
    directlyComparable: false,
    guidance: `Domínios ou naturezas distintas (${first.natureLabel} vs ${second.natureLabel}). A leitura conjunta serve apenas para contextualização territorial e não estabelece relação causal.`,
  };
}
