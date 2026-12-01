#!/usr/bin/env python3
"""Build a municipal FCU GeoJSON from the IBGE 2022 polygon and sector files.

Dependencies are intentionally external to the web build: pyshp, shapely,
pyproj and openpyxl. The national source files are inputs, never copied to the
public bundle. Codes are normalized as strings before joining.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import zipfile
from collections import defaultdict
from pathlib import Path

import openpyxl
import shapefile
from pyproj import Transformer
from shapely import transform as shapely_transform
from shapely.geometry import shape, mapping

MUNICIPALITY = "3306305"
SIDRA_POPULATION = 34617
POLYGON_URL = (
    "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/"
    "Favelas_e_comunidades_urbanas_Resultados_do_universo/"
    "arquivos_vetoriais/poligonos_FCUs_shp.zip"
)
UNSECTORIZED_URL = (
    "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/"
    "Favelas_e_comunidades_urbanas_Resultados_do_universo/"
    "arquivos_vetoriais/FCUs_nao_setorizadas_shp_20260410.zip"
)
MAPPING_URL = (
    "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/"
    "Favelas_e_comunidades_urbanas_Resultados_do_universo/Anexos/"
    "FavelaseComunidadesUrbanas2022Setores_20250417.xlsx"
)
SIDRA_URL = (
    "https://apisidra.ibge.gov.br/values/t/9887/n6/3306305/"
    "v/9612,9909/p/2022/c3/59993,59998"
)


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def code(value: object, width: int) -> str:
    if value is None:
        raise ValueError("Null IBGE code")
    if isinstance(value, float):
        if not value.is_integer():
            raise ValueError(f"Non-integral IBGE code: {value!r}")
        value = int(value)
    result = str(value).strip()
    if result.endswith(".0"):
        result = result[:-2]
    if not result.isdigit() or len(result) > width:
        raise ValueError(f"Invalid IBGE code: {value!r}")
    return result.zfill(width)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--polygons", required=True, type=Path)
    parser.add_argument("--unsectorized-polygons", required=True, type=Path)
    parser.add_argument("--mapping", required=True, type=Path)
    parser.add_argument("--atlas", required=True, type=Path)
    parser.add_argument("--sidra", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--provenance", required=True, type=Path)
    args = parser.parse_args()

    def municipal_polygons(path: Path, required_fields: set[str]) -> tuple[list[tuple[dict, object]], str]:
        with zipfile.ZipFile(path) as archive:
            base = next((n[:-4] for n in archive.namelist() if n.lower().endswith(".shp")), None)
            if not base:
                raise ValueError(f"Polygon archive has no SHP: {path.name}")
            reader = shapefile.Reader(
                shp=io.BytesIO(archive.read(base + ".shp")),
                shx=io.BytesIO(archive.read(base + ".shx")),
                dbf=io.BytesIO(archive.read(base + ".dbf")),
                encoding="utf-8",
            )
            field_names = {field[0] for field in reader.fields[1:]}
            if not required_fields.issubset(field_names):
                raise ValueError(f"Unexpected polygon fields in {path.name}: {sorted(field_names)}")
            output = []
            for item in reader.iterShapeRecords():
                attributes = item.record.as_dict()
                if code(attributes["cd_mun"], 7) != MUNICIPALITY:
                    continue
                output.append((attributes, item.shape))
            projection = archive.read(base + ".prj").decode("utf-8")
            return output, projection

    polygon_rows, polygon_crs = municipal_polygons(args.polygons, {"cd_fcu", "nm_fcu", "cd_mun", "nm_mun"})
    unsectorized_rows, unsectorized_crs = municipal_polygons(args.unsectorized_polygons, {"cd_fcu", "nm_fcu", "cd_mun", "setorizado"})
    if "SIRGAS_2000" not in polygon_crs or "SIRGAS_2000" not in unsectorized_crs:
        raise ValueError("Unexpected source geometry CRS; expected SIRGAS 2000")

    workbook = openpyxl.load_workbook(args.mapping, read_only=True, data_only=True)
    sheet = workbook["Setores_FCUs"]
    header = next(sheet.iter_rows(min_row=1, max_row=1, values_only=True))
    expected_header = ("CD_SETOR", "CD_FCU", "NM_FCU", "CD_MUN", "NM_MUN", "CD_UF", "NM_UF")
    if tuple(header) != expected_header:
        raise ValueError(f"Unexpected mapping columns: {header!r}")

    sector_to_fcu: dict[str, str] = {}
    names_by_fcu: dict[str, set[str]] = defaultdict(set)
    for row in sheet.iter_rows(min_row=2, values_only=True):
        if code(row[3], 7) != MUNICIPALITY:
            continue
        sector_code, fcu_code = code(row[0], 15), code(row[1], 11)
        if sector_code in sector_to_fcu:
            raise ValueError(f"Duplicate or ambiguous sector mapping: {sector_code}")
        sector_to_fcu[sector_code] = fcu_code
        if row[2] is not None:
            names_by_fcu[fcu_code].add(str(row[2]).strip())

    if len(sector_to_fcu) != 101:
        raise ValueError(f"Expected 101 linked census sectors; found {len(sector_to_fcu)}")
    if any(len(names) > 1 for names in names_by_fcu.values()):
        raise ValueError("FCU name differs within the same IBGE code")

    atlas = json.loads(args.atlas.read_text(encoding="utf-8"))
    sector_records = {row["code"]: row for row in atlas["sectors"]}
    if len(sector_records) != len(atlas["sectors"]):
        raise ValueError("Duplicate census sector code in the Atlas source")
    missing_sectors = set(sector_to_fcu) - set(sector_records)
    if missing_sectors:
        raise ValueError(f"Mapped sectors absent from Atlas: {sorted(missing_sectors)[:5]}")

    residents: dict[str, int] = defaultdict(int)
    sector_codes: dict[str, list[str]] = defaultdict(list)
    denominator_sums = {
        "waterSource": 0,
        "pipedWater": 0,
        "sewer": 0,
        "waste": 0,
    }
    denominator_missing = {key: 0 for key in denominator_sums}
    for sector, fcu in sector_to_fcu.items():
        sector_record = sector_records[sector]
        population = sector_record.get("population")
        if not isinstance(population, int) or population < 0:
            raise ValueError(f"Missing/invalid resident count in sector {sector}")
        residents[fcu] += population
        sector_codes[fcu].append(sector)
        denominators = {
            "waterSource": sector_record["water"].get("sourceDenominator"),
            "pipedWater": sector_record["water"]["piped"].get("denominator"),
            "sewer": sector_record["sewer"].get("householdDenominator"),
            "waste": sector_record["waste"].get("householdDenominator"),
        }
        for key, value in denominators.items():
            if isinstance(value, int) and value >= 0:
                denominator_sums[key] += value
            else:
                denominator_missing[key] += 1
    if sum(residents.values()) != SIDRA_POPULATION:
        raise ValueError(
            f"Sector population sum {sum(residents.values())} differs from SIDRA {SIDRA_POPULATION}"
        )

    polygon_by_code: dict[str, tuple[dict, object, bool]] = {}
    for attributes, geometry in polygon_rows:
        fcu = code(attributes["cd_fcu"], 11)
        if fcu in polygon_by_code:
            raise ValueError(f"Duplicate FCU polygon code: {fcu}")
        geom = shape(geometry.__geo_interface__)
        if geom.is_empty or not geom.is_valid:
            raise ValueError(f"Invalid geometry for FCU {fcu}")
        if "\ufffd" in str(attributes["nm_fcu"]):
            raise ValueError(f"Invalid UTF-8 FCU name for {fcu}")
        if names_by_fcu.get(fcu) != {str(attributes["nm_fcu"]).strip()}:
            raise ValueError(f"Crosswalk and polygon name differ for FCU {fcu}")
        polygon_by_code[fcu] = (attributes, geometry, True)

    if len(polygon_by_code) != 59 or set(polygon_by_code) != set(residents):
        raise ValueError(
            f"Polygon/crosswalk codes differ: polygons={len(polygon_by_code)}, "
            f"mapped={len(residents)}, unmatched={sorted(set(polygon_by_code) ^ set(residents))}"
        )
    for attributes, geometry in unsectorized_rows:
        fcu = code(attributes["cd_fcu"], 11)
        if str(attributes.get("setorizado", "")).strip().upper() not in {"NAO", "NÃO"}:
            raise ValueError(f"Unexpected sectorization flag for nonsectorized FCU {fcu}")
        if fcu in polygon_by_code:
            raise ValueError(f"FCU code appears in sectorized and nonsectorized files: {fcu}")
        geom = shape(geometry.__geo_interface__)
        if geom.is_empty or not geom.is_valid:
            raise ValueError(f"Invalid geometry for nonsectorized FCU {fcu}")
        if "\ufffd" in str(attributes["nm_fcu"]):
            raise ValueError(f"Invalid UTF-8 FCU name for {fcu}")
        polygon_by_code[fcu] = (attributes, geometry, False)

    if len(unsectorized_rows) != 88 or len(polygon_by_code) != 147:
        raise ValueError(f"Expected 88 nonsectorized and 147 total FCU geometries; found {len(unsectorized_rows)} and {len(polygon_by_code)}")

    transformer = Transformer.from_crs("EPSG:4674", "EPSG:4326", always_xy=True)
    features = []
    for fcu in sorted(polygon_by_code):
        attributes, raw_geometry, sectorized = polygon_by_code[fcu]
        geom = shapely_transform(shape(raw_geometry.__geo_interface__), transformer.transform, interleaved=False)
        if geom.is_empty or not geom.is_valid:
            raise ValueError(f"Invalid transformed geometry for FCU {fcu}")
        min_x, min_y, max_x, max_y = geom.bounds
        if not (-45 <= min_x <= max_x <= -43 and -23 <= min_y <= max_y <= -22):
            raise ValueError(f"Transformed FCU geometry is outside the expected municipal region: {fcu}")
        feature_name = str(attributes["nm_fcu"]).strip()
        feature = {
            "type": "Feature",
            "geometry": mapping(geom),
            "properties": {
                "fcuCode": fcu,
                "name": feature_name,
                "municipalityCode": MUNICIPALITY,
                "sectorization": "setorizada" if sectorized else "nao_setorizada",
                "sectorCount": len(sector_codes[fcu]) if sectorized else None,
                "residentPopulation2022": residents[fcu] if sectorized else None,
                "mappedSectorCodes": sorted(sector_codes[fcu]) if sectorized else [],
            },
        }
        features.append(feature)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.provenance.parent.mkdir(parents=True, exist_ok=True)
    payload = {"type": "FeatureCollection", "features": features}
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    sidra = json.loads(args.sidra.read_text(encoding="utf-8"))
    expected_sidra = {"9612:59993": "34617", "9612:59998": "34613", "9909:59993": "13666", "9909:59998": "12119"}
    sidra_values = {
        f'{r.get("D2C")}:{r.get("D4C")}': r.get("V")
        for r in sidra
        if str(r.get("D2C", "")).isdigit() and str(r.get("D4C", "")).isdigit()
    }
    if sidra_values != expected_sidra:
        raise ValueError(f"SIDRA reference changed: {sidra_values!r}")
    provenance = {
        "dataset": "Favelas e Comunidades Urbanas (FCU), Volta Redonda",
        "municipalityCode": MUNICIPALITY,
        "censusYear": 2022,
        "polygonEdition": "08/11/2024",
        "crosswalkEdition": "17/04/2025",
        "polygonSource": POLYGON_URL,
        "unsectorizedPolygonSource": UNSECTORIZED_URL,
        "crosswalkSource": MAPPING_URL,
        "municipalReferenceSource": SIDRA_URL,
        "originalFiles": {
            "polygonArchiveSha256": digest(args.polygons),
            "unsectorizedPolygonArchiveSha256": digest(args.unsectorized_polygons),
            "sectorCrosswalkSha256": digest(args.mapping),
            "sidraResponseSha256": digest(args.sidra),
            "sectorAtlasSourceSha256": digest(args.atlas),
        },
        "derivedGeoJsonSha256": digest(args.output),
        "polygonCount": len(features),
        "distinctFcuCodes": len(polygon_by_code),
        "sectorizedFeatureCount": len(polygon_rows),
        "unsectorizedFeatureCount": len(unsectorized_rows),
        "mappedSectorCount": len(sector_to_fcu),
        "unmatchedMappedSectorCount": 0,
        "residentPopulationFromMappedSectors": sum(residents.values()),
        "sidra9887MunicipalReference": {
            "residentPopulationAll": 34617,
            "residentPopulationOccupiedPermanentPrivateDwellings": 34613,
            "dwellingsAll": 13666,
            "occupiedPermanentPrivateDwellings": 12119,
        },
        "populationReconcilesToSidra": True,
        "dwellingsIntegratedByCommunity": False,
        "sectorHouseholdDenominatorSums": denominator_sums,
        "sectorsWithMissingHouseholdDenominator": denominator_missing,
        "dwellingsLimitation": "Sector denominators are incomplete and their available sums do not reconcile to SIDRA 9887. No FCU-level dwelling counts or household rates are published.",
        "unsectorizedLimitation": "The April 2026 nonsectorized polygons have no sector crosswalk or census aggregates in the obtained files. Population and household values are null, not zero, for these geometries.",
        "geographyLimitation": "FCU are a distinct IBGE census classification, not administrative neighborhoods. Areas without FCU classification are not evidence of absence of occupation or informality.",
        "geometryCrsSource": "EPSG:4674 (SIRGAS 2000)",
        "geometryCrsOutput": "EPSG:4326 (WGS 84 longitude/latitude)",
    }
    args.provenance.write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: provenance[k] for k in ("polygonCount", "distinctFcuCodes", "sectorizedFeatureCount", "unsectorizedFeatureCount", "mappedSectorCount", "residentPopulationFromMappedSectors", "populationReconcilesToSidra", "originalFiles")}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
