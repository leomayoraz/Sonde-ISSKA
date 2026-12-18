import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from pyproj import Transformer


# ============================================================
# 1. CHARGEMENT DE LA CONFIGURATION
# ============================================================

RACINE = Path(__file__).resolve().parent.parent

FICHIER_CONFIG = RACINE / "configurations" / "configurations.json"

with open(FICHIER_CONFIG, "r", encoding="utf-8") as fichier:
    CONFIGURATIONS = json.load(fichier)

config = CONFIGURATIONS["sonde"]


# ============================================================
# 2. PARAMÈTRES BASEROW
# ============================================================

TABLE_ID = config["tableBaserow"]

API_URL = (
    f"https://api.baserow.io/api/database/rows/table/"
    f"{TABLE_ID}/?user_field_names=true&size=200"
)

TOKEN = os.environ.get("BASEROW_TOKEN")

if not TOKEN:
    raise RuntimeError("Le secret BASEROW_TOKEN est absent.")

colonnes = config["colonnes"]

# Correspondance entre les clés internes et les champs Baserow
EXPORT_FIELDS = list(colonnes.values())


# ============================================================
# 3. CONVERSION DES COORDONNÉES
# ============================================================

transformer = Transformer.from_crs(
    "EPSG:2056",
    "EPSG:4326",
    always_xy=True
)


# ============================================================
# 4. NORMALISATION DES VALEURS BASEROW
# ============================================================

def get_value(value):

    if value is None:
        return None

    if isinstance(value, list):
        return [get_value(item) for item in value]

    if isinstance(value, dict):
        if "value" in value:
            return get_value(value["value"])

        return {
            key: get_value(item)
            for key, item in value.items()
        }

    return value


# ============================================================
# 5. RÉCUPÉRATION DES LIGNES BASEROW
# ============================================================

def fetch_rows():

    url = API_URL
    rows = []

    while url:

        request = urllib.request.Request(
            url,
            headers={"Authorization": f"Token {TOKEN}"}
        )

        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))

        rows.extend(result.get("results", []))
        url = result.get("next")

    return rows


# ============================================================
# 6. CONVERSION DES COORDONNÉES LV95
# ============================================================

def convertir_coordonnees(item):

    try:
        x = float(str(item["Coord. Est LV95 [m]"]).strip().replace(",", "."))
        y = float(str(item["Coord. Nord LV95 [m]"]).strip().replace(",", "."))

        longitude, latitude = transformer.transform(x, y)

        item["longitude"] = longitude
        item["latitude"] = latitude

    except (KeyError, TypeError, ValueError):
        item["longitude"] = None
        item["latitude"] = None

    return item


# ============================================================
# 7. EXPORT DES DONNÉES
# ============================================================

def main():

    rows = fetch_rows()
    stations = []

    date_actualisation = datetime.now(timezone.utc).isoformat()

    for row in rows:

        item = {
            "id": get_value(row.get(colonnes["id"])),
            "Nom": get_value(row.get(colonnes["nom"])),
            "Coord. Est LV95 [m]": get_value(row.get(colonnes["coordX"])),
            "Coord. Nord LV95 [m]": get_value(row.get(colonnes["coordY"])),
        }

        # Export des autres champs configurés
        for cle, champ_baserow in colonnes.items():

            if cle in ("id", "nom", "coordX", "coordY"):
                continue

            item[champ_baserow] = get_value(row.get(champ_baserow))

        item = convertir_coordonnees(item)

        item["date_actualisation"] = date_actualisation

        stations.append(item)

    sortie = RACINE / config["fichierSortie"]
    sortie.parent.mkdir(parents=True, exist_ok=True)

    sortie.write_text(
        json.dumps(stations, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    print(f"{len(stations)} stations récupérées.")
    print(f"Fichier créé : {sortie}")


if __name__ == "__main__":
    main()
