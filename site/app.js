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
  return { s, ok, verdict: verdictOf(ok, eff, comp), fit: Math.max(0, Math.min(100, fit)), eff: Math.round(eff), chance, stars: Math.max(1, Math.round(eff / 20)), why, comp };
}
const ODDS = { 1: "Mostly paperwork: if you qualify, you usually get it.", 2: "Good odds if you apply carefully.", 3: "Realistic with a solid application.", 4: "Competitive: many strong applicants are rejected.", 5: "Highly competitive: even excellent applicants usually get rejected." };
function verdictOf(ok, eff, comp) {
  if (!ok) return { label: "Not eligible", tone: "no" };
  if (comp >= 5) return eff >= 46 ? { label: "Long shot", tone: "long" } : { label: "Very long shot", tone: "long" };
  if (comp === 4) return eff >= 66 ? { label: "Realistic", tone: "real" } : eff >= 46 ? { label: "Possible", tone: "possible" } : { label: "Long shot", tone: "long" };
  return eff >= 66 ? { label: "Strong fit", tone: "strong" } : eff >= 46 ? { label: "Realistic", tone: "real" } : { label: "Possible", tone: "possible" };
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
    return h("div", { class: "card" }, h("div", { class: "row" },
    h("div", { class: "score" }, h("div", { class: "ring t-" + e.verdict.tone, style: "--p:" + (e.ok ? e.eff : 0) }, h("b", {}, e.ok ? e.eff : "–")),
      h("div", { class: "vlabel t-" + e.verdict.tone }, e.verdict.label),
      h("div", { class: "stars" }, e.ok ? "★".repeat(e.stars) + "☆".repeat(5 - e.stars) : "")),
    h("div", { style: "flex:1;min-width:0" },
      h("div", { class: "title" }, linkOrText(s)),
      h("div", { class: "meta" }, [s.provider, s.amount].filter(Boolean).join(" · ")),
      h("div", { style: "margin-top:4px" }, h("span", { class: "tag" }, DESTLAB[s.destination]),
        s.levels.map(l => h("span", { class: "tag" }, LEVELS[l])), h("span", { class: "tag" }, "selectivity " + s.selectivity + "/5"), statusNode(s)),
      s.summary ? h("div", { class: "meta", style: "margin-top:4px" }, s.summary) : null,
      e.ok ? h("div", { class: "odds" }, ODDS[e.comp] || "") : null,
      dlNode(s),
      e.ok ? h("div", { class: "btnrow", style: "margin:8px 0 0" }, h("button", { class: "btn pri small", onclick: () => openHelper(s) }, "✦ Start my application")) : null,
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
  const picks = startHere(ev.filter(e => e.ok));
  if (picks.length) out.push(pickCard(picks));
  list.forEach(e => out.push(card(e)));
  return h("div", {}, out);
}

function startHere(evs) {
  const open = evs.filter(e => { const d = daysLeft(e.s.deadline); return e.comp <= 4 && (d == null || d >= 0) && e.s.status !== "x"; });
  const score = e => { const d = daysLeft(e.s.deadline); return e.eff + (d != null && d <= 75 ? 6 : 0) + (/€/.test(e.s.amount || "") ? 3 : 0) - (e.comp - 1) * 2; };
  return open.sort((a, b) => score(b) - score(a)).slice(0, 3);
}
function pickCard(picks) {
  const why = e => { const d = daysLeft(e.s.deadline); return [e.verdict.label, d != null ? "deadline in " + d + " days" : "no fixed deadline", e.s.amount].filter(Boolean).join(" · "); };
  return h("div", { class: "card pick" },
    h("div", { class: "banner" }, h("div", { class: "orb small-orb", "aria-hidden": "true" }),
      h("div", {}, h("b", {}, "Be realistic, then start anyway. "), "Most scholarship applications are rejected, even good ones, and that is normal. A few applications where you genuinely fit beat many long shots. Start with these:")),
    ...picks.map(e => h("div", { class: "pickrow" },
      h("div", { style: "min-width:0;flex:1" }, h("div", { class: "title" }, e.s.name), h("div", { class: "meta" }, why(e))),
      h("button", { class: "btn pri small", onclick: () => openHelper(e.s) }, "✦ Start my application"))));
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
        h("div", { class: "meta" }, [e.s.provider, e.verdict.label].join(" · ")), e.s.deadline_note ? h("div", { class: "hint" }, e.s.deadline_note) : null, statusNode(e.s)))));
  });
  if (!items.length) out.push(h("div", { class: "card hint" }, "No dated upcoming deadlines yet for programs you are eligible for. Dates are added as they are verified."));
  out.push(h("div", { class: "mh" }, "Rolling, unknown or passed deadlines (eligible)"));
  rolling.sort((a, b) => b.eff - a.eff).forEach(e => out.push(h("div", { class: "card" }, h("div", { class: "title" }, linkOrText(e.s)), h("div", { class: "meta" }, e.s.provider), dlNode(e.s))));
  return h("div", {}, out);
}

