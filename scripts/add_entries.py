#!/usr/bin/env python3
"""Add new scholarship files from a JSON array (research output). Never overwrites existing ids.
status = verified only if confidence is 'high' AND the caveats do not say the date was inferred/derived.
Usage: python scripts/add_entries.py batch.json"""
import json, sys, pathlib, datetime, re, yaml
ROOT = pathlib.Path(__file__).resolve().parent.parent
today = datetime.date.today().isoformat()
KEYS = ["id","name","provider","destination","levels","fields","nationality","min_grade","grade_soft","values","need_based","lang_req",
        "selectivity","amount","summary","url","deadline","deadline_note"]
for e in json.load(open(sys.argv[1])):
    f = ROOT / "data" / "scholarships" / f"{e['id']}.yml"
    if f.exists():
        print("skip (exists):", e["id"]); continue
    d = {k: e[k] for k in KEYS if e.get(k) not in (None, "", [])}
    if e.get("min_grade") is None: d.pop("grade_soft", None)
    if e.get("deadline") is None: d["deadline"] = None
    d.setdefault("selectivity", 3)
    inferred = re.search(r"infer|derived|assum|not (yet )?announced|unclear", (e.get("caveats") or "") + " " + (e.get("deadline_note") or ""), re.I)
    ok = e.get("confidence") == "high" and not inferred
    d["status"] = "verified" if ok else "unverified"
    d["last_checked"] = today if ok else None
    order = [k for k in KEYS if k in d] + ["status", "last_checked"]
    f.write_text(yaml.safe_dump({k: d[k] for k in dict.fromkeys(order)}, sort_keys=False, allow_unicode=True, width=100))
    print(("verified  " if ok else "unverified"), e["id"])
