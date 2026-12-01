"""Build the public territorial profile from official, locally retained sources."""
import argparse
import csv
import hashlib
import io
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile
from urllib.request import urlopen
from shutil import copyfileobj

import shapefile
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

MUNICIPALITY = "3306305"
ROOT = Path(__file__).resolve().parents[1]
CNEFE = "https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/"
IBGE = "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/Agregados_por_Setores_Censitarios/"
SOURCES = {
    "cnefe.zip": CNEFE + "Municipio/33_RJ/3306305_VOLTA_REDONDA.zip",
    "cnefe-dicionario.xls": CNEFE + "Dicionario_CNEFE_Censo_2022.xls",
    "cnes-2026.zip": "https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/saes/drac/CNES_Estabelecimento/csv/cnes_estabelecimentos_cadastrados_2026_csv.zip",
    "alfabetizacao-setores.zip": IBGE + "Agregados_por_Setor_csv/Agregados_por_setores_alfabetizacao_BR.zip",
    "alfabetizacao-bairros.zip": IBGE + "Agregados_por_Bairro_csv/Agregados_por_bairros_alfabetizacao_BR.zip",
    "inep-2025.zip": "https://download.inep.gov.br/dados_abertos/microdados_censo_escolar_2025_.zip",
}
CNES_MEMBER = "cnes_estabelecimentos_cadastrados_set_2026.csv"


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def records(archive, member, encoding="utf-8-sig"):
    with ZipFile(archive) as zipped, io.TextIOWrapper(zipped.open(member), encoding=encoding, newline="") as stream:
        yield from csv.DictReader(stream, delimiter=";")