function viewLandscape() {
  const ev = allEvals().filter(e => e.ok);
  const W = Math.max(300, Math.min(720, ($("#view").clientWidth || 720) - 40)), H = W < 500 ? Math.round(W * 1.05) : 420, pl = 44, pb = 40, pt = 14, pr = 14, ns = "http://www.w3.org/2000/svg";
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
    dot.addEventListener("click", () => { tip.textContent = e.s.name + " · fit " + e.fit + " · " + e.verdict.label + " · " + (e.s.amount || ""); });
    svg.append(dot);
  });
  return h("div", {}, h("div", { class: "card" }, svg, tip), h("p", { class: "hint" }, "Top-left is the sweet spot: good fit, lower selectivity. Top-right is worth a strong application."));
}


/* ---------- Application helper: chat that drafts your application ----------
   Bring your own Anthropic API key. The key and your documents stay in this browser; messages go
   straight from your browser to api.anthropic.com. There is no project server and no shared key. */
const MODELS = { "claude-sonnet-5-5": "Sonnet 5.5 (balanced)", "claude-haiku-5-5": "Haiku 5.5 (cheapest)", "claude-opus-5-5": "Opus 5.5 (best writing)" };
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
    typical_min_grade: s.min_grade, values: s.values, need_based: s.need_based, amount: s.amount, summary: s.summary, deadline: s.deadline,
    deadline_note: s.deadline_note, official_url: s.url, data_status: s.status, last_checked: s.last_checked };
  return `You are "Application Helper", the writing assistant inside Scholarship Map (an open-source scholarship finder). You help ONE student apply to ONE scholarship and you draft the application together with them.

Rules:
- Use only facts from the student's profile, their documents and what they tell you in this chat. Never invent achievements, grades, quotes or experiences. If something is missing, ask a short question instead of guessing, or leave a placeholder like [add: your role and result].
- Match the programme's real selection criteria (what it values, its requirements). Say which of the student's facts support each criterion and where they are weak.
- Write in the language the student writes in (German or English). Drafts are in first person and in the student's voice: concrete, specific, no clichés. Say what length the programme usually expects.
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
  return systemPrompt(s).slice(0, 14000) + "\n\nPlease start by checking my fit and gaps for this programme, then ask me the questions you need to draft my application.";
}
function copyText(t, btn) {
  const done = () => { const o = btn.textContent; btn.textContent = "Copied ✓"; setTimeout(() => btn.textContent = o, 1600); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done));
  else fallbackCopy(t, done);
}
function fallbackCopy(t, done) {
  const ta = h("textarea", { style: "position:fixed;opacity:0" }, t); document.body.append(ta); ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { } ta.remove();
}

const QUICK = [
  ["Check my fit and gaps", "Compare my profile and documents with this programme's criteria. Where am I strong, where am I weak, and what should I do before applying?"],
  ["Checklist and timeline", "Make a checklist of everything I need to submit and a week-by-week timeline backwards from the deadline. Mark what you are unsure about so I can check the official page."],
  ["Draft motivation letter", "Draft my motivation letter. If you lack facts about me, ask me up to 5 short questions first, then write it."],
  ["Interview prep", "Prepare me for the selection interview: the 8 most likely questions for this programme, and what a strong answer would draw from my background."],
];

function openHelper(s) {
  document.getElementById("helper")?.remove();
  const msgs = chats.get(s.id) || []; chats.set(s.id, msgs);
  const log = h("div", { class: "hlog", "aria-live": "polite" });
  const input = h("textarea", { rows: 2, placeholder: "Ask anything, or tell me about yourself…" });
  const sendBtn = h("button", { class: "btn pri", type: "button" }, "Send");
  const status = h("div", { class: "hint", style: "min-height:18px" });
  const setup = h("div", { class: "hsetup" });
  const close = () => { if (helperAbort) helperAbort.abort(); document.removeEventListener("keydown", onKey); root.remove(); document.body.classList.remove("noscroll"); };
  const onKey = ev => { if (ev.key === "Escape") close(); };

  function bubble(role, text) {
    const b = h("div", { class: "msg " + role }); if (role === "assistant") b.append(renderMd(text)); else b.textContent = text; return b;
  }
  function drawLog() {
    log.replaceChildren(...(msgs.length ? msgs.map(m => bubble(m.role, m.content)) : [h("div", { class: "hint hempty" }, "Hi, I'm your Application Helper for " + s.name + ". I use your profile and the official criteria to draft with you. Pick a starting point below or just write to me.")]));
    log.scrollTop = log.scrollHeight;
  }
  function drawSetup() {
    const has = !!kv.get("sm-key");
    const key = h("input", { type: "password", placeholder: "sk-ant-…", autocomplete: "off", value: kv.get("sm-key") });
    const rem = h("input", { type: "checkbox", checked: !!localStorage.getItem("sm-key") });
    const model = h("select", { onchange: e => kv.set("sm-model", e.target.value, true) }, Object.entries(MODELS).map(([k, l]) => h("option", { value: k, selected: (kv.get("sm-model") || "claude-sonnet-5-5") === k }, l)));
    const docs = h("textarea", { rows: 5, placeholder: "Paste your CV, transcript text or notes here. Stays on this device.", oninput: e => kv.set("sm-docs", e.target.value, true) }, kv.get("sm-docs"));
    const file = h("input", { type: "file", accept: ".txt,.md,text/plain", style: "display:none", onchange: async e => { const f = e.target.files[0]; if (f) { docs.value = (docs.value ? docs.value + "\n\n" : "") + await f.text(); kv.set("sm-docs", docs.value, true); } } });
    setup.replaceChildren(
      h("details", { open: !has && !msgs.length },
        h("summary", {}, has ? "Settings: Claude, API key, my documents" : "Start here: connect your own Claude"),
        h("div", { class: "mh", style: "margin-top:4px" }, "Option 1: use your own Claude, no key needed"),
        h("p", { class: "hint" }, "Opens Claude (claude.ai) with your profile and this programme already filled in, so the chat runs on your own Claude account. The prompt goes only to the Claude you open it in, never through this project."),
        h("div", { class: "btnrow", style: "margin-top:0" },
          h("a", { class: "btn pri small", href: "https://claude.ai/new?q=" + encodeURIComponent(externalPrompt(s)), target: "_blank", rel: "noopener", style: "text-decoration:none" }, "Open in Claude"),
          h("button", { class: "btn small", type: "button", onclick: ev => copyText(externalPrompt(s), ev.target) }, "Copy prompt (for any AI)")),
        h("div", { class: "mh" }, "Option 2: chat right here with an API key"),
        h("p", { class: "hint" }, "Pay-as-you-go on your own Anthropic key, usually a few cents per application. Key, profile and documents stay in this browser; messages go directly to Anthropic, never through this project. ",
          h("a", { href: "https://console.anthropic.com/settings/keys", target: "_blank", rel: "noopener" }, "Get a key")),
        h("label", {}, "API key"), key,
        h("label", { style: "display:flex;gap:6px;align-items:center;margin:6px 0" }, rem, "Remember on this device (otherwise only until you close the tab)"),
        h("label", {}, "Model"), model,
        h("div", { class: "btnrow" }, h("button", { class: "btn", type: "button", onclick: () => { const v = key.value.trim(); if (v) kv.set("sm-key", v, rem.checked); else kv.del("sm-key"); drawSetup(); } }, "Save key"),
          has ? h("button", { class: "btn", type: "button", onclick: () => { kv.del("sm-key"); drawSetup(); } }, "Remove key") : null),
        h("label", { style: "margin-top:12px" }, "My documents (CV, transcript, notes)"), docs,
        h("div", { class: "btnrow" }, h("button", { class: "btn small", type: "button", onclick: () => file.click() }, "Load .txt / .md file"), file,
          h("button", { class: "btn small", type: "button", onclick: () => { docs.value = ""; kv.del("sm-docs"); } }, "Clear")),
        ));
  }

  async function send(text) {
    text = (text || input.value).trim(); if (!text) return;
    const key = kv.get("sm-key");
    if (!key) { status.textContent = "Add your API key under Settings, or use \"Open in Claude\" there."; setup.querySelector("details").open = true; return; }
    input.value = ""; msgs.push({ role: "user", content: text }); const reply = { role: "assistant", content: "" }; msgs.push(reply); drawLog();
    const live = log.lastChild; sendBtn.disabled = true; status.textContent = "Writing…"; helperAbort = new AbortController();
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
      if (e.name !== "AbortError") { status.textContent = "Couldn't reach Claude: " + e.message; if (!reply.content) msgs.splice(-2, 2, { role: "user", content: text }), msgs.pop(); }
    }
    sendBtn.disabled = false; helperAbort = null; drawLog();
  }
  sendBtn.addEventListener("click", () => send());
  input.addEventListener("keydown", ev => { if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) send(); });

  const root = h("div", { id: "helper", role: "dialog", "aria-modal": "true", "aria-label": "Application helper" },
    h("div", { class: "hback", onclick: close }),
    h("div", { class: "hpanel" },
      h("div", { class: "hhead" }, h("div", { class: "orb small-orb", "aria-hidden": "true" }),
        h("div", { style: "flex:1;min-width:0" }, h("div", { class: "title" }, "Application Helper"), h("div", { class: "meta" }, s.name)),
        msgs.length ? h("button", { class: "btn small", type: "button", onclick: ev => copyText(msgs.map(m => (m.role === "user" ? "You: " : "Helper: ") + m.content).join("\n\n"), ev.target) }, "Copy chat") : null,
        h("button", { class: "btn small", type: "button", "aria-label": "Close", onclick: close }, "✕")),
      setup, log,
      h("div", { class: "chips hquick" }, QUICK.map(([l, q]) => h("button", { class: "chip", type: "button", onclick: () => send(q) }, l))),
      h("div", { class: "hinput" }, input, sendBtn), status,
      h("div", { class: "hint", style: "font-size:11.5px" }, "AI-written drafts can contain mistakes. Check every fact and the official requirements, and make the text your own before you submit.")));
  document.body.append(root); document.body.classList.add("noscroll"); document.addEventListener("keydown", onKey);
  drawSetup(); drawLog();
}

const TABS = [["matches", "Matches"], ["deadlines", "Deadlines"], ["landscape", "Landscape"], ["profile", "Profile"]];
function render() {
  $("#tabs").replaceChildren(...TABS.map(([k, l]) => h("button", { class: tab === k ? "on" : "", onclick: () => { tab = k; render(); } }, l)));
  $("#view").replaceChildren({ matches: viewMatches, deadlines: viewDeadlines, landscape: viewLandscape, profile: viewProfile }[tab]());
}

function setupTheme() {
  const btn = $("#themeBtn"); if (!btn) return;
  const paint = () => { btn.textContent = document.documentElement.getAttribute("data-theme") === "dark" ? "☀ Light" : "☾ Dark"; };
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

(async () => {
  setupTheme(); setupTilt();
  load();
  try {
    const j = window.__DATA__ || await (await fetch("data/scholarships.json")).json();
    schols = j.scholarships; generated = j.generated;
    $("#sub").textContent += "  ·  Data built " + generated;
  } catch (e) { $("#view").textContent = "Could not load scholarship data."; return; }
  render();
})();
