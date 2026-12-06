#!/usr/bin/env python3
"""Apply verification results (JSON array of {id, verdict, changes, evidence}) to data/scholarships/*.yml.
confirmed -> status verified, last_checked today. corrected -> apply changes, then verified. unreachable/dead -> untouched (dead is only reported).
A deadline is only accepted if it is a valid future date. Usage: python scripts/apply_verification.py v0.json [v1.json ...]"""
import json, sys, pathlib, datetime, yaml
ROOT = pathlib.Path(__file__).resolve().parent.parent
today = datetime.date.today()
FIELDS = {"name", "provider", "levels", "fields", "nationality", "min_grade", "grade_soft", "amount", "summary", "url", "deadline", "deadline_note", "selectivity"}
counts = {}
for path in sys.argv[1:]:
    for r in json.load(open(path)):
        f = ROOT / "data" / "scholarships" / f"{r['id']}.yml"
        v = r.get("verdict")
        counts[v] = counts.get(v, 0) + 1
        if not f.exists() or v not in ("confirmed", "corrected"):
            if v == "dead": print("DEAD:", r["id"], "-", r.get("evidence", ""))
            continue
        d = yaml.safe_load(f.read_text())
        for k, val in (r.get("changes") or {}).items():
            if k not in FIELDS: continue
            if k == "deadline" and val:
                try:
                    if datetime.date.fromisoformat(str(val)) <= today: val = None
                except ValueError: val = None
            if k == "url" and not str(val).startswith("https://"): continue
            d[k] = val
        d["status"] = "verified"; d["last_checked"] = today.isoformat()
        f.write_text(yaml.safe_dump(d, sort_keys=False, allow_unicode=True, width=100))
print(counts)
