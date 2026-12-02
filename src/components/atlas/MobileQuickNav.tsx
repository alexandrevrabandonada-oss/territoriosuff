import { Link, useLocation } from "react-router-dom";

const QUICK_DESTINATIONS = [
  { href: "/atlas?modo=explorar", label: "Explorar", matchPrefix: "/atlas" },
  { href: "/atlas?modo=perguntar", label: "Perguntar", matchPrefix: "/atlas?modo=perguntar" },
  { href: "/territorios", label: "Territórios", matchPrefix: "/territorios" },
  { href: "/ambiente", label: "Ambiente", matchPrefix: "/ambiente" },
  { href: "/saude", label: "Saúde", matchPrefix: "/saude" }
];

/**
 * Compact mobile shortcut bar rendered inline at the top of <main> (< 768px)
 * so primary citizen tasks stay reachable with 1 tap without fixed overlays
 * obscuring keyboard focus on scrolling elements.
 */
export function MobileQuickNav() {
  const location = useLocation();
  const fullPath = `${location.pathname}${location.search}`;

  return (
    <nav
      aria-label="Atalhos rápidos mobile"
      className="mb-3 flex gap-1 overflow-x-auto pb-1 md:hidden"
    >
      {QUICK_DESTINATIONS.map((item) => {
        const active =
          item.matchPrefix.includes("?")
            ? fullPath.includes(item.matchPrefix)
            : location.pathname.startsWith(item.matchPrefix) &&
              !(item.matchPrefix === "/atlas" && fullPath.includes("modo=perguntar"));
        return (
          <Link
            key={item.href}
            to={item.href}
            aria-current={active ? "page" : undefined}
            className={`min-h-8 shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-extrabold no-underline ${
              active
                ? "border-brand-primary bg-brand-primary text-white"
                : "border-slate-300 bg-white text-slate-900 hover:border-brand-primary"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
