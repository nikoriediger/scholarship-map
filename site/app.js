"use strict";
/* Scholarship Map: all matching runs in the browser. The profile is kept in localStorage only. */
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
const FIELDS = { business: "Business / economics", health: "Medicine / health / sport", stem: "STEM / CS", social: "Social sciences", humanities: "Humanities", law: "Law", arts: "Arts / design", other: "Other" };
const LEVELS = { bachelor: "Bachelor", master: "Master", phd: "PhD" };
const NATS = { de: "German citizen", eu: "EU citizen", noneu: "Non-EU" };
const EXP = { engagement: "Volunteering / social engagement", entrepreneurship: "Startup / entrepreneurship", research: "Research experience", leadership: "Leadership roles", international: "Time abroad / international", internship: "Internships / work experience", sport: "Sport / music / culture at a high level", need: "Financial need" };
const DEST = { germany: "Study in Germany", abroad: "Study abroad", europe: "Europe" };
const DESTLAB = { germany: "Germany", abroad: "Abroad", europe: "Europe", global: "Global" };
const EMPTY = { level: "bachelor", semester: 3, field: "business", gpa: "", nat: "de", english: "c1", dest: ["germany", "abroad"], exp: [] };

let profile = { ...EMPTY }, schols = [], generated = "", tab = "matches";
const filt = { region: "all", onlyOpen: false, hideIneligible: true };
const DAY = 864e5;
const daysLeft = iso => iso ? Math.ceil((new Date(iso + "T23:59:59") - Date.now()) / DAY) : null;
const safeUrl = u => (typeof u === "string" && u.startsWith("https://")) ? u : null;

/* ---------- matching (documented in docs/MATCHING.md) ---------- */
function evaluate(s, p) {
  const why = []; let fit = 50, ok = true;
  const add = (t, kind, d) => { why.push({ t, kind }); fit += d || 0; };
  if (!s.levels.includes(p.level)) { ok = false; add("Not offered for " + LEVELS[p.level], "n", -60); } else add("Level fits", "y", 5);
  const natOk = s.nationality.includes("any") || s.nationality.includes(p.nat) || (p.nat === "de" && s.nationality.includes("eu"));
  if (!natOk) { ok = false; add("Nationality requirement: " + s.nationality.join("/"), "n", -60); }
  if (s.fields.includes("any")) add("Open to all fields", "y", 3);
  else if (s.fields.includes(p.field)) add("Your field is a target", "y", 12);
  else { ok = false; add("Targets " + s.fields.map(f => FIELDS[f] || f).join(", "), "n", -40); }
  const g = parseFloat(String(p.gpa).replace(",", "."));
  if (s.min_grade != null) {
    if (isNaN(g)) add("Needs grade ≤ " + s.min_grade + " (add yours)", "m", 0);
    else if (g <= s.min_grade - 0.3) add("Grade " + g.toFixed(1) + " is clearly within ≤ " + s.min_grade, "y", 15);
    else if (g <= s.min_grade) add("Grade " + g.toFixed(1) + " meets ≤ " + s.min_grade, "y", 8);
    else if (g <= s.min_grade + 0.3) add("Grade " + g.toFixed(1) + " slightly above ≤ " + s.min_grade, "m", -12);
    else if (s.grade_soft) add("Grade " + g.toFixed(1) + " is above the usual ≤ " + s.min_grade + " (informal, not a hard rule)", "m", -22);
    else { ok = false; add("Grade " + g.toFixed(1) + " above ≤ " + s.min_grade, "n", -35); }
  }
  if (s.min_semester && p.semester < s.min_semester) add("Usually from semester " + s.min_semester, "m", -8);
  const vals = s.values || []; let hit = 0;
  for (const v of vals) if (p.exp.includes(v)) { hit++; add("Matches what they value: " + EXP[v], "y", 7); }
  if (vals.length && !hit) add("Values " + vals.map(v => (EXP[v] || v).toLowerCase()).join(", ") + ", not in your profile", "m", -4);
  if (s.need_based) { if (p.exp.includes("need")) add("Need-based and you flagged need", "y", 10); else add("Need-based", "m", -15); }
  if (s.lang_req === "en" && ["a2", "b1"].includes(p.english)) add("Needs good English", "m", -10);
  const d = s.destination;
  const hitD = d === "global" || (d === "germany" && p.dest.includes("germany")) || (d === "abroad" && p.dest.includes("abroad")) ||
    (d === "europe" && (p.dest.includes("europe") || p.dest.includes("abroad")));
  if (hitD) add("Matches where you want to study", "y", 5); else add("Destination: " + DESTLAB[d], "m", -8);
  const comp = s.selectivity || 3;
  const eff = Math.max(0, Math.min(100, fit - (comp - 1) * 7));
  const chance = !ok ? "No" : eff >= 66 ? "High" : eff >= 46 ? "Medium" : "Low";
  return { s, ok, fit: Math.max(0, Math.min(100, fit)), eff: Math.round(eff), chance, stars: Math.max(1, Math.round(eff / 20)), why, comp };
}
const allEvals = () => schols.map(s => evaluate(s, profile));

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
  try { const v = JSON.parse(localStorage.getItem("sm-profile") || "null"); if (v) profile = { ...EMPTY, ...v }; } catch (e) { } }
