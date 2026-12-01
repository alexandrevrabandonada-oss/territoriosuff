"""Offline overlay of official 2017 susceptibility and official IBGE geography."""
import argparse
import hashlib
import io
import json
import zipfile
from functools import lru_cache
from pathlib import Path

import shapefile
from pyproj import CRS, Transformer
from shapely import make_valid, transform
from shapely.geometry import shape
from shapely.ops import unary_union


METRIC = 31983
CLASSES = {"Baixa": "low", "Média": "medium", "Alta": "high"}
TOPICS = {"flood": "Inundacao_A", "mass": "Movimento_de_Massa_A"}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def polygon(obj):
    geom = shape(obj)
    if geom.geom_type not in ("Polygon", "MultiPolygon") or geom.is_empty or not geom.is_valid:
        raise ValueError("Invalid polygon")
    return geom


@lru_cache(maxsize=4)
def transformer(source):
    return Transformer.from_crs(source, METRIC, always_xy=True)


def project(geom, source):
    return transform(geom, transformer(source).transform, interleaved=False)


def load_classes(z, name):
    prefix = f"Suscetibilidade/{name}"
    reference = CRS.from_wkt(z.read(prefix + ".prj").decode())
    if reference.to_epsg() != METRIC:
        raise ValueError(f"Unexpected CRS for {name}")
    reader = shapefile.Reader(
        shp=io.BytesIO(z.read(prefix + ".shp")),
        dbf=io.BytesIO(z.read(prefix + ".dbf")), encoding="cp1252",
    )
    groups = {value: [] for value in CLASSES.values()}
    repairs = []
    unlocated = 0
    excluded = []
    for row in reader.iterShapeRecords():
        record = row.record.as_dict()
        if not any(record[key].strip() for key in ("MUNICIPIO", "UF", "GEOMETRIA", "PROCESSO", "FONTE")):
            excluded.append(row.record.oid)
            continue
        if record["UF"] != "RJ" or record["MUNICIPIO"].upper().strip() != "VOLTA REDONDA":
            raise ValueError(f"Unexpected location for {name}")
        if row.shape.shapeType == shapefile.NULL:
            unlocated += 1
            continue
        geom = shape(row.shape.__geo_interface__)
        if not geom.is_valid:
            fixed = make_valid(geom)
            polygons = [part for part in getattr(fixed, "geoms", [fixed]) if part.geom_type in ("Polygon", "MultiPolygon")]
            repaired = unary_union(polygons)
            if repaired.is_empty or not repaired.is_valid:
                raise ValueError(f"Repair failed for {name} row {row.record.oid}")
            repairs.append({"row": row.record.oid, "areaDeltaM2": round(repaired.area - geom.area, 4)})
            geom = repaired
        groups[CLASSES[record["CLASSE"].strip()]].append(polygon(geom))
    return {key: unary_union(group) for key, group in groups.items()}, {
        "features": len(reader), "unlocated": unlocated, "repairs": repairs, "excludedUnattributed": excluded,
    }


def intersection_summary(territory, groups):
    pieces = {key: territory.intersection(geom) for key, geom in groups.items()}
    classified = unary_union(list(pieces.values())).area
    overlap = max(0, sum(geom.area for geom in pieces.values()) - classified)
    if classified > territory.area + 0.01:
        raise ValueError("Intersection exceeds territory")
    return {
        "classifiedM2": round(classified, 2),
        "withoutClassM2": round(max(0, territory.area - classified), 2),
        "overlapM2": round(overlap, 2),
        "classM2": {key: round(geom.area, 2) for key, geom in pieces.items()},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("sgb", "neighborhoods", "sectors", "atlas", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    census = json.loads(args.atlas.read_text(encoding="utf-8"))
    neighborhoods = json.loads(args.neighborhoods.read_text(encoding="utf-8"))["features"]
    source = CRS.from_wkt(args.sectors.with_suffix(".prj").read_text())
    if source.to_epsg() != 4674:
        raise ValueError("Unexpected IBGE census tract CRS")
    scopes = {
        "neighborhoods": [(r["properties"]["code"], project(polygon(r["geometry"]), 4674)) for r in neighborhoods],
        "sectors": [],
    }
    reader = shapefile.Reader(str(args.sectors), encoding="utf_8")
    for row in reader.iterShapeRecords(fields=["CD_MUN", "CD_SETOR"]):
        if row.record["CD_MUN"] == "3306305":
            scopes["sectors"].append((row.record["CD_SETOR"], project(polygon(row.shape.__geo_interface__), source)))
    for scope, features in scopes.items():
        codes = [code for code, _ in features]
        if len(codes) != len(set(codes)) or set(codes) != {row["code"] for row in census[scope]}:
            raise ValueError(f"Geographic inventory differs: {scope}")
    with zipfile.ZipFile(args.sgb) as z:
        layers = {topic: load_classes(z, name) for topic, name in TOPICS.items()}
    result = {
        "year": 2017,
        "metricCrs": METRIC,
        "source": "https://rigeo.sgb.gov.br/items/4ef13592-7bce-4b64-9d16-198803b353de",
        "sha256": {
            "sgb": digest(args.sgb),
            "neighborhoods": digest(args.neighborhoods),
            "sectors": {ext: digest(args.sectors.with_suffix("." + ext)) for ext in ("shp", "dbf", "prj", "shx")},
        },
        "sourceFeatures": {topic: spec[1] for topic, spec in layers.items()},
    }
    for scope, features in scopes.items():
        result[scope] = {
            code: {"areaM2": round(geom.area, 2), **{
                topic: intersection_summary(geom, spec[0]) for topic, spec in layers.items()
            }}
            for code, geom in sorted(features)
        }
    with args.output.open("x", encoding="utf-8") as stream:
        json.dump(result, stream, ensure_ascii=False, separators=(",", ":"))
        stream.write("\n")


if __name__ == "__main__":
    main()
