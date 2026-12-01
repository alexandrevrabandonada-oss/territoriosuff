import { Link } from "react-router-dom";

import { AirQuickView } from "../components/AirQuickView";
import { PortalPageShell } from "../components/portal";
import { GlossaryTerm } from "../components/science/GlossaryTerm";
import { ScientificPedagogyLayer } from "../components/science/ScientificPedagogyLayer";
import { usePortalContext } from "../contexts/PortalContext";

const INEA_STATIONS = [
  {
    id: "69",
    name: "VR - Belmonte",
    neighborhood: "Belmonte",
    role: "Estação automática oficial INEA na região leste/industrial."
  },
  {
    id: "70",
    name: "VR - Retiro",
    neighborhood: "Retiro",
    role: "Estação automática oficial INEA na região norte/residencial."
  },
  {
    id: "71",
    name: "VR - Santa Cecília",
    neighborhood: "Vila Santa Cecília",
    role: "Estação automática oficial INEA na área central."
  }
];

export function AmbientePage() {
  const { context, updateContext, buildContextualLink } = usePortalContext();

  return (
    <PortalPageShell aria-labelledby="ambiente-title" className="space-y-8 pb-12">
      <header className="semear-card p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="semear-badge semear-badge-info">Área 1 · Ambiente</span>
          <span className="semear-badge semear-badge-neutral">Volta Redonda (RJ)</span>
        </div>
        <h1 id="ambiente-title" className="mt-3 text-3xl font-black text-slate-900 md:text-4xl">
          Qualidade do ar e meteorologia
        </h1>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
          Reunimos em um só lugar a situação operacional das estações universitárias (UFF/Aurassure), a série
          histórica oficial do <GlossaryTerm term="INEA" /> e a análise meteorológica de ventos, chuva e sazonalidade.
        </p>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">1. Situação da coleta</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">Rede UFF/Aurassure (3 estações)</p>
            <p className="mt-1 text-xs text-slate-700">
              Informa se os equipamentos estão enviando registros. As concentrações permanecem em validação técnica.
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-900">2. Série histórica oficial</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">INEA · Belmonte, Retiro e Santa Cecília</p>
            <p className="mt-1 text-xs text-slate-700">
              Permite analisar <GlossaryTerm term="PM10" />, <GlossaryTerm term="PM2.5" />, tendências e lacunas de 2020 a 2026.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">3. Meteorologia e dispersão</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">Chuva, vento e sazonalidade</p>
            <p className="mt-1 text-xs text-slate-700">
              Ajuda a compreender períodos secos (inverno), lavagem por chuva e direções predominantes do vento.
            </p>
          </div>
        </div>
      </header>

      <ScientificPedagogyLayer
        title="Como ler os dados de qualidade do ar"
        understand={
          <>
            <p>
              O monitoramento do ar acompanha partículas muito pequenas suspensas na atmosfera, como o{" "}
              <GlossaryTerm term="PM10" /> e o <GlossaryTerm term="PM2.5" />. Em períodos secos de inverno, a
              dispersão tende a ser menor e os registros costumam exigir maior atenção.
            </p>
            <p>
              <strong>Importante:</strong> a rede universitária UFF/Aurassure mostra se os equipamentos estão
              operando, mas ainda não publica concentrações de poluição até a conclusão da validação metrológica.
              Para séries históricas consolidadas, utilize os registros oficiais do <GlossaryTerm term="INEA" />.
            </p>
          </>
        }
        explore={
          <>
            <p>
              Selecione uma estação oficial abaixo para carregar o contexto compartilhado e navegar pelo mapa,
              série histórica de 2020–2026, episódios de atenção e análises meteorológicas sem perder seu recorte.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to={buildContextualLink("/qualidade-ar/inea?modo=mapa")} className="ui-btn text-xs">
                Abrir mapa e estações INEA
              </Link>
              <Link to={buildContextualLink("/qualidade-ar/inea?modo=tempo")} className="ui-btn-secondary text-xs">
                Série histórica e episódios
              </Link>
              <Link to={buildContextualLink("/qualidade-ar/inea/analises")} className="ui-btn-secondary text-xs">
                Análises meteorológicas e cruzamentos
              </Link>
            </div>
          </>
        }
        methodology={
          <>
            <p>
              As séries históricas derivam de relatórios e consultas oficiais do <GlossaryTerm term="INEA" /> /
              WebLakes, comparadas às diretrizes da <GlossaryTerm term="OMS" /> (AQG 2021) e à legislação brasileira.
              Ausências de leitura são sempre mantidas como <code>null</code> (nunca convertidas em zero).
            </p>
            <p>
              Medições de estações fixas não equivalem à exposição individual nem representam concentração uniforme
              em todos os 58 bairros do município.{" "}
              <Link to="/qualidade-ar/inea/metodologia" className="font-bold text-brand-primary underline">
                Ler metodologia completa do monitoramento do ar
              </Link>
              .
            </p>
          </>
        }
      />

      <section aria-labelledby="estacoes-oficiais-title" className="semear-card p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 id="estacoes-oficiais-title" className="text-xl font-black text-slate-900">
              Estações oficiais do INEA em Volta Redonda
            </h2>
            <p className="text-sm text-slate-600">
              Escolha uma estação para fixar o contexto ou abrir sua ficha técnica completa.
            </p>
          </div>
          <Link to={buildContextualLink("/qualidade-ar/inea")} className="text-sm font-bold text-brand-primary underline">
            Abrir Radar INEA completo →
          </Link>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {INEA_STATIONS.map((station) => {
            const isSelected = context.estacao === station.id;
            return (
              <article
                key={station.id}
                className={`rounded-xl border p-4 ${
                  isSelected ? "border-brand-primary bg-blue-50/50" : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{station.name}</h3>
                  {isSelected && <span className="semear-badge semear-badge-info">Selecionada</span>}
                </div>
                <p className="mt-1 text-xs font-semibold text-slate-600">Bairro: {station.neighborhood}</p>
                <p className="mt-2 text-sm text-slate-700">{station.role}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => updateContext({ estacao: station.id, bairro: station.neighborhood, tema: "ar" })}
                    className="min-h-10 rounded-lg border border-brand-primary/30 bg-white px-3 py-1.5 text-brand-primary hover:bg-blue-50"
                  >
                    Fixar no contexto
                  </button>
                  <Link
                    to={`/qualidade-ar/inea/estacoes/${station.id}`}
                    className="inline-flex min-h-10 items-center text-brand-primary underline"
                  >
                    Ver ficha da estação
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="rede-uff-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="rede-uff-heading" className="text-xl font-black text-slate-900">
            Situação operacional da rede UFF/Aurassure
          </h2>
          <Link to="/qualidade-ar/uff" className="text-sm font-bold text-brand-primary underline">
            Ver painel completo da rede UFF/Aurassure →
          </Link>
        </div>
        <AirQuickView />
      </section>

      <section aria-labelledby="ambiente-proximos-passos" className="semear-card p-6">
        <h2 id="ambiente-proximos-passos" className="text-lg font-black text-slate-900">
          Continuar a investigação em outras áreas
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Link
            to={buildContextualLink("/territorios")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Territórios e bairros</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Veja saneamento, arborização, renda e cobertura das estações nos 58 bairros.
            </span>
          </Link>
          <Link
            to={buildContextualLink("/saude")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Saúde coletiva municipal</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Explore internações respiratórias (SIH-SUS 2020–2026) e rede assistencial (CNES).
            </span>
          </Link>
          <Link
            to={buildContextualLink("/conhecimento")}
            className="semear-card-interactive rounded-xl border border-slate-200 p-4 no-underline"
          >
            <strong className="block text-sm font-bold text-slate-900">Estudos e relatórios</strong>
            <span className="mt-1 block text-xs text-slate-600">
              Acesse os estudos reproduzíveis sobre qualidade do ar e exporte os dados.
            </span>
          </Link>
        </div>
      </section>
    </PortalPageShell>
  );
}
