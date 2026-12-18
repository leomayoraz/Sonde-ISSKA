import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from pyproj import Transformer


# ============================================================
# 1. CONFIGURATION
# ============================================================

RACINE = Path(__file__).resolve().parent.parent

with open(
    RACINE / "configurations" / "configurations.json",
    "r",
    encoding="utf-8"
) as fichier:
    config = json.load(fichier)["sonde"]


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


# ============================================================
# 3. CONVERSION LV95 -> WGS84
# ============================================================

transformer = Transformer.from_crs(
    "EPSG:2056",
    "EPSG:4326",
    always_xy=True
)


# ============================================================
# 4. NORMALISATION DES VALEURS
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
# 5. RÉCUPÉRATION DES DONNÉES BASEROW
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
# 6. CONVERSION DES COORDONNÉES
# ============================================================

def convertir_coordonnees(item):

    try:

        x = float(
            str(item[colonnes["coordX"]])
            .strip()
            .replace(",", ".")
        )

        y = float(
            str(item[colonnes["coordY"]])
            .strip()
            .replace(",", ".")
        )

        longitude, latitude = transformer.transform(x, y)

        item["longitude"] = longitude
        item["latitude"] = latitude

    except (KeyError, TypeError, ValueError):

        item["longitude"] = None
        item["latitude"] = None

    return item


# ============================================================
# 7. EXPORT JSON
# ============================================================

def main():

    rows = fetch_rows()
    stations = []

    date_actualisation = datetime.now(timezone.utc).isoformat()

    for row in rows:

        item = {}

        # Champs ordinaires
        for cle, champ_baserow in colonnes.items():

            if cle in ("coordX", "coordY"):
                continue

            item[champ_baserow] = get_value(row.get(champ_baserow))

        # Coordonnées renommées dans le JSON
        item[colonnes["coordX"]] = get_value(
            row.get(colonnes["coordXSource"])
        )

        item[colonnes["coordY"]] = get_value(
            row.get(colonnes["coordYSource"])
        )

        # Conversion des coordonnées
        item = convertir_coordonnees(item)

        item["date_actualisation"] = date_actualisation

        stations.append(item)

    # Création du fichier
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
