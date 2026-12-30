#!/usr/bin/env python3
"""Opens the built pages in a real browser (headless Chrome or Chromium) and checks what is drawn.

Run:  python3 tests/test_page.py        (standard library only)

The browser is looked for in the usual places, or named in the CHROME environment variable. Without
one the checks are skipped, unless REQUIRE_BROWSER is set, as it is in the automatic test runs.
"""
import functools
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLE = os.path.join(ROOT, "sample", "records-map.sample.json")


def find_browser():
    mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    names = [os.environ.get("CHROME"), "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", mac]
    return next((p for p in (shutil.which(n) for n in names if n) if p), None)


BROWSER = find_browser()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@unittest.skipUnless(BROWSER or os.environ.get("REQUIRE_BROWSER"), "no Chrome or Chromium found")
class Page(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert BROWSER, "REQUIRE_BROWSER is set and no Chrome or Chromium was found"
        cls.tmp = tempfile.TemporaryDirectory()
        with open(SAMPLE, encoding="utf-8") as f:
            cls.data = json.load(f)
        cls.out = cls.build("sample", cls.data)
        handler = functools.partial(Quiet, directory=cls.out)
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        try:
            cls.tmp.cleanup()
        except OSError:  # the browser may still be writing to its profile folder
            shutil.rmtree(cls.tmp.name, ignore_errors=True)

    @classmethod
    def build(cls, name, data):
        src, out = os.path.join(cls.tmp.name, name + ".json"), os.path.join(cls.tmp.name, name)
        with open(src, "w", encoding="utf-8") as f:
            json.dump(data, f)
        subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build.py"), src, "--out", out],
                       check=True, capture_output=True)
        return out

    def open(self, address):
        """The page as the browser drew it. Fails if the page reported an error."""
        args = [BROWSER, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                "--user-data-dir=" + os.path.join(self.tmp.name, "profile"), "--virtual-time-budget=5000",
                "--window-size=1200,1000", "--enable-logging=stderr", "--dump-dom"]
        if os.environ.get("CI"):
            args.append("--no-sandbox")
        p = subprocess.run(args + [address], capture_output=True, timeout=60)
        dom, log = p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")
        noise = [line for line in log.splitlines() if "CONSOLE" in line and "favicon" not in line]
        self.assertEqual(noise, [], "the page wrote to the console")
        # the inlined script and data are not what was drawn
        return re.sub(r"(?s)<script.*?</script>|<style.*?</style>", "", dom)

    def single(self, link="", out=None):
        return self.open("file://" + os.path.join(out or self.out, "records-map.single.html") + link)

    def dots(self, dom):
        return len(re.findall(r'class="rm-dot[" ]', dom))

    def test_single_file(self):
        dom = self.single()
        self.assertEqual(self.dots(dom), len(self.data["places"]))
        self.assertIn(self.data["site"]["title"], dom)

    def test_website_build_under_its_security_policy(self):
        dom = self.open(f"http://127.0.0.1:{self.server.server_address[1]}/index.html")
        self.assertIn("Content-Security-Policy", dom)
        self.assertEqual(self.dots(dom), len(self.data["places"]))

    def test_link_to_a_place(self):
        place = next(p for p in self.data["places"] if any("from" in r for r in p["records"]))
        dom = self.single("#place=" + place["id"])
        self.assertRegex(dom, r'<h[1-6][^>]*>\s*' + re.escape(place["name"]))
        dated = [r for r in place["records"] if "from" in r]
        self.assertEqual(len(re.findall(r'class="rm-seg[" ]', dom)), len(dated))

    def test_link_to_a_person(self):
        person = self.data["people"][0]
        dom = self.single("#person=" + person["id"])
        self.assertRegex(dom, r'<h[1-6][^>]*>\s*' + re.escape(person["name"]))

    def test_a_person_with_hundreds_of_places(self):
        places = [{"id": f"p{i}", "name": f"Place {i}", "lat": 45 + i % 20, "lon": 10 + i % 30,
                   "records": [{"type": "births", "from": 1800, "to": 1900, "access": "scans"}]} for i in range(300)]
        events = [{"type": "residence", "date": str(1800 + i % 100), "place": f"p{i}"} for i in range(300)]
        out = self.build("busy", {"schema_version": "1.0", "places": places,
                                  "people": [{"id": "x", "name": "Wanderer", "events": events}]})
        dom = self.single("#person=x", out)
        self.assertRegex(dom, r'<h[1-6][^>]*>\s*Wanderer')
        self.assertEqual(len(re.findall(r'class="rm-tlsvg[" ]', dom)), 24)
        self.assertIn("More places tied to this person", dom)
        self.assertLess(len(dom), 3_000_000)

    def test_data_cannot_become_markup(self):
        bad = '<img src="x" onerror="document.body.id=\'taken\'">'
        out = self.build("hostile", {
            "schema_version": "1.0", "site": {"title": bad},
            "places": [{"id": "a", "name": bad, "lat": 49.8, "lon": 24, "notes": bad, "records": [
                {"type": "births", "from": 1850, "access": "scans", "title": bad, "repository": bad, "notes": bad}]}],
            "people": [{"id": "p", "name": bad, "events": [{"type": "birth", "date": "1850", "place": "a", "notes": bad}]}]})
        for link in ("", "#place=a", "#person=p"):
            dom = self.single(link, out)
            self.assertNotIn("<img", dom)
            self.assertNotIn('id="taken"', dom)
            self.assertIn("&lt;img", dom)


if __name__ == "__main__":
    unittest.main()
