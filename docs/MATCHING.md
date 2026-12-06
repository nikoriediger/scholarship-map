# How the rating works

All logic is in `site/app.js` (`evaluate`). It is deliberately simple and transparent.

Start at 50 points, then:
- **Hard rules** make an entry "not eligible": wrong degree level, nationality, field target, or a grade far above a hard minimum.
- **Soft signals** add or subtract points: grade margin, your experience matching what the provider values, need-based programs, English level, destination preference.
- **Selectivity** subtracts up to 28 points, because a perfect fit at Rhodes is still a long shot.
- The result becomes a 0-100 score, 1-5 stars and a High / Medium / Low chance.

Informal grade guidelines (`grade_soft: true`) never exclude, they only lower the score. The score is a
guide for where to look first, not a prediction.
