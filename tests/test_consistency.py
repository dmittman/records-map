#!/usr/bin/env python3
"""The same facts are written in several files. These checks fail when they drift apart.

Run:  python3 tests/test_consistency.py        (standard library only)
"""
import json
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import make_basemap  # noqa: E402
import validate  # noqa: E402


def read(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as f:
        return f.read()


JS = read("src", "records-map.js")
SCHEMA = json.loads(read("schema", "records-map.schema.json"))
DICTIONARY = read("docs", "data-dictionary.md")


def js_keys(name):
    """The keys of DEFAULT_TYPES (a list of pairs) or DEFAULT_EVENTS (an object) in the script."""
    body = re.search(r"var " + name + r" = [\[{](.*?)\n[\]}];", JS, re.S).group(1)
    return set(re.findall(r"\['([a-z_]+)', '", body)) | set(re.findall(r"\b([a-z_]+): \[", body))


class Versions(unittest.TestCase):
    def test_one_version_everywhere(self):
        version = re.search(r"var VERSION = '([^']+)'", JS).group(1)
        self.assertRegex(version, r"^\d+\.\d+\.\d+$")
        self.assertIn(f"Records Map {version} ", JS.split("\n", 1)[0])
        self.assertIn(f"Records Map {version}.", read("src", "records-map.css").split("\n", 1)[0])
        self.assertEqual(re.search(r"^## (\d+\.\d+\.\d+)", read("CHANGELOG.md"), re.M).group(1), version)

    def test_schema_version(self):
        sample = json.loads(read("sample", "records-map.sample.json"))["schema_version"]
        self.assertIn(f"Schema version **{sample}**", DICTIONARY)
        self.assertEqual(int(sample.split(".")[0]), validate.SUPPORTED_MAJOR)


class Fields(unittest.TestCase):
    """The schema, the validator, and the data dictionary know the same fields."""

    def test_schema_and_validator(self):
        self.assertEqual(set(SCHEMA["properties"]), validate.KNOWN["root"])
        for kind in ("site", "place", "record", "person", "event"):
            self.assertEqual(set(SCHEMA["$defs"][kind]["properties"]), validate.KNOWN[kind], kind)

    def test_every_field_is_documented(self):
        for kind, fields in validate.KNOWN.items():
            for field in fields:
                self.assertRegex(DICTIONARY, r"`(labels\.)?" + re.escape(field) + r"[`.]", f"{kind}.{field}")

    def test_categories_and_types(self):
        self.assertEqual(set(SCHEMA["$defs"]["access"]["enum"]), set(validate.ACCESS))
        order = re.search(r"var ACCESS_ORDER = \[(.*?)\]", JS, re.S).group(1)
        self.assertEqual(re.findall(r"'([a-z_]+)'", order), validate.ACCESS)
        for name, known in (("DEFAULT_TYPES", validate.RECORD_TYPES), ("DEFAULT_EVENTS", validate.EVENT_TYPES)):
            self.assertEqual(set(known) - js_keys(name), set(), name)
            for key in known:
                self.assertIn(f"`{key}`", DICTIONARY)


class Documents(unittest.TestCase):
    def test_files_named_in_the_documents_exist(self):
        for doc in ("README.md", "AGENTS.md"):
            text = read(doc)
            named = set(re.findall(r"`((?:src|schema|docs|sample|scripts|tests)/[\w./-]*)`", text))
            named |= {u for u in re.findall(r"\]\(([^)#]+)\)", text) if "://" not in u}
            self.assertTrue(named)
            for path in named:
                self.assertTrue(os.path.exists(os.path.join(ROOT, path)), f"{doc} names {path}")

    def test_smallest_example_in_the_readme_is_valid(self):
        block = re.search(r"```json\n(.*?)```", read("README.md"), re.S).group(1)
        self.assertEqual(validate.validate(json.loads(block)).errors, [])


class Basemap(unittest.TestCase):
    """A small made-up region, cut and simplified."""

    def cut(self, bbox):
        def feature(name, kind, coords, **props):
            return {"type": "Feature", "properties": {"NAME": name, "name": name, **props},
                    "geometry": {"type": kind, "coordinates": coords}}
        square = [[0, 40], [20, 40], [20, 60], [0, 60], [0, 40]]
        islet = [[5, 62], [5.1, 62], [5.1, 62.1], [5, 62.1], [5, 62]]
        river = [[-5, 50], [4, 50.5], [6, 49], [8, 51], [10, 49], [12, 51], [14, 49], [25, 50]]
        with tempfile.TemporaryDirectory() as folder:
            for name, features in (
                    ("ne_50m_admin_0_countries.geojson", [feature("Squareland", "MultiPolygon", [[square], [islet]])]),
                    ("ne_10m_rivers.geojson", [feature("Wide", "LineString", river, scalerank=1),
                                               feature("Brook", "LineString", river, scalerank=9)])):
                with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
                    json.dump({"type": "FeatureCollection", "features": features}, f)
            return make_basemap.make(folder, bbox, 0.03, 0.25, 0.5, 5, set())

    def test_cut_at_the_edges(self):
        bbox = (3.0, 45.0, 15.0, 65.0)
        out = self.cut(bbox)
        self.assertEqual([c["n"] for c in out["countries"]], ["Squareland"])
        self.assertEqual(len(out["countries"][0]["r"]), 1, "the islet is too small to keep")
        self.assertEqual({r["n"] for r in out["rivers"]}, {"Wide"})
        points = [p for r in out["countries"][0]["r"] for p in r] + [p for r in out["rivers"] for p in r["l"]]
        for lon, lat in points:
            self.assertTrue(bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3], (lon, lat))


if __name__ == "__main__":
    unittest.main()
