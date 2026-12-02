import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { SurfaceCard } from "../../components/BrandSystem";
import { AxisEyebrow } from "../../components/AxisSystem";
import { PortalPageShell } from "../../components/portal";
import { CitizenJourneyBar } from "../../components/portal/CitizenJourneyBar";
import { ReportsListPage } from "./ReportsListPage";

const KnowledgeCenterPanel = lazy(() =>
  import("../../components/science/KnowledgeCenterPanel").then((m) => ({ default: m.KnowledgeCenterPanel }))
);

export function ReportsRoutePage() {
  return (
    <PortalPageShell className="reports-stage">
      <SurfaceCard className="portal-stage-hero portal-stage-hero-documental overflow-hidden p-0">
        <div className="portal-stage-hero-inner">
          <div className="portal-stage-copy">
            <AxisEyebrow axis="relatorio">Biblioteca pública</AxisEyebrow>
            <h1>Relatórios e boletins para controle social.</h1>
            <p>
              Uma base documental em PDF para consulta pública, memória técnica e acompanhamento institucional do projeto SEMEAR.
            </p>
          </div>
          <div className="portal-stage-stat">
            <span>PDF</span>
            <small>consulta pública e memória técnica</small>
          </div>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-5 md:p-6">
        <h2 className="text-xl font-bold text-text-primary">Fontes para interpretar os relatórios</h2>
        <ul className="mt-3 grid gap-4 text-sm text-text-secondary md:grid-cols-3">
          <li><Link className="motion-focus font-semibold text-brand-primary underline" to="/qualidade-ar/inea">Histórico oficial do INEA</Link><p>Séries históricas e metodologia da rede regulatória.</p></li>
          <li><Link className="motion-focus font-semibold text-brand-primary underline" to="/dados">Rede UFF e Aurassure</Link><p>Disponibilidade provisória e séries após liberação técnica.</p></li>
          <li><Link className="motion-focus font-semibold text-brand-primary underline" to="/transparencia">Fechamentos territoriais</Link><p>Atividades e indicadores com os recortes informados nas publicações.</p></li>
        </ul>
        <p className="mt-4 text-sm text-text-secondary">Use o período, a fonte e a cobertura descritos em cada documento. O ano do catálogo não identifica o período das medições.</p>
      </SurfaceCard>
      <CitizenJourneyBar />
      <Suspense fallback={<p className="text-sm text-slate-700">Carregando Central de Conhecimento Científico…</p>}>
        <KnowledgeCenterPanel />
      </Suspense>
      <ReportsListPage />
    </PortalPageShell>
  );
}
