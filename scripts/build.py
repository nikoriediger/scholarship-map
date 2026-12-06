#!/usr/bin/env python3
"""Validate data/scholarships/*.yml and build site/data/scholarships.json.

Usage: python scripts/build.py          (exit code 1 on validation errors)
"""
import json, pathlib, sys, datetime
import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "scholarships"
OUT = ROOT / "site" / "data" / "scholarships.json"

LEVELS = {"bachelor", "master", "phd"}
DEST = {"germany", "abroad", "europe", "global"}
NAT = {"any", "de", "eu", "noneu"}
FIELDS = {"any", "business", "health", "stem", "social", "humanities", "law", "arts", "other"}
VALUES = {"engagement", "entrepreneurship", "research", "leadership", "international", "internship", "sport", "need"}
STATUS = {"verified", "unverified"}
REQUIRED = ["id", "name", "provider", "destination", "levels", "fields", "nationality", "selectivity", "url", "status"]


def check(d, fname):
    errs = []
    for k in REQUIRED:
        if k not in d:
            errs.append(f"missing '{k}'")
    if errs:
        return errs
    if d["id"] != fname:
        errs.append(f"id '{d['id']}' must match file name '{fname}'")
    if d["destination"] not in DEST:
        errs.append(f"destination must be one of {sorted(DEST)}")
    for key, allowed in (("levels", LEVELS), ("nationality", NAT), ("fields", FIELDS)):
        bad = set(d[key]) - allowed
        if bad or not d[key]:
            errs.append(f"{key}: invalid {sorted(bad) or 'empty'}; allowed {sorted(allowed)}")
    bad = set(d.get("values", [])) - VALUES
    if bad:
        errs.append(f"values: invalid {sorted(bad)}; allowed {sorted(VALUES)}")
    if not (1 <= d["selectivity"] <= 5):
        errs.append("selectivity must be 1..5")
    if d["status"] not in STATUS:
        errs.append(f"status must be one of {sorted(STATUS)}")
    if not str(d["url"]).startswith("https://"):
        errs.append("url must start with https://")
    for k in ("deadline", "last_checked"):
        v = d.get(k)
        if v is not None:
            try:
                datetime.date.fromisoformat(str(v))
            except ValueError:
                errs.append(f"{k} must be YYYY-MM-DD or null")
    if d["status"] == "verified" and not d.get("last_checked"):
        errs.append("verified entries need last_checked")
    return errs


def main():
    items, failed = [], False
    for f in sorted(SRC.glob("*.yml")):
        d = yaml.safe_load(f.read_text())
        errs = check(d, f.stem)
        if errs:
            failed = True
            print(f"{f.name}:\n  - " + "\n  - ".join(errs))
            continue
        for k in ("deadline", "last_checked"):
            if d.get(k) is not None:
                d[k] = str(d[k])
        items.append(d)
    if failed:
        sys.exit(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"generated": datetime.date.today().isoformat(), "scholarships": items},
                              ensure_ascii=False, indent=1))
    print(f"ok: {len(items)} scholarships -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
