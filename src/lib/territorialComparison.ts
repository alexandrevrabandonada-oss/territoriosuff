export type MeasureGroup = Record<string, number | null>;

export interface TerritoryAtlasRecord {
  code: string;
  name: string;
  neighborhoodCode: string | null;
  population: number | null;
  water: {
    sourceCounts: MeasureGroup;
    sourceDenominator: number | null;
  };
  sewer: {
    householdCounts: MeasureGroup;
    householdDenominator: number | null;
  };
  waste: {
    householdCounts: MeasureGroup;
    householdDenominator: number | null;
  };
  income: {
    meanMonthlyNominalBRL: number | null;
    medianMonthlyNominalBRL: number | null;
  };
  surroundings: {
    denominatorResidents: number | null;
    counts: MeasureGroup;
    sourcePercentages: MeasureGroup | null;
  };
}

export interface NeighborhoodAgeProfile {
  dwellings: number;
  occupiedPrivateDwellings: number;
  ageUniverse: number;
  children0to4: number;
  age60Plus: number;
}

export interface TerritorialComparisonRow {
  id: string;
  label: string;
  universe: string;
  unit: "count" | "percent" | "currency";
  nature: "medido";
  source: string;
  limitation: string;
  nonAdditiveMedian?: boolean;
  valueA: number | null;
  numeratorA: number | null;
  denominatorA: number | null;
  valueB: number | null;
  numeratorB: number | null;
  denominatorB: number | null;
  delta: number | null;
  comparable: boolean;
}

function safeRate(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
  publishedRate?: number | null
): { value: number | null; numerator: number | null; denominator: number | null } {
  if (typeof numerator === "number" && typeof denominator === "number" && denominator > 0) {
    return { value: (numerator / denominator) * 100, numerator, denominator };
  }
  if (typeof numerator === "number" && denominator === null && typeof publishedRate === "number") {
    return { value: publishedRate, numerator, denominator: null };
  }
  return { value: null, numerator: numerator ?? null, denominator: denominator ?? null };
}

function buildRow(
  meta: Omit<TerritorialComparisonRow, "valueA" | "numeratorA" | "denominatorA" | "valueB" | "numeratorB" | "denominatorB" | "delta" | "comparable">,
  a: { value: number | null; numerator: number | null; denominator: number | null },
  b: { value: number | null; numerator: number | null; denominator: number | null }
): TerritorialComparisonRow {
  const comparable = typeof a.value === "number" && typeof b.value === "number";
  return {
    ...meta,
    valueA: a.value,
    numeratorA: a.numerator,
    denominatorA: a.denominator,
    valueB: b.value,
    numeratorB: b.numerator,
    denominatorB: b.denominator,
    delta: comparable ? Number((a.value! - b.value!).toFixed(1)) : null,
    comparable,
  };
}

