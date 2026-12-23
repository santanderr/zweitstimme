#!/usr/bin/env python3
"""
Build the Wahlkreis layer: one TopoJSON boundary set per Wahlkreiseinteilung
(wk-1949 ... wk-2025) and one results file per Bundestag election.

Usage:
  python3 build-wahlkreise.py <src-dir> [--data app/public/data] [--simplify 30%] [--mapshaper "npx mapshaper"]

<src-dir> holds the prepared inputs (not committed, see .gitignore data-src/):
  wahlkreise-<set>.geojson   Wahlkreis polygons, features carry properties {wkr, name, landNr, land}
  results-<year>.json        per-Wahlkreis results, {year, geometry, wahlkreise: {<wkr>: {eligible, voters, zweit: {valid, votes}}}}
  results-prev-<year>.json   optional, 2005-2025: Zweitstimmen of the previous election ("Vorperiode") recomputed by the
                             Bundeswahlleiterin for this election's Wahlkreise, {year, wahlkreise: {<wkr>: {valid, votes}}}

Writes:
  <data>/boundaries/wk-<set>.topo.json   TopoJSON, object "regions", properties {regionId, name, landNr}
  <data>/results-wk/bundestag-<year>.json  ElectionResults (voteType "second"), regionId = 3-digit Wahlkreis number,
                                         plus "previous" {year, basis, results} for the "Change" view: the previous
                                         election on THIS election's Wahlkreise. basis:
                                           "vorperiode"    official recomputation by the Bundeswahlleiterin (2005-2025)
                                           "same-division" identical Wahlkreise in both elections
                                           "estimated"     otherwise: old results distributed over the new Wahlkreise by
                                                           area overlap (needs shapely); regions the old division does
                                                           not cover are left out
  <data>/elections.json                  adds "constituencySetId" (wk-<set>) to every election; the Laender
                                         data (boundarySetId, results/) stays untouched

Party ids follow parties.json. CDU and CSU are merged into "union" so the series stays continuous
(1990 already comes as one CDU/CSU column).

Sources and licences
  1990-2025 boundaries: Die Bundeswahlleiterin (1990/1994: ZEIT ONLINE, derived from the 1998 division)
  1949-1987 boundaries: ZEIT ONLINE, digitised from maps, CC BY-SA 4.0 - not official, may be off by
                        several hundred metres up to a few kilometres
  results:              Die Bundeswahlleiterin, endgueltige Ergebnisse nach Wahlkreisen
"""
import argparse, json, math, shlex, subprocess, sys
from pathlib import Path

try:  # only needed for the "estimated" basis
    from shapely.geometry import shape
    from shapely.ops import transform
    from shapely.strtree import STRtree
except ImportError:  # pragma: no cover
    shape = None

# Old Wahlkreise are drawn as a share of the new ones: ignore overlaps below this fraction of the old area.
MIN_OVERLAP = 0.002
# A new Wahlkreis needs at least this share of its area covered by the old division to get an estimate.
MIN_COVERAGE = 0.85


def load_geoms(src: Path, set_id: str) -> dict[str, "shape"]:
    """Wahlkreis polygons of one division, projected so that areas are comparable (equirectangular, 51 deg N)."""
    fc = json.loads((src / f"wahlkreise-{set_id}.geojson").read_text(encoding="utf-8"))
    k = math.cos(math.radians(51))
    out = {}
    for f in fc["features"]:
        g = transform(lambda x, y, z=None: (x * k, y), shape(f["geometry"]).buffer(0))
        out[f"{int(f['properties']['wkr']):03d}"] = g
    return out


def estimate_previous(src: Path, old_set: str, new_set: str, old_rows: list[dict]) -> list[dict]:
    """Distribute the old results over the new Wahlkreise by area overlap."""
    old_geo, new_geo = load_geoms(src, old_set), load_geoms(src, new_set)
    old_by_id = {r["regionId"]: r for r in old_rows}
    ids = [i for i in old_geo if i in old_by_id]
    tree = STRtree([old_geo[i] for i in ids])
    rows = []
    for nid, ng in sorted(new_geo.items()):
        valid, votes, covered = 0.0, {}, 0.0
        for j in tree.query(ng):
            oid = ids[j]
            og = old_geo[oid]
            a = ng.intersection(og).area
            if a <= 0:
                continue
            covered += a
            w = a / og.area
            if w < MIN_OVERLAP:
                continue
            o = old_by_id[oid]
            valid += o["valid"] * w
            for pid, v in o["votes"].items():
                votes[pid] = votes.get(pid, 0.0) + v * w
        if covered / ng.area < MIN_COVERAGE or valid <= 0:
            continue
        rows.append({"regionId": nid, "valid": round(valid), "votes": {k: round(v) for k, v in sorted(votes.items()) if round(v)}})
    return rows


