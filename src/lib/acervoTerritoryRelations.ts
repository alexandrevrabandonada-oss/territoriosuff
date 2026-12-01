import { AURASSURE_STATION_REFERENCES } from "./aurassure/stationReferenceLocations";

export function publicAcervoTerritoryRelations(articleSlug: string, memberships: unknown[], stationLinks: unknown[]) {
  const corridors = new Map<string, { title: string; stations: Map<number, string> }>();
  for (const row of memberships) {
    if (!row || typeof row !== "object" || !("item_kind" in row) || row.item_kind !== "acervo"
      || !("item_ref" in row) || row.item_ref !== articleSlug || !("corridor_id" in row) || typeof row.corridor_id !== "string"
      || !("climate_corridors" in row)) continue;
    const corridor = row.climate_corridors;
    if (!corridor || typeof corridor !== "object" || !("editorial_status" in corridor) || corridor.editorial_status !== "published"
      || !("title" in corridor) || typeof corridor.title !== "string" || !corridor.title.trim()) continue;
    corridors.set(row.corridor_id, { title: corridor.title.trim(), stations: new Map() });
  }
  for (const row of stationLinks) {
    if (!row || typeof row !== "object" || !("item_kind" in row) || row.item_kind !== "station"
      || !("item_ref" in row) || typeof row.item_ref !== "string" || !("corridor_id" in row) || typeof row.corridor_id !== "string") continue;
    const station = AURASSURE_STATION_REFERENCES.find(station => String(station.id) === row.item_ref);
    if (station) corridors.get(row.corridor_id)?.stations.set(station.id, station.name);
  }
  return [...corridors].map(([id, value]) => ({
    id, title: value.title, stations: [...value.stations].map(([id, name]) => ({ id, name })),
  }));
}
