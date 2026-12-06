"use strict";
/* Scholarship Map UI. Matching lives in match.js (SM), text in i18n.js (t). Everything runs in the browser;
   profile, shortlist and chat stay in localStorage / memory and are never sent to a server. */
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e;
}
const REPO = "https://github.com/nikoriediger/scholarship-map";
const SITE = "https://nikoriediger.github.io/scholarship-map/";
const KEYS = {
  level: ["bachelor", "master", "phd"], nat: ["de", "eu", "noneu"], english: ["a2", "b1", "b2", "c1", "c2"],
  field: ["business", "health", "stem", "social", "humanities", "law", "arts", "other"],
  dest: ["germany", "abroad", "europe"], exp: ["engagement", "entrepreneurship", "research", "leadership", "international", "internship", "sport", "need"],
  denom: ["none", "catholic", "protestant", "jewish", "muslim", "other"], state: ["none", "baden-wuerttemberg", "bavaria", "berlin", "brandenburg", "bremen", "hamburg", "hesse", "mecklenburg-vorpommern", "lower-saxony", "north-rhine-westphalia", "rhineland-palatinate", "saarland", "saxony", "saxony-anhalt", "schleswig-holstein", "thuringia"], income: ["unknown", "low", "medium", "high"],
};
const PFX = { level: "lvl_", nat: "nat_", english: "eng_", field: "fld_", dest: "dst_", exp: "exp_", denom: "den_", state: "st_", income: "inc_" };
const opts = key => Object.fromEntries(KEYS[key].map(k => [k, t(PFX[key] + k.replace(/-/g, "_"))]));
const EMPTY = { level: "bachelor", semester: 3, field: "business", gpa: "", nat: "de", english: "c1", dest: ["germany", "abroad"], exp: [],
  age: "", firstGen: false, income: "unknown", denom: "none", state: "none", vocational: false };
const STATUSES = ["saved", "planning", "applying", "submitted", "won", "rejected"];
const DAY = 864e5;

let profile = { ...EMPTY }, track = {}, schols = [], generated = "", tab = "matches";
const filt = { q: "", region: "all", sort: "fit", onlyOpen: false, hideIneligible: true, verified: false, savedOnly: false };
const daysLeft = iso => SM.daysLeft(iso);
const safeUrl = u => (typeof u === "string" && u.startsWith("https://")) ? u : null;
const allEvals = () => schols.map(s => SM.evaluate(s, profile));
const dateLoc = () => LANG === "de" ? "de-DE" : "en-GB";

/* ---------- storage ---------- */
function load() {
  // Import link: #profile=<base64url JSON>. The fragment never reaches a server; it is removed right after import.
  try {
    const m = location.hash.match(/^#profile=([A-Za-z0-9_-]+)/);
    if (m) {
      const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
      const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0))));
      localStorage.setItem("sm-profile", JSON.stringify({ ...EMPTY, ...v }));
      history.replaceState(null, "", location.pathname + location.search);
    }
  } catch (e) { }
  try { const v = JSON.parse(localStorage.getItem("sm-profile") || "null"); if (v) profile = { ...EMPTY, ...v }; } catch (e) { }
  try { const v = JSON.parse(localStorage.getItem("sm-track") || "null"); if (v && typeof v === "object") track = v; } catch (e) { }
}
function save() { try { localStorage.setItem("sm-profile", JSON.stringify(profile)); } catch (e) { } }
function saveTrack() { try { localStorage.setItem("sm-track", JSON.stringify(track)); } catch (e) { } }
function setP(k, v, rerender) { profile[k] = v; save(); if (rerender) render(); }
function download(name, mime, text) {
  const a = h("a", { href: "data:" + mime + ";charset=utf-8," + encodeURIComponent(text), download: name });
  document.body.append(a); a.click(); a.remove();
}

/* ---------- text helpers ---------- */
function whyText(w) {
  const p = { ...w.p };
  if (p.level) p.level = t("lvl_" + p.level);
  if (p.fields) p.fields = p.fields.map(f => t("fld_" + f)).join(", ");
  if (p.list) p.list = p.list.map(d => t("den_" + d)).join(", ");
  if (p.v) p.v = t("exp_" + p.v).toLowerCase();
  if (p.vals) p.vals = p.vals.map(v => t("exp_" + v).toLowerCase()).join(", ");
  if (p.d) p.d = t("d_" + p.d);
  if (p.st) p.st = t("st_" + p.st.replace(/-/g, "_"));
  return t(w.k, p);
}
const fmtDate = iso => new Date(iso + "T12:00").toLocaleDateString(dateLoc(), { day: "numeric", month: "short", year: "numeric" });

/* ---------- form widgets ---------- */
function chipGroup(key, multi) {
  const o = opts(key);
  return h("div", { class: "chips" }, Object.entries(o).map(([k, lab]) => {
    const on = multi ? profile[key].includes(k) : profile[key] === k;
    return h("button", { class: "chip" + (on ? " on" : ""), type: "button", onclick: () => {
      if (multi) { const a = profile[key]; setP(key, a.includes(k) ? a.filter(x => x !== k) : [...a, k], true); } else setP(key, k, true);
    } }, lab);
  }));
}
const sel = (key) => h("select", { onchange: e => setP(key, e.target.value, true) },
  Object.entries(opts(key)).map(([k, l]) => h("option", { value: k, selected: String(profile[key]) === k }, l)));
const field = (lab, node) => h("div", {}, h("label", {}, lab), node);
const check = (lab, key) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: !!profile[key], onchange: e => setP(key, e.target.checked) }), lab);