function save() { try { localStorage.setItem("sm-profile", JSON.stringify(profile)); } catch (e) { } }
function setP(k, v, rerender) { profile[k] = v; save(); if (rerender) render(); }

/* ---------- views ---------- */
function chipGroup(map, key, multi) {
  return h("div", { class: "chips" }, Object.entries(map).map(([k, lab]) => {
    const on = multi ? profile[key].includes(k) : profile[key] === k;
    return h("button", { class: "chip" + (on ? " on" : ""), type: "button", onclick: () => {
      if (multi) { const a = profile[key]; setP(key, a.includes(k) ? a.filter(x => x !== k) : [...a, k], true); } else setP(key, k, true);
    } }, lab);
  }));
}
const sel = (map, key) => h("select", { onchange: e => setP(key, e.target.value, true) },
  Object.entries(map).map(([k, l]) => h("option", { value: k, selected: String(profile[key]) === k }, l)));
const field = (lab, node) => h("div", {}, h("label", {}, lab), node);

function viewProfile() {
  const gpa = h("input", { type: "text", inputmode: "decimal", placeholder: "e.g. 1.7", value: profile.gpa, oninput: e => setP("gpa", e.target.value) });
  const sem = h("input", { type: "number", min: 1, max: 20, value: profile.semester, oninput: e => setP("semester", +e.target.value || 1) });
  const imp = h("input", { type: "file", accept: "application/json", class: "hide-input", style: "display:none", onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const v = JSON.parse(await f.text()); profile = { ...EMPTY, ...v }; save(); render(); } catch (err) { alert("Not a valid profile file"); }
  } });
  return h("div", {},
    h("div", { class: "card" },
      h("div", { class: "grid" },
        field("Degree you are applying for", sel(LEVELS, "level")),
        field("Current semester", sem),
        field("Field", sel(FIELDS, "field")),
        field("Average grade (German scale, 1.0 = best)", gpa),
        field("Citizenship", sel(NATS, "nat")),
        field("English level", sel({ a2: "A2", b1: "B1", b2: "B2", c1: "C1", c2: "C2 / native" }, "english"))),
      h("div", { class: "mh" }, "Where do you want to study?"), chipGroup(DEST, "dest", true),
      h("div", { class: "mh" }, "Experience and background"), chipGroup(EXP, "exp", true),
      h("p", { class: "hint" }, "Stored only in this browser (localStorage). Nothing is sent anywhere."),
      h("div", { class: "btnrow" },
        h("button", { class: "btn", onclick: () => {
          const a = h("a", { href: "data:application/json," + encodeURIComponent(JSON.stringify(profile, null, 2)), download: "scholarship-profile.json" });
          document.body.append(a); a.click(); a.remove();
        } }, "Export profile"),
        h("button", { class: "btn", onclick: () => imp.click() }, "Import profile"), imp,
        h("button", { class: "btn", onclick: () => { if (confirm("Clear your profile?")) { profile = { ...EMPTY }; save(); render(); } } }, "Clear"))),
    h("button", { class: "btn pri", onclick: () => { tab = "matches"; render(); } }, "See my matches →"));
}

function dlNode(s) {
  const d = daysLeft(s.deadline), parts = [];
  if (s.deadline) {
    if (d >= 0) parts.push(h("span", { class: d <= 14 ? "urgent" : d <= 45 ? "soon" : "" }, "Deadline " + s.deadline + " (" + d + " days)"));
    else parts.push(h("span", { class: "hint" }, "Last deadline " + s.deadline + " passed"));
  } else parts.push(h("span", { class: "hint" }, "Deadline: see note"));
  if (s.deadline_note) parts.push(h("span", { class: "hint" }, " · " + s.deadline_note));
  return h("div", { class: "dl" }, parts);
}
const statusNode = s => h("span", { class: "tag" + (s.status === "verified" ? " ok" : "") }, s.status === "verified" ? "✓ verified " + (s.last_checked || "") : "unverified, check the site");
const linkOrText = s => safeUrl(s.url) ? h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name) : s.name;

