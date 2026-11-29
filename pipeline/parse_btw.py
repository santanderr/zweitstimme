#!/usr/bin/env python3
"""
Parse section 7 of "Ergebnisse früherer Bundestagswahlen" (Die Bundeswahlleiterin,
June 2025 edition, PDF pages 32-113) into one results file per election.

Usage:
  python3 parse_btw.py --pdf btw_ab49_gesamt.pdf --out ../app/public/data/results \
                       --report validation-report.md

Requires poppler's `pdftotext`. Run this from the repo root (de-wahlen/), not from app/.
  Windows: download poppler from https://github.com/oschwartz10612/poppler-windows/releases,
  unzip it, and either add its Library\\bin folder to PATH or pass --pdftotext "<full path>\\pdftotext.exe".

Output per election: <out>/bundestag-<year>.json  (type ElectionResults, see types.ts)
  - voteType "second" (Zweitstimme). 1949 had one vote only; it is stored as the party vote.
  - votes are absolute and keyed by canonical party id:
      union (= CDU + CSU), spd, fdp, gruene, pds (1990-2005), linke (2009+), afd, bsw, others
  - "others" is derived (valid votes minus the parties above) and cross-checked
    against the table's own "Sonstige" row.
Every region/election is validated; see the report for anything that does not add up.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

FIRST_PAGE, LAST_PAGE = 32, 113

# Column layouts (index 0 is the national / old-federal-territory total)
COLS_PRE1957 = ["TOTAL", "08", "09", "04", "02", "06", "03", "05", "07", "01"]
COLS_1957_89 = ["TOTAL", "08", "09", "04", "02", "06", "03", "05", "07", "10", "01"]
COLS_GROUP_A = ["TOTAL", "08", "09", "11", "12", "04", "02", "06"]
COLS_GROUP_B = ["13", "03", "05", "07", "10", "14", "15", "01", "16"]

MONTHS = {"Januar": 1, "Februar": 2, "März": 3, "April": 4, "Mai": 5, "Juni": 6, "Juli": 7,
          "August": 8, "September": 9, "Oktober": 10, "November": 11, "Dezember": 12}

# label (after footnote cleanup) -> canonical id; year-dependent cases handled in party_for()
MAIN_LABELS = {"SPD": "spd", "CDU": "cdu", "CSU": "csu", "F.D.P.": "fdp", "FDP": "fdp",
               "GRÜNE": "gruene", "B90/Gr": "gruene", "AfD": "afd", "BSW": "bsw"}
LEFT_LABELS = {"PDS", "Die Linke.", "DIE LINKE", "Die Linke"}


RELEVANT_LABELS = {"Wahlberechtigte", "Wählende", "Ungültig", "Gültig", "Sonstige"}


def is_relevant(label: str) -> bool:
    return label in RELEVANT_LABELS or label in MAIN_LABELS or label in LEFT_LABELS or label in ("GB/BHE",)


def party_for(label: str, year: int):
    if label in LEFT_LABELS:
        return "pds" if year <= 2005 else "linke"
    return MAIN_LABELS.get(label)


def clean_label(s: str) -> str:
    s = s.strip()
    return re.sub(r"(?<=[A-Za-zÄÖÜäöü.])[\d)]+$", "", s)  # footnote markers: "Gültig1)", "Ungültig1"


def parse_num(tok: str, unit: str):
    """AZ -> int | None, % -> float | None. Raises ValueError on anything unexpected."""
    t = tok.strip()
    if t in ("–", "X", ".", "-", ""):
        return None
    if unit == "AZ":
        m = re.fullmatch(r"(\d+),0", t)  # glitch in the source: whole numbers printed as "66,0"
        if m:
            return int(m.group(1))
        if re.fullmatch(r"\d{1,3}(?:[. ]\d{3})*|\d+", t):
            return int(re.sub(r"[. ]", "", t))
        raise ValueError(f"unexpected AZ value {tok!r}")
    if re.fullmatch(r"\d+(?:,\d+)?", t):
        return float(t.replace(",", "."))
    raise ValueError(f"unexpected % value {tok!r}")


def columns_for_page(head: str):
    if "Früheres" in head:
        return COLS_1957_89 if "Saarland" in head else COLS_PRE1957
    if "Deutschland" in head:
        return COLS_GROUP_A
    if "Mecklen" in head:
        return COLS_GROUP_B
    return None


def run(pdf: Path, pdftotext: str = "pdftotext"):
    exe = shutil.which(pdftotext) or (pdftotext if Path(pdftotext).is_file() else None)
    if exe is None:
        sys.exit("pdftotext not found. Install poppler and add its bin folder to PATH, "
                 "or pass the full path with --pdftotext (see the comment at the top of this file).")
    if not pdf.is_file():
        sys.exit(f"PDF not found: {pdf.resolve()}")
    # pdftotext writes UTF-8; decode explicitly, because Python on Windows would otherwise
    # use the system code page and turn "–" and umlauts into garbage.
    txt = subprocess.run([exe, "-enc", "UTF-8", "-layout", "-f", str(FIRST_PAGE), "-l", str(LAST_PAGE), str(pdf), "-"],
                         check=True, capture_output=True, encoding="utf-8").stdout
    pages = txt.split("\f")

    # data[year][region][vote_type][field/label] = value
    data = defaultdict(lambda: defaultdict(lambda: defaultdict(dict)))
    pct = defaultdict(lambda: defaultdict(dict))  # pct[year][region][label]
    warnings = []

    year = None
    vote_type = None
    for pi, page in enumerate(pages):
        pno = FIRST_PAGE + pi
        lines = page.splitlines()
        head_lines = []
        for ln in lines:
            if "Bundestagswahl am" in ln:
                break
            head_lines.append(ln)
        cols = columns_for_page("\n".join(head_lines))
        if cols is None:
            continue
        last_label = None
        last_unit = None
        for line in lines:
            m = re.search(r"Bundestagswahl am (\d{1,2})\. (\w+) (\d{4})", line)
            if m:
                new_year = int(m.group(3))
                if new_year != year:
                    year = new_year
                    vote_type = "second" if year == 1949 else "pre"
                continue
            m = re.match(r"^\s*(?:noch )?(Erst|Zweit)stimmen\s*$", line)
            if m:
                vote_type = "first" if m.group(1) == "Erst" else "second"
                continue
            if year is None or not line.strip():
                continue
            tokens = re.split(r"\s{2,}", line.strip())
            if len(tokens) >= 2 and tokens[1] in ("AZ", "%"):
                label, unit, vals = clean_label(tokens[0]), tokens[1], tokens[2:]
            elif tokens[0] == "%" and last_label:
                label, unit, vals = last_label, "%", tokens[1:]
            else:
                continue
            if len(vals) != len(cols):
                if is_relevant(label):
                    warnings.append(f"p{pno} {year} {label!r} {unit}: expected {len(cols)} values, got {len(vals)}")
                continue
            if unit == "AZ":
                last_label, last_unit = label, unit
            try:
                nums = [parse_num(v, unit) for v in vals]
            except ValueError as e:
                warnings.append(f"p{pno} {year} {label!r}: {e}")
                continue

            # which block does this row belong to?
            if label in ("Wahlberechtigte", "Wählende") and unit == "AZ":
                bucket = "pre"
            elif vote_type == "second":
                bucket = "second"
            else:
                continue
            for col, val in zip(cols, nums):
                if unit == "AZ":
                    key = label
                    if label.lower().startswith("ungültig"):
                        key = "Ungültig"
                    elif label.lower().startswith("gültig"):
                        key = "Gültig"
                    data[year][col][bucket][key] = val
                elif bucket == "second":
                    pct[year][col][label] = val
    return data, pct, warnings


def build(data, pct, warnings):
    report = []
    results = {}
    for year in sorted(data):
        regions = []
        for col, blocks in data[year].items():
            if col == "TOTAL":
                continue
            pre, sec = blocks.get("pre", {}), blocks.get("second", {})
            valid = sec.get("Gültig")
            if valid is None:
                continue  # region did not take part (shown as X / –)
            votes = defaultdict(int)
            for label, v in sec.items():
                pid = party_for(label, year)
                if pid and v:
                    votes[pid] += v
            cdu, csu = votes.pop("cdu", 0), votes.pop("csu", 0)
            if cdu or csu:
                votes["union"] = cdu + csu
            main_sum = sum(votes.values())
            others = valid - main_sum
            if others < 0:
                report.append(f"ERROR {year} region {col}: parties exceed valid votes by {-others}")
            votes["others"] = max(others, 0)
            sonstige = sec.get("Sonstige")
            if sonstige is not None and year == 1953:
                sonstige += sec.get("GB/BHE") or 0  # GB/BHE ends up in "others" in our model
            if sonstige is not None and sonstige != others:
                # "Sonstige" may list a party that we promote (e.g. GRÜNE in 1980): allow that difference
                promoted = sum(v for l, v in sec.items() if party_for(l, year) in ("gruene", "pds", "linke", "afd", "bsw")
                               and sonstige - others == v)
                if not promoted:
                    report.append(f"WARN {year} region {col}: derived others {others} != Sonstige row {sonstige} "
                                  f"(diff {sonstige - others})")
            # percentages printed in the table vs computed
            for label, p in pct[year][col].items():
                if label in ("Ungültig", "Gültig", "Wahlbeteiligung", "Sonstige") or not is_relevant(label):
                    continue
                a = sec.get(label)
                if a is not None and p is not None and valid:
                    calc = a / valid * 100
                    if abs(calc - p) > 0.06:
                        report.append(f"WARN {year} region {col} {label}: printed {p}% vs computed {calc:.2f}%")
            eligible, voters = pre.get("Wahlberechtigte"), pre.get("Wählende")
            if eligible is None or voters is None:
                report.append(f"ERROR {year} region {col}: missing eligible/voters")
                continue
            if not (eligible >= voters >= valid):
                report.append(f"ERROR {year} region {col}: need eligible >= voters >= valid "
                              f"({eligible}, {voters}, {valid})")
            regions.append({"regionId": col, "eligible": eligible, "voters": voters, "valid": valid,
                            "votes": dict(sorted(votes.items()))})
        regions.sort(key=lambda r: r["regionId"])

        # sum of regions vs printed national / old-federal total
        tot = data[year].get("TOTAL", {})
        tsec, tpre = tot.get("second", {}), tot.get("pre", {})
        checks = [("Gültig", sum(r["valid"] for r in regions), tsec.get("Gültig")),
                  ("Wahlberechtigte", sum(r["eligible"] for r in regions), tpre.get("Wahlberechtigte")),
                  ("Wählende", sum(r["voters"] for r in regions), tpre.get("Wählende"))]
        for label in ("SPD", "CDU", "CSU", "F.D.P.", "FDP", "GRÜNE", "AfD"):
            if label in tsec:
                s = 0
                for col, blocks in data[year].items():
                    if col != "TOTAL":
                        s += blocks.get("second", {}).get(label) or 0
                checks.append((label, s, tsec[label]))
        for label, got, want in checks:
            if want is not None and got != want:
                report.append(f"WARN {year} sum of regions for {label} = {got} but printed total = {want} "
                              f"(diff {got - want})")
        results[year] = {"electionId": f"bundestag-{year}", "voteType": "second", "results": regions}
    return results, report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--report", default="validation-report.md")
    ap.add_argument("--pdftotext", default="pdftotext", help="path to pdftotext(.exe) if it is not on PATH")
    a = ap.parse_args()

    data, pct, warnings = run(Path(a.pdf), a.pdftotext)
    results, report = build(data, pct, warnings)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for year, res in results.items():
        (out / f"bundestag-{year}.json").write_text(
            json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    lines = ["# Validation report", "",
             f"Elections written: {len(results)} ({', '.join(str(y) for y in results)})", "",
             "Regions per election: " + ", ".join(f"{y}: {len(r['results'])}" for y, r in results.items()), "",
             f"## Parser warnings ({len(warnings)})", *[f"- {w}" for w in warnings], "",
             f"## Consistency checks ({len(report)})", *([f"- {r}" for r in report] or ["- none"])]
    Path(a.report).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(results)} elections written to {out}; {len(warnings)} parser warnings, {len(report)} check findings")
    return 0


if __name__ == "__main__":
    sys.exit(main())