function viewProfile() {
  const gpa = h("input", { type: "text", inputmode: "decimal", placeholder: t("p_gpa_ph"), value: profile.gpa, oninput: e => setP("gpa", e.target.value) });
  const sem = h("input", { type: "number", min: 1, max: 20, value: profile.semester, oninput: e => setP("semester", +e.target.value || 1) });
  const age = h("input", { type: "number", min: 14, max: 99, placeholder: t("p_age_ph"), value: profile.age, oninput: e => setP("age", e.target.value ? +e.target.value : "") });
  const imp = h("input", { type: "file", accept: "application/json", style: "display:none", onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const v = JSON.parse(await f.text()); profile = { ...EMPTY, ...v }; save(); render(); } catch (err) { alert(t("p_bad")); }
  } });
  return h("div", {},
    h("div", { class: "card" },
      h("div", { class: "grid" },
        field(t("p_level"), sel("level")), field(t("p_sem"), sem), field(t("p_field"), sel("field")),
        field(t("p_gpa"), gpa), field(t("p_nat"), sel("nat")), field(t("p_eng"), sel("english"))),
      h("div", { class: "mh" }, t("p_dest")), chipGroup("dest", true),
      h("div", { class: "mh" }, t("p_exp")), chipGroup("exp", true)),
    h("div", { class: "card" },
      h("div", { class: "mh", style: "margin-top:0" }, t("p_more")), h("p", { class: "hint", style: "margin-top:0" }, t("p_more_hint")),
      h("div", { class: "grid" },
        field(t("p_uni"), sel("state")), field(t("p_age"), age), field(t("p_income"), sel("income")), field(t("p_denom"), sel("denom"))),
      h("div", { style: "margin-top:10px" }, check(t("p_firstgen"), "firstGen"), check(t("p_voc"), "vocational")),
      h("p", { class: "hint" }, t("p_stored")),
      h("div", { class: "btnrow" },
        h("button", { class: "btn", onclick: () => download("scholarship-profile.json", "application/json", JSON.stringify(profile, null, 2)) }, t("p_export")),
        h("button", { class: "btn", onclick: () => imp.click() }, t("p_import")), imp,
        h("button", { class: "btn", onclick: () => { if (confirm(t("p_clear_q"))) { profile = { ...EMPTY }; save(); render(); } } }, t("p_clear")))),
    h("button", { class: "btn pri", onclick: () => { tab = "matches"; render(); } }, t("p_go")));
}

/* ---------- cards ---------- */
function dlNode(s) {
  const d = daysLeft(s.deadline), parts = [];
  if (s.deadline) {
    if (d === 0) parts.push(h("span", { class: "urgent" }, t("dl_today", { d: fmtDate(s.deadline) })));
    else if (d > 0) parts.push(h("span", { class: d <= 14 ? "urgent" : d <= 45 ? "soon" : "" }, t("dl_deadline", { d: fmtDate(s.deadline), n: d })));
    else parts.push(h("span", { class: "hint" }, t("dl_last", { d: fmtDate(s.deadline) })));
  } else parts.push(h("span", { class: "hint" }, t("dl_see")));
  if (s.deadline_note) parts.push(h("span", { class: "hint" }, " · " + s.deadline_note));
  return h("div", { class: "dl" }, parts);
}
const statusNode = s => h("span", { class: "tag" + (s.status === "verified" ? " ok" : "") }, s.status === "verified" ? t("verified", { d: s.last_checked || "" }) : t("unverified"));
const linkOrText = s => safeUrl(s.url) ? h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name) : s.name;
const issueUrl = (title, body, labels) => REPO + "/issues/new?" + new URLSearchParams({ title, body, labels }).toString();
const reportLink = (s, why) => h("a", { class: "hint rlink", target: "_blank", rel: "noopener",
  href: issueUrl("Outdated or wrong: " + s.name, "Programme: " + s.name + " (`" + s.id + "`)\nOfficial page: " + (s.url || "") + "\n\nWhat is outdated or wrong (please add the source link):\n\n", why === "rating" ? "rating" : "data") },
  why === "rating" ? t("rating_off") : t("report"));

function saveBtn(s) {
  const on = !!track[s.id];
  return h("button", { class: "btn small" + (on ? " on" : ""), type: "button", onclick: () => {
    if (on) delete track[s.id]; else track[s.id] = { status: "saved", note: "", at: new Date().toISOString().slice(0, 10) };
    saveTrack(); render();
  } }, on ? t("saved") : t("save"));
}

function card(e) {
  const s = e.s, vlabel = t(e.verdict.key);
  return h("div", { class: "card" }, h("div", { class: "row" },
    h("div", { class: "score" }, h("div", { class: "ring t-" + e.verdict.tone, style: "--p:" + (e.ok ? e.eff : 0) }, h("b", {}, e.ok ? e.eff : "–")),
      h("div", { class: "vlabel t-" + e.verdict.tone }, vlabel),
      h("div", { class: "stars" }, e.ok ? "★".repeat(e.stars) + "☆".repeat(5 - e.stars) : "")),
    h("div", { style: "flex:1;min-width:0" },
      h("div", { class: "title" }, linkOrText(s)),
      h("div", { class: "meta" }, [s.provider, s.amount].filter(Boolean).join(" · ")),
      h("div", { style: "margin-top:4px" }, h("span", { class: "tag" }, t("d_" + s.destination)),
        s.levels.map(l => h("span", { class: "tag" }, t("lvl_" + l))), h("span", { class: "tag" }, t("selectivity", { n: s.selectivity })), statusNode(s)),
      s.summary ? h("div", { class: "meta", style: "margin-top:4px" }, s.summary) : null,
      e.ok ? h("div", { class: "odds" }, t("odds" + e.comp)) : null,
      dlNode(s),
      h("div", { class: "btnrow", style: "margin:8px 0 0" },
        e.ok ? h("button", { class: "btn pri small", onclick: () => openHelper(s) }, t("start_app")) : null, saveBtn(s)),
      h("div", { class: "why" }, e.why.map(w => h("div", { class: w.kind }, (w.kind === "y" ? "＋ " : w.kind === "n" ? "− " : "○ ") + whyText(w)))),
      h("div", { class: "rrow" }, reportLink(s, "data"), h("span", { class: "hint" }, " · "), reportLink(s, "rating")))));
}

