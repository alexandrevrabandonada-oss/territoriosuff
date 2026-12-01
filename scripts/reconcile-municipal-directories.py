"""Reconcile municipal directory extracts with historical institutional CNEFE points."""
import argparse
import hashlib
import importlib.util
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from lxml import html

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("infra", ROOT / "scripts/build-territorial-infrastructure.py")
infra = importlib.util.module_from_spec(spec)
spec.loader.exec_module(infra)
SME = "https://www2.voltaredonda.rj.gov.br/sme/mod/unidades/"
SMAS = "https://smas.voltaredonda.rj.gov.br/a-secretaria/telefones-das-unidades"


def street_key(value, number):
    if not number.isdecimal():
        return None
    street = re.sub(r"^(?:R|RUA|AV|AVENIDA|EST|ESTRADA|PRACA) ", "", infra.normalized(value))
    return (street, str(int(number))) if street else None


def institution_name(value):
    name = infra.normalized(value)
    return re.sub(r"^(?:ESCOLA MUNICIPAL(?: ESPECIALIZADA)?|CRECHE MUNICIPAL|CENTRO MUNICIPAL DE EDUCACAO INFANTIL|C M E I|C M|E M ESP|E M) ", "", name)


def split_address(address, neighborhoods):
    if not address:
        return None, None, None
    parts = re.split(r"\s+[–—-]\s+|,\s+(?=[A-Za-zÀ-ÿ])", address)
    declared = next((part.strip() for part in reversed(parts[1:]) if infra.normalized(part) in neighborhoods), None)
    if declared is None and re.search(r"\s+[–—-]\s+", address):
        suffix = re.split(r"\s+[–—-]\s+", address)[-1].strip()
        if re.fullmatch(r"[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .’]+", suffix) and not re.match(r"^(?:Volta Redonda|CEP)\b", suffix, re.I):
            declared = suffix
    address_part = parts[0] if declared or len(parts) > 1 else address
    if re.search(r"\bs\s*/\s*n", address_part, re.I):
        return declared, neighborhoods.get(infra.normalized(declared or "")), None
    match = re.fullmatch(r"(.+?)[,\s]+(?:n\.?\s*[.º°o]*\s*)?(\d+)\s*[.,]?", address_part.strip(), re.I)
    key = street_key(match[1], match[2]) if match else None
    return declared, neighborhoods.get(infra.normalized(declared or "")), key


def social_rows(file):
    for paragraph in html.fromstring(file.read_bytes()).xpath("//p"):
        value = " ".join(paragraph.text_content().split())
        match = re.match(r"^(CRAS\s+[^–—]+?|CREAS|CENTRO\s*POP)\s+-\s+", value, re.I)
        if not match:
            continue
        name = match[1].strip()
        category = "CRAS" if name.startswith("CRAS ") else "CREAS" if name == "CREAS" else "Centro POP"
        after_phone = re.split(r"\(\d{2}\)\s*\d{4,5}-\d{4}", value)[-1]
        address = re.search(r"\b(?:Rua|Av\.?|Avenida|Travessa|Estrada|Praça|Alameda)\s*[:.]?\s*[^\n]+", after_phone, re.I)
        yield {
            "name": name, "category": category, "url": SMAS,
            "address": re.split(r"\s+(?=\(\d{2}\)|[\w.+-]+@)|\s+(?:telefone|tel\.?|e-mail)\s*:", address[0], maxsplit=1, flags=re.I)[0].strip(" -–") if address else None,
        }


def index_historical(archive):
    matches = defaultdict(set)
    for row in infra.records(archive, "3306305_VOLTA_REDONDA.csv"):
        name = institution_name(row["DSC_ESTABELECIMENTO"])
        species = row["COD_ESPECIE"]
        kind = "education" if species == "4" else "assistance" if species == "6" and re.match(r"^(?:CRAS|CREAS|CENTRO\s*POP)\b", name) else None
        if kind is None:
            continue
        address = street_key(row["NOM_SEGLOGR"], row["NUM_ENDERECO"])
        if address and name and row["NV_GEO_COORD"] == "1":
            matches[(kind, address, name)].add((row["LONGITUDE"], row["LATITUDE"]))
    return matches


