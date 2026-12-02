import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { PortalPageShell } from "../components/portal";
import { InteractiveStoryReader } from "../components/atlas/InteractiveStoryReader";
import { ScientificHealthChart } from "../components/health/ScientificHealthChart";
import { ATTENTION_EPISODES } from "../data/air/attention-episodes-2020-2026";
import { STUDY_CATALOG, resolveStudyEntry } from "../data/scientific/studyCatalog";
import type { ScientificReportDocument } from "../lib/scientificReports";
import { usePortalContext } from "../contexts/PortalContext";

interface HealthDataset {
  monthlySeries: Array<{
    month: string;
    status: string;
    sihHospitalizations: {
      resp_j00_j99: { value: number | null; suppressed: boolean; suppressionReason?: string };
    };
  }>;
}

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

export function StudyDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { buildContextualLink } = usePortalContext();
  const [reports, setReports] = useState<ScientificReportDocument[]>([]);
  const [healthData, setHealthData] = useState<HealthDataset | null>(null);
  const [loading, setLoading] = useState(true);

  const entry = useMemo(() => resolveStudyEntry(slug) ?? STUDY_CATALOG[0], [slug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/data/relatorios/semear-34-scientific-reports.json").then((r) => (r.ok ? r.json() : null)),
      entry.slug === "internacoes-respiratorias"
        ? fetch("/data/saude/volta-redonda-saude-coletiva.json").then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null)
    ])
      .then(([bundle, sih]: [{ reports?: ScientificReportDocument[] } | null, HealthDataset | null]) => {
        if (!active) return;
        if (bundle?.reports) setReports(bundle.reports);
        if (sih) setHealthData(sih);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [entry.slug]);

  const report = useMemo(() => {
    return (
      reports.find((r) => r.id === entry.reportId || r.code === entry.code) ?? null
    );
  }, [reports, entry]);

  const airStationSummary = useMemo(() => {
    const stations = ["VR - Belmonte", "VR - Retiro", "VR - Santa Cecília"];
    return stations.map((name) => {
      const pm10Rows = ATTENTION_EPISODES.filter((e) => e.station_name === name && e.pollutant === "PM10");
      const pm25Rows = ATTENTION_EPISODES.filter((e) => e.station_name === name && e.pollutant === "PM2.5");
      return {
        name,
        pm10Days: pm10Rows.reduce((s, r) => s + (r.who_exceedance_days ?? 0), 0),
        pm25Days: pm25Rows.reduce((s, r) => s + (r.who_exceedance_days ?? 0), 0),
        pm10HighCov: pm10Rows.filter((r) => (r.coverage_percent ?? 0) >= 75).length
      };
    });
  }, []);

  const relatedStudies = STUDY_CATALOG.filter((s) => entry.relatedSlugs.includes(s.slug));

  return (
    <PortalPageShell aria-labelledby="study-question-heading" className="mx-auto max-w-4xl space-y-8 pb-14">
      {/* Navegação de retorno e aviso de prévia pública */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-4 text-sm">
        <Link to="/conhecimento" className="font-bold text-brand-primary hover:underline">
          ← Voltar para Central de Conhecimento
        </Link>
        <span className="rounded-md border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-bold text-slate-900">
          Estudo aberto SEMEAR
        </span>
      </div>

      {/* Pergunta Científica e Síntese Clara (renderizada imediatamente para CLS ~ 0) */}
      <header className="space-y-4">
        <p className="text-sm font-bold text-brand-primary">{entry.theme}</p>
        <h1 id="study-question-heading" className="atlas-hero-title">
          {entry.question}
        </h1>
        <p className="text-lg leading-relaxed text-slate-800">
          {report?.readingLevels.public || entry.shortSynthesis}
        </p>
        {entry.slug === "qualidade-do-ar" && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Esclarecimento de unidade (estação-dias):</strong> o total de <strong>304 estação-dias</strong> (PM10) e{" "}
            <strong>466 estação-dias</strong> (PM2.5) soma os registros diários acima da referência da OMS em cada uma das 3 estações oficiais do INEA.{" "}
            <strong>Estação-dias não equivale a dias distintos do calendário</strong> (se 3 estações excederam no mesmo dia, contam-se 3 estação-dias).
          </p>
        )}
      </header>

      {(entry.slug === "qualidade-do-ar" || entry.slug === "ambiente-e-saude-exploratorio") && (
        <InteractiveStoryReader
          title={
            entry.slug === "qualidade-do-ar"
              ? "Narrativa científica interativa: Qualidade do Ar e Sazonalidade"
              : "Narrativa científica interativa: Ambiente, Saúde e Limites Ecológicos"
          }
          initialChapterIndex={entry.slug === "ambiente-e-saude-exploratorio" ? 3 : 0}
        />
      )}

      {/* Principais Descobertas (colocadas após o palco fixo para evitar deslocamento visual) */}
      <section aria-labelledby="descobertas-heading" className="atlas-band space-y-4">
        <h2 id="descobertas-heading" className="atlas-section-title">
          Principais descobertas e unidades verificadas
        </h2>
        {report ? (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {report.results.map((item) => (
              <div key={item.id} className="atlas-panel p-4">
                <dt className="text-sm font-bold text-slate-800">{item.metric}</dt>
                <dd className="semear-num mt-1 text-xl font-black text-slate-900">{item.value}</dd>
                <dd className="mt-1 text-xs font-semibold text-slate-700">Unidade: {item.unit}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="atlas-panel p-4 text-sm text-slate-700" aria-busy={loading}>
            {loading ? "Carregando tabela detalhada de métricas do estudo..." : entry.shortSynthesis}
          </div>
        )}
      </section>

      {/* Visualização Pertinente Integrada */}
      <section aria-labelledby="visualizacao-estudo-heading" className="atlas-band space-y-4">
        <h2 id="visualizacao-estudo-heading" className="atlas-section-title">
          Visualização dos dados do estudo
        </h2>

        {entry.slug === "qualidade-do-ar" && (
          <div className="atlas-panel space-y-4 p-5">
            <h3 className="text-base font-black text-slate-900">
              Registros acima da referência diária OMS 2021 por estação INEA (2020–2026)
            </h3>
            <p className="text-xs text-slate-700">
              Unidade: estação-dias (soma individual por estação; 45 µg/m³ PM10 e 15 µg/m³ PM2.5) · Cobertura heterogênea entre meses.
            </p>
            <div className="space-y-3">
              {airStationSummary.map((st) => (
                <div key={st.name} className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 font-bold text-slate-900">
                    <span>{st.name}</span>
                    <span className="semear-num text-xs text-slate-700">
                      {st.pm10HighCov} meses PM10 com cobertura ≥ 75%
                    </span>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>PM10 (&gt; 45 µg/m³)</span>
                        <span className="semear-num font-bold">{st.pm10Days} registros</span>
                      </div>
                      <div className="mt-1 h-3 overflow-hidden rounded bg-slate-200">
                        <div className="h-full bg-brand-primary" style={{ width: `${Math.min(100, (st.pm10Days / 250) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>PM2.5 (&gt; 15 µg/m³)</span>
                        <span className="semear-num font-bold">{st.pm25Days} registros</span>
                      </div>
                      <div className="mt-1 h-3 overflow-hidden rounded bg-slate-200">
                        <div className="h-full bg-amber-700" style={{ width: `${Math.min(100, (st.pm25Days / 250) * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {entry.slug === "internacoes-respiratorias" && healthData && (
          <ScientificHealthChart
            title="Série mensal de internações respiratórias no SUS (CID-10 J00–J99)"
            subtitle="Moradores de Volta Redonda (IBGE 3306305). Use as setas esquerda e direita no gráfico ou alterne para Tabela acessível."
            points={healthData.monthlySeries.map((m) => ({
              month: m.month,
              status: m.status,
              cell: m.sihHospitalizations.resp_j00_j99
            }))}
          />
        )}

        {entry.slug === "desigualdades-territoriais" && (
          <div className="atlas-panel space-y-4 p-5 text-sm">
            <h3 className="text-base font-black text-slate-900">
              Contrastes mensuráveis entre os 58 bairros oficiais (Censo IBGE 2022)
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-700">Renda mediana mensal (não aditiva)</p>
                <p className="semear-num mt-1 text-lg font-black text-slate-900">R$ 1.212 a R$ 6.000</p>
                <p className="mt-1 text-xs text-slate-700">Belo Horizonte (menor) vs. Jardim Suíça (maior)</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-700">Déficit de esgoto (&lt; 90% domicílios)</p>
                <p className="semear-num mt-1 text-lg font-black text-slate-900">8 de 58 bairros</p>
                <p className="mt-1 text-xs text-slate-700">Denominador: domicílios particulares permanentes</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold text-slate-700">Vias sem arborização (≥ 40% moradores)</p>
                <p className="semear-num mt-1 text-lg font-black text-slate-900">31 de 58 bairros</p>
                <p className="mt-1 text-xs text-slate-700">Denominador: moradores avaliados no entorno</p>
              </div>
            </div>
          </div>
        )}

        {entry.slug === "rede-assistencial-cnes" && (
          <div className="atlas-panel space-y-4 p-5 text-sm">
            <h3 className="text-base font-black text-slate-900">
              Composição do cadastro CNES em Volta Redonda (1.227 registros)
            </h3>
            <div className="space-y-2.5 text-xs">
              {[
                { label: "Consultórios privados isolados (tipo 22)", val: 814, total: 1227, color: "bg-slate-600" },
                { label: "Administração pública SUS (UBS, UPAs, hospitais públicos)", val: 115, total: 1227, color: "bg-brand-primary" },
                { label: "Estabelecimentos desabilitados no cadastro federal", val: 108, total: 1227, color: "bg-amber-700" },
                { label: "Privados/filantrópicos com vínculo SUS/hospitalar declarado", val: 51, total: 1227, color: "bg-emerald-700" }
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{row.label}</span>
                    <span className="semear-num">{fmtInt.format(row.val)} ({((row.val / row.total) * 100).toFixed(1)}%)</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded bg-slate-200">
                    <div className={`h-full ${row.color}`} style={{ width: `${(row.val / row.total) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {entry.slug === "ambiente-e-saude-exploratorio" && report && (
          <div className="atlas-panel space-y-3 p-5 text-sm">
            <h3 className="text-base font-black text-slate-900">
              Resultados exploratórios de Spearman e tamanho amostral efetivo (n_eff)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {report.results.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <strong className="block text-xs text-slate-700">{r.metric}</strong>
                  <span className="semear-num mt-1 block font-mono text-sm font-black text-slate-900">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Explicação, Limitações, Fontes e Metodologia */}
      {report && (
        <section aria-labelledby="explicacao-limites-heading" className="atlas-band grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 id="explicacao-limites-heading" className="atlas-section-title">
              Explicação e contexto científico
            </h2>
            <p className="text-sm leading-relaxed text-slate-800">{report.rationale}</p>
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h3 className="text-sm font-black text-slate-900">Conclusões sustentadas pelas evidências</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-800">
                {report.supportedConclusions.map((c, i) => (
                  <li key={i}>{c.statement}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
            <h2 className="text-lg font-black">Limitações e o que os dados NÃO provam</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm">
              {report.limitations.map((lim, i) => (
                <li key={i}>{lim}</li>
              ))}
            </ul>
            {report.alternativeExplanations.length > 0 && (
              <div className="border-t border-amber-300 pt-3 text-xs">
                <strong>Explicações alternativas consideradas:</strong>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {report.alternativeExplanations.map((alt, i) => (
                    <li key={i}>{alt}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {report && (
        <section aria-labelledby="fontes-met-study" className="atlas-band grid gap-6 md:grid-cols-2 text-sm text-slate-800">
          <div className="space-y-2">
            <h2 id="fontes-met-study" className="text-lg font-black text-slate-900">Fontes e período</h2>
            <p className="font-semibold text-slate-700">Período: {report.periodAnalyzed}</p>
            <ul className="list-disc space-y-1 pl-5">
              {report.sources.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">Metodologia reproduzível</h2>
            <ul className="list-disc space-y-1 pl-5">
              {report.methodology.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
            <p className="pt-1 text-xs font-mono text-slate-700">
              Identificador editorial de arquivo: {report.code} · {report.datasetVersions[0]?.sha256.slice(0, 12)}
            </p>
          </div>
        </section>
      )}

      {/* Exploração dos dados e estudos relacionados */}
      <section aria-labelledby="explorar-estudo-heading" className="atlas-band space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="explorar-estudo-heading" className="text-lg font-black text-slate-900">
              Explorar os dados interativamente
            </h2>
            <p className="text-sm text-slate-700">Abra o painel exploratório correspondente ou baixe a série pública original.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={buildContextualLink(entry.exploreHref)} className="atlas-btn-primary">
              {entry.exploreLabel} →
            </Link>
            <a href={entry.downloadHref} download className="atlas-btn-secondary">
              Baixar dados públicos
            </a>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <h3 className="text-base font-black text-slate-900">Estudos relacionados</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {relatedStudies.map((rel) => (
              <Link
                key={rel.slug}
                to={buildContextualLink(`/conhecimento/${rel.slug}`)}
                className="atlas-panel block p-4 text-slate-900 no-underline hover:border-brand-primary"
              >
                <span className="text-xs font-bold text-brand-primary">{rel.theme}</span>
                <strong className="mt-1 block text-base font-black">{rel.question}</strong>
                <span className="mt-1 block text-xs text-slate-700">{rel.shortSynthesis}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </PortalPageShell>
  );
}
