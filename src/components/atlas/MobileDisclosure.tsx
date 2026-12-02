import { useEffect, useState, type ReactNode } from "react";

interface MobileDisclosureProps {
  title: string;
  summaryHint?: string;
  defaultOpenDesktop?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Progressive disclosure wrapper: renders closed by default on initial/mobile
 * load to keep small viewports concise, and optionally opens after mount on
 * desktop (>= 768px) without causing React hydration mismatches.
 */
export function MobileDisclosure({
  title,
  summaryHint,
  defaultOpenDesktop = false,
  className = "",
  children
}: MobileDisclosureProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!defaultOpenDesktop || typeof window === "undefined") return;
    if (window.matchMedia("(min-width: 768px)").matches) {
      setOpen(true);
    }
  }, [defaultOpenDesktop]);

  return (
    <details
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      className={`atlas-panel group overflow-hidden ${className}`}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
        <span className="min-w-0">
          <span className="block text-sm font-black text-slate-900">{title}</span>
          {summaryHint && (
            <span className="mt-0.5 block text-xs font-normal text-slate-700">{summaryHint}</span>
          )}
        </span>
        <span
          aria-hidden="true"
          className="shrink-0 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900"
        >
          {open ? "Recolher" : "Expandir"}
        </span>
      </summary>
      <div className="border-t border-slate-200 px-4 py-4">{children}</div>
    </details>
  );
}