def reconcile(rows, kind, neighborhoods, matches, tree, codes, sectors):
    result = []
    seen = set()
    for row in rows:
        name, address, url = row["name"], row["address"], row["url"]
        if kind == "education" and not re.fullmatch(re.escape(SME) + r"[a-zA-Z_0-9]+/index\.php", url):
            raise ValueError(f"URL SME incompatível: {url}")
        key = (kind, infra.normalized(name), address)
        if key in seen:
            continue
        seen.add(key)
        if kind == "education" and row["category"] == "Conveniadas" and re.search(r"\bLAR\b", name, re.I):
            address = None
        if address and re.search(r"@|\(\d{2}\)|\b\d{4,5}-\d{4}\b", address):
            raise ValueError(f"contato embutido no endereço: {url}")
        declared, neighborhood, historical = split_address(address, neighborhoods)
        points = matches.get((kind, historical, institution_name(name)), set())
        sector, coords = None, None
        quality = "endereco_nao_conciliado" if address else "endereco_indisponivel"
        if len(points) > 1:
            quality = "cnefe_ambiguo"
        elif len(points) == 1:
            lon, lat = next(iter(points))
            candidate, located, position = infra.locate(tree, codes, lon, lat)
            if located != "coordenada_cadastral_no_setor":
                quality = "cnefe_" + located
            elif neighborhood and sectors.get(candidate) != neighborhood:
                quality = "cnefe_conflito_bairro"
            else:
                sector, coords = candidate, position
                quality = "cnefe_endereco_historico_2022"
        result.append({
            "name": name, "category": row["category"], "source": "SME municipal" if kind == "education" else "SMAS municipal",
            "url": url, "address": address, "declaredNeighborhood": declared,
            "neighborhood": neighborhood or sectors.get(sector),
            "sector": sector, "coordinates": coords, "locationQuality": quality, "federalId": None,
        })
    return result


def build(raw, ibge, output):
    source_file = raw / "municipal/sme-extract.json"
    social_file = raw / "municipal/smas.html"
    education = json.loads(source_file.read_text(encoding="utf-8-sig"))
    if len(education) != len({r["url"] for r in education}):
        raise ValueError("URLs de unidade duplicadas")
    official = json.loads((ROOT / "src/data/volta-redonda-atlas-integrado-2022.json").read_bytes())
    boroughs = {infra.normalized(r["name"]): r["code"] for r in official["neighborhoods"]}
    sectors = {r["code"]: r["neighborhoodCode"] for r in official["sectors"]}
    tree, codes = infra.read_sector_geometry(ibge)
    matches = index_historical(raw / "cnefe.zip")
    sections = {
        "education": reconcile(education, "education", boroughs, matches, tree, codes, sectors),
        "assistance": reconcile(list(social_rows(social_file)), "assistance", boroughs, matches, tree, codes, sectors),
    }
    if not sections["education"] or not sections["assistance"]:
        raise ValueError("diretório sem linhas verificáveis")
    payload = (json.dumps(sections, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    output.mkdir(parents=True, exist_ok=True)
    (output / "volta-redonda-diretorios.json").write_bytes(payload)
    counts = {k: {"listed": len(v), "byQuality": dict(Counter(r["locationQuality"] for r in v)),
                  "withNeighborhood": sum(r["neighborhood"] is not None for r in v)} for k, v in sections.items()}
    manifest = {
        "observedOn": "2026-11-29", "counts": counts,
        "sources": {
            "education": {"url": SME, "kind": "sanitized_factual_extract_not_original_html", "sha256": infra.digest(source_file)},
            "assistance": {"url": SMAS, "kind": "original_html", "sha256": infra.digest(social_file)},
            "historical": {"url": infra.SOURCES["cnefe.zip"], "sha256": infra.digest(raw / "cnefe.zip")},
        },
        "outputSha256": hashlib.sha256(payload).hexdigest(),
    }
    (output / "volta-redonda-diretorios.manifest.json").write_bytes((json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode())
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("raw", type=Path)
    parser.add_argument("ibge", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    build(args.raw, args.ibge, args.out)