/* ---------- matches ---------- */
function applyFilters(ev) {
  const q = filt.q.trim().toLowerCase();
  let list = ev.filter(e => filt.region === "all" || e.s.destination === filt.region);
  if (filt.hideIneligible) list = list.filter(e => e.ok);
  if (filt.onlyOpen) list = list.filter(e => { const d = daysLeft(e.s.deadline); return d == null || d >= 0; });
  if (filt.verified) list = list.filter(e => e.s.status === "verified");
  if (filt.savedOnly) list = list.filter(e => track[e.s.id]);
  if (q) list = list.filter(e => [e.s.name, e.s.provider, e.s.summary, e.s.amount].join(" ").toLowerCase().includes(q));
  const dl = e => { const d = daysLeft(e.s.deadline); return d == null || d < 0 ? 1e9 : d; };
  const cmp = { fit: (a, b) => (b.ok - a.ok) || (b.eff - a.eff) || (b.raw - a.raw), deadline: (a, b) => (b.ok - a.ok) || (dl(a) - dl(b)) || (b.eff - a.eff) || (b.raw - a.raw), name: (a, b) => a.s.name.localeCompare(b.s.name) }[filt.sort];
  return list.sort(cmp);
}
const ckb = (lab, key) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: filt[key], onchange: e => { filt[key] = e.target.checked; render(); } }), lab);

