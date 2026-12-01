import { Link } from "react-router-dom";

const CITIZEN_JOURNEYS = [
  { to: "/qualidade-ar/inea", label: "Qualidade do ar", desc: "Séries INEA 2020–2026" },
  { to: "/qualidade-ar/inea/analises", label: "Saúde coletiva", desc: "SIH-SUS 81/81 meses" },
  { to: "/mapa", label: "Atlas territorial", desc: "58 bairros IBGE 2022" },
  { to: "/dados", label: "Dados & meteorologia", desc: "Fontes e cobertura" },
  { to: "/relatorios", label: "Relatórios científicos", desc: "5 estudos + 5 exportações" },
  { to: "/transparencia", label: "Transparência", desc: "Prestação de contas" },
  { to: "/investigacao", label: "Bancada científica", desc: "Compatibilidade e CNES" },
  { to: "/conversar", label: "Participação popular", desc: "Rodas e relatos" },
] as const;

export function CitizenJourneyBar() {
  return (
    <nav
      aria-label="Jornadas integradas do Portal SEMEAR"
      className="rounded-3xl border border-slate-300 bg-slate-50 p-4 md:p-5"
    >
      <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-900">
        Navegação integrada por jornada · SEMEAR 4.0
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {CITIZEN_JOURNEYS.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              className="flex min-h-11 flex-col justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-left transition-colors hover:border-emerald-700 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
            >
              <span className="text-xs font-black text-slate-950">{item.label}</span>
              <span className="text-[11px] font-medium text-slate-700">{item.desc}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
