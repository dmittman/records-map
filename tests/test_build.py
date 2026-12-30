#!/usr/bin/env python3
"""Checks of the build script and the validator against hostile or broken data files.

Run:  python3 tests/test_build.py        (standard library only; builds into a temporary folder)
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import build  # noqa: E402
import validate  # noqa: E402

PLACE = {"id": "a", "name": "A", "lat": 49.84, "lon": 24.03, "records": []}


def run_build(data, *flags, raw=None):
    """Build `data` (or the literal text `raw`) into a temporary folder. Returns (exit status, output, files)."""
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "data.json")
        with open(src, "w", encoding="utf-8") as f:
            f.write(raw if raw is not None else json.dumps(data, ensure_ascii=False))
        out = os.path.join(tmp, "out")
        p = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "scripts", "build.py"), src, "--out", out, *flags],
                           capture_output=True, text=True)
        files = {}
        if os.path.isdir(out):
            for name in os.listdir(out):
                with open(os.path.join(out, name), encoding="utf-8") as f:
                    files[name] = f.read()
        return p.returncode, p.stdout + p.stderr, files


def inline_json(page):
    """The text of the data element of a single-file page, and the page without it."""
    m = re.search(r'<script type="application/json">(.*?)</script>', page, re.S)
    assert m, "no data element"
    return m.group(1), page[:m.start(1)] + page[m.end(1):]


class TemplateTokens(unittest.TestCase):
    """H1: a template token inside the data must stay data."""

    def test_token_in_data_is_not_expanded(self):
        payload = "{{JS}}<img src=x onerror=window.__pwn=1>{{CSS}}{{CONTAINER}}{{TITLE}}{{META}}{{LANG}}"
        data = {"schema_version": "1.0", "site": {"title": "T {{JS}}", "intro": payload}, "places": [PLACE]}
        status, out, files = run_build(data)
        self.assertEqual(status, 0, out)
        page = files["records-map.single.html"]
        text, rest = inline_json(page)
        # the data element is valid JSON and gives back exactly what went in
        self.assertEqual(json.loads(text), data)
        # the payload is nowhere outside the data element, and inside it only in escaped form
        self.assertNotIn("onerror", rest)
        self.assertNotIn("<img", page)
        self.assertNotIn("<", text)
        self.assertIn("\\u003cimg src=x onerror=window.__pwn=1\\u003e", text)
        # the script was put in once, the styles once, and no token was expanded inside the data
        self.assertEqual(page.count("var BASEMAP ="), 1)
        self.assertEqual(page.count("<style>"), 1)
        self.assertEqual(len(re.findall(r"<script\b", page)), 2)
        self.assertEqual(len(re.findall(r"</script", page, re.I)), 2)
        self.assertIn("<title>T {{JS}}</title>", page)
        # the loader page carries no data at all
        self.assertNotIn("onerror", files["index.html"])
        self.assertIn("<title>T {{JS}}</title>", files["index.html"])

    def test_fill_is_one_pass(self):
        page = "<a>{{TITLE}}</a><b>{{JS}}</b><c>{{OTHER}}</c>"
        self.assertEqual(build.fill_template(page, {"TITLE": "{{JS}}", "JS": "{{TITLE}}"}),
                         "<a>{{JS}}</a><b>{{TITLE}}</b><c>{{OTHER}}</c>")


class InlineJson(unittest.TestCase):
    """M2: any text in the data must leave the single file parseable."""

    def test_comment_and_script_text_in_data(self):
        nasty = 'A <!-- b --> </script><script>window.__pwn=2</script> <![CDATA[ & \u2028 \u2029 </SCRIPT '
        data = {"schema_version": "1.0", "places": [dict(PLACE, name=nasty, notes=nasty)]}
        status, out, files = run_build(data)
        self.assertEqual(status, 0, out)
        page = files["records-map.single.html"]
        text, rest = inline_json(page)
        self.assertEqual(json.loads(text), data)
        for bad in ("<", ">", "&", "\u2028", "\u2029", "\\!"):
            self.assertNotIn(bad, text)
        self.assertNotIn("__pwn", rest)
        self.assertEqual(json.loads(files["records-map.json"]), data)

    def test_escape_is_legal_json(self):
        for s in ["<!--", "</script>", "<\\/", "a\\\\<b", "\u2028", "&amp;", "\\u003c"]:
            self.assertEqual(json.loads(build.json_for_script(json.dumps(s, ensure_ascii=False))), s)

    def test_own_script_is_refused_if_it_cannot_be_inlined(self):
        with self.assertRaises(ValueError):
            build.js_for_script("var a = '<!-- x';")
        self.assertEqual(build.js_for_script("var a = '</div>';"), "var a = '<\\/div>';")


class StrictJson(unittest.TestCase):
    """L2: NaN and Infinity are not JSON."""

    RAW = '{"schema_version":"1.0","places":[{"id":"a","name":"A","lat":NaN,"lon":1e999,"records":[]}]}'

    def test_build_refuses_nan(self):
        for flags in ((), ("--no-validate",)):
            status, out, files = run_build(None, *flags, raw=self.RAW)
            self.assertEqual(status, 2, out)
            self.assertIn("ERROR", out)
            self.assertNotIn("Traceback", out)
            self.assertEqual(files, {})

    def test_build_refuses_infinity_from_a_huge_number(self):
        raw = '{"schema_version":"1.0","places":[{"id":"a","name":"A","lat":49,"lon":1e999,"records":[]}]}'
        status, out, files = run_build(None, "--no-validate", raw=raw)
        self.assertEqual(status, 2, out)
        self.assertNotIn("Traceback", out)
        self.assertEqual(files, {})

    def test_validator_refuses_nan(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, "d.json")
            with open(src, "w", encoding="utf-8") as f:
                f.write(self.RAW)
            p = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "scripts", "validate.py"), src], capture_output=True, text=True)
            self.assertEqual(p.returncode, 2)
            self.assertNotIn("Traceback", p.stdout + p.stderr)


class ValidatorRules(unittest.TestCase):
    def errors(self, data):
        return validate.validate(data).errors

    def test_urls(self):
        """M1: what a browser would read as another scheme or another site is an error."""
        bad = ["java\tscript:alert(1)", "java\nscript:alert(1)", "\u0001javascript:alert(1)", " javascript:alert(1)",
               "\\\\evil.example/x", "/\\evil.example/y", "//evil.example/z", "javascript:alert(1)", "data:text/html,x",
               "JaVaScRiPt:alert(1)", "vbscript:x", "https://ok.example/a b", "http:evil.example"]
        good = ["https://ok.example/a?b=c#d", "http://ok.example/", "mailto:someone@example.org", "pages/a.html", "/a/b.html", "../x"]
        for u in bad:
            data = {"schema_version": "1.0", "places": [dict(PLACE, links=[u], records=[{"type": "births", "access": "index", "url": u, "urls": [{"url": u}]}])]}
            self.assertEqual(len(self.errors(data)), 3, u)
        for u in good:
            data = {"schema_version": "1.0", "places": [dict(PLACE, links=[u], records=[{"type": "births", "access": "index", "url": u}])]}
            self.assertEqual(self.errors(data), [], u)

    def test_prototype_names_are_not_access_categories(self):
        """L1: names that every JavaScript object answers to are not categories, ids or types here."""
        for name in ("constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"):
            data = {"schema_version": "1.0", "places": [dict(PLACE, records=[{"type": "births", "access": name}])]}
            self.assertTrue(any('"access" must be one of' in e for e in self.errors(data)), name)
            data = {"schema_version": "1.0", "site": {"access_categories": {name: {"label": "x"}}}, "places": [PLACE]}
            self.assertTrue(any("is not an access category" in e for e in self.errors(data)), name)
        data = {"schema_version": "1.0", "places": [PLACE], "people": [{"id": "p", "name": "P", "events": [{"type": "birth", "date": "1900", "place": "constructor"}]}]}
        self.assertTrue(any('"place" must be the id of a place' in e for e in self.errors(data)))

    def test_years_out_of_range(self):
        data = {"schema_version": "1.0", "places": [dict(PLACE, records=[{"type": "births", "access": "index", "from": 1000, "to": 1000000000}])]}
        self.assertTrue(any('"to"' in e for e in self.errors(data)))


class LoaderPage(unittest.TestCase):
    """I1: the loader build needs no inline script or style."""

    def test_no_inline_script_or_style(self):
        with open(os.path.join(ROOT, "sample", "records-map.sample.json"), encoding="utf-8") as f:
            status, out, files = run_build(json.load(f))
        self.assertEqual(status, 0, out)
        page = files["index.html"]
        self.assertIn('http-equiv="Content-Security-Policy"', page)
        self.assertIn("style-src &#x27;self&#x27;", page)
        self.assertNotIn("unsafe-inline", page)
        self.assertNotIn("<style", page)
        self.assertNotRegex(page, r"\sstyle=")
        self.assertNotRegex(page, r"<script(?![^>]*\ssrc=)")
        self.assertNotRegex(page, r"\son[a-z]+=")
        # and the script writes no style attribute into the markup it generates
        self.assertNotRegex(files["records-map.js"], r"style\s*=\s*\\?[\"']")
        self.assertNotIn("setAttribute('style'", files["records-map.js"])



def run_script(name, raw):
    """Run a script on the literal text `raw`. Returns (exit status, everything it printed)."""
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "data.json")
        with open(src, "w", encoding="utf-8", errors="surrogatepass") as f:
            f.write(raw)
        p = subprocess.run([sys.executable, "-I", os.path.join(ROOT, "scripts", name), src] +
                           (["--out", os.path.join(tmp, "out")] if name == "build.py" else []), capture_output=True)
        return p.returncode, (p.stdout + p.stderr).decode("utf-8", "replace")


def one_place(**fields):
    return {"schema_version": "1.0", "places": [dict(PLACE, **fields)]}


class Robustness(unittest.TestCase):
    """Files that are valid JSON and were made to break the scripts."""

    def test_half_a_character_is_refused_and_nothing_is_written(self):
        raw = json.dumps(one_place(notes="x")).replace('"x"', '"\\ud800"')
        self.assertTrue(any("surrogate" in e for e in validate.validate(json.loads(raw)).errors))
        status, out, files = run_build(None, raw=raw)
        self.assertEqual((status, files), (1, {}))
        status, out, files = run_build(None, "--no-validate", raw=raw)
        self.assertEqual((status, files), (2, {}), out)
        self.assertNotIn("Traceback", out)

    def test_reports_cannot_draw_on_the_terminal(self):
        esc = "\x1b[2K\x1b[1A"
        data = {"schema_version": "1.0", esc: 1, "site": {"record_types": {esc: "x"}, "access_categories": {esc: {}}},
                "places": [dict(PLACE, id=esc, **{esc: 1}), dict(PLACE, id="b", records=[{"type": esc, "access": esc}])]}
        for name in ("validate.py", "build.py"):
            status, out = run_script(name, json.dumps(data))
            self.assertEqual(status, 1)
            self.assertNotIn("\x1b", out, name)
        status, out = run_script("validate.py", json.dumps(one_place(**{esc: 1})) )
        self.assertNotIn("\x1b", out)
        rep = validate.validate(one_place(**{esc: 1}))
        self.assertTrue(rep.unknown and all("\x1b" not in m for m in rep.unknown))

    def test_whole_values_only(self):
        for field, value in (("id", "a\n"), ("id", "a\u0661")):
            self.assertTrue(validate.validate(one_place(**{field: value})).errors, repr(value))
        for date in ("1900\n", "\u0661\u0669\u0660\u0660", "1900-01-01\n"):
            data = dict(one_place(), people=[{"id": "p", "name": "P", "events": [{"type": "birth", "date": date, "place": "a"}]}])
            self.assertTrue(validate.validate(data).errors, repr(date))
        self.assertTrue(validate.validate(dict(one_place(), schema_version="1.0\n")).errors)
        self.assertTrue(validate.validate(one_place(records=[{"type": "births", "access": "scans", "verified": "2026-01-01\n"}])).errors)

    def test_unreadable_files_are_refused_without_a_traceback(self):
        deep = "[" * 200000 + "]" * 200000
        for raw in ('{"schema_version": "1.0", "places": ' + deep + "}", '{"n": ' + "9" * 5000 + "}"):
            for name in ("validate.py", "build.py"):
                status, out = run_script(name, raw)
                self.assertNotIn("Traceback", out, name)
                self.assertNotEqual(status, 0)

    def test_a_set_named_twice_and_a_file_too_big(self):
        data = dict(one_place(), record_sets=[{"id": "s", "type": "deaths", "access": "index"}],
                    people=[{"id": "p", "name": "P", "events": [{"type": "death", "date": "1900", "place": "a", "record_sets": ["s", "s"]}]}])
        self.assertTrue(any("more than once" in e for e in validate.validate(data).errors))
        big = one_place(records=[{"type": "births", "from": 1800, "access": "scans"}] * 301)
        self.assertTrue(any("will be slow" in w for w in validate.validate(big).warnings))
        self.assertEqual(validate.validate(one_place()).warnings, [])


if __name__ == "__main__":
    unittest.main(verbosity=1)
