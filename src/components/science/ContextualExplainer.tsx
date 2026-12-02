import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

type PanelKey = "meaning" | "calculation" | "sources";

interface ContextualExplainerProps {
  title?: string;
  meaning: ReactNode;
  calculation?: ReactNode;
  sources?: ReactNode;
  limitation?: ReactNode;
  downloadHref?: string;
  downloadLabel?: string;
  exploreTo?: string;
  exploreLabel?: string;
  className?: string;
}

export function ContextualExplainer({
  title = "Ajuda de leitura",
  meaning,
  calculation,
  sources,
  limitation,
  downloadHref,
  downloadLabel = "Baixar dados",
  exploreTo,
  exploreLabel = "Explorar os dados",
  className = ""
}: ContextualExplainerProps) {
  const [openKey, setOpenKey] = useState<PanelKey | null>(null);
  const baseId = useId();

  useEffect(() => {
    if (!openKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openKey]);

  const toggle = (key: PanelKey) => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  return (
    <div className={`rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-sm text-slate-800 ${className}`}>
      {limitation && (
        <p className="mb-2.5 border-l-2 border-amber-700 pl-3 text-xs leading-relaxed text-slate-800">
          <strong className="font-bold text-slate-900">Atenção à interpretação: </strong>
          {limitation}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={title}>
        <button
          type="button"
          aria-expanded={openKey === "meaning"}
          aria-controls={`${baseId}-panel`}
          onClick={() => toggle("meaning")}
          className={`atlas-action-link ${openKey === "meaning" ? "!border-brand-primary !bg-blue-50 !text-brand-primary-dark" : ""}`}
        >
          O que isso significa?
        </button>

        {calculation && (
          <button
            type="button"
            aria-expanded={openKey === "calculation"}
            aria-controls={`${baseId}-panel`}
            onClick={() => toggle("calculation")}
            className={`atlas-action-link ${openKey === "calculation" ? "!border-brand-primary !bg-blue-50 !text-brand-primary-dark" : ""}`}
          >
            Como foi calculado?
          </button>
        )}

        {sources && (
          <button
            type="button"
            aria-expanded={openKey === "sources"}
            aria-controls={`${baseId}-panel`}
            onClick={() => toggle("sources")}
            className={`atlas-action-link ${openKey === "sources" ? "!border-brand-primary !bg-blue-50 !text-brand-primary-dark" : ""}`}
          >
            Ver fontes
          </button>
        )}

        {exploreTo && (
          <Link to={exploreTo} className="atlas-action-link">
            {exploreLabel}
          </Link>
        )}

        {downloadHref && (
          <a href={downloadHref} download className="atlas-action-link">
            {downloadLabel}
          </a>
        )}
      </div>

      {openKey && (
        <div
          id={`${baseId}-panel`}
          role="region"
          aria-label={
            openKey === "meaning"
              ? "O que isso significa?"
              : openKey === "calculation"
                ? "Como foi calculado?"
                : "Ver fontes"
          }
          className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-800"
        >
          {openKey === "meaning" && meaning}
          {openKey === "calculation" && calculation}
          {openKey === "sources" && sources}
        </div>
      )}
    </div>
  );
}
