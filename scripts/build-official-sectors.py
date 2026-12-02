import argparse
import csv
import hashlib
import json
import re
from pathlib import Path
from io import TextIOWrapper
from zipfile import ZipFile

import shapefile
from shapely import coverage_is_valid, coverage_simplify
from shapely.geometry import mapping, shape
from shapely.geometry.polygon import orient

MUNICIPALITY = "3306305"
FIELDS = {"population": "v0001", "dwellings": "v0002", "occupiedPrivateDwellings": "v0007"}
IBGE = "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/"
SOURCES = {
    "setores-rj.zip": IBGE + "malha_com_atributos/setores/shp/UF/RJ/RJ_setores_CD2022.zip",
    "setores-basico.zip": IBGE + "Agregados_por_Setor_csv/Agregados_por_setores_basico_BR_20260520.zip",
    "demografia.zip": IBGE + "Agregados_por_Bairro_csv/Agregados_por_bairros_demografia_BR.zip",
    "basico.zip": IBGE + "Agregados_por_Bairro_csv/Agregados_por_bairros_basico_BR_20260520.zip",
    "bairros-rj.zip": IBGE + "malha_com_atributos/bairros/shp/UF/RJ/RJ_bairros_CD2022.zip",
    "dicionario.xlsx": IBGE,
    "dicionario-malha.xlsx": IBGE + "malha_com_atributos/",
}


def count(value):
    if value in ("", ".", "X", None):
        return None
    if isinstance(value, float) and value.is_integer() and value >= 0:
        return int(value)
    if not str(value).isdigit():
        raise ValueError(f"unexpected count: {value}")
    return int(value)


def neighborhood(value):
    if value in ("", ".", None):
        return None
    if not re.fullmatch(r"3306305[0-9]{3}", value):
        raise ValueError(f"unexpected neighborhood code: {value}")
    return value


def digest(file):
    with file.open("rb") as stream:
        return {"bytes": file.stat().st_size, "sha256": hashlib.file_digest(stream, "sha256").hexdigest()}


def build_neighborhood_profiles(raw, codes, inputs):
    basic = raw / "Agregados_por_bairros_basico_BR.csv"
    demography = raw / "Agregados_por_bairros_demografia_BR.csv"
    inputs[basic.name], inputs[demography.name] = digest(basic), digest(demography)

    def read_rows(file):
        with file.open(encoding="cp1252", newline="") as stream:
            rows = [row for row in csv.DictReader(stream, delimiter=";") if row["CD_BAIRRO"].startswith(MUNICIPALITY)]
        by_code = {row["CD_BAIRRO"]: row for row in rows}
        if len(rows) != len(by_code) or by_code.keys() != codes:
            raise ValueError(f"neighborhood mismatch: {file.name}")
        return by_code

    basics, ages = read_rows(basic), read_rows(demography)
    profiles = {}
    for code in sorted(codes):
        profiles[code] = {
            "dwellings": count(basics[code]["v0002"]),
            "occupiedPrivateDwellings": count(basics[code]["v0007"]),
            **age_profile(ages[code]),
        }
    return profiles


def age_profile(row):
    universe, children, older, oldest = (count(row[field]) for field in ["V01006", "V01031", "V01040", "V01041"])
    seniors = None if older is None or oldest is None else older + oldest
    if universe is not None and sum(n for n in [children, seniors] if n is not None) > universe:
        raise ValueError("age groups exceed published universe")
    return {"ageUniverse": universe, "children0to4": children, "age60Plus": seniors}


def sector_age_profiles(raw, codes, inputs):
    archive_name = "setores-demografia.zip"
    archive = raw / archive_name
    inputs[archive_name] = {**digest(archive), "url": IBGE + "Agregados_por_Setor_csv/Agregados_por_setores_demografia_BR.zip"}
    age = {}
    with ZipFile(archive) as zipped:
        with TextIOWrapper(zipped.open("Agregados_por_setores_demografia_BR.csv"), encoding="cp1252", newline="") as stream:
            for row in csv.DictReader(stream, delimiter=";"):
                code = row["CD_setor"]
                if not code.startswith(MUNICIPALITY):
                    continue
                if code not in codes or code in age:
                    raise ValueError(f"unexpected or duplicate sector age record: {code}")
                age[code] = age_profile(row)
    return age


