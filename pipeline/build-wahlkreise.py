#!/usr/bin/env python3
"""
Build the Wahlkreis layer: one TopoJSON boundary set per Wahlkreiseinteilung
(wk-1949 ... wk-2025) and one results file per Bundestag election.

Usage:
  python3 build-wahlkreise.py <src-dir> [--data app/public/data] [--simplify 30%] [--mapshaper "npx mapshaper"]

<src-dir> holds the prepared inputs (not committed, see .gitignore data-src/):
  wahlkreise-<set>.geojson   Wahlkreis polygons, features carry properties {wkr, name, landNr, land}
  results-<year>.json        per-Wahlkreis results, {year, geometry, wahlkreise: {<wkr>: {eligible, voters, zweit: {valid, votes}}}}

Writes:
  <data>/boundaries/wk-<set>.topo.json   TopoJSON, object "regions", properties {regionId, name, landNr}
  <data>/results-wk/bundestag-<year>.json  ElectionResults (voteType "second"), regionId = 3-digit Wahlkreis number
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
import argparse, json, shlex, subprocess, sys
from pathlib import Path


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


def build_results(src: Path, data: Path) -> dict[int, str]:
    out = data / "results-wk"
    out.mkdir(parents=True, exist_ok=True)
    set_of_year = {}
    for f in sorted(src.glob("results-[0-9]*.json")):
        doc = json.loads(f.read_text(encoding="utf-8"))
        year = doc["year"]
        set_of_year[year] = doc["geometry"].split("-")[1].split(".")[0]
        rows = []
        for wkr, r in sorted(doc["wahlkreise"].items(), key=lambda kv: int(kv[0])):
            b = r["zweit"]
            votes = {}
            for pid, v in b["votes"].items():
                pid = "union" if pid in ("cdu", "csu") else pid
                votes[pid] = votes.get(pid, 0) + v
            assert sum(votes.values()) == b["valid"], (year, wkr)
            rows.append({"regionId": f"{int(wkr):03d}", "eligible": r["eligible"], "voters": r["voters"],
                         "valid": b["valid"], "votes": dict(sorted(votes.items()))})
        payload = {"electionId": f"bundestag-{year}", "voteType": "second", "results": rows}
        (out / f"bundestag-{year}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"bundestag-{year}: {len(rows)} regions")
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
