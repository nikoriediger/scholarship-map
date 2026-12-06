#!/usr/bin/env python3
"""Weekly source check. Cheap by default, AI only when a page actually changed.

1. Fetch every scholarship's official URL, normalise the text, hash it.
2. Compare with data/.source-hashes.json. Unchanged pages cost nothing.
3. With --propose and ANTHROPIC_API_KEY set, send ONLY the changed pages to a small model and
   write proposed edits (deadline, deadline_note) into the YAML files. A GitHub Action then opens
   a pull request, so a human reviews every change. Status stays 'unverified' until a human
   sets it to 'verified'.

Usage: python scripts/check_sources.py [--propose] [--limit N] [--only id1,id2]
"""
import argparse, ssl, hashlib, json, os, pathlib, re, sys, time, urllib.request, urllib.error, datetime
import yaml
try:
    import certifi
    CTX = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    CTX = ssl.create_default_context()

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "scholarships"
HASHES = ROOT / "data" / ".source-hashes.json"
REPORT = ROOT / "check-report.md"
UA = "scholarship-map-bot (open-source scholarship data checker)"
MODEL = os.environ.get("SCHOLARSHIP_MODEL", "claude-haiku-5-5")


def fetch_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en,de"})
    with urllib.request.urlopen(req, timeout=25, context=CTX) as r:
        raw = r.read(1_500_000).decode("utf-8", "replace")
    raw = re.sub(r"(?is)<(script|style|noscript|svg).*?</\1>", " ", raw)
    text = re.sub(r"(?s)<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", text).strip()


def ask_model(sch, page):
    body = {
        "model": MODEL, "max_tokens": 400,
        "messages": [{"role": "user", "content":
            "You maintain an open scholarship database. Below is the current record and the text of the official "
            "page. Reply with ONLY a JSON object {\"deadline\": \"YYYY-MM-DD or null\", \"deadline_note\": \"short\", "
            "\"confident\": true/false}. deadline = the NEXT upcoming application deadline stated on the page, "
            "null if none is stated. Never guess; set confident=false if the page is unclear.\n\n"
            f"Today: {datetime.date.today()}\nRecord: {json.dumps({k: sch.get(k) for k in ('name','deadline','deadline_note')})}\n\n"
            f"PAGE TEXT (truncated):\n{page[:12000]}"}],
    }
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(body).encode(),
        headers={"content-type": "application/json", "x-api-key": os.environ["ANTHROPIC_API_KEY"],
                 "anthropic-version": "2023-06-01"})
    with urllib.request.urlopen(req, timeout=60, context=CTX) as r:
        txt = json.load(r)["content"][0]["text"]
    m = re.search(r"\{.*\}", txt, re.S)
    return json.loads(m.group(0)) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--propose", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    use_ai = a.propose and os.environ.get("ANTHROPIC_API_KEY")
    hashes = json.loads(HASHES.read_text()) if HASHES.exists() else {}
    files = sorted(SRC.glob("*.yml"))
    if a.only:
        want = set(a.only.split(","))
        files = [f for f in files if f.stem in want]
    if a.limit:
        files = files[: a.limit]
    lines, today = [], datetime.date.today().isoformat()
    for f in files:
        sch = yaml.safe_load(f.read_text())
        try:
            text = fetch_text(sch["url"])
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as e:
            blocked = isinstance(e, urllib.error.HTTPError) and e.code in (403, 429)
            lines.append(f"- {'BLOCKED (site refuses bots, check by hand)' if blocked else 'BROKEN'} `{sch['id']}`: {sch['url']} ({e})")
            continue
        h = hashlib.sha256(text.encode()).hexdigest()[:16]
        old = hashes.get(sch["id"])
        hashes[sch["id"]] = h
        if old == h:
            continue
        # On the very first run every page counts as 'changed'; still only call the model if asked.
        lines.append(f"- {'NEW' if old is None else 'CHANGED'} `{sch['id']}`: {sch['url']}")
        if use_ai:
            try:
                res = ask_model(sch, text)
            except Exception as e:  # network or parse problems must never fail the whole run
                lines.append(f"  - model error: {e}")
                continue
            if res and res.get("confident"):
                sch["deadline"] = res.get("deadline")
                sch["deadline_note"] = res.get("deadline_note") or sch.get("deadline_note")
                sch["last_checked"] = today
                f.write_text(yaml.safe_dump(sch, sort_keys=False, allow_unicode=True, width=100))
                lines.append(f"  - proposed deadline: {sch['deadline']}")
            else:
                lines.append("  - model not confident, left unchanged")
        time.sleep(1)
    HASHES.write_text(json.dumps(hashes, indent=1, sort_keys=True))
    REPORT.write_text("# Source check " + today + "\n\n" + ("\n".join(lines) or "No changes.") + "\n")
    print(REPORT.read_text())


if __name__ == "__main__":
    main()