def normalized(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().upper()
    return " ".join(re.findall("[A-Z0-9]+", ascii_value))


def address_key(street, number, cep):
    street = re.sub(r"^(?:R|RUA|AV|AVENIDA|EST|ESTRADA|PRACA) ", "", normalized(street))
    cep = re.sub(r"\D", "", cep)
    number = number.strip()
    return (street, str(int(number)), cep) if street and number.isdecimal() and len(cep) == 8 else None


def historical_index(raw):
    index = defaultdict(set)
    counts = Counter()
    for row in records(raw / "cnefe.zip", "3306305_VOLTA_REDONDA.csv"):
        species = row["COD_ESPECIE"]
        if species not in {"4", "5"}:
            continue
        counts[species] += 1
        key = address_key(row["NOM_SEGLOGR"], row["NUM_ENDERECO"], row["CEP"])
        name = normalized(row["DSC_ESTABELECIMENTO"])
        if key and name:
            index[(species, key, name)].add(row["COD_UNICO_ENDERECO"])
    return index, dict(counts)


def locate(tree, sectors, longitude, latitude):
    try:
        lon = float(longitude.replace(",", "."))
        lat = float(latitude.replace(",", "."))
    except (AttributeError, ValueError):
        return None, "sem_coordenada", None
    if not (-45 < lon < -43 and -24 < lat < -21):
        return None, "fora_do_recorte", None
    point = Point(lon, lat)
    candidates = tree.query(point, predicate="intersects")
    if len(candidates) != 1:
        return None, "limite_ambiguo" if len(candidates) > 1 else "fora_do_recorte", None
    if not tree.geometries[candidates[0]].contains(point):
        return None, "limite_ambiguo", None
    return sectors[candidates[0]], "coordenada_cadastral_no_setor", [lat, lon]


def read_sector_geometry(ibge):
    with shapefile.Reader(str(ibge / "RJ_setores_CD2022.shp"), encoding="utf-8") as reader:
        pairs = [(r.record["CD_SETOR"], shape(r.shape.__geo_interface__))
                 for r in reader.iterShapeRecords() if r.record["CD_MUN"] == MUNICIPALITY]
    if len(pairs) != 739 or len({code for code, _ in pairs}) != 739:
        raise ValueError("Malha oficial não corresponde ao inventário municipal")
    return STRtree([g for _, g in pairs]), [code for code, _ in pairs]


def health_facilities(raw, tree, sectors, index):
    found = {}
    totals = Counter()
    for row in records(raw / "cnes-2026.zip", CNES_MEMBER):
        if row["IBGE"] not in {"330630", MUNICIPALITY}:
            continue
        totals["municipal"] += 1
        if row["GRUPO_NAT_JUR"] != "PUBLICO" or row["STATUS"] != "ATIVO":
            continue
        if row["COMPETENCIA"] != "202609" or not re.fullmatch(r"\d{7}", row["CNES"]):
            raise ValueError("Competência ou identificador CNES incompatível")
        code = row["CNES"]
        if code in found:
            raise ValueError(f"CNES duplicado: {code}")
        name = row["NOME_FANTASIA"].strip()
        if not name:
            raise ValueError(f"CNES sem nome institucional: {code}")
        sector, quality, coordinates = locate(tree, sectors, row["LONGITUDE"], row["LATITUDE"])
        key = address_key(row["LOGRADOURO"], row["NUMERO"], row["CEP"])
        historical = index.get(("5", key, normalized(name)), set())
        match = "exato_historico" if len(historical) == 1 else "ambiguo" if historical else "sem_equivalencia_exata"
        totals[quality] += 1
        totals[match] += 1
        found[code] = {
            "id": code, "name": name, "type": row["TIPO_UNIDADE"].strip(),
            "registry": "CNES", "legalNature": row["NATUREZA_JURIDICA"],
            "status": row["STATUS"], "period": row["COMPETENCIA"],
            "address": " ".join(x.strip() for x in [row["LOGRADOURO"], row["NUMERO"]] if x.strip()),
            "sector": sector, "coordinates": coordinates, "locationQuality": quality, "cnefe": match,
        }
    if not found:
        raise ValueError("nenhum cadastro municipal CNES")
    return sorted(found.values(), key=lambda x: x["id"]), dict(totals)


def measure(numerator, denominator):
    if numerator is not None and denominator is not None and not 0 <= numerator <= denominator:
        raise ValueError("numerador maior que o universo")
    return [numerator, denominator]


def available(reading):
    numerator, denominator, *published = reading
    return bool(published) or numerator is not None and denominator is not None and denominator > 0


def structural_profiles(data, literacy):
    metrics = {}
    for row in data:
        counts = row["water"]["sourceCounts"]
        sewer = row["sewer"]
        surroundings = row["surroundings"]
        paved = measure(surroundings["counts"].get("v05206"), surroundings["denominatorResidents"])
        published = (surroundings.get("sourcePercentages") or {}).get("v05206")
        if paved[1] is None and published is not None and 0 <= published <= 100:
            paved.append(published)
        digital = literacy.get(row["code"], [None, None])
        metrics[row["code"]] = {
            "water": measure(counts.get("V00111"), row["water"]["sourceDenominator"]),
            "sewer": measure(sewer["householdCounts"].get("V00309"), sewer["householdDenominator"]),
            "paved": paved,
            "literacy": digital,
        }
    population = sum(row["population"] or 0 for row in data)
    coverage = {key: sum(row["population"] or 0 for row in data
                         if available(metrics[row["code"]][key]))
                for key in ("water", "sewer", "paved", "literacy")}
    return metrics, {"populationBasis": population, "residentsInAreasWithIndicator": coverage}

def parse_count(value):
    if value.strip() in {"", "X", "x", ".", "-", "..", "..."}:
        return None
    if not value.isdecimal():
        raise ValueError("contagem censitária inválida")
    return int(value)


def literacy_profiles(raw, kind, id_key, codes):
    profiles = {}
    for row in records(raw / f"alfabetizacao-{kind}.zip", f"Agregados_por_{kind}_alfabetizacao_BR.csv", "cp1252"):
        code = row[id_key]
        if not code.startswith(MUNICIPALITY):
            continue
        if code not in codes or code in profiles:
            raise ValueError(f"chave de alfabetização incompatível: {code}")
        able, unable = parse_count(row["V00900"]), parse_count(row["V00901"])
        profiles[code] = measure(able, able + unable if able is not None and unable is not None else None)
    return profiles


def acquire(raw):
    raw.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        if name == "inep-2025.zip":
            continue
        target = raw / name
        if target.exists():
            continue
        temporary = target.with_suffix(target.suffix + ".part")
        with urlopen(url, timeout=90) as response, temporary.open("xb") as stream:
            copyfileobj(response, stream)
        if target.suffix == ".zip":
            with ZipFile(temporary) as archive:
                if not archive.namelist():
                    raise ValueError(f"arquivo oficial vazio: {name}")
        elif temporary.read_bytes()[:8] != bytes.fromhex("D0CF11E0A1B11AE1"):
            raise ValueError(f"dicionário oficial não é um XLS: {name}")
        temporary.replace(target)


def build(raw, ibge, output):
    inputs = {name: {"sha256": digest(raw / name), "bytes": (raw / name).stat().st_size, "url": url}
              for name, url in SOURCES.items() if (raw / name).is_file()}
    tree, codes = read_sector_geometry(ibge)
    index, historical_counts = historical_index(raw)
    facilities, health_counts = health_facilities(raw, tree, codes, index)
    structural_input = ROOT / "src/data/volta-redonda-atlas-integrado-2022.json"
    atlas = json.loads(structural_input.read_bytes())
    borough_by_sector = {x["code"]: x["neighborhoodCode"] for x in atlas["sectors"]}
    for facility in facilities:
        facility["neighborhood"] = borough_by_sector.get(facility["sector"])
    inputs["atlas-integrado"] = {"sha256": digest(structural_input), "sourceManifest": "src/data/volta-redonda-atlas-integrado-2022.json#sources"}
    inputs["dicionario-censo"] = {"sha256": digest(ibge / "dicionario.xlsx"), "catalog": IBGE}
    inputs["malha-setorial-original"] = {"sha256": digest(ibge / "setores-rj.zip"),
        "url": IBGE + "malha_com_atributos/setores/shp/UF/RJ/RJ_setores_CD2022.zip"}
    sector_metrics, sector_coverage = structural_profiles(atlas["sectors"],
        literacy_profiles(raw, "setores", "CD_setor", set(codes)))
    neighborhood_metrics, neighborhood_coverage = structural_profiles(atlas["neighborhoods"],
        literacy_profiles(raw, "bairros", "CD_BAIRRO", {x["code"] for x in atlas["neighborhoods"]}))
    public = {
        "municipality": MUNICIPALITY, "censusYear": 2022,
        "facilities": facilities, "sectorMetrics": sector_metrics, "neighborhoodMetrics": neighborhood_metrics,
        "coverage": {"sector": sector_coverage, "neighborhood": neighborhood_coverage},
    }
    output.mkdir(parents=True, exist_ok=True)
    dataset = output / "volta-redonda-infraestrutura.json"
    dataset.write_bytes((json.dumps(public, ensure_ascii=False, separators=(",", ":")) + "\n").encode())
    manifest = {"sources": inputs, "healthPeriod": "202609", "cnefeYear": 2022, "cnefeRowsBySpecies": historical_counts,
        "healthCounts": health_counts, "publicFacilities": len(facilities),
        "outputSha256": digest(dataset), "metrics": {
            "water": "V00111 / soma dos domicílios com forma principal publicada de abastecimento",
            "sewer": "V00309 / total publicado das categorias de esgotamento domiciliar",
            "paved": "v05206 / moradores no universo do entorno; percentual oficial quando o extrato não traz denominador",
            "literacy": "V00900 / (V00900 + V00901), moradores com 15 anos ou mais",
        }}
    (output / "volta-redonda-infraestrutura.manifest.json").write_bytes(
        (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode())
    print(json.dumps({"facilities": len(facilities), "health": health_counts, "historical": historical_counts,
        "coverage": public["coverage"], "hash": manifest["outputSha256"]}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("raw", type=Path)
    parser.add_argument("ibge", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--acquire", action="store_true", help="Baixa fontes faltantes sem substituir os originais locais")
    args = parser.parse_args()
    if args.acquire:
        acquire(args.raw)
    build(args.raw, args.ibge, args.output)
