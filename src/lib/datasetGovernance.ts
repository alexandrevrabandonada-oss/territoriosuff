/**
 * Contratos de governança, proveniência e atualização de datasets (preparação SEMEAR 4.0).
 * Na SEMEAR 3.4 todas as atualizações produtivas automáticas e deploys recorrentes
 * permanecem explicitamente DESATIVADOS (`autoUpdateEnabled: false`, `autoDeployEnabled: false`).
 */

export type DatasetOperationalStatus = "available" | "degraded" | "unavailable";

export interface DatasetGovernanceContract {
  datasetId: string;
  title: string;
  publicPath: string;
  sourceName: string;
  sourceUrl: string;
  cadence: "monthly" | "quarterly" | "annual" | "census_decennial";
  maxAgeDays: number;
  autoUpdateEnabled: false;
  autoDeployEnabled: false;
  retrospectiveRevisionPolicy: string;
  qualityGateRule: string;
  privacyRule: string;
}

export interface DatasetVersionSnapshot {
  datasetId: string;
  version: string;
  sha256: string;
  extractedAt: string;
  recordCount: number;
  operationalStatus: DatasetOperationalStatus;
}

export interface DatasetUpdateEvaluation {
  datasetId: string;
  changed: boolean;
  temporalValidity: "valid" | "stale" | "unknown";
  ageDays: number | null;
  retrospectiveRevisionDetected: boolean;
  requiresHumanReview: boolean;
  notes: string[];
}

export const SEMEAR_40_DATASET_CONTRACTS: readonly DatasetGovernanceContract[] = [
  {
    datasetId: "sih-sus-volta-redonda",
    title: "Internações Hospitalares SUS por Residência (Volta Redonda 3306305)",
    publicPath: "/data/saude/volta-redonda-saude-coletiva.json",
    sourceName: "DATASUS TabNet · SIH/SUS (nrrj.def) + IBGE SIDRA 6579",
    sourceUrl: "https://tabnet.datasus.gov.br/cgi/deftohtm.exe?sih/cnv/nrrj.def",
    cadence: "monthly",
    maxAgeDays: 45,
    autoUpdateEnabled: false,
    autoDeployEnabled: false,
    retrospectiveRevisionPolicy: "Últimos 3 meses de atendimento e anos 2025–2026 marcados como provisórios; divergências em meses consolidados exigem nota de revisão.",
    qualityGateRule: "Cobertura calendário contínua (missingCalendarMonths === 0), sem converter ausências em zero.",
    privacyRule: "Supressão primária (< 5 casos) e complementar por linha/subtotal com auditPublicHealthPayload() === 0.",
  },
  {
    datasetId: "cnes-estrutura-volta-redonda",
    title: "Estrutura Assistencial Cadastrada CNES (Volta Redonda 330630)",
    publicPath: "/data/saude/volta-redonda-cnes-estrutura.json",
    sourceName: "Ministério da Saúde — API Dados Abertos CNES",
    sourceUrl: "https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=330630",
    cadence: "quarterly",
    maxAgeDays: 120,
    autoUpdateEnabled: false,
    autoDeployEnabled: false,
    retrospectiveRevisionPolicy: "Registro cadastral instantâneo; comparações entre extrações devem preservar data_atualizacao e situação ativo/desabilitado.",
    qualityGateRule: "Classificação obrigatória por natureza jurídica CONCLA/IBGE e separação de consultórios isolados (tipo 22).",
    privacyRule: "Apenas dados institucionais de estabelecimentos; sem telefones pessoais ou microdados de pacientes.",
  },
  {
    datasetId: "inea-qualidade-ar-vr",
    title: "Séries Históricas INEA de Material Particulado (Volta Redonda 2020–2026)",
    publicPath: "/data/air/",
    sourceName: "INEA / RJ — Rede Automática de Monitoramento da Qualidade do Ar",
    sourceUrl: "https://www.inea.rj.gov.br/",
    cadence: "monthly",
    maxAgeDays: 45,
    autoUpdateEnabled: false,
    autoDeployEnabled: false,
    retrospectiveRevisionPolicy: "Preservar hashes de planilhas brutas; revisões de validação do INEA geram nova versão versionada sem sobrescrever histórico.",
    qualityGateRule: "Cobertura horária explícita por estação; proibido imputar horas ausentes ou rotular como tempo real.",
    privacyRule: "Dados ambientais públicos sem identificação individual.",
  },
  {
    datasetId: "ibge-atlas-bairros-2022",
    title: "Atlas Integrado dos 58 Bairros de Volta Redonda (IBGE Censo 2022)",
    publicPath: "src/data/volta-redonda-atlas-integrado-2022.json",
    sourceName: "IBGE — Agregados por Setores e Bairros (Censo Demográfico 2022)",
    sourceUrl: "https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-demografico-2022.html",
    cadence: "census_decennial",
    maxAgeDays: 3650,
    autoUpdateEnabled: false,
    autoDeployEnabled: false,
    retrospectiveRevisionPolicy: "Base censitária congelada; somente revisões oficiais publicadas pelo IBGE alteram o snapshot.",
    qualityGateRule: "Reconciliação de denominadores (domicílios vs moradores vs população total) e medianas não aditivas.",
    privacyRule: "Agregados censitários oficiais do IBGE com sigilo estatístico na origem.",
  },
];

export function evaluateDatasetUpdate(
  contract: DatasetGovernanceContract,
  previous: DatasetVersionSnapshot | null,
  current: DatasetVersionSnapshot,
  referenceNowIso: string = new Date().toISOString()
): DatasetUpdateEvaluation {
  const notes: string[] = [];
  const changed = !previous || previous.sha256 !== current.sha256;

  let ageDays: number | null = null;
  let temporalValidity: "valid" | "stale" | "unknown" = "unknown";
  const parsedExtracted = Date.parse(current.extractedAt);
  const parsedRef = Date.parse(referenceNowIso);
  if (Number.isFinite(parsedExtracted) && Number.isFinite(parsedRef)) {
    ageDays = Math.max(0, Math.floor((parsedRef - parsedExtracted) / (1000 * 60 * 60 * 24)));
    temporalValidity = ageDays <= contract.maxAgeDays ? "valid" : "stale";
    if (temporalValidity === "stale") {
      notes.push(`Dataset excede validade temporal (${ageDays}d > ${contract.maxAgeDays}d).`);
    }
  } else {
    notes.push("Timestamp de extração inválido ou ausente.");
  }

  const retrospectiveRevisionDetected = Boolean(
    previous && changed && previous.recordCount === current.recordCount
  );
  if (retrospectiveRevisionDetected) {
    notes.push("Hash SHA-256 alterado mantendo a mesma quantidade de registros: possível revisão retrospectiva na fonte oficial.");
  }
  if (current.operationalStatus !== "available") {
    notes.push(`Disponibilidade da fonte em estado "${current.operationalStatus}".`);
  }

  return {
    datasetId: contract.datasetId,
    changed,
    temporalValidity,
    ageDays,
    retrospectiveRevisionDetected,
    requiresHumanReview: changed || temporalValidity !== "valid" || current.operationalStatus !== "available",
    notes,
  };
}
