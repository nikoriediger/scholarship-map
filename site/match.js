/* Scholarship Map: pure matching logic (no DOM). Used by the site and by tests/match.test.js.
   evaluate() returns structured reasons ({k, kind, p}); app.js turns them into text in the chosen language. */
(function (root) {
  "use strict";
  const DAY = 864e5;
  const num = v => parseFloat(String(v == null ? "" : v).replace(",", "."));
  const daysLeft = (iso, now) => iso ? Math.ceil((new Date(iso + "T23:59:59") - (now || Date.now())) / DAY) : null;
  const needFlag = p => p.income === "low" || (p.exp || []).includes("need");

  function evaluate(s, p) {
    const why = []; let fit = 50, ok = true;
    const add = (k, kind, d, params) => { why.push({ k, kind, p: params || {} }); fit += d || 0; };
    const bad = (k, params) => { ok = false; add(k, "n", -60, params); };
    const exp = p.exp || [], dest = p.dest || [];

    // hard requirements: any miss makes the programme "not eligible"
    if (!s.levels.includes(p.level)) bad("w_level_no", { level: p.level }); else add("w_level_ok", "y", 5);
    const nats = s.nationality || ["any"];
    if (!(nats.includes("any") || nats.includes(p.nat) || (nats.includes("nonde") && p.nat !== "de") || (p.nat === "de" && nats.includes("eu")))) bad("w_nat_no", { req: nats.join("/") });
    const fields = s.fields || ["any"];
    if (fields.includes("any")) add("w_field_any", "y", 3);
    else if (fields.includes(p.field)) add("w_field_ok", "y", 12);
    else { ok = false; add("w_field_no", "n", -40, { fields }); }
    if (s.denomination && s.denomination.length) {
      if (s.denomination.includes(p.denom)) add("w_denom_ok", "y", 6, { d: p.denom }); else bad("w_denom_no", { list: s.denomination });
    }
    if (s.first_gen_only) { if (p.firstGen) add("w_firstgen_ok", "y", 10); else bad("w_firstgen_no"); }
    if (s.vocational_only) { if (p.vocational) add("w_voc_ok", "y", 8); else bad("w_voc_no"); }
    if (s.max_semester && p.semester > s.max_semester) bad("w_maxsem_no", { n: s.max_semester });
    if (s.state) {
      const ps = (p.state && p.state !== "none" ? p.state : "") || (p.uni === "tum" || p.uni === "bavaria" ? "bavaria" : "");   // old profiles used "uni"
      if (ps === s.state) add("w_state_ok", "y", 4, { st: s.state }); else bad("w_state_no", { st: s.state });
    }

    // grade: soft guidelines never exclude
    const g = num(p.gpa);
    if (s.min_grade != null) {
      const a = isNaN(g) ? "" : g.toFixed(1), q = { a, g: s.min_grade };
      if (isNaN(g)) add("w_grade_need", "m", 0, q);
      else if (g <= s.min_grade - 0.3) add("w_grade_clear", "y", 15, q);
      else if (g <= s.min_grade) add("w_grade_meet", "y", 8, q);
      else if (g <= s.min_grade + 0.3) add("w_grade_slight", "m", -12, q);
      else if (s.grade_soft) add("w_grade_soft", "m", -22, q);
      else bad("w_grade_no", q);
    }
    if (s.min_semester && p.semester < s.min_semester) add("w_sem", "m", -8, { n: s.min_semester });
    if (s.max_age && p.age) { if (+p.age > s.max_age) add("w_age_over", "m", -15, { n: s.max_age }); }

    // soft signals
    const vals = s.values || []; let hit = 0;
    for (const v of vals) if (exp.includes(v)) { hit++; add("w_val_hit", "y", 7, { v }); }
    if (vals.length && !hit) add("w_val_miss", "m", -4, { vals });
    if (s.need_based) { if (needFlag(p)) add("w_need_ok", "y", 10); else add("w_need_no", "m", -15); }
    if (s.lang_req === "en" && ["a2", "b1"].includes(p.english)) add("w_lang", "m", -10);
    const d = s.destination;
    const hitD = d === "global" || (d === "germany" && dest.includes("germany")) || (d === "abroad" && dest.includes("abroad")) ||
      (d === "europe" && (dest.includes("europe") || dest.includes("abroad")));
    if (hitD) add("w_dest_ok", "y", 5); else add("w_dest_no", "m", -8, { d });

    const comp = s.selectivity || 3;
    const raw = Math.round(Math.max(0, Math.min(100, fit - (comp - 1) * 7)));
    // shown score: very selective programmes are capped so colour, number and wording always agree
    const eff = Math.min(raw, comp >= 5 ? 30 : comp === 4 ? 65 : 100);
    return { s, ok, comp, fit: Math.max(0, Math.min(100, fit)), raw, eff, stars: Math.max(1, Math.round(eff / 20)), verdict: verdictOf(ok, eff, comp, raw), why };
  }

  // one scale for number, ring colour and wording: >=66 strong (green), 46-65 realistic (blue), 31-45 possible (amber), below: long shot (grey)
  function verdictOf(ok, score, comp, raw) {
    if (!ok) return { key: "v_no", tone: "no" };
    if (score >= 66) return { key: "v_strong", tone: "strong" };
    if (score >= 46) return { key: "v_real", tone: "real" };
    if (score >= 31) return { key: "v_poss", tone: "possible" };
    return { key: comp >= 5 && (raw == null ? score : raw) < 46 ? "v_vlong" : "v_long", tone: "long" };
  }

  // "start here": eligible, not a very long shot, deadline not passed; prefer fit, near deadlines and real money
  function startHere(evs, now) {
    const open = evs.filter(e => { const d = daysLeft(e.s.deadline, now); return e.ok && e.comp <= 4 && (d == null || d >= 0); });
    const score = e => { const d = daysLeft(e.s.deadline, now); return e.eff + (d != null && d <= 75 ? 6 : 0) + (/€|£|\$|CHF/.test(e.s.amount || "") ? 3 : 0) - (e.comp - 1) * 2; };
    return open.sort((a, b) => score(b) - score(a)).slice(0, 3);
  }

  function icsFor(items, opts) {
    const o = opts || {}, esc = t => String(t).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
    const stamp = (o.now != null ? new Date(o.now) : new Date()).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//scholarship-map//EN", "CALSCALE:GREGORIAN"];
    if (o.name) L.push("X-WR-CALNAME:" + esc(o.name));
    for (const s of items) {
      const d = s.deadline.replace(/-/g, "");
      L.push("BEGIN:VEVENT", "UID:" + s.id + "-" + d + "@scholarship-map", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + d,
        "SUMMARY:" + esc((o.prefix || "Deadline: ") + s.name),
        "DESCRIPTION:" + esc(((s.deadline_note || "") + " " + (/^https:/.test(s.url || "") ? s.url : "")).trim()));
      if (o.alarms) for (const t of ["-P7D", "-P1D"]) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(s.name), "TRIGGER:" + t, "END:VALARM");
      L.push("END:VEVENT");
    }
    L.push("END:VCALENDAR");
    return L.join("\r\n");
  }

  const SM = { evaluate, verdictOf, startHere, daysLeft, icsFor, needFlag };
  root.SM = SM;
  if (typeof module !== "undefined" && module.exports) module.exports = SM;
})(typeof window !== "undefined" ? window : globalThis);