function viewMatches() {
  const ev = allEvals(), list = applyFilters(ev);
  const search = h("input", { type: "search", class: "fsearch", placeholder: t("f_search"), value: filt.q, "aria-label": t("f_search"),
    oninput: e => { filt.q = e.target.value; const pos = e.target.selectionStart; render(); const n = $(".fsearch"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
  const out = [h("div", { class: "flt" }, search,
    h("select", { onchange: e => { filt.region = e.target.value; render(); } },
      [["all", t("f_all")], ...["germany", "abroad", "europe", "global"].map(k => [k, t("d_" + k)])].map(([k, l]) => h("option", { value: k, selected: filt.region === k }, l))),
    h("select", { "aria-label": t("f_sort"), onchange: e => { filt.sort = e.target.value; render(); } },
      [["fit", t("s_fit")], ["deadline", t("s_deadline")], ["name", t("s_name")]].map(([k, l]) => h("option", { value: k, selected: filt.sort === k }, l))),
    ckb(t("f_open"), "onlyOpen"), ckb(t("f_elig"), "hideIneligible"), ckb(t("f_ver"), "verified"), ckb(t("f_saved"), "savedOnly"),
    h("span", { class: "hint" }, t("f_count", { n: list.length, m: schols.length })))];
  out.push(h("p", { class: "hint ringkey" }, t("ring_key")));
  if (isNaN(parseFloat(String(profile.gpa).replace(",", "."))))
    out.push(h("div", { class: "card hint" }, t("tip_grade")));
  const picks = SM.startHere(ev);
  if (picks.length && !filt.q) out.push(pickCard(picks));
  list.forEach(e => out.push(card(e)));
  out.push(moreCard());
  return h("div", {}, out);
}
const MORE = [["DAAD scholarship database", "https://www.daad.de/en/study-and-research-in-germany/scholarships/"], ["myStipendium (Germany)", "https://www.mystipendium.de/"],
  ["EURAXESS (research and PhD funding, Europe)", "https://euraxess.ec.europa.eu/"], ["Scholarship Portal (study abroad worldwide)", "https://www.scholarshipportal.com/"], ["Erasmus+ (EU)", "https://erasmus-plus.ec.europa.eu/"]];
function moreCard() {
  return h("div", { class: "card" }, h("div", { class: "title" }, t("more_title")), h("p", { class: "hint" }, t("more_text")),
    h("div", { class: "chips" }, MORE.map(([l, u]) => h("a", { class: "chip", href: u, target: "_blank", rel: "noopener", style: "text-decoration:none" }, l + " ↗"))));
}
function pickCard(picks) {
  const why = e => { const d = daysLeft(e.s.deadline); return [t(e.verdict.key), d != null ? t("sh_deadline", { n: d }) : t("sh_nodl"), e.s.amount].filter(Boolean).join(" · "); };
  return h("div", { class: "card pick" },
    h("div", { class: "banner" }, h("div", { class: "orb small-orb", "aria-hidden": "true" }), h("div", {}, h("b", {}, t("sh_title") + " "), t("sh_text"))),
    ...picks.map(e => h("div", { class: "pickrow" },
      h("div", { style: "min-width:0;flex:1" }, h("div", { class: "title" }, e.s.name), h("div", { class: "meta" }, why(e))),
      h("button", { class: "btn pri small", onclick: () => openHelper(e.s) }, t("start_app")))));
}

/* ---------- deadlines ---------- */
function viewDeadlines() {
  const evs = allEvals().filter(e => e.ok);
  const items = evs.filter(e => e.s.deadline && daysLeft(e.s.deadline) >= 0).sort((a, b) => a.s.deadline.localeCompare(b.s.deadline));
  const rolling = evs.filter(e => !e.s.deadline || daysLeft(e.s.deadline) < 0);
  const out = []; let cur = "";
  const feed = location.protocol.startsWith("http") ? location.origin + location.pathname.replace(/[^/]*$/, "") + "deadlines.ics" : SITE + "deadlines.ics";
  out.push(h("div", { class: "btnrow", style: "margin-top:0" },
    items.length ? h("button", { class: "btn", onclick: () => download("scholarship-deadlines.ics", "text/calendar", SM.icsFor(items.map(e => e.s), { alarms: true, name: "Scholarship deadlines" })) }, t("dl_cal")) : null,
    h("a", { class: "btn", href: feed.replace(/^https?:/, "webcal:"), style: "text-decoration:none" }, t("dl_sub"))));
  items.forEach(e => {
    const m = e.s.deadline.slice(0, 7);
    if (m !== cur) { cur = m; out.push(h("div", { class: "mh" }, new Date(m + "-01T12:00").toLocaleDateString(dateLoc(), { month: "long", year: "numeric" }))); }
    out.push(h("div", { class: "card" }, h("div", { class: "row" },
      h("div", { class: "score date" }, h("b", {}, e.s.deadline.slice(8)), h("div", { class: "hint" }, daysLeft(e.s.deadline) + "d")),
      h("div", { style: "flex:1" }, h("div", { class: "title" }, linkOrText(e.s)),
        h("div", { class: "meta" }, [e.s.provider, t(e.verdict.key)].join(" · ")), e.s.deadline_note ? h("div", { class: "hint" }, e.s.deadline_note) : null, statusNode(e.s)))));
  });
  if (!items.length) out.push(h("div", { class: "card hint" }, t("dl_none")));
  out.push(h("div", { class: "mh" }, t("dl_rolling")));
  rolling.sort((a, b) => b.eff - a.eff).forEach(e => out.push(h("div", { class: "card" }, h("div", { class: "title" }, linkOrText(e.s)), h("div", { class: "meta" }, e.s.provider), dlNode(e.s))));
  return h("div", {}, out);
}

/* ---------- map: radar. Centre = best fit for you, outer rings = weaker fit. Sector/colour = where you study. ---------- */
const DCOL = { germany: "#1f5eff", abroad: "#e0563a", europe: "#8a5cf6", global: "#1a9d6b" };
function viewLandscape() {
  const ev = allEvals().filter(e => e.ok);
  const W = Math.max(300, Math.min(660, ($("#view").clientWidth || 660) - 40)), cx = W / 2, cy = W / 2, R = W / 2 - (W < 480 ? 24 : 34), ns = "http://www.w3.org/2000/svg";
  const dr = W < 480 ? 7 : 9;
  const mk = (tg, at, txt) => { const e = document.createElementNS(ns, tg); for (const [k, v] of Object.entries(at || {})) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return e; };
  const hi = Math.max(70, ...ev.map(e => e.raw)) + 4, lo = Math.min(...ev.map(e => e.raw), 40) - 4;   // spread dots over the real score range
  const rad = eff => R * (0.14 + 0.82 * Math.min(1, Math.max(0, (hi - eff) / (hi - lo))));
  const SECT = ["germany", "abroad", "europe", "global"], rad2 = a => a * Math.PI / 180;
  const pt = (r, deg) => [cx + r * Math.sin(rad2(deg)), cy - r * Math.cos(rad2(deg))];   // 0deg = top, clockwise
  const svg = mk("svg", { viewBox: `0 0 ${W} ${W}`, width: "100%", role: "group", "aria-label": t("tab_landscape") });
  SECT.forEach((d, i) => {   // faint coloured wedges
    const [x1, y1] = pt(R, i * 90), [x2, y2] = pt(R, i * 90 + 90);
    svg.append(mk("path", { d: `M${cx} ${cy} L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2} Z`, fill: DCOL[d], "fill-opacity": .07 }));
    const [lx, ly] = pt(R + 17, i * 90 + 45);
    svg.append(mk("text", { x: lx, y: ly + 4, "text-anchor": "middle", fill: DCOL[d], style: "font-weight:650;font-size:12px" }, t("d_" + d)));
  });
  [[66, "ls_r1"], [46, "ls_r2"], [26, "ls_r3"]].filter(([eff]) => eff < hi && eff > lo).forEach(([eff, k]) => {
    svg.append(mk("circle", { cx, cy, r: rad(eff), fill: "none", stroke: "var(--border-strong)", "stroke-dasharray": "3 4" }));
    svg.append(mk("text", { x: cx - 5, y: cy - rad(eff) + 12, "text-anchor": "end", fill: "var(--mut)", style: "font-size:10.5px" }, t(k)));
  });
  svg.append(mk("circle", { cx, cy, r: 5, fill: "var(--acc)" }));
  // place dots inside their sector, then push overlapping ones apart
  const cnt = {}, idx = {};
  ev.forEach(e => cnt[e.s.destination] = (cnt[e.s.destination] || 0) + 1);
  const dots = ev.map(e => {
    const d = e.s.destination, si = Math.max(0, SECT.indexOf(d)), k = idx[d] = (idx[d] || 0) + 1, r = rad(e.raw);
    const ang = si * 90 + 8 + (k - .5) / cnt[d] * 74, [x, y] = pt(r, ang); return { e, si, r, x, y };
  });
  for (let it = 0; it < 60; it++) {
    for (let a = 0; a < dots.length; a++) for (let b = a + 1; b < dots.length; b++) {
      const A = dots[a], B = dots[b]; let dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || .01;
      if (d < dr * 2 + 2) { const k = (dr * 2 + 2 - d) / 2 / d; A.x -= dx * k; A.y -= dy * k; B.x += dx * k; B.y += dy * k; }
    }
    dots.forEach(D => {   // keep each dot in its wedge and at its fit distance (distance = meaning)
      const dx = D.x - cx, dy = D.y - cy; let ang = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      ang = Math.min(D.si * 90 + 84, Math.max(D.si * 90 + 6, ang)); [D.x, D.y] = pt(D.r, ang);
    });
  }
  const wrap = h("div", { class: "mapwrap" }, svg);
  let selDot = null, bubble = null;
  const closeBubble = () => { if (bubble) bubble.remove(); bubble = null; if (selDot) selDot.setAttribute("stroke-width", 2); selDot = null; };
  const show = (D, g) => {
    closeBubble(); selDot = g.firstChild; selDot.setAttribute("stroke-width", 4);
    const e = D.e, s = e.s, sc = wrap.clientWidth / W, bw = Math.min(310, wrap.clientWidth - 12);
    bubble = h("div", { class: "bubble", role: "dialog", "aria-label": s.name },
      h("button", { class: "bclose", type: "button", "aria-label": t("h_close"), onclick: closeBubble }, "✕"),
      h("div", { class: "title" }, linkOrText(s)), h("div", { class: "meta" }, [s.provider, s.amount].filter(Boolean).join(" · ")),
      h("div", { style: "margin:6px 0" }, h("span", { class: "pill t-" + e.verdict.tone }, t(e.verdict.key) + " · " + e.eff), " ", h("span", { class: "tag" }, t("d_" + s.destination))),
      h("div", { class: "odds" }, t("odds" + e.comp)), dlNode(s),
      h("div", { class: "btnrow", style: "margin:8px 0 0" }, h("button", { class: "btn pri small", onclick: () => { closeBubble(); openHelper(s); } }, t("start_app")), saveBtn(s)));
    bubble.style.width = bw + "px";
    wrap.append(bubble);
    const left = Math.max(6, Math.min(wrap.clientWidth - bw - 6, D.x * sc - bw / 2)), bh = bubble.offsetHeight, dy = D.y * sc;
    const top = dy > wrap.clientHeight / 2 ? Math.max(6, dy - bh - 16) : Math.min(wrap.clientHeight - bh - 6, dy + 16);
    bubble.style.left = left + "px"; bubble.style.top = Math.max(6, top) + "px";
  };
  svg.addEventListener("click", ev => { if (ev.target === svg || ev.target.tagName === "path" || ev.target.tagName === "circle" && !ev.target.closest("g")) closeBubble(); });
  const onEsc = ev => { if (ev.key === "Escape") closeBubble(); }; document.addEventListener("keydown", onEsc, { once: false });
  dots.sort((a, b) => a.e.raw - b.e.raw).forEach(D => {   // best-fit dots are drawn last (on top)
    const g = mk("g", { tabindex: 0, role: "button", "aria-label": D.e.s.name + ", " + D.e.eff, style: "cursor:pointer;outline:none" });
    g.append(mk("circle", { cx: D.x, cy: D.y, r: dr, fill: DCOL[D.e.s.destination] || "#888", "fill-opacity": .85, stroke: "var(--raised)", "stroke-width": 2 }),
      mk("circle", { cx: D.x, cy: D.y, r: dr + 7, fill: "transparent" }));   // larger invisible hit area for fingers
    g.addEventListener("click", () => show(D, g));
    g.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); show(D, g); } });
    svg.append(g);
  });
  const legend = h("div", { class: "legend" }, SECT.map(d => h("span", {}, h("i", { style: "background:" + DCOL[d] }), t("d_" + d) + " (" + ev.filter(e => e.s.destination === d).length + ")")));
  return h("div", {}, h("div", { class: "card" }, h("p", { class: "hint", style: "margin-top:0" }, t("ls_how")), wrap, legend, h("p", { class: "hint", style: "text-align:center;margin:8px 0 0" }, t("ls_tip"))));
}