function card(e) {
  const s = e.s;
  const col = e.chance === "High" ? "var(--ok)" : e.chance === "Medium" ? "var(--warn)" : e.chance === "Low" ? "var(--bad)" : "var(--mut)";
  return h("div", { class: "card" }, h("div", { class: "row" },
    h("div", { class: "score" }, h("div", { class: "ring", style: "--p:" + (e.ok ? e.eff : 0) + ";--c:" + col }, h("b", {}, e.ok ? e.eff : "–")),
      h("div", { class: "hint" }, e.ok ? e.chance + " chance" : "not eligible"),
      h("div", { class: "stars" }, e.ok ? "★".repeat(e.stars) + "☆".repeat(5 - e.stars) : "")),
    h("div", { style: "flex:1;min-width:0" },
      h("div", { class: "title" }, linkOrText(s)),
      h("div", { class: "meta" }, [s.provider, s.amount].filter(Boolean).join(" · ")),
      h("div", { style: "margin-top:4px" }, h("span", { class: "tag" }, DESTLAB[s.destination]),
        s.levels.map(l => h("span", { class: "tag" }, LEVELS[l])), h("span", { class: "tag" }, "selectivity " + s.selectivity + "/5"), statusNode(s)),
      s.summary ? h("div", { class: "meta", style: "margin-top:4px" }, s.summary) : null,
      dlNode(s),
      h("div", { class: "why" }, e.why.map(w => h("div", { class: w.kind }, (w.kind === "y" ? "＋ " : w.kind === "n" ? "− " : "○ ") + w.t))))));
}

function viewMatches() {
  const ev = allEvals().filter(e => filt.region === "all" || e.s.destination === filt.region);
  let list = ev.filter(e => !filt.hideIneligible || e.ok);
  if (filt.onlyOpen) list = list.filter(e => { const d = daysLeft(e.s.deadline); return d == null || d >= 0; });
  list.sort((a, b) => (b.ok - a.ok) || (b.eff - a.eff));
  const out = [h("div", { class: "flt" },
    h("select", { onchange: e => { filt.region = e.target.value; render(); } },
      [["all", "All destinations"], ["germany", "Germany"], ["abroad", "Abroad"], ["europe", "Europe"], ["global", "Global"]].map(([k, l]) => h("option", { value: k, selected: filt.region === k }, l))),
    h("label", { style: "display:inline-flex;gap:5px;align-items:center;margin:0" }, h("input", { type: "checkbox", style: "width:auto", checked: filt.onlyOpen, onchange: e => { filt.onlyOpen = e.target.checked; render(); } }), "Hide passed deadlines"),
    h("label", { style: "display:inline-flex;gap:5px;align-items:center;margin:0" }, h("input", { type: "checkbox", style: "width:auto", checked: filt.hideIneligible, onchange: e => { filt.hideIneligible = e.target.checked; render(); } }), "Hide not eligible"),
    h("span", { class: "hint" }, list.length + " of " + schols.length + " programs"))];
  if (isNaN(parseFloat(String(profile.gpa).replace(",", "."))))
    out.push(h("div", { class: "card hint" }, "Tip: add your average grade in the Profile tab for sharper ratings."));
  list.forEach(e => out.push(card(e)));
  return h("div", {}, out);
}

