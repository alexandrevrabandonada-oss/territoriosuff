import { useEffect, useMemo, useState } from 'react';
import { SurfaceCard } from '../BrandSystem';
import { SITES, PARAMETERS } from '../../lib/inea/weblakesDictionary';
import { THRESHOLDS } from '../../lib/air/thresholds';
import { AUDIT_MODE_2024 } from '../../lib/inea/auditFlags';
import seedFindings from '../../../data/inea_historical_sources/seed-public-findings.json';
import { loadIneaSummaryYear, type SummaryPayload } from '../../lib/inea/summaryLoader';
import { RADAR_EXPERIMENTAL_COMPARISON_NOTE } from '../../data/air/radar-copy';
import { useRadarReleaseMetadata } from '../../data/air/useRadarReleaseMetadata';
import { RadarEvidenceStateBlock } from '../../pages/air/radar/RadarEvidenceStateBlock';

export function ThresholdComparisonPanel() {
  const releaseMetadata = useRadarReleaseMetadata();
  const [selectedPollutantId, setSelectedPollutantId] = useState<string>("18"); // Default PM10
  const [selectedStationId, setSelectedStationId] = useState<string>("70"); // Default Retiro
  const [selectedYear, setSelectedYear] = useState<string>("2024"); // Default 2024
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const isInsufficient = selectedYear === "2021" && selectedStationId === "71";

  useEffect(() => {
    let cancelled = false;
    const requiresSummary = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"].includes(selectedYear);

    if (!requiresSummary) {
      setSummary(null);
      setLoadingSummary(false);
      return () => {
        cancelled = true;
      };
    }

    setLoadingSummary(true);
    loadIneaSummaryYear(selectedYear)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
        }
      })
      .catch((err) => {
        console.error("Failed to load threshold comparison summary:", err);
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


  // Get active pollutant and station info
  const activePollutant = PARAMETERS[selectedPollutantId] ?? PARAMETERS["18"];
  const activeStationName = SITES[selectedStationId]?.name || "Estação";

  // Filter thresholds for active pollutant
  const activeThresholds = useMemo(() => {
    return THRESHOLDS.filter(t => t.pollutant === activePollutant.pollutant);
  }, [activePollutant.pollutant]);

  // Extract observed data for selection
  const observedData = useMemo(() => {
    if (summary) {
      if (selectedPollutantId !== "18" && selectedPollutantId !== "20") return null;
      const stationData = summary[selectedStationId];
      const pData = stationData?.pollutants[selectedPollutantId];
      if (pData && pData.totalHours > 0) {
        return {
          mean: pData.mean,
          max: pData.max,
          exceedancesWho: pData.exceedances?.WHO_24H ?? 0,
          exceedancesBr: pData.exceedances?.BR_24H_FINAL ?? 0,
          unit: pData.unit,
          tier: "RAW_PUBLIC_PLATFORM",
          confidence: selectedYear === "2026" ? "Provisório (Parcial)" : "Média (Sem QA/QC)",
          notes: selectedYear === "2026"
            ? "Extraído via WebLakes. Acumulado parcial de Jan a Mai."
            : "Extraído via WebLakes/INEAPublico."
        };
      }
    } else {
      // Search in seedFindings for historical aggregates
      const pollutantName = activePollutant.pollutant;
      // Map station short name to matches in historical sources
      const searchStation = SITES[selectedStationId]?.shortName || "";
      
      const matchMean = seedFindings.find(f => 
        f.pollutant === pollutantName && 
        f.metric.includes("MEAN") &&
        f.station_name.includes(searchStation) &&
        (selectedYear === "2015" ? f.year === 2015 : f.year === null) // null is triênio 2013-2015
      );

      const matchMax = seedFindings.find(f => 
        f.pollutant === pollutantName && 
        (f.metric.includes("MAX") || f.metric.includes("PEAK")) &&
        f.station_name.includes(searchStation) &&
        (selectedYear === "2015" ? f.year === 2015 : f.year === null)
      );

      const matchExceed = seedFindings.find(f => 
        f.pollutant === pollutantName && 
        f.metric.includes("EXCEEDANCE") &&
        f.station_name.includes(searchStation) &&
        (selectedYear === "2015" ? f.year === 2015 : f.year === null)
      );

      if (matchMean || matchMax) {
        return {
          mean: matchMean ? matchMean.value : null,
          max: matchMax ? matchMax.value : null,
          exceedancesWho: matchExceed ? matchExceed.value : 0,
          exceedancesBr: 0, // No BR exceedance data in historical aggregates
          unit: matchMean?.unit || matchMax?.unit || "µg/m³",
          tier: "HISTORICAL_AGGREGATE",
          confidence: "Alta (Relatório Consolidado / Artigo)",
          notes: matchMean?.notes || matchMax?.notes || "Compilado de fontes históricas."
        };
      }
    }
    return null;
  }, [selectedPollutantId, selectedStationId, selectedYear, activePollutant.pollutant]);

  // Group thresholds for visual comparison
  const whoThresholds = activeThresholds.filter(t => t.regime === "WHO");
  const brThresholds = activeThresholds.filter(t => t.regime === "BR");

  return (
    <div id="comparar" className="space-y-6">
      <div>
        <h3 className="flex items-center gap-2 text-xl font-black text-slate-900">
          Comparador OMS (2021) e legislação brasileira (CONAMA)
        </h3>
        <p className="mt-1 text-sm text-slate-700">
          Selecione o poluente, a estação e o período para confrontar as leituras históricas com os parâmetros sanitários e legais.
        </p>
      </div>

      <SurfaceCard className="rounded-xl border border-slate-300 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="thresh-pollutant" className="mb-1.5 block text-xs font-bold text-slate-900">Poluente</label>
            <select
              id="thresh-pollutant"
              value={selectedPollutantId}
              onChange={(e) => setSelectedPollutantId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {Object.entries(PARAMETERS).map(([id, p]) => (
                <option key={id} value={id}>{p.fullName}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="thresh-station" className="mb-1.5 block text-xs font-bold text-slate-900">Estação de monitoramento</label>
            <select
              id="thresh-station"
              value={selectedStationId}
              onChange={(e) => setSelectedStationId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {Object.entries(SITES).filter(([id]) => id !== "72").map(([id, s]) => (
                <option key={id} value={id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="thresh-year" className="mb-1.5 block text-xs font-bold text-slate-900">Ano / período</label>
            <select
              id="thresh-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="2026">2026 (Parcial)</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
              <option value="2022">2022</option>
              <option value="2021">2021</option>
              <option value="2020">2020</option>
              <option value="2015">2015 (Agregado INEA)</option>
              <option value="2013-2015">2013–2015 (Estudo científico)</option>
            </select>
          </div>
        </div>
      </SurfaceCard>

      <div className="grid gap-6 lg:grid-cols-3">
        <SurfaceCard className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-300 bg-white p-6">
          <div>
            <span className="block text-xs font-bold text-slate-700">
              Registro observado em Volta Redonda
            </span>
            <h4 className="mt-1 text-base font-black text-slate-900">{activeStationName} ({selectedYear})</h4>

            {selectedYear === "2026" && (
              <div className="mb-3 mt-3 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                <span className="mt-0.5 shrink-0 font-bold" aria-hidden="true">!</span>
                <div>
                  <strong>Ano parcial em andamento:</strong> dados provisórios acumulados até a última atualização da base.
                </div>
              </div>
            )}

            {selectedYear === "2024" && selectedPollutantId !== "18" ? (
              <div className="mt-4 space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <span className="block font-bold">Poluente em revisão metodológica</span>
                <p className="leading-relaxed">
                  Este poluente segue em revisão antes da comparação anual consolidada.
                </p>
              </div>
            ) : selectedYear === "2024" && AUDIT_MODE_2024 ? (
              <div className="mt-4 space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <span className="block font-bold">Dados em revisão de consistência</span>
                <p className="leading-relaxed">
                  Os registros de 2024 desta estação estão em conferência para evitar mistura entre poluentes antes da publicação.
                </p>
              </div>
            ) : selectedYear === "2020" && selectedPollutantId === "20" ? (
              <div className="mt-6 rounded-lg border border-slate-300 bg-slate-50 px-4 py-6 text-center">
                <p className="text-xs font-bold text-amber-900">PM2.5 indisponível em 2020</p>
                <p className="mx-auto mt-1.5 max-w-xs text-xs text-slate-700">
                  A base pública do INEA não disponibiliza medições de PM2.5 para o recorte de 2020.
                </p>
              </div>
            ) : loadingSummary ? (
              <div className="mt-6 rounded-lg border border-slate-300 bg-slate-50 py-6 text-center">
                <p className="text-xs text-slate-700">Carregando dados comparativos...</p>
              </div>
            ) : observedData ? (
              <div className="mt-4 space-y-3">
                {isInsufficient && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                    <span className="mt-0.5 shrink-0 font-bold" aria-hidden="true">!</span>
                    <div>
                      <strong>Cobertura inferior a 75%:</strong> a média reflete apenas as horas registradas, não o ano completo.
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <span className="block text-xs font-semibold text-slate-700">
                    Média do período {isInsufficient ? "(parcial)" : ""}:
                  </span>
                  <div className="mt-0.5 font-mono text-2xl font-black text-slate-900 semear-num">
                    {observedData.mean !== null ? `${observedData.mean.toFixed(2)} ${observedData.unit}` : "Indisponível"}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <span className="block text-xs font-semibold text-slate-700">Pico horário pontual:</span>
                  <div className="mt-0.5 font-mono text-xl font-black text-slate-900 semear-num">
                    {observedData.max !== null ? `${observedData.max.toFixed(2)} ${observedData.unit}` : "Indisponível"}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-800">
                  <div className="flex justify-between">
                    <span>Dias acima da referência OMS:</span>
                    <strong className="font-bold text-rose-900">{observedData.exceedancesWho} dias</strong>
                  </div>
                  {selectedYear === "2024" && (
                    <div className="flex justify-between">
                      <span>Dias acima do padrão CONAMA:</span>
                      <strong className="font-bold text-amber-900">{observedData.exceedancesBr} dias</strong>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-lg border border-slate-300 bg-slate-50 px-4 py-6 text-center">
                <p className="text-xs text-slate-700">Sem registros disponíveis na base para esta seleção.</p>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-700">Origem da série:</span>
              <span className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                {(selectedYear === "2024" && AUDIT_MODE_2024) ? "EM_REVISAO" : observedData?.tier ?? "N/A"}
              </span>
            </div>
            {(selectedYear === "2024" && AUDIT_MODE_2024) ? (
              <p className="text-xs leading-relaxed text-slate-700">
                Coleta em revalidação metodológica antes da consolidação final.
              </p>
            ) : observedData ? (
              <p className="text-xs leading-relaxed text-slate-700">
                {observedData.notes}
              </p>
            ) : null}
          </div>
        </SurfaceCard>

        <div className="lg:col-span-3">
          <RadarEvidenceStateBlock
            state={observedData?.tier === "HISTORICAL_AGGREGATE" ? "external" : "partial"}
            title={observedData?.tier === "HISTORICAL_AGGREGATE" ? "Referência histórica agregada" : "Comparação com cobertura parcial"}
            description={observedData?.tier === "HISTORICAL_AGGREGATE"
              ? `Cruza agregados históricos com limites sanitários e legais (${releaseMetadata.methodologyVersion}).`
              : `Confronta as leituras públicas com os parâmetros da OMS e do CONAMA. ${RADAR_EXPERIMENTAL_COMPARISON_NOTE}`}
          />
        </div>

        <SurfaceCard className="space-y-4 rounded-xl border border-slate-300 bg-white p-6">
          <div>
            <span className="block text-xs font-bold text-rose-900">
              Diretrizes da OMS (2021)
            </span>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Parâmetros baseados em proteção à saúde humana definidos pela Organização Mundial da Saúde.
            </p>

            <div className="mt-4 space-y-3">
              {whoThresholds.length === 0 ? (
                <p className="text-xs text-slate-700">Sem diretriz publicada da OMS para este poluente.</p>
              ) : (
                whoThresholds.map((t, idx) => {
                  const isExceeded = observedData && observedData.mean !== null && t.averaging_period === "YEAR" && observedData.mean > t.threshold_value;

                  return (
                    <div key={idx} className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <strong className="text-slate-900">{t.averaging_period === "YEAR" ? "Média anual" : t.averaging_period === "DAY" ? "Média diária (24h)" : "8 horas"}</strong>
                        <span className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 font-mono text-xs font-bold text-rose-950">
                          OMS: {t.threshold_value} {t.unit}
                        </span>
                      </div>
                      <p className="text-xs leading-normal text-slate-700">{t.notes}</p>
                      {isExceeded && (
                        <span className="inline-block rounded border border-rose-300 bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-950">
                          {isInsufficient ? "Média parcial acima da referência" : "Média anual acima da referência"}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-4 rounded-xl border border-slate-300 bg-white p-6">
          <div>
            <span className="block text-xs font-bold text-amber-950">
              Legislação brasileira (CONAMA 491/2018)
            </span>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              Padrões legais de transição (PI-1 a PI-3) e padrão final (PF) da Resolução CONAMA 491/2018.
            </p>

            <div className="mt-4 max-h-[300px] space-y-3 overflow-y-auto pr-1" tabIndex={0} role="region" aria-label="Limites legais CONAMA">
              {brThresholds.length === 0 ? (
                <p className="text-xs text-slate-700">Sem padrão nacional registrado para este poluente.</p>
              ) : (
                brThresholds.map((t, idx) => (
                  <div key={idx} className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <strong className="text-slate-900">{t.label.replace("CONAMA ", "")}</strong>
                      <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-950">
                        {t.threshold_value} {t.unit}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">{t.notes}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