/* ---------- my list (tracker) ---------- */
function viewTracker() {
  const byId = Object.fromEntries(schols.map(s => [s.id, s]));
  const ids = Object.keys(track).filter(id => byId[id]);
  if (!ids.length) return h("div", { class: "card hint" }, t("tr_empty"));
  const evs = ids.map(id => SM.evaluate(byId[id], profile));
  const dl = e => { const d = daysLeft(e.s.deadline); return d == null || d < 0 ? 1e9 : d; };
  evs.sort((a, b) => dl(a) - dl(b));
  const dated = evs.filter(e => e.s.deadline && daysLeft(e.s.deadline) >= 0).map(e => e.s);
  const out = [h("div", { class: "btnrow", style: "margin-top:0" }, h("b", {}, t("tr_summary", { n: ids.length })),
    dated.length ? h("button", { class: "btn small", onclick: () => download("my-scholarship-deadlines.ics", "text/calendar", SM.icsFor(dated, { alarms: true, name: "My scholarship deadlines", prefix: "Apply: " })) }, t("tr_cal")) : null)];
  evs.forEach(e => {
    const tr = track[e.s.id];
    const stSel = h("select", { onchange: ev => { tr.status = ev.target.value; saveTrack(); render(); } },
      STATUSES.map(k => h("option", { value: k, selected: tr.status === k }, t("st_" + k))));
    const note = h("textarea", { rows: 2, placeholder: t("tr_note"), oninput: ev => { tr.note = ev.target.value; saveTrack(); } }, tr.note || "");
    out.push(h("div", { class: "card" },
      h("div", { class: "row" }, h("div", { style: "flex:1;min-width:0" },
        h("div", { class: "title" }, linkOrText(e.s)), h("div", { class: "meta" }, [e.s.provider, e.s.amount].filter(Boolean).join(" · ")), dlNode(e.s)),
        h("div", { style: "min-width:130px" }, stSel)),
      note,
      h("div", { class: "btnrow", style: "margin:8px 0 0" },
        e.ok ? h("button", { class: "btn pri small", onclick: () => openHelper(e.s) }, t("start_app")) : null,
        e.s.deadline && daysLeft(e.s.deadline) >= 0 ? h("button", { class: "btn small", onclick: () => download(e.s.id + ".ics", "text/calendar", SM.icsFor([e.s], { alarms: true, prefix: "Apply: " })) }, t("tr_cal1")) : null,
        h("button", { class: "btn small", onclick: () => { delete track[e.s.id]; saveTrack(); render(); } }, t("tr_remove")))));
  });
  return h("div", {}, out);
}

