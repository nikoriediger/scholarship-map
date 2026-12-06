#!/usr/bin/env python3
"""Bundle the site into ONE self-contained HTML file (CSS, JS and data inlined).
Handy for sharing the page as a single file or an artifact.   python scripts/bundle.py [out.html]"""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
site = ROOT / "site"
html = (site / "index.html").read_text()
css = (site / "style.css").read_text()
data = (site / "data" / "scholarships.json").read_text()
data = json.dumps(json.loads(data), ensure_ascii=False).replace("<", "\\u003c")
import re
html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", html)  # inline bundle cannot use the strict CSP
html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
def inline(m):
    name = m.group(1)
    src = (site / name).read_text().replace("</script", "<\\/script")
    pre = f"<script>window.__DATA__={data};</script>\n" if name == "i18n.js" else ""
    return pre + "<script>" + src + "</script>"
html = re.sub(r'<script src="([a-z0-9-]+\.js)"></script>', inline, html)
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "scholarship-map.html"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
print("wrote", out, f"({len(html)//1024} KB)")
