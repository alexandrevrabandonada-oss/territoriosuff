/**
 * Executable privacy, spatial-denominator, and epidemiological contracts
 * preparing SEMEAR 3.2 for future official DATASUS / IBGE integration.
 *
 * Strictly zero simulated health data; blocks ecological fallacy and
 * small-cell re-identification by construction.
 */

export type DatasusSourceId = "SIH_SUS" | "SIM" | "CNES" | "ESUS_APS";
export type HealthLocationBasis = "residence_municipality" | "attendance_municipality";
export type HealthRateBasis = "crude_per_100k" | "age_standardized_segi" | "raw_count_only";

export interface HealthIndicatorContract {
  source: DatasusSourceId;
  icd10ChapterOrGroup: string;
  municipalityIbgeCode: string;
  locationBasis: HealthLocationBasis;
  periodStart: string;
  periodEnd: string;
  caseCount: number | null;
  populationDenominator: number | null;
  denominatorSource: string;
  rateBasis: HealthRateBasis;
  confoundersDocumented: string[];
}

export interface HealthIntegrationAssessment {
  allowedForExploratoryDisplay: boolean;
  suppressedSmallCell: boolean;
  blockingReasons: string[];
  methodologicalWarnings: string[];
  crudeRatePer100k: number | null;
}

export const SMALL_CELL_SUPPRESSION_THRESHOLD = 5;

export interface DatasusSourceCatalogEntry {
  source: DatasusSourceId;
  officialName: string;
  priorityIndicators: string[];
  availableGranularity: string;
  historicalCoverage: string;
  keyBiasOrConfounder: string;
  privacyRule: string;
}

export const DATASUS_OFFICIAL_PREPARATION_CATALOG: DatasusSourceCatalogEntry[] = [
  {
    source: "SIH_SUS",
    officialName: "Sistema de Informações Hospitalares do SUS (AIH / TabNet / OpenDataSUS)",
    priorityIndicators: [
      "Internações por doenças do aparelho respiratório (CID-10 J00–J99)",
      "Internações por asma, DPOC e pneumonias por faixa etária (0–4 anos, 5–59, 60+ anos)",
    ],
    availableGranularity: "Municipal (IBGE 6/7 dígitos: Volta Redonda 330630/3306305); CNES hospitalar apenas sem dados pessoais",
    historicalCoverage: "Séries mensais oficiais públicas a partir de 2008+",
    keyBiasOrConfounder: "Volta Redonda é polo hospitalar regional: separar rigorosamente município de residência (MUN_RES) do município de internação (MUN_MOV).",
    privacyRule: "Microdados sem CPF/nome; contagens agregadas abaixo de 5 casos em subgrupos por idade/mês devem ser suprimidas.",
  },
  {
    source: "SIM",
    officialName: "Sistema de Informações sobre Mortalidade (DATASUS)",
    priorityIndicators: [
      "Óbitos por causas respiratórias (CID-10 J00–J99) por município de residência",
    ],
    availableGranularity: "Municipal por residência; defasagem de consolidação e revisão de declaração de óbito",
    historicalCoverage: "Anual / mensal consolidado (atraso operacional de encerramento)",
    keyBiasOrConfounder: "Exige padronização por faixa etária para comparar períodos ou municípios e controle de comorbidades/tabagismo.",
    privacyRule: "Zero microdados pessoais; supressão obrigatória de células < 5 casos.",
  },
  {
    source: "CNES",
    officialName: "Cadastro Nacional de Estabelecimentos de Saúde",
    priorityIndicators: [
      "Capacidade instalada (leitos clínicos/UTI, estabelecimentos e equipes de atenção básica)",
    ],
    availableGranularity: "Estabelecimento (CNES) e municipal",
    historicalCoverage: "Competências mensais públicas",
    keyBiasOrConfounder: "Variação na oferta hospitalar altera o número de internações observadas sem refletir necessariamente incidência de doença.",
    privacyRule: "Dados cadastrais públicos de estabelecimentos; não envolve registros de pacientes.",
  },
];

export function evaluateHealthIndicatorContract(
  input: HealthIndicatorContract
): HealthIntegrationAssessment {
  const blockingReasons: string[] = [];
  const methodologicalWarnings: string[] = [];

  if (!/^\d{6,7}$/.test(input.municipalityIbgeCode)) {
    blockingReasons.push("Código IBGE municipal obrigatório (granularidade mínima segura municipal).");
  }
  if (!/^CID-10\s+[A-Z]\d{2}/i.test(input.icd10ChapterOrGroup)) {
    blockingReasons.push("Agrupamento CID-10 explícito é obrigatório.");
  }
  if (input.locationBasis !== "residence_municipality") {
    blockingReasons.push("Para exposição territorial, internações por local de atendimento (MUN_MOV) misturam fluxos regionais e não podem ser cruzadas diretamente como desfecho local de residência.");
  }
  if (input.populationDenominator === null || !Number.isInteger(input.populationDenominator) || input.populationDenominator <= 0) {
    blockingReasons.push("Denominador populacional oficial (IBGE) é obrigatório para calcular taxas.");
  }
  if (input.caseCount === null || !Number.isInteger(input.caseCount) || input.caseCount < 0) {
    blockingReasons.push("Contagem agregada ausente ou inválida (ausência não equivale a zero).");
  }
  if (input.confoundersDocumented.length < 2) {
    blockingReasons.push("Documente ao menos 2 confundidores/vieses (ex.: sazonalidade viral, tabagismo, fluxo hospitalar, estrutura etária).");
  }

  const suppressedSmallCell =
    input.caseCount !== null && input.caseCount > 0 && input.caseCount < SMALL_CELL_SUPPRESSION_THRESHOLD;

  if (suppressedSmallCell) {
    methodologicalWarnings.push(`Contagem agregada (< ${SMALL_CELL_SUPPRESSION_THRESHOLD}) suprimida por proteção contra reidentificação.`);
  }
  if (input.rateBasis === "crude_per_100k") {
    methodologicalWarnings.push("Taxa bruta não controla diferenças de estrutura etária (use taxa padronizada OMS/SEGI em comparações temporais longas ou intermunicipais).");
  }
  methodologicalWarnings.push(
    "Risco de falácia ecológica: agregados municipais de saúde não comprovam causalidade individual nem exposição à poluição por bairro."
  );

  const canComputeRate =
    blockingReasons.length === 0 &&
    !suppressedSmallCell &&
    input.caseCount !== null &&
    input.populationDenominator !== null &&
    input.populationDenominator > 0;

  const crudeRatePer100k = canComputeRate
    ? Number((((input.caseCount as number) / (input.populationDenominator as number)) * 100000).toFixed(2))
    : null;

  return {
    allowedForExploratoryDisplay: blockingReasons.length === 0 && !suppressedSmallCell,
    suppressedSmallCell,
    blockingReasons,
    methodologicalWarnings,
    crudeRatePer100k,
  };
}