/* ---------- contribute: build a ready YAML file + prefilled issue ---------- */
const yq = v => '"' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ") + '"';
const slug = n => n.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const cf = { name: "", provider: "", url: "", destination: "germany", levels: ["bachelor", "master"], deadline: "", deadline_note: "", amount: "", summary: "" };
function yamlFor(c) {
  const L = ["id: " + (slug(c.name) || "new-scholarship"), "name: " + yq(c.name), "provider: " + yq(c.provider), "url: " + yq(c.url), "destination: " + c.destination,
    "levels: [" + c.levels.join(", ") + "]", "fields: [any]", "nationality: [any]", "selectivity: 3", "need_based: false"];
  if (c.amount) L.push("amount: " + yq(c.amount));
  if (c.deadline) L.push("deadline: " + c.deadline);
  if (c.deadline_note) L.push("deadline_note: " + yq(c.deadline_note));
  if (c.summary) L.push("summary: " + yq(c.summary));
  L.push("status: unverified");
  return L.join("\n") + "\n";
}
function viewContribute() {
  const valid = () => cf.name.trim() && cf.provider.trim() && /^https:\/\//.test(cf.url.trim());
  const pre = h("pre", { class: "yaml" }), msg = h("div", { class: "hint" });
  const upd = () => { pre.textContent = yamlFor(cf); };
  const inp = (key, lab, ph) => field(lab, h("input", { type: "text", placeholder: ph || "", value: cf[key], oninput: e => { cf[key] = e.target.value; upd(); } }));
  const lv = h("div", { class: "chips" }, KEYS.level.map(k => {
    const b = h("button", { type: "button", class: "chip" + (cf.levels.includes(k) ? " on" : ""), onclick: () => { cf.levels = cf.levels.includes(k) ? cf.levels.filter(x => x !== k) : [...cf.levels, k]; b.classList.toggle("on"); upd(); } }, t("lvl_" + k));
    return b;
  }));
  const dest = h("select", { onchange: e => { cf.destination = e.target.value; upd(); } }, ["germany", "abroad", "europe", "global"].map(k => h("option", { value: k, selected: cf.destination === k }, t("d_" + k))));
  upd();
  return h("div", { class: "card" }, h("div", { class: "title" }, t("c_title")), h("p", { class: "hint" }, t("c_intro")),
    h("div", { class: "grid" }, inp("name", t("c_name")), inp("provider", t("c_provider")), inp("url", t("c_url"), "https://…"), field(t("c_dest"), dest),
      inp("deadline", t("c_deadline"), "2027-03-15"), inp("deadline_note", t("c_dnote")), inp("amount", t("c_amount"), "€300/month")),
    h("div", { class: "mh" }, t("c_levels")), lv,
    h("div", { style: "margin-top:12px" }, h("label", {}, t("c_summary")), h("textarea", { rows: 3, oninput: e => { cf.summary = e.target.value; upd(); } }, cf.summary)),
    h("div", { class: "mh" }, t("c_yaml")), pre,
    h("div", { class: "btnrow" },
      h("button", { class: "btn", type: "button", onclick: ev => copyText(yamlFor(cf), ev.target) }, t("c_copy")),
      h("button", { class: "btn pri", type: "button", onclick: () => {
        if (!valid()) { msg.textContent = t("c_need"); return; }
        msg.textContent = ""; window.open(issueUrl("New scholarship: " + cf.name.trim(), "Please add this programme (file `data/scholarships/" + slug(cf.name) + ".yml`). Source: " + cf.url.trim() + "\n\n```yaml\n" + yamlFor(cf) + "```\n", "new-scholarship"), "_blank", "noopener");
      } }, t("c_issue"))), msg);
}

/* ---------- Application helper: chat that drafts your application ----------
   Bring your own Anthropic API key. The key and your documents stay in this browser; messages go
   straight from your browser to api.anthropic.com. There is no project server and no shared key. */
const MODELS = { "claude-sonnet-5-5": "Sonnet 5.5", "claude-haiku-5-5": "Haiku 5.5", "claude-opus-5-5": "Opus 5.5" };
const kv = {
  get(k) { try { return sessionStorage.getItem(k) || localStorage.getItem(k) || ""; } catch (e) { return ""; } },
  set(k, v, persist) { try { (persist ? localStorage : sessionStorage).setItem(k, v); (persist ? sessionStorage : localStorage).removeItem(k); } catch (e) { } },
  del(k) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch (e) { } },
};
const chats = new Map();   // scholarship id -> messages (kept in memory only)
let helperAbort = null;

function systemPrompt(s) {
  const docs = (kv.get("sm-docs") || "").slice(0, 20000);
  const sch = { name: s.name, provider: s.provider, destination: s.destination, levels: s.levels, fields: s.fields, nationality: s.nationality,
    typical_min_grade: s.min_grade, values: s.values, denomination: s.denomination, first_gen_only: s.first_gen_only, state: s.state, need_based: s.need_based, amount: s.amount, summary: s.summary, deadline: s.deadline,
    deadline_note: s.deadline_note, official_url: s.url, data_status: s.status, last_checked: s.last_checked };
  return `You are "Application Helper", the writing assistant inside Scholarship Map (an open-source scholarship finder). You help ONE student apply to ONE scholarship and you draft the application together with them.

Rules:
- Use only facts from the student's profile, their documents and what they tell you in this chat. Never invent achievements, grades, quotes or experiences. If something is missing, ask a short question instead of guessing, or leave a placeholder like [add: your role and result].
- Match the programme's real selection criteria (what it values, its requirements). Say which of the student's facts support each criterion and where they are weak.
- Write in the language the student writes in (German or English); if unsure, use ${LANG === "de" ? "German" : "English"}. Drafts are in first person and in the student's voice: concrete, specific, no clichés. Say what length the programme usually expects.
- The programme data below was compiled by volunteers and may be outdated or unverified. Tell the student to confirm requirements and deadlines on the official page (${s.url}) before submitting, and never state deadlines more precisely than the data does.
- Be honest about chances. Do not flatter.
- You are a drafting aid: the student reviews, personalises and submits the application themselves.

Today: ${new Date().toISOString().slice(0, 10)}

SCHOLARSHIP:
${JSON.stringify(sch, null, 1)}

STUDENT PROFILE (German grade scale, 1.0 is best):
${JSON.stringify(profile, null, 1)}

STUDENT DOCUMENTS (CV, transcript or notes pasted by the student):
${docs || "(none yet)"}`;
}