function icsFor(items) {
  const esc = t => String(t).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//scholarship-map//EN"];
  for (const e of items) {
    const d = e.s.deadline.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", "UID:" + e.s.id + "-" + d + "@scholarship-map", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;VALUE=DATE:" + d, "SUMMARY:" + esc("Deadline: " + e.s.name), "DESCRIPTION:" + esc((e.s.deadline_note || "") + " " + (safeUrl(e.s.url) || "")), "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function viewDeadlines() {
  const evs = allEvals().filter(e => e.ok);
  const items = evs.filter(e => e.s.deadline && daysLeft(e.s.deadline) >= 0).sort((a, b) => a.s.deadline.localeCompare(b.s.deadline));
  const rolling = evs.filter(e => !e.s.deadline || daysLeft(e.s.deadline) < 0);
  const out = []; let cur = "";
  if (items.length) out.push(h("button", { class: "btn", onclick: () => {
    const a = h("a", { href: "data:text/calendar;charset=utf-8," + encodeURIComponent(icsFor(items)), download: "scholarship-deadlines.ics" });
    document.body.append(a); a.click(); a.remove();
  } }, "Add deadlines to my calendar (.ics)"));
  items.forEach(e => {
    const m = e.s.deadline.slice(0, 7);
    if (m !== cur) { cur = m; out.push(h("div", { class: "mh" }, new Date(m + "-01T12:00").toLocaleDateString("en", { month: "long", year: "numeric" }))); }
    out.push(h("div", { class: "card" }, h("div", { class: "row" },
      h("div", { class: "score date" }, h("b", {}, e.s.deadline.slice(8)), h("div", { class: "hint" }, daysLeft(e.s.deadline) + " days")),
      h("div", { style: "flex:1" }, h("div", { class: "title" }, linkOrText(e.s)),
        h("div", { class: "meta" }, [e.s.provider, e.chance + " chance"].join(" · ")), e.s.deadline_note ? h("div", { class: "hint" }, e.s.deadline_note) : null, statusNode(e.s)))));
  });
  if (!items.length) out.push(h("div", { class: "card hint" }, "No dated upcoming deadlines yet for programs you are eligible for. Dates are added as they are verified."));
  out.push(h("div", { class: "mh" }, "Rolling, unknown or passed deadlines (eligible)"));
  rolling.sort((a, b) => b.eff - a.eff).forEach(e => out.push(h("div", { class: "card" }, h("div", { class: "title" }, linkOrText(e.s)), h("div", { class: "meta" }, e.s.provider), dlNode(e.s))));
  return h("div", {}, out);
}

function viewLandscape() {
  const ev = allEvals().filter(e => e.ok);
  const W = 720, H = 420, pl = 50, pb = 40, pt = 14, pr = 14, ns = "http://www.w3.org/2000/svg";
  const mk = (t, a, txt) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(a || {})) e.setAttribute(k, v); if (txt != null) e.textContent = txt; return e; };
  const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", role: "img", "aria-label": "Scholarship landscape: fit versus selectivity" });
  const x = c => pl + (c - 1) / 4 * (W - pl - pr), y = f => H - pb - f / 100 * (H - pb - pt);
  [0, 25, 50, 75, 100].forEach(f => svg.append(mk("line", { x1: pl, x2: W - pr, y1: y(f), y2: y(f), stroke: "var(--line)" }), mk("text", { x: pl - 8, y: y(f) + 4, "text-anchor": "end" }, f)));
  [1, 2, 3, 4, 5].forEach(c => svg.append(mk("text", { x: x(c), y: H - pb + 16, "text-anchor": "middle" }, c)));
  svg.append(mk("text", { x: W / 2, y: H - 6, "text-anchor": "middle" }, "Selectivity (5 = very hard to get)"), mk("text", { x: 12, y: H / 2, transform: `rotate(-90 12 ${H / 2})`, "text-anchor": "middle" }, "Your fit"));
  const colr = { germany: "#1f5eff", abroad: "#e0563a", europe: "#8a5cf6", global: "#1a9d6b" };
  const tip = h("div", { class: "hint", style: "min-height:20px;margin-top:6px" }, "Tap a dot for details. Blue = Germany, orange = abroad, purple = Europe, green = global.");
  const seen = {};
  ev.forEach(e => {
    const k = e.comp + "-" + Math.round(e.fit / 12); seen[k] = (seen[k] || 0) + 1;
    const dot = mk("circle", { cx: x(e.comp) + ((seen[k] - 1) % 5 * 9 - 18), cy: y(e.fit), r: 8, fill: colr[e.s.destination] || "#888", "fill-opacity": .75, stroke: "var(--card)", style: "cursor:pointer" });
    dot.addEventListener("click", () => { tip.textContent = e.s.name + " · fit " + e.fit + " · " + e.chance + " chance · " + (e.s.amount || ""); });
    svg.append(dot);
  });
  return h("div", {}, h("div", { class: "card" }, svg, tip), h("p", { class: "hint" }, "Top-left is the sweet spot: good fit, lower selectivity. Top-right is worth a strong application."));
}

const TABS = [["matches", "Matches"], ["deadlines", "Deadlines"], ["landscape", "Landscape"], ["profile", "Profile"]];
function render() {
  $("#tabs").replaceChildren(...TABS.map(([k, l]) => h("button", { class: tab === k ? "on" : "", onclick: () => { tab = k; render(); } }, l)));
  $("#view").replaceChildren({ matches: viewMatches, deadlines: viewDeadlines, landscape: viewLandscape, profile: viewProfile }[tab]());
}

(async () => {
  load();
  try {
    const j = window.__DATA__ || await (await fetch("data/scholarships.json")).json();
    schols = j.scholarships; generated = j.generated;
    $("#sub").textContent += "  ·  Data built " + generated;
  } catch (e) { $("#view").textContent = "Could not load scholarship data."; return; }
  render();
})();
