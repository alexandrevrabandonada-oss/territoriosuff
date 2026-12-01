export type AurassureStationReference = {
  id: number;
  name: string;
  neighborhood: string;
  address: string;
  addressSourceLabel: string;
  addressSourceUrl: string;
  coordinates: [latitude: number, longitude: number] | null;
  coordinateSourceLabel: string | null;
  coordinateSourceUrl: string | null;
};

/**
 * Public institutional/address reference points only. These are not sensor
 * coordinates. CRIAAD intentionally has no map point until an independently
 * verifiable geocode for its public address is available.
 */
export const AURASSURE_STATION_REFERENCES: readonly AurassureStationReference[] = [
  {
    id: 46560,
    name: "UFF",
    neighborhood: "Vila Santa Cecília",
    address: "Av. dos Trabalhadores, 420, Vila Santa Cecília, Volta Redonda — RJ",
    addressSourceLabel: "UFF — endereço institucional",
    addressSourceUrl: "https://engenhariavr.uff.br/contato/",
    coordinates: [-22.516508, -44.10732],
    coordinateSourceLabel: "SECTI-RJ — ponto geocodificado do endereço institucional",
    coordinateSourceUrl: "https://mapa.secti.rj.gov.br/instituicao/campus-uff-volta-redonda-vila"
  },
  {
    id: 46561,
    name: "IFRJ",
    neighborhood: "Nossa Senhora das Graças",
    address: "Rua Antônio Barreiros, 212, Nossa Senhora das Graças, Volta Redonda — RJ",
    addressSourceLabel: "IFRJ — endereço institucional",
    addressSourceUrl: "https://www.ifrj.edu.br/volta-redonda/contatos",
    coordinates: [-22.50629, -44.084717],
    coordinateSourceLabel: "SECTI-RJ — ponto geocodificado do endereço institucional",
    coordinateSourceUrl: "https://mapa.secti.rj.gov.br/instituicao/escola-ifrj-volta-redonda"
  },
  {
    id: 46562,
    name: "CRIAAD",
    neighborhood: "Vila Mury",
    address: "Av. Pará, 282, Vila Mury, Volta Redonda — RJ",
    addressSourceLabel: "DEGASE — unidade institucional",
    addressSourceUrl: "https://www.rj.gov.br/degase/unidades_semiliberdade",
    coordinates: null,
    coordinateSourceLabel: null,
    coordinateSourceUrl: null
  }
];

export function stationAddressMapSearchUrl(reference: AurassureStationReference) {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(reference.address)}`;
}
