import { Link } from "react-router-dom";
import {
  NATURE_META,
  SCIENTIFIC_INDICATOR_CATALOG,
  type ScientificIndicatorSpec,
} from "../../data/scientific/indicatorCatalog";

interface IndicatorProvenancePanelProps {
  indicatorIds?: string[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export function IndicatorProvenancePanel({
  indicatorIds,
  title = "Como ler a origem e os limites dos indicadores",
  subtitle = "Cada indicador distingue claramente se o dado é medido, estimado, modelado ou inferido, com fonte, cobertura e incertezas explícitas.",
  compact = false,
}: IndicatorProvenancePanelProps) {
  const items: ScientificIndicatorSpec[] = indicatorIds?.length
    ? SCIENTIFIC_INDICATOR_CATALOG.filter((item) => indicatorIds.includes(item.id))
    : SCIENTIFIC_INDICATOR_CATALOG;

  return (
    <section
      aria-labelledby="scientific-provenance-heading"
      className="rounded-3xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="space-y-2">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
          Rigor metodológico e proveniência
        </p>
        <h2 id="scientific-provenance-heading" className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          {title}
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-700 sm:text-base">{subtitle}</p>
      </div>

      <div className={`mt-5 grid gap-4 ${compact ? "md:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}>
        {items.map((item) => {
          const natureInfo = NATURE_META[item.nature];
          return (
            <article
              key={item.id}
              className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-bold ${natureInfo.toneClass}`}
                  >
                    {natureInfo.label}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">{item.period}</span>
                </div>

                <h3 className="text-base font-bold leading-snug text-slate-950">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-800">{item.context}</p>

                <dl className="space-y-1.5 text-xs leading-relaxed text-slate-800">
                  <div>
                    <dt className="inline font-bold text-slate-950">Fonte: </dt>
                    <dd className="inline">{item.source}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-slate-950">Unidade: </dt>
                    <dd className="inline">{item.unit}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-slate-950">Cobertura espacial: </dt>
                    <dd className="inline">{item.spatialCoverage}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold text-slate-950">Atualização: </dt>
                    <dd className="inline">{item.updateFrequency}</dd>
                  </div>
                </dl>

                <details className="rounded-xl border border-slate-300 bg-white p-3">
                  <summary className="min-h-11 cursor-pointer py-1 text-xs font-bold text-slate-950 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
                    Metodologia, limitações, incertezas e histórico
                  </summary>
                  <dl className="mt-2 space-y-2 text-xs leading-relaxed text-slate-800">
                    <div>
                      <dt className="font-bold text-slate-950">Natureza do dado</dt>
                      <dd>{item.natureExplanation}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-950">Metodologia</dt>
                      <dd>{item.methodology}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-950">Limitações</dt>
                      <dd>{item.limitations}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-950">Incertezas</dt>
                      <dd>{item.uncertainties}</dd>
                    </div>
                    <div>
                      <dt className="font-bold text-slate-950">Histórico no portal</dt>
                      <dd>{item.history}</dd>
                    </div>
                  </dl>
                </details>
              </div>

              <div className="mt-4 pt-2">
                <Link
                  to={item.relatedRoute}
                  className="inline-flex min-h-11 items-center text-sm font-bold text-emerald-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                >
                  Explorar indicador →
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-4 rounded-xl border border-slate-300 bg-slate-100 p-3 text-xs leading-relaxed text-slate-900">
        <strong>Princípio científico:</strong> indicadores medidos, modelados e inferidos são apresentados com suas escalas e limitações explícitas. A exibição conjunta no portal apoia compreensão territorial e não comprova relação causal sem evidências independentes.
      </p>
    </section>
  );
}
