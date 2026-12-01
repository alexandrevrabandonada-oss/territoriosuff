import { Suspense, lazy } from "react";
import { LoadingCard } from "../../../components/LoadingCard";
import type { RadarComparisonTab, RadarMode, StationMetadataItem } from "./RadarTypes";
import { RadarModeFooter } from "./RadarModeFooter";

const SocialExposureMap = lazy(() =>
  import("../../../components/air/SocialExposureMap").then(module => ({ default: module.SocialExposureMap })),
);

interface RadarTerritoryModeProps {
  stationMetadata: StationMetadataItem[];
  onNavigate: (mode: RadarMode, tab?: RadarComparisonTab) => void;
  onTop: () => void;
  onScrollToSocialMap: () => void;
}

export function RadarTerritoryMode({ stationMetadata, onNavigate, onTop, onScrollToSocialMap }: RadarTerritoryModeProps) {
  return (
    <div className="min-w-0 space-y-5 rounded-2xl border border-slate-300 bg-white px-[clamp(8px,3vw,16px)] py-4 text-slate-900 [overflow-wrap:anywhere]">
      <h2 className="text-2xl font-bold">Quem vive nos territórios monitorados?</h2>
      <p>Consulte população e domicílios do Censo 2022 por bairro ou setor. Confira a operação e a cobertura das estações nas respectivas séries.</p>
      <p role="status">{stationMetadata.length > 0
        ? <>{stationMetadata.length} fichas de metadados INEA nesta consulta.</>
        : "Metadados operacionais do INEA indisponíveis nesta consulta."}</p>
      <button type="button" className="min-h-11 font-semibold underline" onClick={onScrollToSocialMap}>Ir para a consulta territorial</button>
      <div id="social-map-section" className="scroll-mt-32">
        <Suspense fallback={<LoadingCard message="Carregando mapa territorial..." />}><SocialExposureMap /></Suspense>
      </div>
      <p className="text-sm">As classificações do mapa legado foram retiradas da consulta. Equipamentos públicos aguardam conferência de cadastro e localização.</p>
      <RadarModeFooter nextStep="Consulte os metadados das estações e as limitações de cobertura." primaryLabel="Ver estações INEA"
        onPrimary={() => onNavigate("STATIONS")} onTop={onTop} />
    </div>
  );
}