export function compareNeighborhoods(
  a: TerritoryAtlasRecord,
  b: TerritoryAtlasRecord,
  profilesByCode?: Record<string, NeighborhoodAgeProfile>
): TerritorialComparisonRow[] {
  const profA = profilesByCode?.[a.code];
  const profB = profilesByCode?.[b.code];
  const wasteNum = (rec: TerritoryAtlasRecord) => {
    const home = rec.waste.householdCounts.V00397;
    const container = rec.waste.householdCounts.V00398;
    if (home === null && container === null) return null;
    if (home === undefined && container === undefined) return null;
    return (home ?? 0) + (container ?? 0);
  };

  return [
    buildRow(
      {
        id: "population",
        label: "População residente",
        universe: "Habitantes recenseados (Censo 2022)",
        unit: "count",
        nature: "medido",
        source: "IBGE, Agregados Básicos Censo 2022",
        limitation: "Retrato censitário de 2022; não capta variações populacionais posteriores.",
      },
      { value: a.population, numerator: a.population, denominator: null },
      { value: b.population, numerator: b.population, denominator: null }
    ),
    buildRow(
      {
        id: "water-network",
        label: "Água por rede geral como fonte principal",
        universe: "Domicílios particulares permanentes ocupados",
        unit: "percent",
        nature: "medido",
        source: "IBGE, Características dos Domicílios 2 (V00111)",
        limitation: "Mede forma principal de abastecimento, não continuidade diária ou potabilidade.",
      },
      safeRate(a.water.sourceCounts.V00111, a.water.sourceDenominator),
      safeRate(b.water.sourceCounts.V00111, b.water.sourceDenominator)
    ),
    buildRow(
      {
        id: "sewer-network",
        label: "Esgoto em rede geral ou pluvial",
        universe: "Domicílios particulares permanentes ocupados",
        unit: "percent",
        nature: "medido",
        source: "IBGE, Características dos Domicílios 2 (V00309)",
        limitation: "Categoria distinta de fossa séptica ligada à rede; não comprova tratamento de esgoto.",
      },
      safeRate(a.sewer.householdCounts.V00309, a.sewer.householdDenominator),
      safeRate(b.sewer.householdCounts.V00309, b.sewer.householdDenominator)
    ),
    buildRow(
      {
        id: "waste-collected",
        label: "Lixo coletado (domicílio ou caçamba)",
        universe: "Domicílios particulares permanentes ocupados",
        unit: "percent",
        nature: "medido",
        source: "IBGE, Características dos Domicílios 2 (V00397 + V00398)",
        limitation: "Não distingue frequência semanal da coleta nem separação seletiva.",
      },
      safeRate(wasteNum(a), a.waste.householdDenominator),
      safeRate(wasteNum(b), b.waste.householdDenominator)
    ),
    buildRow(
      {
        id: "income-median",
        label: "Rendimento nominal mediano mensal do responsável",
        universe: "Responsáveis por domicílio com rendimento",
        unit: "currency",
        nature: "medido",
        nonAdditiveMedian: true,
        source: "IBGE, Rendimento do Responsável (Censo 2022)",
        limitation: "Mediana não é aditiva nem pode ser combinada por média simples entre bairros ou setores; refere-se à data do Censo.",
      },
      { value: a.income.medianMonthlyNominalBRL, numerator: null, denominator: null },
      { value: b.income.medianMonthlyNominalBRL, numerator: null, denominator: null }
    ),
    ...(profA && profB
      ? [
          buildRow(
            {
              id: "children-0-4",
              label: "Crianças de 0 a 4 anos no perfil demográfico",
              universe: "População residente com idade declarada (Censo 2022)",
              unit: "percent",
              nature: "medido",
              source: "IBGE, Perfil Etário por Bairro (Censo 2022)",
              limitation: "Faixa etária biologicamente sensível no território; não mede incidência ou internação respiratória.",
            },
            safeRate(profA.children0to4, profA.ageUniverse),
            safeRate(profB.children0to4, profB.ageUniverse)
          ),
          buildRow(
            {
              id: "elderly-60-plus",
              label: "Pessoas com 60 anos ou mais no perfil demográfico",
              universe: "População residente com idade declarada (Censo 2022)",
              unit: "percent",
              nature: "medido",
              source: "IBGE, Perfil Etário por Bairro (Censo 2022)",
              limitation: "Faixa etária relevante para atenção à saúde coletiva; exige padronização etária em análises epidemiológicas.",
            },
            safeRate(profA.age60Plus, profA.ageUniverse),
            safeRate(profB.age60Plus, profB.ageUniverse)
          ),
        ]
      : []),
    buildRow(
      {
        id: "no-trees",
        label: "Moradores em vias sem arborização na face",
        universe: "Moradores em domicílios avaliados no entorno (universo distinto de domicílios)",
        unit: "percent",
        nature: "medido",
        source: "IBGE, Entorno dos Domicílios — Moradores (v05200_v05230)",
        limitation: "Avalia presença de árvores na face do logradouro; não mede área verde total ou microclima.",
      },
      safeRate(a.surroundings.counts.v05200_v05230, a.surroundings.denominatorResidents, a.surroundings.sourcePercentages?.v05200_v05230),
      safeRate(b.surroundings.counts.v05200_v05230, b.surroundings.denominatorResidents, b.surroundings.sourcePercentages?.v05200_v05230)
    ),
  ];
}
