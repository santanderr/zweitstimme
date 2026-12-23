#!/usr/bin/env python3
"""
Derive the three boundary sets (west-1953, west-1957, germany-1990) from one
GeoJSON file of today's 16 German states, and export simplified TopoJSON.

Usage:
  python3 build-boundaries.py <states.geojson> [--name-key name] [--out boundaries] [--simplify 8%]

Requires: python3, node + mapshaper (npm i -g mapshaper, or npx).
Input must have a property with the German state name (BKG VG2500_LAN uses "GEN").
Production source: BKG Verwaltungsgebiete 1:2 500 000 (VG2500), dl-de/by-2-0,
attribution: "(c) GeoBasis-DE / BKG (<year>)".
"""
import argparse, json, subprocess, sys
from pathlib import Path

CODES = {
    "Schleswig-Holstein": "01", "Hamburg": "02", "Niedersachsen": "03",
    "Bremen": "04", "Nordrhein-Westfalen": "05", "Hessen": "06",
    "Rheinland-Pfalz": "07", "Baden-Württemberg": "08", "Bayern": "09",
    "Saarland": "10", "Berlin": "11", "Brandenburg": "12",
    "Mecklenburg-Vorpommern": "13", "Sachsen": "14", "Sachsen-Anhalt": "15",
    "Thüringen": "16",
}
# 1949, with three states in the southwest, is derived from west-1953 by build-southwest-1949.py.
SETS = {
    "west-1953": [f"{i:02d}" for i in range(1, 10)],   # no Saarland, no Berlin, no East
    "west-1957": [f"{i:02d}" for i in range(1, 11)],   # + Saarland
    "germany-1990": [f"{i:02d}" for i in range(1, 17)],
}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--name-key", default="name")
    ap.add_argument("--out", default="boundaries")
    ap.add_argument("--simplify", default="8%")
    a = ap.parse_args()

    data = json.loads(Path(a.src).read_text(encoding="utf-8"))
    feats = []
    for f in data["features"]:
        name = f["properties"][a.name_key]
        if name not in CODES:
            sys.exit(f"Unknown state name: {name!r}")
        feats.append({"type": "Feature",
                      "properties": {"regionId": CODES[name], "name": name},
                      "geometry": f["geometry"]})
    if len(feats) != 16:
        sys.exit(f"Expected 16 states, found {len(feats)}")

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    for sid, ids in SETS.items():
        tmp = out / f"{sid}.geo.json"
        tmp.write_text(json.dumps({"type": "FeatureCollection",
            "features": [f for f in feats if f["properties"]["regionId"] in ids]},
            ensure_ascii=False), encoding="utf-8")
        subprocess.run(["npx", "mapshaper", str(tmp), "-simplify", a.simplify, "keep-shapes",
                        "-o", "format=topojson", "quantization=10000",
                        str(out / f"{sid}.topo.json")], check=True)
        tmp.unlink()
        print(f"{sid}: {len(ids)} regions")

if __name__ == "__main__":
    main()