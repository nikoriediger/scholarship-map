import json, pathlib, subprocess, sys, unittest
ROOT = pathlib.Path(__file__).resolve().parent.parent

class DataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([sys.executable, str(ROOT / "scripts" / "build.py")], capture_output=True, text=True)
        cls.build = r
        cls.items = json.loads((ROOT / "site" / "data" / "scholarships.json").read_text())["scholarships"] if r.returncode == 0 else []

    def test_build_passes(self):
        self.assertEqual(self.build.returncode, 0, self.build.stdout + self.build.stderr)

    def test_unique_ids_and_https(self):
        ids = [s["id"] for s in self.items]
        self.assertEqual(len(ids), len(set(ids)))
        for s in self.items:
            self.assertTrue(s["url"].startswith("https://"), s["id"])

    def test_verified_have_check_date(self):
        for s in self.items:
            if s["status"] == "verified":
                self.assertTrue(s.get("last_checked"), s["id"])

    def test_deadline_feed(self):
        ics = (ROOT / "site" / "deadlines.ics").read_bytes().decode()
        self.assertTrue(ics.startswith("BEGIN:VCALENDAR\r\n"))
        self.assertEqual(ics.count("BEGIN:VEVENT"), ics.count("END:VEVENT"))
        verified_dated = {s["id"] for s in self.items if s["status"] == "verified" and s.get("deadline")}
        for line in ics.split("\r\n"):
            if line.startswith("UID:"):
                self.assertIn(line[4:].split("-20")[0], verified_dated)

if __name__ == "__main__":
    unittest.main()
