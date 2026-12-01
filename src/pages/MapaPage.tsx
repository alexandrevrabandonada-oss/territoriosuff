import { useEffect } from "react";
import { Link } from "react-router-dom";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import {
  formatAurassureLocalTime,
  stationCollectionLabel,
  stationMeasurementAgeLabel,
  type AurassurePublicStationStatus
} from "../hooks/useAurassureStationStatus";
import { AURASSURE_STATION_REFERENCES, type AurassureStationReference } from "../lib/aurassure/stationReferenceLocations";

import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as L.Icon.Default & { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

type MapaPageProps = {
  stations: AurassurePublicStationStatus[];
  selectedStationId: number;
  onSelectStation: (stationId: number) => void;
  onTilesUnavailable: () => void;
};

function SelectedReferenceViewport({ reference }: { reference: AurassureStationReference | undefined }) {
  const map = useMap();

  useEffect(() => {
    if (reference?.coordinates) map.flyTo([reference.coordinates[0], reference.coordinates[1]], Math.max(map.getZoom(), 14), { duration: 0.25 });
  }, [map, reference]);

  return null;
}

export function MapaPage({ stations, selectedStationId, onSelectStation, onTilesUnavailable }: MapaPageProps) {
  const mappedReferences = AURASSURE_STATION_REFERENCES.filter(
    (reference): reference is AurassureStationReference & { coordinates: [number, number] } => reference.coordinates !== null
  );
  const bounds = L.latLngBounds(mappedReferences.map((reference) => L.latLng(reference.coordinates[0], reference.coordinates[1])));

  return (
    <section aria-labelledby="mapa-interativo-titulo" className="space-y-3">
      <h2 id="mapa-interativo-titulo" className="text-xl font-black text-slate-900">Mapa de referências institucionais</h2>
      <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
        Os marcadores geocodificados indicam endereços de referência das instituições. Eles não representam a posição confirmada dos sensores.
      </p>
      <div className="h-[24rem] overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 sm:h-[30rem]" role="region" aria-label="Mapa interativo das referências institucionais UFF e IFRJ">
        <MapContainer
          bounds={bounds}
          boundsOptions={{ padding: [32, 32] }}
          scrollWheelZoom={false}
          className="h-full w-full"
          aria-label="Mapa de endereços institucionais"
        >
          <SelectedReferenceViewport reference={AURASSURE_STATION_REFERENCES.find((reference) => reference.id === selectedStationId)} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{ tileerror: onTilesUnavailable }}
          />
          {mappedReferences.map((reference) => {
            const status = stations.find((station) => station.station_id === reference.id);
            return (
              <Marker
                key={reference.id}
                position={[reference.coordinates[0], reference.coordinates[1]]}
                title={`${reference.name} — referência institucional, não localização confirmada do sensor`}
                alt={`${reference.name}, ponto de endereço institucional`}
                eventHandlers={{ click: () => onSelectStation(reference.id) }}
              >
                <Popup>
                  <div className="max-w-64 space-y-2 text-sm">
                    <h3 className="font-bold">{reference.name} · {reference.neighborhood}</h3>
                    <p>{reference.address}</p>
                    <p>Coleta: {stationCollectionLabel(status, Date.now())}</p>
                    <p>Última medição: {formatAurassureLocalTime(status?.last_measured_at)} · {stationMeasurementAgeLabel(status)}</p>
                    <Link className="font-bold text-emerald-800 underline" to={`/qualidade-ar/uff?station=${reference.id}#historico`}>
                      Abrir histórico
                    </Link>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
      <p className="text-xs leading-relaxed text-slate-600">
        A coordenada do ponto cartográfico vem da geocodificação pública do endereço institucional; não é uma medição de GPS do equipamento.
      </p>
    </section>
  );
}
