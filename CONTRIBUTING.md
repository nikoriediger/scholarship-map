# Contributing

The most useful contribution is a correct, sourced scholarship entry.

1. Copy a file in `data/scholarships/` (the file name must equal the `id`).
2. Fill in the fields, see [docs/SCHEMA.md](docs/SCHEMA.md). Use the **official** provider URL.
3. Run `python scripts/build.py`. It validates your file and tells you what is wrong.
4. If you checked the official page yourself, set `status: verified` and `last_checked` to today.
   Otherwise leave `status: unverified`.
5. Open a pull request. Say where you found the deadline.

Rules: no personal data, no affiliate or tracking links, no entries that charge applicants.
Changes proposed by the weekly bot are reviewed like any other pull request.
