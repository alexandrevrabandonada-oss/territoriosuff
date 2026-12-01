import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "reports" / "territorial-legacy"
SOURCES = {
    "school": "https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/censo-escolar",
    "health": "https://cnes.datasus.gov.br/pages/sobre/aplicativos.jsp",
    "assistance": "https://blog.mds.gov.br/redesuas/orientacoes/perguntas-frequentes/",
}


def read(name):
    with (ROOT / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


records = []
for row in read("equipamentos-sensiveis-vr.csv"):
    category = {"Escola": "school", "Creche": "school", "CRAS": "assistance"}.get(row["type"], "health")
    lat, lon = float(row["lat"]), float(row["lng"])
    records.append({
        "name": row["name"], "type": row["type"],
        "plausibleBounds": -24 < lat < -21 and -45 < lon < -43,
        "coordinateQuality": "approximate_unverified",
        "officialIdentifier": None, "nextSource": SOURCES[category],
    })
assert len(records) == 25 and len({r["name"] for r in records}) == len(records)
print(json.dumps(records, ensure_ascii=False, indent=2))
