import { useMemo } from "react";
import bairrosGeoJson from "../../data/volta-redonda-bairros-2022.json";

type GeoPolygonCoords = number[][][];
type GeoMultiPolygonCoords = number[][][][];

interface BairroFeature {
  type: "Feature";
  properties: {
    code: string;
    name: string;
    population?: number;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: GeoPolygonCoords | GeoMultiPolygonCoords;
  };
}

const INEA_PINS = [
  { id: "69", label: "Belmonte", lat: -22.517677, lng: -44.13254, neighborhood: "Belmonte" },
  { id: "70", label: "Retiro", lat: -22.502349, lng: -44.12281, neighborhood: "Retiro" },
  { id: "71", label: "Sta. Cecília", lat: -22.52253, lng: -44.106564, neighborhood: "Vila Santa Cecília" }
];

export interface CityOverviewExplorerProps {
  selectedNeighborhood: string;
  onSelectNeighborhood: (name: string) => void;
}

function normalizeName(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function CityOverviewExplorer({
  selectedNeighborhood,
  onSelectNeighborhood
}: CityOverviewExplorerProps) {
  const { paths, stations } = useMemo(() => {
    const features = ((bairrosGeoJson as { features?: BairroFeature[] }).features || []) as BairroFeature[];
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;

    const visitRing = (ring: number[][]) => {
      for (const pt of ring) {
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
    };

    for (const f of features) {
      if (f.geometry.type === "Polygon") {
        (f.geometry.coordinates as GeoPolygonCoords).forEach(visitRing);
      } else if (f.geometry.type === "MultiPolygon") {
        (f.geometry.coordinates as GeoMultiPolygonCoords).forEach((poly) => poly.forEach(visitRing));
      }
    }

    const w = 640;
    const h = 360;
    const pad = 18;
    const spanLng = Math.max(0.0001, maxLng - minLng);
    const spanLat = Math.max(0.0001, maxLat - minLat);
    const scale = Math.min((w - pad * 2) / spanLng, (h - pad * 2) / spanLat);
    const offsetX = (w - spanLng * scale) / 2;
    const offsetY = (h - spanLat * scale) / 2;

    const project = (lng: number, lat: number): [number, number] => [
      Number((offsetX + (lng - minLng) * scale).toFixed(1)),
      Number((h - (offsetY + (lat - minLat) * scale)).toFixed(1))
    ];

    const ringToD = (ring: number[][]) => {
      if (!ring.length) return "";
      const pts = ring.map(([lng, lat]) => project(lng, lat));
      return `M${pts[0][0]},${pts[0][1]} ` + pts.slice(1).map(([x, y]) => `L${x},${y}`).join(" ") + " Z";
    };

    const computedPaths = features.map((f) => {
      const d =
        f.geometry.type === "Polygon"
          ? (f.geometry.coordinates as GeoPolygonCoords).map(ringToD).join(" ")
          : (f.geometry.coordinates as GeoMultiPolygonCoords)
              .map((poly) => poly.map(ringToD).join(" "))
              .join(" ");
      return {
        code: f.properties.code,
        name: f.properties.name,
        population: f.properties.population ?? null,
        d
      };
    });

    const computedStations = INEA_PINS.map((st) => {
      const [x, y] = project(st.lng, st.lat);
      return { ...st, x, y };
    });

    return {
      paths: computedPaths,
      stations: computedStations
    };
  }, []);

  const selectedFeatureName = normalizeName(selectedNeighborhood);

  return (
    <div className="atlas-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <div>
          <strong className="block text-sm font-black text-slate-900">
            Mapa territorial de Volta Redonda · {selectedNeighborhood || "58 bairros oficiais"}
          </strong>
          <span className="text-xs text-slate-700">
            Clique em qualquer bairro ou marcador de estação INEA no mapa
          </span>
        </div>
        <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-950">
          IBGE 2022 + 3 estações INEA
        </span>
      </div>

      <div className="bg-[#EEF3F8] p-2">
        <svg
          viewBox="0 0 640 360"
          className="h-auto w-full"
          role="group"
          aria-label="Mapa interativo dos 58 bairros oficiais de Volta Redonda e estações fixas do INEA"
        >
          <g>
            {paths.map((item) => {
              const isSelected = Boolean(selectedFeatureName) && normalizeName(item.name) === selectedFeatureName;
              return (
                <path
                  key={item.code}
                  d={item.d}
                  tabIndex={0}
                  role="button"
                  aria-label={`Selecionar bairro ${item.name}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectNeighborhood(item.name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectNeighborhood(item.name);
                    }
                  }}
                  fill={isSelected ? "#00529B" : "#FFFFFF"}
                  stroke={isSelected ? "#0F1E2E" : "#7B93AB"}
                  strokeWidth={isSelected ? 2.2 : 0.9}
                  style={{ cursor: "pointer", transition: "fill 120ms ease" }}
                >
                  <title>{item.name}</title>
                </path>
              );
            })}
          </g>

          {/* Camada de estações fixas INEA */}
          <g>
            {stations.map((st) => (
              <g
                key={st.id}
                tabIndex={0}
                role="button"
                aria-label={`Estação INEA ${st.label} (${st.neighborhood})`}
                onClick={() => onSelectNeighborhood(st.neighborhood)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNeighborhood(st.neighborhood);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={st.x}
                  cy={st.y}
                  r="6.5"
                  fill="#0E6B47"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <rect
                  x={st.x + 9}
                  y={st.y - 9}
                  width={st.label.length * 6.8 + 10}
                  height="18"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.94"
                  stroke="#0E6B47"
                  strokeWidth="1"
                />
                <text
                  x={st.x + 14}
                  y={st.y + 3.5}
                  fontSize="11"
                  fontWeight="700"
                  fill="#0F1E2E"
                >
                  {st.label}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-800">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-3 w-3 rounded-sm border border-[#0F1E2E] bg-[#00529B]" aria-hidden="true" />
            Bairro selecionado
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="inline-block h-3 w-3 rounded-full border border-white bg-[#0E6B47]" aria-hidden="true" />
            Estação fixa oficial INEA
          </span>
        </div>
        <span className="text-slate-700">Escala bairro: IBGE Censo 2022</span>
      </div>
    </div>
  );
}