def build_boundaries(src: Path, data: Path, simplify: str, mapshaper: list[str]) -> list[str]:
    out = data / "boundaries"
    out.mkdir(parents=True, exist_ok=True)
    sets = []
    for f in sorted(src.glob("wahlkreise-[0-9]*.geojson")):
        sid = f.stem.split("-")[1]
        fc = json.loads(f.read_text(encoding="utf-8"))
        feats = [{
            "type": "Feature",
            "properties": {"regionId": f"{p['wkr']:03d}", "name": p["name"], "landNr": p.get("landNr", "")},
            "geometry": g["geometry"],
        } for g in fc["features"] for p in [g["properties"]]]
        tmp = out / f"wk-{sid}.geo.json"
        tmp.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False), encoding="utf-8")
        subprocess.run([*mapshaper, str(tmp), "-simplify", simplify, "keep-shapes", "-rename-layers", "regions",
                        "-o", "format=topojson", "quantization=100000", str(out / f"wk-{sid}.topo.json")], check=True)
        tmp.unlink()
        sets.append(sid)
        print(f"wk-{sid}: {len(feats)} regions, {(out / f'wk-{sid}.topo.json').stat().st_size // 1024} KB")
    return sets


def merge_union(votes: dict) -> dict:
    out = {}
    for pid, v in votes.items():
        pid = "union" if pid in ("cdu", "csu") else pid
        out[pid] = out.get(pid, 0) + v
    return dict(sorted(out.items()))


def build_results(src: Path, data: Path, estimate: bool = True) -> dict[int, str]:
    out = data / "results-wk"
    out.mkdir(parents=True, exist_ok=True)
    set_of_year, rows_of_year = {}, {}
    for f in sorted(src.glob("results-[0-9]*.json")):
        doc = json.loads(f.read_text(encoding="utf-8"))
        year = doc["year"]
        set_of_year[year] = doc["geometry"].split("-")[1].split(".")[0]
        rows = []
        for wkr, r in sorted(doc["wahlkreise"].items(), key=lambda kv: int(kv[0])):
            b = r["zweit"]
            votes = merge_union(b["votes"])
            assert sum(votes.values()) == b["valid"], (year, wkr)
            rows.append({"regionId": f"{int(wkr):03d}", "eligible": r["eligible"], "voters": r["voters"],
                         "valid": b["valid"], "votes": votes})
        rows_of_year[year] = rows
    years = sorted(rows_of_year)
    for i, year in enumerate(years):
        payload = {"electionId": f"bundestag-{year}", "voteType": "second", "results": rows_of_year[year]}
        prev_year = years[i - 1] if i else None
        prev_file = src / f"results-prev-{year}.json"
        previous = None
        if prev_year and prev_file.exists():
            pdoc = json.loads(prev_file.read_text(encoding="utf-8"))
            prows = []
            for wkr, r in sorted(pdoc["wahlkreise"].items(), key=lambda kv: int(kv[0])):
                votes = merge_union(r["votes"])
                assert sum(votes.values()) == r["valid"], (year, "prev", wkr)
                prows.append({"regionId": f"{int(wkr):03d}", "valid": r["valid"], "votes": votes})
            assert {x["regionId"] for x in prows} == {x["regionId"] for x in rows_of_year[year]}, (year, "prev ids")
            previous = {"year": prev_year, "basis": "vorperiode", "results": prows}
        elif prev_year and set_of_year[prev_year] == set_of_year[year]:
            prows = [{k: x[k] for k in ("regionId", "valid", "votes")} for x in rows_of_year[prev_year]]
            previous = {"year": prev_year, "basis": "same-division", "results": prows}
        elif prev_year and estimate and shape is not None:
            prows = estimate_previous(src, set_of_year[prev_year], set_of_year[year], rows_of_year[prev_year])
            if prows:
                previous = {"year": prev_year, "basis": "estimated", "results": prows}
        if previous:
            payload["previous"] = previous
        (out / f"bundestag-{year}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"bundestag-{year}: {len(rows_of_year[year])} regions, previous: {previous['basis'] + ' ' + str(prev_year) + ' (' + str(len(previous['results'])) + ' regions)' if previous else '-'}")
    return set_of_year


def point_elections(data: Path, set_of_year: dict[int, str]) -> None:
    p = data / "elections.json"
    elections = json.loads(p.read_text(encoding="utf-8"))
    for e in elections:
        if e["year"] in set_of_year:
            e["constituencySetId"] = f"wk-{set_of_year[e['year']]}"
    p.write_text(json.dumps(elections, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--data", default="app/public/data")
    ap.add_argument("--simplify", default="30%", help="share of vertices mapshaper keeps; 100%% = no simplification")
    ap.add_argument("--mapshaper", default="npx mapshaper")
    a = ap.parse_args()
    src, data = Path(a.src), Path(a.data)
    if not any(src.glob("wahlkreise-*.geojson")):
        sys.exit(f"no wahlkreise-*.geojson in {src}")
    build_boundaries(src, data, a.simplify, shlex.split(a.mapshaper))
    point_elections(data, build_results(src, data))


if __name__ == "__main__":
    main()
