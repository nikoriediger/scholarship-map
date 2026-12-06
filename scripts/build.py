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
NAT = {"any", "de", "eu", "noneu", "nonde"}  # nonde = any citizenship except German
FIELDS = {"any", "business", "health", "stem", "social", "humanities", "law", "arts", "other"}
VALUES = {"engagement", "entrepreneurship", "research", "leadership", "international", "internship", "sport", "need"}
STATUS = {"verified", "unverified"}
STATES = {"baden-wuerttemberg", "bavaria", "berlin", "brandenburg", "bremen", "hamburg", "hesse", "mecklenburg-vorpommern", "lower-saxony",
          "north-rhine-westphalia", "rhineland-palatinate", "saarland", "saxony", "saxony-anhalt", "schleswig-holstein", "thuringia"}
DENOM = {"catholic", "protestant", "jewish", "muslim"}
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
    bad = set(d.get("denomination", [])) - DENOM
    if bad:
        errs.append(f"denomination: invalid {sorted(bad)}; allowed {sorted(DENOM)}")
    if d.get("state") not in (None, *STATES):
        errs.append(f"state: invalid {d.get('state')!r}; allowed {sorted(STATES)}")
    for k in ("max_age", "max_semester"):
        if k in d and not isinstance(d[k], int):
            errs.append(f"{k} must be an integer")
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


def write_ics(items):
    """Public calendar feed: only VERIFIED, still-upcoming deadlines (with 7-day and 1-day reminders)."""
    today = datetime.date.today()
    esc = lambda t: str(t).replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//scholarship-map//EN", "CALSCALE:GREGORIAN",
           "X-WR-CALNAME:Scholarship Map deadlines (verified)", "REFRESH-INTERVAL;VALUE=DURATION:P1D"]
    n = 0
    for s in sorted(items, key=lambda x: x.get("deadline") or ""):
        if s["status"] != "verified" or not s.get("deadline") or datetime.date.fromisoformat(s["deadline"]) < today:
            continue
        d = s["deadline"].replace("-", "")
        desc = esc(((s.get("deadline_note") or "") + " " + s["url"]).strip())
        out += ["BEGIN:VEVENT", f"UID:{s['id']}-{d}@scholarship-map", f"DTSTAMP:{stamp}", f"DTSTART;VALUE=DATE:{d}",
                "SUMMARY:" + esc("Deadline: " + s["name"]), "DESCRIPTION:" + desc]
        for trig in ("-P7D", "-P1D"):
            out += ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(s["name"]), f"TRIGGER:{trig}", "END:VALARM"]
        out.append("END:VEVENT"); n += 1
    out.append("END:VCALENDAR")
    (ROOT / "site" / "deadlines.ics").write_text("\r\n".join(out) + "\r\n")
    print(f"ok: {n} upcoming verified deadlines -> site/deadlines.ics")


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
    write_ics(items)


if __name__ == "__main__":
    main()
