import { useMemo } from "react";
import { Link } from "react-router-dom";

import atlasSource from "../data/volta-redonda-atlas-integrado-2022.json";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { ScientificPedagogyLayer } from "../components/science/ScientificPedagogyLayer";
import { TerritorialComparator } from "../components/territory/TerritorialComparator";
import { usePortalContext } from "../contexts/PortalContext";
import type { TerritoryAtlasRecord } from "../lib/territorialComparison";

const ALL_NEIGHBORHOODS: TerritoryAtlasRecord[] = (
  (atlasSource as unknown as { neighborhoods: TerritoryAtlasRecord[] }).neighborhoods || []
)
  .filter((n) => Boolean(n.name))
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

const fmtInt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function TerritoriosPage() {
  const { context, updateContext, buildContextualLink } = usePortalContext();

  const selectedNeighborhood = useMemo(() => {
    if (!context.bairro) return null;
    const needle = context.bairro.toLowerCase();
    return ALL_NEIGHBORHOODS.find((n) => n.name.toLowerCase() === needle) ?? null;
  }, [context.bairro]);

  return (
    <PortalPageShell aria-labelledby="territorios-title" className="space-y-8 pb-12">
      <header className="semear-card p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-ok">Área 2 · Territórios</span>
          <span className="semear-badge semear-badge-neutral">58 bairros · Censo IBGE 2022</span>
        </div>
        <h1 id="territorios-title" className="mt-3 text-3xl font-black text-slate-900 md:text-4xl">
          Territórios e bairros de Volta Redonda
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
          Encontre seu bairro, compare infraestrutura urbana, saneamento, arborização e demografia com dados oficiais
          do <GlossaryTerm term="IBGE" />, e visualize onde há ou não estações de monitoramento do ar.
        </p>

        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label htmlFor="territorio-bairro-select" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Escolha um bairro para explorar
            </label>
            <select
              id="territorio-bairro-select"
              value={selectedNeighborhood?.name ?? ""}
              onChange={(event) =>
                updateContext({
                  bairro: event.target.value || null,
                  tema: "territorio"
                })
              }
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
            >
              <option value="">Todos os 58 bairros de Volta Redonda</option>
              {ALL_NEIGHBORHOODS.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={buildContextualLink("/mapa")} className="ui-btn text-xs">
              Abrir mapa interativo
            </Link>
            <Link to={buildContextualLink("/ambiente")} className="ui-btn-secondary text-xs">
              Ver monitoramento do ar
            </Link>
          </div>
        </div>

        {selectedNeighborhood && (
          <div className="mt-4 rounded-xl border border-brand-primary/25 bg-blue-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black text-slate-900">Perfil rápido: {selectedNeighborhood.name}</h2>
              <span className="semear-badge semear-badge-info">Censo IBGE 2022</span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                <p className="text-xs font-semibold text-slate-600">População residente</p>
                <p className="mt-1 text-xl font-black text-slate-900">
                  {typeof selectedNeighborhood.population === "number"
                    ? `${fmtInt.format(selectedNeighborhood.population)} hab.`
                    : "Dado ausente"}
                </p>
              </div>
              <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                <p className="text-xs font-semibold text-slate-600">Rendimento médio mensal</p>
                <p className="mt-1 text-xl font-black text-slate-900">
                  {typeof selectedNeighborhood.income?.meanMonthlyNominalBRL === "number"
                    ? fmtBrl.format(selectedNeighborhood.income.meanMonthlyNominalBRL)
                    : "Dado ausente"}
                </p>
              </div>
              <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                <p className="text-xs font-semibold text-slate-600">Domicílios no universo de saneamento</p>
                <p className="mt-1 text-xl font-black text-slate-900">
                  {typeof selectedNeighborhood.sewer?.householdDenominator === "number"
                    ? `${fmtInt.format(selectedNeighborhood.sewer.householdDenominator)} dom.`
                    : "Dado ausente"}
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-700">
              Nota metodológica: indicadores de saúde coletiva do <GlossaryTerm term="SIH-SUS" /> têm escala municipal e
              não são atribuídos individualmente a este bairro.{" "}
              <Link to={buildContextualLink("/saude")} className="font-bold text-brand-primary underline">
                Consultar panorama municipal de saúde
              </Link>
              .
            </p>
          </div>
        )}
      </header>

      <ScientificPedagogyLayer
        title="Como interpretar desigualdades territoriais"
        understand={
          <p>
            Cada bairro de Volta Redonda tem características diferentes de renda, esgotamento sanitário, arborização,
            pavimentação e distância até as estações de monitoramento do ar. Comparar bairros ajuda a identificar onde
            faltam serviços públicos e onde o monitoramento ambiental ainda tem lacunas.
          </p>
        }
        explore={
          <p>
            Use o comparador abaixo para colocar dois bairros lado a lado com numeradores e denominadores explícitos,
            ou abra o{" "}
            <Link to={buildContextualLink("/mapa")} className="font-bold text-brand-primary underline">
              mapa interativo completo
            </Link>{" "}
            para visualizar camadas geográficas e estações.
          </p>
        }
        methodology={
          <p>
            O SEMEAR não cria rankings arbitrários nem índices compostos sem validação metodológica. Quando um indicador
            não possui dado comparável no Censo <GlossaryTerm term="IBGE" /> 2022, a ausência é preservada
            explicitamente como <strong>Dado ausente</strong> (nunca zero).
          </p>
        }
      />

      <section aria-labelledby="comparador-bairros-heading" className="space-y-3">
        <h2 id="comparador-bairros-heading" className="text-xl font-black text-slate-900">
          Comparador socioambiental de bairros
        </h2>
        <TerritorialComparator />
      </section>
    </PortalPageShell>
  );
}
