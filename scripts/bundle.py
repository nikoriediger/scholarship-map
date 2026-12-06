#!/usr/bin/env python3
"""Bundle the site into ONE self-contained HTML file (CSS, JS and data inlined).
Handy for sharing the page as a single file or an artifact.   python scripts/bundle.py [out.html]"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
site = ROOT / "site"
html = (site / "index.html").read_text()
css = (site / "style.css").read_text()
js = (site / "app.js").read_text()
data = (site / "data" / "scholarships.json").read_text()
data = json.dumps(json.loads(data), ensure_ascii=False).replace("<", "\\u003c")
import re
html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", html)  # inline bundle cannot use the strict CSP
html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
html = html.replace('<script src="theme.js"></script>', "<script>" + (site / "theme.js").read_text() + "</script>")
html = html.replace('<script src="app.js"></script>', f"<script>window.__DATA__={data};</script>\n<script>{js}</script>")
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "scholarship-map.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
print("wrote", out, f"({len(html)//1024} KB)")
