import { useEffect, useState } from 'react';
import { SurfaceCard, Chip } from '../BrandSystem';
import {
  RADAR_EXPERIMENTAL_COMPARISON_NOTE,
  RADAR_EXPERIMENTAL_OBSERVATION_NOTE,
  RADAR_EXPERIMENTAL_OMS_CONAMA_LABEL,
  RADAR_EXPERIMENTAL_WEBLAKES_SEAL,
  RADAR_LOW_COVERAGE_WARNING,
  RADAR_NO_DATA_NOT_CLEAN_AIR
} from '../../data/air/radar-copy';
import { useRadarReleaseMetadata } from '../../data/air/useRadarReleaseMetadata';
import { RadarEvidenceStateBlock } from '../../pages/air/radar/RadarEvidenceStateBlock';
import { SITES } from '../../lib/inea/weblakesDictionary';
import { AUDIT_MODE_2024 } from '../../lib/inea/auditFlags';
import { loadIneaSummaryYear, type IneaSummaryMetric, type SummaryPayload } from '../../lib/inea/summaryLoader';

export function YearExplorer() {
  const releaseMetadata = useRadarReleaseMetadata();
  const [selectedYear, setSelectedYear] = useState<string>("2024");
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  useEffect(() => {
    let cancelled = false;

    setLoadingSummary(true);
    loadIneaSummaryYear(selectedYear)
      .then((data) => {
        if (!cancelled) {
          setSummary(data ?? null);
        }
      })
      .catch((err) => {
        console.error("Failed to load year summary:", err);
        if (!cancelled) {
          setSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSummary(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedYear]);

  const getExposureNotePM10 = (stationId: string, year: string, pData: IneaSummaryMetric | undefined) => {
    if (!pData) return null;
    const coverage = pData.coveragePct.toFixed(1);
    const mean = pData.mean !== null ? pData.mean.toFixed(2) : "N/A";
    const whoExceed = pData.exceedances?.WHO_24H || 0;
    const brExceed = pData.exceedances?.BR_24H_FINAL || 0;
    const isPartial = year === "2026";
    const coverageText = isPartial ? `cobertura parcial` : `cobertura anual`;
    const periodText = isPartial ? `de janeiro a maio em` : `em`;

    if (stationId === "69") {
      return (
        <p>
          A {coverageText} de PM10 de {coverage}% {periodText} {year} revelou média de {mean} µg/m³, com {whoExceed} dias com médias diárias superiores ao limite de saúde da OMS (45 µg/m³) e {brExceed} dias excedendo o padrão legal CONAMA 506/2024 (50 µg/m³), caracterizando eventos de atenção em {RADAR_EXPERIMENTAL_OMS_CONAMA_LABEL}.
        </p>
      );
    }
    if (stationId === "70") {
      return (
        <p>
          Registrou {coverageText} de PM10 de {coverage}% {periodText} {year} com média de {mean} µg/m³. Identificaram-se {whoExceed} dias acima da referência OMS e {brExceed} dias de excedência CONAMA 506/2024, indicando múltiplos eventos de atenção em {RADAR_EXPERIMENTAL_OMS_CONAMA_LABEL}.
        </p>
      );
    }
    if (stationId === "71") {
      const isInsufficient = year === "2021";
      return (
        <div className="space-y-1.5">
          <p>
            Apresentou a menor média registrada entre as três estações analisadas {periodText} {year}, com {coverageText} de {coverage}%, média de {mean} µg/m³, registrando {whoExceed} excedências diárias da OMS e {brExceed} excedências diárias do padrão CONAMA em {RADAR_EXPERIMENTAL_OMS_CONAMA_LABEL}.
          </p>
          {isInsufficient && (
            <p className="text-amber-500 font-bold border-t border-slate-800/40 pt-1.5 mt-1.5">
              ⚠️ Este recorte possui leituras públicas disponíveis, mas a cobertura anual ficou abaixo do patamar metodológico de 75%. Por isso, a média deve ser lida como média do período disponível, não como comparação anual plena.
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  const renderYearData = (year: string) => {
    if (year === "2024" && AUDIT_MODE_2024) {
      return (
        <div className="space-y-6">
          <div className="bg-amber-950/20 border border-amber-900/40 p-5 rounded-2xl text-xs text-slate-300 leading-relaxed space-y-3">
            <p className="font-bold text-amber-400 flex items-center gap-2 text-sm">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
              Coleta Anual 2024 em Auditoria Metodológica
            </p>
            <p>
              Por motivos de rigor científico, transparência e respeito à governança de dados, os resultados consolidados de 2024 foram temporariamente retirados de exibição pública. A equipe técnica do SEMEAR identificou uma divergência no comportamento de estado (stateful session) do endpoint público original que pode ter gerado contaminação cruzada entre poluentes durante a extração sequencial em lote.
            </p>
            <p>
              Para garantir a fidelidade das informações, os dados estão passando por recoleta e cruzamento. A visualização das médias anuais e excedências para o ano de 2024 será restabelecida assim que a auditoria for concluída.
            </p>
          </div>

          <div className="max-w-2xl mx-auto">
            <SurfaceCard className="bg-white border border-slate-300 p-6 rounded-2xl space-y-5 shadow-sm">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-lg font-bold text-slate-900">Piloto Mensal Validado — Volta Redonda - Retiro</h4>
                  <span className="text-xs text-emerald-800 font-bold uppercase tracking-wider block mt-0.5">
                    Estação ID: 70 | Período: Julho de 2024 (01/07 a 31/07)
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-700 block">Cobertura:</span>
                  <span className="text-sm font-mono font-bold text-emerald-800">
                    96.6% (719h/744h)
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <h5 className="text-xs font-black text-slate-700 uppercase tracking-widest">Poluente Auditado e Validado</h5>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-900">PM10 (Partículas Inaláveis)</span>
                    <span className="text-emerald-900 font-mono font-bold bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded text-xs">
                      Piloto Verificado
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-xs text-slate-700 block font-semibold">Média Mensal:</span>
                      <span className="text-xs font-mono font-bold text-slate-900">
                        35.09 µg/m³
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-700 block font-semibold">Pico Horário:</span>
                      <span className="text-xs font-mono font-bold text-slate-900">
                        177.71 µg/m³
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-700 block font-bold">Ultrapassagens OMS:</span>
                      <span className="text-xs font-bold block text-rose-800">
                        OMS 24h: 4 dias
                      </span>
                      <span className="text-xs font-bold block text-amber-900">
                        CONAMA 24h: 3 dias
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                <span className="block text-xs font-bold text-slate-900">
                  Nota editorial
                </span>
                <p className="leading-relaxed text-slate-700">
                  Este piloto mensal foi coletado de forma controlada e conferido manualmente com a plataforma pública, servindo como referência de calibração.
                </p>
              </div>
            </SurfaceCard>
          </div>
        </div>
      );
    }

    const isPartial2026 = year === "2026";

    return (
      <div className="space-y-6">
        {isPartial2026 && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            <span className="mt-0.5 shrink-0 font-bold" aria-hidden="true">!</span>
            <div>
              <strong>Ano parcial em andamento (acumulado até maio de 2026):</strong> os indicadores de 2026 são provisórios e não devem ser comparados com anos fechados.
            </div>
          </div>
        )}

        <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-5 text-xs leading-relaxed text-slate-800">
          <p className="text-sm font-bold text-slate-900">
            Como ler estes registros anuais
          </p>
          <p className="text-slate-700">
            Os valores refletem leituras horárias públicas da plataforma INEA/WebLakes. {RADAR_EXPERIMENTAL_COMPARISON_NOTE} A cobertura horária registrada orienta a leitura de atenção.
          </p>
          <div className="border-t border-slate-200 pt-2.5 text-xs font-medium text-slate-700">
            Referência metodológica: {RADAR_EXPERIMENTAL_WEBLAKES_SEAL}
          </div>
          <RadarEvidenceStateBlock
            state="partial"
            title="Cobertura e leitura anual"
            description={`Este explorador anual consolida cobertura e excedências (${releaseMetadata.methodologyVersion}), sem substituir ${RADAR_EXPERIMENTAL_OBSERVATION_NOTE}.`}
          />
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-black text-slate-900">
              PM10 · Material particulado inalável
            </h4>
            <span className="semear-badge semear-badge-ok">
              Série histórica consolidada
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {Object.entries(SITES).map(([stationId, site]) => {
              if (stationId === "72") {
                return (
                  <SurfaceCard key={stationId} className="flex min-h-[240px] flex-col justify-between rounded-xl border border-slate-300 bg-white p-6">
                    <div className="border-b border-slate-200 pb-3">
                      <h4 className="text-base font-bold text-slate-900">{site.name}</h4>
                      <span className="mt-0.5 block text-xs font-semibold text-slate-700">
                        Estação ID {stationId} · Volta Redonda
                      </span>
                    </div>
                    <div className="my-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs font-semibold text-slate-700">
                      Estação meteorológica sem sensor de PM10 nesta camada.
                    </div>
                    <div className="text-xs leading-normal text-slate-700">
                      Esta estação registra ventos e clima para análise de dispersão atmosférica.
                    </div>
                  </SurfaceCard>
                );
              }

              const stationData = summary?.[stationId];
              if (!stationData) return null;
              const pData = stationData.pollutants["18"];
              if (!pData) return null;

              const whoExceed = pData.exceedances?.WHO_24H || 0;
              const brExceed = pData.exceedances?.BR_24H_FINAL || 0;

              return (
                <SurfaceCard key={stationId} className="space-y-4 rounded-xl border border-slate-300 bg-white p-6">
                  <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">{site.name}</h4>
                      <span className="mt-0.5 block text-xs font-semibold text-slate-700">
                        Estação ID {stationId} · Volta Redonda
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-xs text-slate-700">Cobertura:</span>
                      <span className={`font-mono text-sm font-bold ${year === "2021" && stationId === "71" ? "text-amber-900" : "text-emerald-800"}`}>
                        {pData.coveragePct.toFixed(1)}%
                      </span>
                      {year === "2021" && stationId === "71" && (
                        <span className="mt-0.5 block rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-950">
                          Abaixo de 75%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">PM10</span>
                      <span className="semear-badge semear-badge-ok">✓ Leituras disponíveis</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div>
                        <span className="block text-xs font-semibold text-slate-700">Média anual:</span>
                        <span className="font-mono text-xs font-bold text-slate-900 semear-num">
                          {pData.mean !== null ? `${pData.mean.toFixed(2)} ${pData.unit}` : "N/A"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-semibold text-slate-700">Pico horário:</span>
                        <span className="font-mono text-xs font-bold text-slate-900 semear-num">
                          {pData.max !== null ? `${pData.max.toFixed(2)} ${pData.unit}` : "N/A"}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-xs font-bold text-slate-700">Excedências:</span>
                        <span className="block text-xs font-bold text-rose-900">
                          OMS 24h: {whoExceed}d
                        </span>
                        <span className="block text-xs font-bold text-amber-900">
                          CONAMA: {brExceed}d
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <span className="block font-bold text-slate-900">
                      Nota do período ({year})
                    </span>
                    <div className="leading-relaxed text-slate-700">
                      {getExposureNotePM10(stationId, year, pData)}
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}

            {year === "2020" ? (
              <SurfaceCard className="flex flex-col items-center justify-center space-y-4 rounded-xl border border-slate-300 bg-white p-6 text-center md:col-span-2">
                <div>
                  <h4 className="text-base font-bold text-slate-900">Material particulado fino (PM2.5) — 2020</h4>
                  <span className="mt-0.5 block text-xs font-bold text-amber-900">
                    Sem registro público de PM2.5 neste ano
                  </span>
                </div>
                <div className="max-w-md rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-bold text-amber-950">PM2.5 indisponível em 2020</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    A série pública de PM2.5 no acervo do INEA começa em 2021.
                  </p>
                </div>
              </SurfaceCard>
            ) : (
              <SurfaceCard className="space-y-5 rounded-xl border border-slate-300 bg-white p-6 md:col-span-2">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-slate-900">Material particulado fino (PM2.5) — {year}</h4>
                    <span className="mt-0.5 block text-xs font-semibold text-emerald-800">
                      Três estações oficiais INEA · Volta Redonda
                    </span>
                  </div>
                  <span className="semear-badge semear-badge-ok">PM2.5</span>
                </div>

                <div className="grid gap-6 md:grid-cols-3">
                  {["69", "70", "71"].map((stationId) => {
                    const stationData = summary?.[stationId];
                    const pData = stationData?.pollutants["20"];
                    const site = SITES[stationId];

                    if (!pData) return null;

                    const whoExceed = pData.exceedances?.WHO_24H || 0;
                    const brExceed = pData.exceedances?.BR_24H_FINAL || 0;

                    return (
                      <div key={stationId} className="space-y-3 border-slate-200 pr-2 md:border-r md:last:border-r-0">
                        <div className="flex items-end justify-between border-b border-slate-200 pb-1.5">
                          <div>
                            <span className="block text-sm font-bold text-slate-900">{site?.name || `Estação ${stationId}`}</span>
                            <span className={`font-mono text-xs ${year === "2021" && stationId === "71" ? "font-bold text-amber-900" : "text-slate-700"}`}>
                              Cobertura: {pData.coveragePct.toFixed(1)}%
                            </span>
                          </div>
                          {year === "2021" && stationId === "71" && (
                            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-950">
                              Parcial
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-700">Média anual:</span>
                            <span className="font-mono font-bold text-slate-900 semear-num">
                              {pData.mean !== null ? `${pData.mean.toFixed(2)} ${pData.unit}` : "N/A"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-700">Pico horário:</span>
                            <span className="font-mono font-bold text-slate-900 semear-num">
                              {pData.max !== null ? `${pData.max.toFixed(2)} ${pData.unit}` : "N/A"}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between border-t border-slate-200 pt-1">
                            <span className="font-semibold text-slate-700">Exced. OMS:</span>
                            <span className="font-bold text-rose-900">{whoExceed}d</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-700">Exced. CONAMA:</span>
                            <span className="font-bold text-amber-900">{brExceed}d</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <span className="block font-bold text-slate-900">
                    Nota metodológica de PM2.5 — {year}
                  </span>
                  <div className="space-y-1.5 leading-relaxed text-slate-700">
                    <p>
                      O material particulado fino (PM2.5) reúne partículas inaláveis finas medidas nas estações fixas do INEA/WebLakes em {year}. {RADAR_NO_DATA_NOT_CLEAN_AIR}
                    </p>
                    {year === "2021" && (
                      <p className="border-t border-slate-200 pt-1.5 font-bold text-amber-950">
                        Nota sobre Santa Cecília em 2021: {RADAR_LOW_COVERAGE_WARNING}
                      </p>
                    )}
                  </div>
                </div>
              </SurfaceCard>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderPre2024 = (period: string) => {
    const isTrienio = period === "2013-2015";

    if (loadingSummary) {
      return (
        <SurfaceCard className="rounded-xl border border-slate-300 bg-white p-6">
          <div className="animate-pulse space-y-3">
            <div className="h-4 w-48 rounded-full bg-slate-200" />
            <div className="h-24 rounded-lg bg-slate-100" />
            <div className="h-24 rounded-lg bg-slate-100" />
          </div>
        </SurfaceCard>
      );
    }

    return (
      <div className="space-y-5">
        <div className="space-y-2 rounded-xl border border-slate-300 bg-white p-4 text-xs leading-relaxed text-slate-800">
          <p className="font-bold text-slate-900">
            Origem e metodologia ({period})
          </p>
          <p className="text-slate-700">
            Agregados históricos (<code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">HISTORICAL_AGGREGATE</code>) compilados de relatórios anuais do INEA e estudos científicos revisados por pares.
          </p>
          <RadarEvidenceStateBlock
            state="external"
            title="Referência histórica consolidada"
            description="Recorte agregado de relatórios e publicações anteriores, sem séries horárias brutas abertas."
          />
        </div>

        <SurfaceCard className="space-y-5 rounded-xl border border-slate-300 bg-white p-6">
          <div className="flex items-start justify-between border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-lg font-bold text-slate-900">
                {isTrienio
                  ? "Estudo clínico e epidemiológico de Volta Redonda"
                  : "Relatório Estadual de Qualidade do Ar (INEA)"}
              </h4>
              <span className="mt-1 block text-xs font-bold text-slate-700">
                Período: {isTrienio ? "Triênio 2013 a 2015" : "Ano de 2015"}
              </span>
            </div>
            <Chip tone="lab" className="text-xs">Histórico consolidado</Chip>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <h5 className="text-xs font-bold text-slate-900">Valores de referência</h5>
              <div className="space-y-3">
                {isTrienio ? (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div>
                        <strong className="block text-slate-900">PM10 (Partículas inaláveis)</strong>
                        <span className="text-xs text-slate-700">Média trienal / pico diário</span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="block font-bold text-slate-900">29,45 µg/m³</span>
                        <span className="text-xs font-bold text-rose-900">Pico: 132,76 µg/m³</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div>
                        <strong className="block text-slate-900">PTS (Partículas totais)</strong>
                        <span className="text-xs text-slate-700">Média trienal / pico diário</span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="block font-bold text-slate-900">43,28 µg/m³</span>
                        <span className="text-xs font-bold text-rose-900">Pico: 172,39 µg/m³</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div>
                        <strong className="block text-slate-900">O3 (Ozônio)</strong>
                        <span className="text-xs text-slate-700">Média trienal / pico diário</span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="block font-bold text-slate-900">41,34 µg/m³</span>
                        <span className="text-xs font-bold text-rose-900">Pico: 108,12 µg/m³</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div>
                        <strong className="block text-slate-900">O3 · VR Belmonte</strong>
                        <span className="text-xs text-slate-700">Máximo horário</span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="block font-bold text-rose-900">198,00 µg/m³</span>
                        <span className="text-xs text-slate-700">Ref. OMS 8h: 100</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div>
                        <strong className="block text-slate-900">PTS · VR Santa Cecília</strong>
                        <span className="text-xs text-slate-700">Máximo diário (24h)</span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="block font-bold text-rose-900">156,00 µg/m³</span>
                        <span className="text-xs text-slate-700">Padrão histórico: 240</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h5 className="text-xs font-bold text-slate-900">Excedências e contexto</h5>
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                {isTrienio ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">Dias excedentes OMS (PM10):</span>
                      <strong className="font-mono text-rose-900">60 dias</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">Dias excedentes OMS (Ozônio):</span>
                      <strong className="font-mono text-rose-900">2 dias</strong>
                    </div>
                    <p className="border-t border-slate-200 pt-2 text-xs leading-relaxed text-slate-700">
                      Estudo publicado na RBCIamb relatou associação estatística entre episódios de poluição atmosférica e internações respiratórias. Serve como apoio contextual, não como nexo causal individual.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-700">Padrão CONAMA excedido (O3):</span>
                      <strong className="font-mono text-amber-950">Sim (198 vs 140 µg/m³ PI-1)</strong>
                    </div>
                    <p className="border-t border-slate-200 pt-2 text-xs leading-relaxed text-slate-700">
                      Picos horários de ozônio de 198 µg/m³ em Belmonte ultrapassaram a referência de 8 horas.
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </SurfaceCard>
      </div>
    );
  };

  return (
    <div id="anos" className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-xl font-bold text-slate-900">
            Histórico consolidado por ano
          </h3>
          <p className="mt-1 text-sm text-slate-700">
            Compare o comportamento anual dos poluentes e a cobertura técnica da rede oficial.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-300 bg-white p-1.5">
          {[
            { id: "2026", label: "2026*" },
            { id: "2025", label: "2025" },
            { id: "2024", label: "2024" },
            { id: "2023", label: "2023" },
            { id: "2022", label: "2022" },
            { id: "2021", label: "2021" },
            { id: "2020", label: "2020" },
            { id: "2015", label: "2015" },
            { id: "2013-2015", label: "2013–2015" }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedYear(opt.id)}
              className={`min-h-9 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                selectedYear === opt.id
                  ? "bg-brand-primary text-white"
                  : "bg-slate-50 text-slate-900 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {["2026", "2025", "2024", "2023", "2022", "2021", "2020"].includes(selectedYear) && renderYearData(selectedYear)}
      {(selectedYear === "2015" || selectedYear === "2013-2015") && renderPre2024(selectedYear)}
    </div>
  );
}
