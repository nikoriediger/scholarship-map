# Scholarship file schema

One YAML file per scholarship in `data/scholarships/<id>.yml`. `scripts/build.py` enforces this.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Same as the file name, lowercase with hyphens |
| `name`, `provider` | yes | Official name and who funds or runs it |
| `destination` | yes | `germany`, `abroad`, `europe` or `global` (where you study with it) |
| `levels` | yes | Any of `bachelor`, `master`, `phd` |
| `fields` | yes | `any` or a list of `business`, `health`, `stem`, `social`, `humanities`, `law`, `arts`, `other` |
| `nationality` | yes | `any`, `de`, `eu`, `noneu` (list of allowed groups; `eu` includes German citizens) |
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