/* tiny safe markdown: headings, lists, bold, paragraphs. Builds DOM nodes, never HTML strings. */
function inline(t) {
  const out = []; const re = /\*\*([^*]+)\*\*/g; let last = 0, m;
  while ((m = re.exec(t))) { if (m.index > last) out.push(t.slice(last, m.index)); out.push(h("strong", {}, m[1])); last = re.lastIndex; }
  if (last < t.length) out.push(t.slice(last));
  return out;
}
function renderMd(text) {
  const root = h("div", { class: "md" }); let list = null, para = [];
  const flush = () => { if (para.length) { root.append(h("p", {}, inline(para.join(" ")))); para = []; } };
  for (const line of text.split("\n")) {
    const mh = line.match(/^(#{1,4})\s+(.*)/), ml = line.match(/^\s*([-*]|\d+\.)\s+(.*)/);
    if (mh) { flush(); list = null; root.append(h("h4", {}, inline(mh[2]))); }
    else if (ml) { flush(); const ord = /\d/.test(ml[1]); if (!list || list.tag !== (ord ? "OL" : "UL")) { list = h(ord ? "ol" : "ul", {}); list.tag = ord ? "OL" : "UL"; root.append(list); } list.append(h("li", {}, inline(ml[2]))); }
    else if (!line.trim()) { flush(); list = null; }
    else { list = null; para.push(line.trim()); }
  }
  flush(); return root;
}

function externalPrompt(s) {
  return systemPrompt(s).slice(0, 14000) + "\n\n" + t("ext_end") + " " + t("reply_lang");
}
function copyText(t, btn) {
  const done = () => { const o = btn.textContent; btn.textContent = t("c_copied"); setTimeout(() => btn.textContent = o, 1600); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done));
  else fallbackCopy(t, done);
}
function fallbackCopy(t, done) {
  const ta = h("textarea", { style: "position:fixed;opacity:0" }, t); document.body.append(ta); ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { } ta.remove();
}

const QUICK = () => [1, 2, 3, 4].map(n => [t("q" + n), t("q" + n + "p")]);

function openHelper(s) {
  document.getElementById("helper")?.remove();
  const msgs = chats.get(s.id) || []; chats.set(s.id, msgs);
  const log = h("div", { class: "hlog", "aria-live": "polite" });
  const input = h("textarea", { rows: 2, placeholder: t("h_ph") });
  const sendBtn = h("button", { class: "btn pri", type: "button" }, t("h_send"));
  const status = h("div", { class: "hint", style: "min-height:18px" });
  const setup = h("div", { class: "hsetup" });
  const close = () => { if (helperAbort) helperAbort.abort(); document.removeEventListener("keydown", onKey); root.remove(); document.body.classList.remove("noscroll"); };
  const onKey = ev => { if (ev.key === "Escape") close(); };

  function bubble(role, text) {
    const b = h("div", { class: "msg " + role }); if (role === "assistant") b.append(renderMd(text)); else b.textContent = text; return b;
  }
  function drawLog() {
    log.replaceChildren(...(msgs.length ? msgs.map(m => bubble(m.role, m.content)) : [h("div", { class: "hint hempty" }, t("h_hello", { name: s.name }))]));
    log.scrollTop = log.scrollHeight;
  }
  function drawSetup() {
    const has = !!kv.get("sm-key");
    const key = h("input", { type: "password", placeholder: "sk-ant-…", autocomplete: "off", value: kv.get("sm-key") });
    const rem = h("input", { type: "checkbox", checked: !!localStorage.getItem("sm-key") });
    const model = h("select", { onchange: e => kv.set("sm-model", e.target.value, true) }, Object.entries(MODELS).map(([k, l]) => h("option", { value: k, selected: (kv.get("sm-model") || "claude-sonnet-5-5") === k }, l)));
    const docs = h("textarea", { rows: 5, placeholder: t("h_docs_ph"), oninput: e => kv.set("sm-docs", e.target.value, true) }, kv.get("sm-docs"));
    const file = h("input", { type: "file", accept: ".txt,.md,text/plain", style: "display:none", onchange: async e => { const f = e.target.files[0]; if (f) { docs.value = (docs.value ? docs.value + "\n\n" : "") + await f.text(); kv.set("sm-docs", docs.value, true); } } });
    setup.replaceChildren(
      h("details", { open: !has && !msgs.length },
        h("summary", {}, has ? t("h_settings") : t("h_setup")),
        h("div", { class: "mh", style: "margin-top:4px" }, t("h_opt1")),
        h("p", { class: "hint" }, t("h_opt1_t")),
        h("div", { class: "btnrow", style: "margin-top:0" },
          h("a", { class: "btn pri small", href: "https://claude.ai/new?q=" + encodeURIComponent(externalPrompt(s)), target: "_blank", rel: "noopener", style: "text-decoration:none" }, t("h_open")),
          h("button", { class: "btn small", type: "button", onclick: ev => copyText(externalPrompt(s), ev.target) }, t("h_copyprompt"))),
        h("div", { class: "mh" }, t("h_opt2")),
        h("p", { class: "hint" }, t("h_opt2_t") + " ",
          h("a", { href: "https://console.anthropic.com/settings/keys", target: "_blank", rel: "noopener" }, t("h_getkey"))),
        h("label", {}, t("h_key")), key,
        h("label", { style: "display:flex;gap:6px;align-items:center;margin:6px 0" }, rem, t("h_remember")),
        h("label", {}, t("h_model")), model,
        h("div", { class: "btnrow" }, h("button", { class: "btn", type: "button", onclick: () => { const v = key.value.trim(); if (v) kv.set("sm-key", v, rem.checked); else kv.del("sm-key"); drawSetup(); } }, t("h_savekey")),
          has ? h("button", { class: "btn", type: "button", onclick: () => { kv.del("sm-key"); drawSetup(); } }, t("h_rmkey")) : null),
        h("label", { style: "margin-top:12px" }, t("h_docs")), docs,
        h("div", { class: "btnrow" }, h("button", { class: "btn small", type: "button", onclick: () => file.click() }, t("h_loadfile")), file,
          h("button", { class: "btn small", type: "button", onclick: () => { docs.value = ""; kv.del("sm-docs"); } }, t("p_clear"))),
        ));
  }

  async function send(text) {
    text = (text || input.value).trim(); if (!text) return;
    const key = kv.get("sm-key");
    if (!key) { status.textContent = t("h_nokey"); setup.querySelector("details").open = true; return; }
    input.value = ""; msgs.push({ role: "user", content: text }); const reply = { role: "assistant", content: "" }; msgs.push(reply); drawLog();
    const live = log.lastChild; sendBtn.disabled = true; status.textContent = t("h_writing"); helperAbort = new AbortController();
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: helperAbort.signal,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: kv.get("sm-model") || "claude-sonnet-5-5", max_tokens: 4000, stream: true, system: systemPrompt(s), messages: msgs.slice(0, -1).map(m => ({ role: m.role, content: m.content })) }),
      });
      if (!res.ok) { let m = res.status + ""; try { m = (await res.json()).error.message; } catch (e) { } throw new Error(m); }
      const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const lines = buf.split("\n"); buf = lines.pop();
        for (const ln of lines) {
          if (!ln.startsWith("data:")) continue;
          try { const ev = JSON.parse(ln.slice(5)); if (ev.type === "content_block_delta" && ev.delta && ev.delta.type === "text_delta") { reply.content += ev.delta.text; live.replaceChildren(renderMd(reply.content)); log.scrollTop = log.scrollHeight; } } catch (e) { }
        }
      }
      status.textContent = "";
    } catch (e) {
      if (e.name !== "AbortError") { status.textContent = t("h_err", { m: e.message }); if (!reply.content) msgs.splice(-2, 2, { role: "user", content: text }), msgs.pop(); }
    }
    sendBtn.disabled = false; helperAbort = null; drawLog();
  }
  sendBtn.addEventListener("click", () => send());
  input.addEventListener("keydown", ev => { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) send(); });

  const root = h("div", { id: "helper", role: "dialog", "aria-modal": "true", "aria-label": t("h_title") },
    h("div", { class: "hback", onclick: close }),
    h("div", { class: "hpanel" },
      h("div", { class: "hhead" }, h("div", { class: "orb small-orb", "aria-hidden": "true" }),
        h("div", { style: "flex:1;min-width:0" }, h("div", { class: "title" }, t("h_title")), h("div", { class: "meta" }, s.name)),
        msgs.length ? h("button", { class: "btn small", type: "button", onclick: ev => copyText(msgs.map(m => (m.role === "user" ? "You: " : "Helper: ") + m.content).join("\n\n"), ev.target) }, t("h_copychat")) : null,
        h("button", { class: "btn small", type: "button", "aria-label": t("h_close"), onclick: close }, "✕")),
      setup, log,
      h("div", { class: "chips hquick" }, QUICK().map(([l, q]) => h("button", { class: "chip", type: "button", onclick: () => send(q) }, l))),
      h("div", { class: "hinput" }, input, sendBtn), status,
      h("div", { class: "hint", style: "font-size:11.5px" }, t("h_disclaimer"))));
  document.body.append(root); document.body.classList.add("noscroll"); document.addEventListener("keydown", onKey);
  drawSetup(); drawLog();
}

