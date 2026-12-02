import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { askSemear, SUGGESTED_QUESTIONS, type AskClassification } from "../../lib/askSemearEngine";
import { translateAtlas, type Locale } from "../../lib/i18n";

interface AskSemearPanelProps {
  initialQuery?: string;
  locale?: Locale;
  compact?: boolean;
  onSelectNeighborhood?: (neighborhood: string) => void;
}

const BADGE_STYLES: Record<AskClassification, string> = {
  respondivel: "border-emerald-800 bg-emerald-50 text-emerald-950",
  parcial: "border-amber-800 bg-amber-50 text-amber-950",
  incompativel: "border-rose-800 bg-rose-50 text-rose-950"
};

export function AskSemearPanel({
  initialQuery = SUGGESTED_QUESTIONS[0],
  locale = "pt-BR",
  compact = false,
  onSelectNeighborhood
}: AskSemearPanelProps) {
  const [inputValue, setInputValue] = useState(compact ? "" : initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [expanded, setExpanded] = useState(!compact);

  const answer = useMemo(() => askSemear(submittedQuery), [submittedQuery]);
  const maxVisualValue = useMemo(
    () => Math.max(1, ...answer.visualRows.map((r) => r.value)),
    [answer.visualRows]
  );

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmittedQuery(inputValue.trim() || SUGGESTED_QUESTIONS[0]);
    setExpanded(true);
  }

  function runQuestion(q: string) {
    setInputValue(q);
    setSubmittedQuery(q);
    setExpanded(true);
  }

  return (
    <section
      aria-labelledby="ask-semear-heading"
      className="atlas-panel min-w-0 space-y-3.5 border border-slate-300 bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-brand-primary">
            Motor científico determinístico
          </p>
          <h2 id="ask-semear-heading" className="text-lg font-black text-slate-900 sm:text-xl">
            Pergunte ao SEMEAR
          </h2>
        </div>
        <Link to="/atlas?modo=perguntar" className="atlas-btn-secondary min-h-9 px-3 py-1.5 text-xs">
          {compact ? "Abrir painel completo →" : "Ir para Explorar →"}
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row" role="search" aria-label="Pergunte ao SEMEAR">
        <label htmlFor="ask-semear-input" className="sr-only">
          Escreva sua pergunta sobre Volta Redonda
        </label>
        <input
          id="ask-semear-input"
          type="search"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Pergunte sobre ar, bairros ou saúde..."
          className="min-h-11 flex-1 rounded-lg border border-slate-400 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-600"
        />
        <button type="submit" className="atlas-btn-primary shrink-0">
          {translateAtlas(locale, "atlas.ask.submit")}
        </button>
      </form>

      <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap" aria-label="Perguntas frequentes sugeridas">
        {SUGGESTED_QUESTIONS.map((q) => {
          const active = expanded && submittedQuery.trim().toLowerCase() === q.toLowerCase();
          return (
            <button
              key={q}
              type="button"
              onClick={() => runQuestion(q)}
              aria-pressed={active}
              className={`min-h-9 shrink-0 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                active
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-slate-300 bg-slate-50 text-slate-900 hover:border-brand-primary hover:bg-blue-50"
              }`}
            >
              {q}
            </button>
          );
        })}
      </div>

      {/* Teaser compacto na Home até interação do cidadão */}
      {!expanded ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#f8fafc] px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-slate-800">
            Exemplo ({answer.classificationLabel}): <strong className="text-slate-900">{answer.headline}</strong>
          </span>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="min-h-8 font-bold text-brand-primary underline"
          >
            Ver resposta e fonte ↓
          </button>
        </div>
      ) : (
      /* Resposta Verificável */
      <article
        aria-live="polite"
        className="space-y-4 rounded-xl border border-slate-200 bg-[#f8fafc] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-extrabold ${BADGE_STYLES[answer.classification]}`}
          >
            {answer.classificationLabel}
          </span>
          {answer.matchedNeighborhood && onSelectNeighborhood && (
            <button
              type="button"
              onClick={() => onSelectNeighborhood(answer.matchedNeighborhood!)}
              className="text-xs font-bold text-brand-primary underline"
            >
              Sincronizar bairro {answer.matchedNeighborhood} no Atlas
            </button>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-black text-slate-900">{answer.headline}</h3>
          <p className="text-sm leading-relaxed text-slate-800">{answer.directAnswer}</p>
        </div>

        {answer.evidencePoints.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-800">
            {answer.evidencePoints.map((pt) => (
              <li key={pt}>{pt}</li>
            ))}
          </ul>
        )}

        {answer.visualRows.length > 0 && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5">
            {answer.visualTitle && (
              <h4 className="text-xs font-black text-slate-900">{answer.visualTitle}</h4>
            )}
            <div className="space-y-2">
              {answer.visualRows.map((row) => {
                const widthPct = Math.max(4, Math.round((row.value / maxVisualValue) * 100));
                return (
                  <div key={row.label} className="space-y-1 text-xs">
                    <div className="flex flex-col gap-0.5 font-semibold text-slate-900 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-2">
                      <span>{row.label}</span>
                      <span className="semear-num font-black">{row.displayValue}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                      <div
                        className="h-full rounded-full bg-brand-primary"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    {row.note && <span className="block text-[11px] text-slate-700">{row.note}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Proveniência obrigatória */}
        <dl className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="font-bold text-slate-900">Fonte</dt>
            <dd className="text-slate-700">{answer.provenance.source}</dd>
          </div>
          <div>
            <dt className="font-bold text-slate-900">Período e escala</dt>
            <dd className="text-slate-700">
              {answer.provenance.period} · {answer.provenance.scale}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-bold text-slate-900">Limitações explícitas</dt>
            <dd className="text-slate-700">{answer.provenance.limitations}</dd>
          </div>
        </dl>

        {answer.actions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {answer.actions.map((act) => (
              <Link
                key={act.href + act.label}
                to={act.href}
                className={act.primary ? "atlas-btn-primary text-xs" : "atlas-btn-secondary text-xs"}
              >
                {act.label}
              </Link>
            ))}
          </div>
        )}
      </article>
      )}
    </section>
  );
}
