# Scholarship Map

An open-source scholarship finder with a focus on **Germany**, plus international options.
Enter your profile (degree, field, grades, citizenship, experience) and get ranked matches,
deadlines and a map of where you have the best chances.

- **Private by design:** matching runs entirely in your browser. Your profile never leaves your device.
- **Open data:** every scholarship is one small YAML file in [`data/scholarships/`](data/scholarships). Fix or add one with a pull request.
- **Stays current cheaply:** a weekly GitHub Action fetches each official page and compares a hash. A language model is only called for pages that **changed**, and it only proposes a pull request that a human reviews.

> Status: early. Most entries are still `unverified` and have no confirmed deadline. Always check the official page.

## Run locally

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/build.py          # validates data, writes site/data/scholarships.json
python3 -m http.server -d site 8000        # open http://localhost:8000
```

## Contribute a scholarship

Copy an existing file in `data/scholarships/`, change the fields, run `scripts/build.py`
(it validates everything) and open a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) and
[docs/SCHEMA.md](docs/SCHEMA.md).

## How ratings work

See [docs/MATCHING.md](docs/MATCHING.md). The rating is transparent and rule based: each card shows
exactly why it scored the way it did.

## License

Code: [MIT](LICENSE). Data in `data/`: [CC BY 4.0](DATA-LICENSE.md).
