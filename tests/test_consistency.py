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

    def test_two_levels_of_detail(self):
        """Inside the detail box outlines keep their small turns; outside they lose them. Two countries get the
        same border, a river drawn in the box is followed out of it, and the rest of the world keeps only large rivers."""
        def feature(name, kind, coords, **props):
            return {"type": "Feature", "properties": {"NAME": name, "name": name, **props},
                    "geometry": {"type": kind, "coordinates": coords}}
        # a border along 30 east that steps 0.05 degrees left and right every half degree of latitude
        border = [[30 + (0.05 if i % 2 else -0.05), i / 2] for i in range(0, 121)]
        west = [[10, 0]] + border + [[10, 60], [10, 0]]
        east = [[50, 60]] + border[::-1] + [[50, 0], [50, 60]]
        zigzag = lambda lon, lats: [[lon + (1 if i % 2 else -1), lat] for i, lat in enumerate(lats)]
        rivers = [feature("Through", "LineString", zigzag(20, range(50, 8, -2)), scalerank=5),   # from the box out of it
                  feature("Far", "LineString", zigzag(40, range(5, 26, 2)), scalerank=5),        # outside, too small
                  feature("Big", "LineString", zigzag(45, range(5, 26, 2)), scalerank=2),        # outside, large
                  feature("Brook", "LineString", zigzag(15, range(35, 56, 2)), scalerank=9)]     # inside, too small
        bbox, detail = (0.0, -5.0, 60.0, 65.0), (0.0, 30.0, 60.0, 65.0)
        with tempfile.TemporaryDirectory() as folder:
            for name, features in (("ne_50m_admin_0_countries.geojson", [feature("West", "Polygon", [west]), feature("East", "Polygon", [east])]),
                                   ("ne_10m_rivers.geojson", rivers)):
                with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
                    json.dump({"type": "FeatureCollection", "features": features}, f)
            out = make_basemap.make(folder, bbox, 0.03, 0.25, 0.5, 5, set(), detail, 0.15, 1.0, 1.5, 3, set())
            plain = make_basemap.make(folder, bbox, 0.03, 0.25, 0.5, 5, set())
        self.assertEqual(out["detail"], {"west": 0.0, "south": 30.0, "east": 60.0, "north": 65.0})
        self.assertNotIn("detail", plain)
        rings = {c["n"]: c["r"][0] for c in out["countries"]}
        self.assertEqual(set(rings), {"West", "East"})
        for r in rings.values():
            self.assertEqual(r[0], r[-1])
        on_border = lambda r: sorted(tuple(p) for p in r if 29 < p[0] < 31)
        self.assertEqual(on_border(rings["West"]), on_border(rings["East"]), "both countries have the same border")
        shared = on_border(rings["West"])
        north = [p for p in shared if p[1] > 31]      # inside the box: every step of the border is kept
        south = [p for p in shared if p[1] < 29]      # outside it: the steps are smoothed away
        self.assertGreater(len(north), 50)
        self.assertLess(len(south), 6)
        self.assertEqual(len(on_border(plain["countries"][0]["r"][0])), 121, "without a detail box nothing is smoothed")
        for r in rings.values():                      # one decimal place outside the box and its margin
            for lon, lat in r:
                if lat < 29.5:
                    self.assertEqual((round(lon, 1), round(lat, 1)), (lon, lat))
        names = {r["n"] for r in out["rivers"]}
        self.assertEqual(names, {"Through", "Big"})
        through = [p for r in out["rivers"] if r["n"] == "Through" for p in r["l"]]
        self.assertLessEqual(min(lat for _, lat in through), 12, "followed out of the box to the end of its line")
        self.assertGreaterEqual(max(lat for _, lat in through), 48)
        self.assertEqual({r["n"] for r in plain["rivers"]}, {"Through", "Far", "Big"}, "one level of detail: the fine rule everywhere")


if __name__ == "__main__":
    unittest.main()