def build(raw, output):
    inputs = {name: {**digest(raw / name), "url": url} for name, url in SOURCES.items()}
    archives = {
        "setores-rj.zip": [f"RJ_setores_CD2022.{ext}" for ext in ("shp", "shx", "dbf", "cpg", "prj")],
        "bairros-rj.zip": [f"RJ_bairros_CD2022.{ext}" for ext in ("shp", "shx", "dbf", "cpg", "prj")],
        "setores-basico.zip": ["Agregados_por_setores_basico_BR.csv"],
        "basico.zip": ["Agregados_por_bairros_basico_BR.csv"],
        "demografia.zip": ["Agregados_por_bairros_demografia_BR.csv"],
    }
    for archive, members in archives.items():
        with ZipFile(raw / archive) as zipped:
            for member in members:
                with zipped.open(member) as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() != digest(raw / member)["sha256"]:
                        raise ValueError(f"extracted file differs from original archive: {member}")
    for suffix in ("shp", "shx", "dbf", "cpg", "prj"):
        name = f"RJ_setores_CD2022.{suffix}"
        inputs[name] = digest(raw / name)
    projection = (raw / "RJ_setores_CD2022.prj").read_text().strip()
    if 'GCS_SIRGAS_2000' not in projection:
        raise ValueError("expected SIRGAS 2000 source coordinates")
    aggregate = raw / "Agregados_por_setores_basico_BR.csv"
    inputs[aggregate.name] = digest(aggregate)
    rows = {}
    with aggregate.open(encoding="cp1252", newline="") as stream:
        for row in csv.DictReader(stream, delimiter=";"):
            if row["CD_MUN"] != MUNICIPALITY:
                continue
            code = row["CD_SETOR"]
            if not re.fullmatch(r"3306305[0-9]{8}", code) or code in rows:
                raise ValueError(f"invalid or duplicate sector code: {code}")
            rows[code] = row
    ages = sector_age_profiles(raw, rows.keys(), inputs)
    features, seen = [], set()
    with shapefile.Reader(str(raw / "RJ_setores_CD2022.shp"), encoding="utf-8") as reader:
        for item in reader.iterShapeRecords():
            record = item.record.as_dict()
            if record["CD_MUN"] != MUNICIPALITY:
                continue
            code = record["CD_SETOR"]
            if code not in rows or code in seen:
                raise ValueError(f"unmatched or duplicate geometry: {code}")
            seen.add(code)
            row = rows[code]
            props = {"code": code, "neighborhoodCode": neighborhood(row["CD_BAIRRO"])}
            if props["neighborhoodCode"] != neighborhood(record["CD_BAIRRO"]):
                raise ValueError(f"neighborhood mismatch: {code}")
            for label, field in FIELDS.items():
                props[label] = count(row[field])
                if props[label] != count(record[field]):
                    raise ValueError(f"indicator mismatch: {code} {field}")
            props.update(ages.get(code, {"ageUniverse": None, "children0to4": None, "age60Plus": None}))
            geometry = shape(item.shape.__geo_interface__)
            if not geometry.is_valid or geometry.is_empty or geometry.geom_type not in ("Polygon", "MultiPolygon"):
                raise ValueError(f"invalid geometry: {code}")
            minx, miny, maxx, maxy = geometry.bounds
            if not (-45 < minx <= maxx < -43 and -24 < miny <= maxy < -21):
                raise ValueError(f"unexpected coordinates: {code}")
            features.append((props, geometry))
    if seen != rows.keys():
        raise ValueError("aggregate contains unmatched sectors")
    features.sort(key=lambda item: item[0]["code"])
    geometries = [geom for _, geom in features]
    valid_coverage = bool(coverage_is_valid(geometries))
    if valid_coverage:
        simplified = coverage_simplify(geometries, tolerance=0.000025, simplify_boundary=False)
        if coverage_is_valid(simplified) and all(g.is_valid and not g.is_empty for g in simplified):
            geometries = simplified
    population = sum(p["population"] for p, _ in features)
    if population != 261563 or len(features) != 739:
        raise ValueError(f"municipal control mismatch: {len(features)} sectors / {population} people")
    with shapefile.Reader(str(raw / "RJ_bairros_CD2022.shp"), encoding="utf-8") as reader:
        districts = [r.as_dict() for r in reader.iterRecords() if r["CD_MUN"] == MUNICIPALITY]
    district_codes = {r["CD_BAIRRO"] for r in districts}
    if any(p["neighborhoodCode"] not in district_codes for p, _ in features if p["neighborhoodCode"] is not None):
        raise ValueError("sector refers to unknown neighborhood code")
    profiles = build_neighborhood_profiles(raw, district_codes, inputs)
    result = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": props["code"], "properties": props,
         "geometry": mapping(orient(geometry))}
        for (props, _), geometry in zip(features, geometries, strict=True)
    ]}
    output.mkdir(parents=True, exist_ok=True)
    geojson = output / "volta-redonda-setores-2022.geojson"
    geojson.write_bytes((json.dumps(result, separators=(",", ":")) + "\n").encode())
    age_file = output / "volta-redonda-bairros-perfil-2022.json"
    age_file.write_bytes((json.dumps(profiles, separators=(",", ":")) + "\n").encode())
    manifest = {
        "municipality": MUNICIPALITY, "censusYear": 2022,
        "sourceCrs": "EPSG:4674", "coordinates": "original longitude/latitude in decimal degrees",
        "sourceCoverageValid": valid_coverage, "simplified": geometries is not None and any(
            not g.equals_exact(original, 0) for g, (_, original) in zip(geometries, features, strict=True)),
        "fields": FIELDS, "inputs": inputs,
        "population": population, "sectors": len(features),
        "withoutNeighborhood": sum(p["neighborhoodCode"] is None for p, _ in features),
        "neighborhoodFeatures": len(districts), "neighborhoodCodes": len(district_codes),
        "output": digest(geojson), "neighborhoodProfile": digest(age_file),
        "sectorAgeRows": len(ages), "sectorsWithoutAgeRow": len(features) - len(ages), "ageFields": {"ageUniverse": "V01006", "children0to4": "V01031", "age60Plus": ["V01040", "V01041"]},
    }
    (output / "volta-redonda-setores-2022.manifest.json").write_bytes(
        (json.dumps(manifest, indent=2) + "\n").encode())
    print(json.dumps({k: v for k, v in manifest.items() if k != "inputs"}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("raw", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.raw, args.output)
