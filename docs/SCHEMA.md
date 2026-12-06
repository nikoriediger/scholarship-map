# Scholarship file schema

One YAML file per scholarship in `data/scholarships/<id>.yml`. `scripts/build.py` enforces this.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Same as the file name, lowercase with hyphens |
| `name`, `provider` | yes | Official name and who funds or runs it |
| `destination` | yes | `germany`, `abroad`, `europe` or `global` (where you study with it) |
| `levels` | yes | Any of `bachelor`, `master`, `phd` |
| `fields` | yes | `any` or a list of `business`, `health`, `stem`, `social`, `humanities`, `law`, `arts`, `other` |
| `nationality` | yes | `any`, `de`, `eu`, `noneu`, `nonde` (list of allowed groups; `eu` includes German citizens; `nonde` = any citizenship except German, e.g. DAAD programmes for foreign students) |
| `min_grade` | no | Typical maximum German grade (1.0 best). With `grade_soft: true` it is informal, not a hard rule |
| `min_semester` | no | Usually applicable from this semester |
| `values` | no | What the selection committee values: `engagement`, `entrepreneurship`, `research`, `leadership`, `international`, `internship`, `sport`, `need` |
| `need_based` | no | `true` if mainly based on financial need |
| `lang_req` | no | `en` if good English is needed |
| `selectivity` | yes | 1 (easy) to 5 (very selective), your honest estimate |
| `amount`, `summary` | no | Short, factual |
| `url` | yes | Official page, https only |
| `deadline` | no | Next application deadline `YYYY-MM-DD`, or `null` |
| `deadline_note` | no | e.g. "Annual round in autumn" or "Set by your university" |
| `status` | yes | `verified` (a human checked the official page) or `unverified` |
| `last_checked` | when verified | `YYYY-MM-DD` |
| `denomination` | no | List of required affiliations, e.g. `[catholic]` (`catholic`, `protestant`, `jewish`, `muslim`, `other`) |
| `first_gen_only` | no | `true` if only for first-generation students |
| `vocational_only` | no | `true` if only for people with vocational training plus work experience |
| `max_semester` | no | Only applicable up to this semester |
| `max_age` | no | Usual age limit (lowers the score, never excludes) |
| `state` | no | `bavaria` if only for students at Bavarian universities |
| `university` | no | `tum` if run through TUM; add `university_only: true` if only TUM students can apply, otherwise it is only a note |
