# How the rating works

All logic is in `site/match.js` (`SM.evaluate`), covered by `tests/match.test.js`. It is deliberately simple and transparent.
Reasons are returned as keys (`w_grade_meet`, ...) and translated in `site/i18n.js`, so every rating can explain itself in English and German.

Start at 50 points, then:
- **Hard rules** make an entry "not eligible": degree level, nationality, field target, required denomination, first-generation or vocational requirement, maximum semester, Bavarian or TUM-only programmes, or a grade far above a hard minimum.
- **Soft signals** add or subtract points: grade margin (+15 clearly within, +8 meets, -12 slightly above, -22 above an informal guideline), experience matching what the provider values (+7 each), need-based programmes (+10 if you qualify, -15 if not), English level, age limit, destination preference.
- **Selectivity** subtracts 7 points per level above 1 (up to 28), because a perfect fit at Rhodes is still a long shot.
- The shown score is capped for very selective programmes (selectivity 4: max 65, selectivity 5: max 30). Number, ring colour and wording then use one scale: 66+ Strong fit (green), 46-65 Realistic (blue), 31-45 Possible (amber), below Long shot (grey). A higher score therefore never has a worse colour or label.

Informal grade guidelines (`grade_soft: true`) never exclude, they only lower the score. Unknown profile fields never exclude either.
The score is a guide for where to look first, not a prediction.

## Calibration
`tests/match.test.js` checks that scores stay in range, that very selective programmes can never read as "Strong fit", that
every reason has text in both languages, and that an excellent profile still sees honest "long shot" verdicts. If you change
weights, run `node --test tests/match.test.js` and `python -m unittest discover -s tests`.
