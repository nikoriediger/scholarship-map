const test = require("node:test"), assert = require("node:assert");
const SM = require("../site/match.js"), { I18N } = require("../site/i18n.js");
const fs = require("fs"), path = require("path");
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "../site/data/scholarships.json"), "utf8")).scholarships;
const P = { level: "bachelor", semester: 3, field: "business", gpa: "1.7", nat: "de", english: "c1", dest: ["germany", "abroad"], exp: ["engagement"], state: "bavaria", income: "unknown", denom: "none" };
const S = o => ({ id: "x", name: "X", levels: ["bachelor"], nationality: ["any"], fields: ["any"], destination: "germany", selectivity: 3, ...o });

test("hard requirements make a programme not eligible", () => {
  assert.equal(SM.evaluate(S({ levels: ["phd"] }), P).ok, false);
  assert.equal(SM.evaluate(S({ nationality: ["noneu"] }), P).ok, false);
  assert.equal(SM.evaluate(S({ fields: ["law"] }), P).ok, false);
  assert.equal(SM.evaluate(S({ denomination: ["jewish"] }), P).ok, false);
  assert.equal(SM.evaluate(S({ denomination: ["jewish"] }), { ...P, denom: "jewish" }).ok, true);
  assert.equal(SM.evaluate(S({ first_gen_only: true }), P).ok, false);
  assert.equal(SM.evaluate(S({ first_gen_only: true }), { ...P, firstGen: true }).ok, true);
  assert.equal(SM.evaluate(S({ state: "bavaria" }), { ...P, state: "berlin" }).ok, false);
  assert.equal(SM.evaluate(S({ state: "bavaria" }), P).ok, true);
  assert.equal(SM.evaluate(S({ max_semester: 2 }), P).ok, false);
});
test("nonde means any citizenship except German", () => {
  assert.equal(SM.evaluate(S({ nationality: ["nonde"] }), P).ok, false);
  assert.equal(SM.evaluate(S({ nationality: ["nonde"] }), { ...P, nat: "eu" }).ok, true);
  assert.equal(SM.evaluate(S({ nationality: ["nonde"] }), { ...P, nat: "noneu" }).ok, true);
});
test("grade: hard limit excludes, soft guideline does not", () => {
  assert.equal(SM.evaluate(S({ min_grade: 1.0 }), P).ok, false);
  assert.equal(SM.evaluate(S({ min_grade: 1.0, grade_soft: true }), P).ok, true);
  assert.equal(SM.evaluate(S({ min_grade: 1.0 }), { ...P, gpa: "" }).ok, true);
  assert.equal(SM.evaluate(S({ min_grade: 1.5 }), { ...P, gpa: "1,7" }).ok, true);
});
test("honest wording: very selective programmes are never better than long shot", () => {
  for (const eff of [0, 50, 100]) assert.ok(["v_long", "v_vlong"].includes(SM.verdictOf(true, eff, 5).key));
  assert.equal(SM.verdictOf(false, 100, 1).key, "v_no");
  assert.equal(SM.verdictOf(true, 90, 2).key, "v_strong");
});
test("scores stay within 0..100 and monotonic in selectivity", () => {
  for (const s of data) { const e = SM.evaluate(s, P); assert.ok(e.eff >= 0 && e.eff <= 100 && e.fit >= 0 && e.fit <= 100, s.id); }
  assert.ok(SM.evaluate(S({ selectivity: 1 }), P).eff > SM.evaluate(S({ selectivity: 5 }), P).eff);
});
test("every reason and verdict key has English and German text", () => {
  const keys = new Set();
  for (const s of data) for (const p of [P, { ...P, level: "phd", nat: "noneu", gpa: "3.5", firstGen: true, vocational: true, denom: "catholic", state: "none", age: 30 }])
    { const e = SM.evaluate(s, p); keys.add(e.verdict.key); e.why.forEach(w => keys.add(w.k)); }
  for (const k of keys) for (const l of ["en", "de"]) assert.ok(I18N[l][k], l + " missing " + k);
  assert.deepEqual(Object.keys(I18N.en).sort(), Object.keys(I18N.de).sort());
});
test("startHere picks at most 3 eligible programmes without long shots", () => {
  const picks = SM.startHere(data.map(s => SM.evaluate(s, P)));
  assert.ok(picks.length <= 3); picks.forEach(e => { assert.ok(e.ok && e.comp <= 4); });
});
test("ics output is valid and escapes text", () => {
  const ics = SM.icsFor([S({ id: "a", name: "A, B; C", deadline: "2027-03-01" })], { alarms: true, now: 0 });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.match(ics, /DTSTART;VALUE=DATE:20270301/);
  assert.match(ics, /SUMMARY:Deadline: A\\, B\\\; C/); assert.match(ics, /TRIGGER:-P7D/); assert.ok(ics.endsWith("END:VCALENDAR"));
});
test("calibration: an excellent, engaged TUM student sees honest, varied verdicts", () => {
  const ev = data.map(s => SM.evaluate(s, { ...P, gpa: "1.3", exp: ["engagement", "leadership", "research"] })).filter(e => e.ok);
  const c = {}; ev.forEach(e => c[e.verdict.key] = (c[e.verdict.key] || 0) + 1);
  assert.ok(ev.length > 15); assert.ok((c.v_long || 0) + (c.v_vlong || 0) > 0, "some long shots exist");
  assert.ok(!ev.some(e => e.comp >= 5 && ["v_strong", "v_real"].includes(e.verdict.key)));
});
