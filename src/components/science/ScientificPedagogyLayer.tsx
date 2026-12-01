import { useId, type KeyboardEvent, type ReactNode } from "react";

import { usePortalContext, type PedagogyLevel } from "../../contexts/PortalContext";

interface ScientificPedagogyLayerProps {
  title: string;
  understand: ReactNode;
  explore: ReactNode;
  methodology: ReactNode;
  className?: string;
}

const LEVELS: Array<{ level: PedagogyLevel; label: string; hint: string }> = [
  { level: 1, label: "Nível 1 · Entender", hint: "Linguagem simples e contexto imediato" },
  { level: 2, label: "Nível 2 · Explorar", hint: "Comparações, tendências e recortes" },
  { level: 3, label: "Nível 3 · Metodologia", hint: "Fontes, contratos, lacunas e limites" }
];

export function ScientificPedagogyLayer({
  title,
  understand,
  explore,
  methodology,
  className = ""
}: ScientificPedagogyLayerProps) {
  const { pedagogyLevel, setPedagogyLevel } = usePortalContext();
  const baseId = useId();

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = LEVELS[(index + 1) % LEVELS.length];
      setPedagogyLevel(next.level);
      document.getElementById(`${baseId}-tab-${next.level}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prev = LEVELS[(index - 1 + LEVELS.length) % LEVELS.length];
      setPedagogyLevel(prev.level);
      document.getElementById(`${baseId}-tab-${prev.level}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      setPedagogyLevel(1);
      document.getElementById(`${baseId}-tab-1`)?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      setPedagogyLevel(3);
      document.getElementById(`${baseId}-tab-3`)?.focus();
    }
  };

  const activeContent =
    pedagogyLevel === 1 ? understand : pedagogyLevel === 2 ? explore : methodology;

  return (
    <section
      aria-labelledby={`${baseId}-heading`}
      className={`semear-card p-5 md:p-6 ${className}`}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">
            Leitura progressiva
          </p>
          <h2 id={`${baseId}-heading`} className="mt-1 text-xl font-black text-slate-900">
            {title}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label={`Profundidade da leitura: ${title}`}
          className="flex flex-wrap gap-2"
        >
          {LEVELS.map((item, idx) => {
            const selected = pedagogyLevel === item.level;
            return (
              <button
                key={item.level}
                id={`${baseId}-tab-${item.level}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${item.level}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setPedagogyLevel(item.level)}
                onKeyDown={(event) => onTabKeyDown(event, idx)}
                className={`min-h-11 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                  selected
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-slate-300 bg-slate-50 text-slate-800 hover:border-brand-primary/50 hover:bg-blue-50"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-2 text-xs font-medium text-slate-600">
        {LEVELS.find((l) => l.level === pedagogyLevel)?.hint}
      </p>

      <div
        id={`${baseId}-panel-${pedagogyLevel}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${pedagogyLevel}`}
        className="mt-4 space-y-3 text-sm leading-relaxed text-slate-800"
      >
        {activeContent}
      </div>
    </section>
  );
}
