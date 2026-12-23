#!/usr/bin/env python3
"""
Split Baden-Württemberg into the three states that voted in 1949:
Württemberg-Baden, Baden and Württemberg-Hohenzollern (merged on 25 April 1952).

Usage:
  python3 build-southwest-1949.py <app/public/data>

Reads   boundaries/west-1953.topo.json (Länder with a combined Baden-Württemberg), boundaries/wk-1949.topo.json,
        results-wk/bundestag-1949.json
Writes  boundaries/west-1949.topo.json, and replaces "08" in results/bundestag-1949.json

Every 1949 Wahlkreis lies in exactly one of the three states, so results and inner borders come from the Wahlkreise.
The outer border stays that of west-1953: Wahlkreis borders before 1998 are digitised from maps and do not line up
with the neighbouring Länder, so gaps are filled from the nearest state.

Wahlkreis counts per state (20 / 7 / 6): https://www.bundeswahlleiterin.de/service/glossar/w/wahlkreise.html
Requires: shapely, node + mapshaper (npx). Licence of the output: CC BY-SA 4.0 (inner borders from ZEIT ONLINE).
"""
import json, subprocess, sys, tempfile
from pathlib import Path
from shapely.geometry import MultiPolygon, mapping, shape
from shapely.ops import unary_union

# The id starts with the code of the present-day state; the app relies on that.
STATES = {
    "08-wb": ("Württemberg-Baden", range(163, 183)),
    "08-ba": ("Baden", range(183, 190)),
    "08-wh": ("Württemberg-Hohenzollern", range(190, 196)),
}
STEP = 0.004  # degrees, gap filling
MIN_PART = 0.0015  # square degrees (about 12 km2): smaller detached parts are digitising noise


def features(path: Path) -> list[dict]:
    with tempfile.TemporaryDirectory() as t:
        out = Path(t) / "x.json"
        subprocess.run(["npx", "--yes", "mapshaper", str(path), "-o", "format=geojson", str(out)], check=True)
        return json.loads(out.read_text(encoding="utf-8"))["features"]


def polygons(g):
    return unary_union([p for p in getattr(g, "geoms", [g]) if p.geom_type in ("Polygon", "MultiPolygon")])


def parts(g):
    return list(g.geoms) if isinstance(g, MultiPolygon) else [g]


def split(bw, seeds: dict) -> dict:
    out = {k: polygons(g.intersection(bw)) for k, g in seeds.items()}
    # Return stray slivers to the gap, then let all states grow into it at the same pace.
    out = {k: unary_union([p for p in parts(g) if p.area >= MIN_PART]) for k, g in out.items()}
    for _ in range(200):
        gap = polygons(bw.difference(unary_union(list(out.values()))))
        if gap.is_empty or gap.area < 1e-9:
            break
        for k in out:
            grown = polygons(out[k].buffer(STEP).intersection(gap))
            out[k] = unary_union([out[k], grown])
            gap = polygons(gap.difference(grown))
    return {k: polygons(g.buffer(0)) for k, g in out.items()}


def main():
    data = Path(sys.argv[1])
    lander = features(data / "boundaries/west-1953.topo.json")
    wk = {int(f["properties"]["regionId"]): shape(f["geometry"]).buffer(0) for f in features(data / "boundaries/wk-1949.topo.json")}
    bw = shape(next(f for f in lander if f["properties"]["regionId"] == "08")["geometry"]).buffer(0)
    geo = split(bw, {k: unary_union([wk[i] for i in ids]) for k, (_, ids) in STATES.items()})
    total = sum(g.area for g in geo.values())
    assert abs(total - bw.area) / bw.area < 1e-4, "the three states do not add up to Baden-Württemberg"
    feats = [f for f in lander if f["properties"]["regionId"] != "08"] + [
        {"type": "Feature", "properties": {"regionId": k, "name": STATES[k][0]}, "geometry": mapping(g)} for k, g in geo.items()
    ]
    for k, g in geo.items():
        print(k, f"{100 * g.area / bw.area:.1f}% of the area, {len(parts(g))} part(s)")
    with tempfile.TemporaryDirectory() as t:
        src = Path(t) / "in.json"
        src.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False), encoding="utf-8")
        subprocess.run(["npx", "--yes", "mapshaper", str(src), "-rename-layers", "regions", "-o", "format=topojson",
                        "quantization=10000", str(data / "boundaries/west-1949.topo.json")], check=True)

    path = data / "results/bundestag-1949.json"
    res = json.loads(path.read_text(encoding="utf-8"))
    rows = {int(r["regionId"]): r for r in json.loads((data / "results-wk/bundestag-1949.json").read_text(encoding="utf-8"))["results"]}
    new = []
    for k, (_, ids) in STATES.items():
        r = {"regionId": k, **{c: sum(rows[i][c] for i in ids) for c in ("eligible", "voters", "valid")}, "votes": {}}
        for i in ids:
            for p, v in rows[i]["votes"].items():
                r["votes"][p] = r["votes"].get(p, 0) + v
        new.append(r)
    old = next((r for r in res["results"] if r["regionId"] == "08"), None)
    if old:  # first run: the parts must equal the published total
        for c in ("eligible", "voters", "valid"):
            assert sum(r[c] for r in new) == old[c], c
        for p, v in old["votes"].items():
            assert sum(r["votes"].get(p, 0) for r in new) == v, p
    res["results"] = [r for r in res["results"] if not r["regionId"].startswith("08")] + new
    path.write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