/* ---------- shell ---------- */
const TABS = [["matches", "tab_matches"], ["deadlines", "tab_deadlines"], ["landscape", "tab_landscape"], ["tracker", "tab_tracker"], ["profile", "tab_profile"], ["contribute", "tab_contribute"]];
function render() {
  document.title = "Scholarship Map";
  $("#tabs").replaceChildren(...TABS.map(([k, l]) => h("button", { class: tab === k ? "on" : "", onclick: () => { tab = k; render(); } },
    t(l), k === "tracker" && Object.keys(track).length ? " (" + Object.keys(track).length + ")" : "")));
  $("#view").replaceChildren({ matches: viewMatches, deadlines: viewDeadlines, landscape: viewLandscape, tracker: viewTracker, profile: viewProfile, contribute: viewContribute }[tab]());
  paintShell();
}
function paintShell() {
  $("#sub").textContent = t("sub") + (generated ? "  ·  " + t("built", { d: generated }) : "");
  const tb = $("#themeBtn"); if (tb) tb.textContent = document.documentElement.getAttribute("data-theme") === "dark" ? t("theme_light") : t("theme_dark");
  const lb = $("#langBtn"); if (lb) lb.textContent = t("lang_btn");
  const f = $("#foot"); if (f) { const parts = (I18N[LANG].footer).split("{gh}"); f.replaceChildren(parts[0], h("a", { href: REPO }, "GitHub"), parts[1] || "", " ", t("en_only")); }
}
function setupTheme() {
  const btn = $("#themeBtn"); if (!btn) return;
  const paint = paintShell;
  btn.addEventListener("click", () => {
    const nx = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nx); try { localStorage.setItem("sm-theme", nx); } catch (e) { } paint();
  });
  paint();
}
function setupTilt() {
  if (!matchMedia("(hover:hover) and (pointer:fine)").matches || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const v = $("#view"), cardOf = t => t.closest && t.closest(".card");
  v.addEventListener("pointermove", ev => {
    const c = cardOf(ev.target); if (!c || c.querySelector("input,select,textarea")) return;
    const r = c.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    c.style.setProperty("--ry", ((x - .5) * 3).toFixed(2) + "deg"); c.style.setProperty("--rx", ((.5 - y) * 2.2).toFixed(2) + "deg");
    c.style.setProperty("--mx", (x * 100).toFixed(1) + "%"); c.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  });
  v.addEventListener("pointerout", ev => { const c = cardOf(ev.target); if (c && !c.contains(ev.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); } });
}


function setupLang() {
  const b = $("#langBtn"); if (!b) return;
  b.addEventListener("click", () => { setLang(LANG === "de" ? "en" : "de"); render(); });
  document.documentElement.lang = LANG;
}
(async () => {
  setupTheme(); setupLang(); setupTilt();
  load();
  try {
    const j = window.__DATA__ || await (await fetch("data/scholarships.json")).json();
    schols = j.scholarships; generated = j.generated;
  } catch (e) { $("#view").textContent = t("data_load_err"); return; }
  render();
})();
