#!/usr/bin/env python3
"""Check a Records Map data file against the rules in docs/data-dictionary.md.

Usage:  python3 scripts/validate.py DATAFILE [--strict] [--unknown] [--quiet]

  --strict    treat warnings as errors
  --unknown   also list fields the tool does not know (they are ignored by the page)
  --quiet     print only errors and the summary line

Exit status: 0 = valid, 1 = errors found, 2 = the file could not be read as JSON.
Standard library only.
"""
import datetime
import json
import os
import re
import sys

SUPPORTED_MAJOR = 1
ACCESS = ["indexed_scans", "scans", "index", "offline", "unknown", "none", "lost"]
RECORD_TYPES = ["births", "marriages", "deaths", "emigration", "census", "residents", "directories", "land", "cemetery",
                "court", "military", "immigration", "holocaust", "memorial_book", "other"]
EVENT_TYPES = ["birth", "baptism", "marriage", "divorce", "death", "burial", "residence", "census",
               "emigration", "immigration", "other"]
ID_RE = re.compile(r"[a-z0-9][a-z0-9_-]*")
COLOR_RE = re.compile(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})")
DATE_RE = re.compile(r"([0-9]{4})(?:-([0-9]{2})(?:-([0-9]{2}))?)?")
DAY_RE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
VERSION_RE = re.compile(r"[0-9]{1,4}\.[0-9]{1,4}")
# Whole-string matches only (fullmatch): "$" would let a trailing line break through, and "\d" digits of other scripts.
YEAR_MIN, YEAR_MAX = 1000, 2100


def basemap_extent(path=None):
    """The extent of the basemap that ships with the tool, read from src/basemap.json ("extent"), or None."""
    path = path or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "basemap.json")
    try:
        with open(path, encoding="utf-8") as f:
            e = json.load(f).get("extent")
        if all(isinstance(e[k], (int, float)) for k in ("west", "south", "east", "north")):
            return e
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return None


BASEMAP_EXTENT = basemap_extent()

KNOWN = {
    "root": {"schema_version", "site", "places", "people", "record_sets", "$schema"},
    "site": {"title", "subtitle", "intro", "footnote", "language", "map", "access_categories", "record_types",
             "event_types", "strings", "gap_rule"},
    "map": {"bounds", "show_modern_borders", "labels"},
    "place": {"id", "name", "alt_names", "modern_name", "lat", "lon", "jurisdictions", "families", "notes",
              "links", "records"},
    "record": {"id", "type", "title", "community", "from", "to", "approximate", "published", "access",
               "repository", "reference", "site", "url", "urls", "index_url", "index_urls", "notes", "verified"},
    "record_set": {"id", "type", "title", "covers", "from", "to", "approximate", "published", "access",
                   "repository", "reference", "site", "url", "urls", "index_url", "index_urls", "notes", "verified"},
    "person": {"id", "name", "alt_names", "birth_year", "death_year", "notes", "url", "events"},
    "event": {"type", "date", "year", "approximate", "place", "place_name", "record_sets", "notes", "url"},
}


class Report:
    def __init__(self):
        self.errors, self.warnings, self.unknown = [], [], []

    def error(self, where, msg):
        self.errors.append(printable(f"{where}: {msg}"))

    def warn(self, where, msg):
        self.warnings.append(printable(f"{where}: {msg}"))

    def note(self, msg):
        self.unknown.append(printable(msg))


def printable(text):
    """Text that is safe to print: control and invisible direction characters from the data are shown as codes,
    so that a file cannot erase or forge lines of this script's report on a terminal. Long values are cut."""
    out = "".join(c if c.isprintable() or c == " " else f"\\u{ord(c):04x}" for c in text)
    return out if len(out) <= 400 else out[:400] + "\u2026"


def is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def check_unknown(rep, where, obj, kind):
    for k in obj:
        if k not in KNOWN[kind]:
            rep.note(f'{where}: field "{k}" is not part of the schema (ignored)')


def check_str(rep, where, obj, key, required=False):
    v = obj.get(key)
    if v is None:
        if required:
            rep.error(where, f'"{key}" is required')
        return None
    if not isinstance(v, str):
        rep.error(where, f'"{key}" must be text (a JSON string), not {type(v).__name__}')
        return None
    if required and not v.strip():
        rep.error(where, f'"{key}" must not be empty')
    return v


def check_strs(rep, where, obj, key):
    v = obj.get(key)
    if v is None:
        return
    if not isinstance(v, list) or any(not isinstance(x, str) for x in v):
        rep.error(where, f'"{key}" must be a list of text values, for example ["Lemberg", "Lw\u00f3w"]')


def check_year(rep, where, obj, key):
    v = obj.get(key)
    if v is None:
        return None
    if not is_int(v):
        rep.error(where, f'"{key}" must be a whole-number year such as 1874, not {json.dumps(v)}')
        return None
    if not YEAR_MIN <= v <= YEAR_MAX:
        rep.error(where, f'"{key}" ({v}) must be between {YEAR_MIN} and {YEAR_MAX}')
        return None
    return v


def check_url(rep, where, key, v):
    if not isinstance(v, str) or not v.strip():
        rep.error(where, f'"{key}" must be a web address (text)')
        return
    # The same rule as safeUrl in src/records-map.js. Browsers drop tabs, line breaks and other control characters
    # from an address and read "\\" as "/", so those are refused outright: with them, "java<tab>script:" or
    # "/\\other.example" would look harmless here and not be.
    if re.search(r"[\x00-\x20\x7f]", v):
        rep.error(where, f'"{key}" has a space, tab, line break or control character in it: {json.dumps(v)}')
        return
    if "\\" in v:
        rep.error(where, f'"{key}" has a backslash in it: {json.dumps(v)}')
        return
    if re.match(r"^(https?://|mailto:)", v, re.I):
        return
    if re.match(r"^[a-z][a-z0-9+.-]*:", v, re.I) or v.startswith("//"):
        rep.error(where, f'"{key}" must start with http:// or https:// (or be a relative address on the same site): {v}')


def check_links(rep, where, obj, single, plural):
    if obj.get(single) is not None:
        if obj.get(single) == "":
            rep.warn(where, f'"{single}" is empty; leave the field out instead')
        else:
            check_url(rep, where, single, obj[single])
    v = obj.get(plural)
    if v is None:
        return
    if not isinstance(v, list):
        rep.error(where, f'"{plural}" must be a list')
        return
    for i, x in enumerate(v):
        w = f"{where} > {plural}[{i}]"
        if isinstance(x, str):
            check_url(rep, w, "url", x)
        elif isinstance(x, dict):
            if "url" not in x:
                rep.error(w, '"url" is required')
            else:
                check_url(rep, w, "url", x["url"])
            check_str(rep, w, x, "label")
        else:
            rep.error(w, 'must be a web address or an object like {"label": "Catalog", "url": "https://..."}')


def check_date(rep, where, key, v):
    """YYYY, YYYY-MM or YYYY-MM-DD. Returns the year, or None."""
    if not isinstance(v, str) or not DATE_RE.fullmatch(v):
        rep.error(where, f'"{key}" must look like "1874", "1874-05" or "1874-05-12", not {json.dumps(v)}')
        return None
    y, m, d = DATE_RE.fullmatch(v).groups()
    y = int(y)
    if not YEAR_MIN <= y <= YEAR_MAX:
        rep.error(where, f'"{key}": the year {y} must be between {YEAR_MIN} and {YEAR_MAX}')
        return None
    try:
        if m and d:
            datetime.date(y, int(m), int(d))
        elif m and not 1 <= int(m) <= 12:
            raise ValueError
    except ValueError:
        rep.error(where, f'"{key}": {v} is not a real date')
        return None
    return y


def check_point(rep, where, obj, extent_warning=True):
    lat, lon = obj.get("lat"), obj.get("lon")
    ok = True
    if not is_num(lat) or not -85 <= lat <= 85:
        rep.error(where, f'"lat" must be a number between -85 and 85 (decimal degrees, north positive), not {json.dumps(lat)}')
        ok = False
    if not is_num(lon) or not -180 <= lon <= 180:
        rep.error(where, f'"lon" must be a number between -180 and 180 (decimal degrees, east positive), not {json.dumps(lon)}')
        ok = False
    if ok and extent_warning and BASEMAP_EXTENT:
        e = BASEMAP_EXTENT
        if not (e["west"] <= lon <= e["east"] and e["south"] <= lat <= e["north"]):
            rep.warn(where, f"lat {lat}, lon {lon} is outside the basemap that ships with the tool "
                            f"(lon {e['west']} to {e['east']}, lat {e['south']} to {e['north']}); "
                            "the place is still drawn and can be selected, but on blank paper with no outlines around it. "
                            "Check for swapped lat and lon, or cut a wider basemap with scripts/make_basemap.py.")
    return ok


def check_site(rep, site):
    if not isinstance(site, dict):
        rep.error("site", "must be an object")
        return set(), set()
    check_unknown(rep, "site", site, "site")
    for k in ("title", "subtitle", "intro", "footnote", "language"):
        check_str(rep, "site", site, k)
    m = site.get("map")
    if m is not None:
        if not isinstance(m, dict):
            rep.error("site.map", "must be an object")
        else:
            check_unknown(rep, "site.map", m, "map")
            b = m.get("bounds")
            if b is not None:
                if not isinstance(b, dict) or any(not is_num(b.get(k)) for k in ("west", "south", "east", "north")):
                    rep.error("site.map.bounds", 'needs four numbers: "west", "south", "east", "north"')
                elif not (b["west"] < b["east"] and b["south"] < b["north"]):
                    rep.error("site.map.bounds", "west must be less than east, and south less than north")
                elif not (-180 <= b["west"] and b["east"] <= 180 and -85 <= b["south"] and b["north"] <= 85):
                    rep.error("site.map.bounds", "is outside the range of the map (lon -180 to 180, lat -85 to 85)")
            if "show_modern_borders" in m and not isinstance(m["show_modern_borders"], bool):
                rep.error("site.map", '"show_modern_borders" must be true or false')
            labels = m.get("labels")
            if labels is not None:
                if not isinstance(labels, dict):
                    rep.error("site.map.labels", "must be an object")
                else:
                    for group in ("regions", "seas", "towns"):
                        items = labels.get(group)
                        if items is None:
                            continue
                        if not isinstance(items, list):
                            rep.error(f"site.map.labels.{group}", "must be a list")
                            continue
                        for i, x in enumerate(items):
                            w = f"site.map.labels.{group}[{i}]"
                            if not isinstance(x, dict):
                                rep.error(w, "must be an object with name, lat, lon")
                                continue
                            check_str(rep, w, x, "name", required=True)
                            check_point(rep, w, x, extent_warning=False)
                            if "span" in x and (not is_num(x["span"]) or x["span"] <= 0):
                                rep.error(w, '"span" must be a positive number (degrees of longitude)')
    ac = site.get("access_categories")
    if ac is not None:
        if not isinstance(ac, dict):
            rep.error("site.access_categories", "must be an object")
        else:
            for k, v in ac.items():
                w = f"site.access_categories.{k}"
                if k not in ACCESS:
                    rep.error(w, f"is not an access category; the categories are fixed: {', '.join(ACCESS)}")
                    continue
                if not isinstance(v, dict):
                    rep.error(w, 'must be an object with any of "label", "description", "color"')
                    continue
                check_str(rep, w, v, "label")
                check_str(rep, w, v, "description")
                if "color" in v and not (isinstance(v["color"], str) and COLOR_RE.fullmatch(v["color"].strip())):
                    rep.error(w, f'"color" must be a hex color such as "#2f6b4f", not {json.dumps(v["color"])}')
    types, events = set(), set()
    for key, found in (("record_types", types), ("event_types", events)):
        rt = site.get(key)
        if rt is None:
            continue
        if not isinstance(rt, dict):
            rep.error(f"site.{key}", "must be an object")
            continue
        for k, v in rt.items():
            w = f"site.{key}.{k}"
            if not ID_RE.fullmatch(k):
                rep.error(w, "a type's key must be lower-case letters, digits, _ or -")
            if isinstance(v, str):
                pass
            elif isinstance(v, dict):
                check_str(rep, w, v, "label", required=True)
                check_str(rep, w, v, "abbr")
            else:
                rep.error(w, 'must be a label (text) or an object with "label"')
            found.add(k)
    if site.get("gap_rule") is not None and site["gap_rule"] not in ("any", "same_type"):
        rep.error("site", f'"gap_rule" must be "any" or "same_type", not {json.dumps(site["gap_rule"])}')
    s = site.get("strings")
    if s is not None and not isinstance(s, dict):
        rep.error("site.strings", "must be an object")
    return types, events


def check_record(rep, where, r, extra_types, kind="record"):
    if not isinstance(r, dict):
        rep.error(where, "must be an object")
        return
    check_unknown(rep, where, r, kind)
    t = check_str(rep, where, r, "type", required=True)
    if isinstance(t, str) and t.strip():
        if not ID_RE.fullmatch(t):
            rep.error(where, f'"type" must be lower-case letters, digits, _ or -, not {json.dumps(t)}')
        elif t not in RECORD_TYPES and t not in extra_types:
            rep.warn(where, f'"type" "{t}" is not a built-in type and is not defined in site.record_types; '
                            "it will get its own row, labeled from the key")
    a = r.get("access")
    if a is None:
        rep.error(where, f'"access" is required: one of {", ".join(ACCESS)}')
    elif a not in ACCESS:
        rep.error(where, f'"access" must be one of {", ".join(ACCESS)}, not {json.dumps(a)}')
    f, to = check_year(rep, where, r, "from"), check_year(rep, where, r, "to")
    check_year(rep, where, r, "published")
    if f is not None and to is not None and to < f:
        rep.error(where, f'"to" ({to}) is earlier than "from" ({f})')
    if r.get("from") is None and to is not None:
        rep.warn(where, '"to" is given without "from": the record is listed but not drawn on the timeline')
    if "approximate" in r and not isinstance(r["approximate"], bool):
        rep.error(where, '"approximate" must be true or false')
    for k in ("id", "title", "community", "repository", "reference", "site", "notes"):
        check_str(rep, where, r, k)
    check_links(rep, where, r, "url", "urls")
    check_links(rep, where, r, "index_url", "index_urls")
    v = r.get("verified")
    if v is not None:
        if not isinstance(v, str) or not DAY_RE.fullmatch(v):
            rep.error(where, f'"verified" must be a full date like "2026-12-27", not {json.dumps(v)}')
        else:
            try:
                datetime.date.fromisoformat(v)
            except ValueError:
                rep.error(where, f'"verified": {v} is not a real date')


def check_text(rep, data):
    """Every string and key in the file must be text that can be saved and shown: JSON can spell half of a
    two-part character ("\\ud800"), which cannot be written to a file and would stop the build half-way."""
    stack, bad = [("(file)", data)], 0
    while stack and bad < 5:
        where, v = stack.pop()
        if isinstance(v, str):
            if any("\ud800" <= c <= "\udfff" for c in v):
                bad += 1
                rep.error(where, "contains half of a two-part character (an unpaired surrogate), which cannot be saved")
        elif isinstance(v, dict):
            for k, x in v.items():
                stack.append((f"{where}.{k}" if where != "(file)" else str(k), x))
                stack.append((f"a field name in {where}", k))
        elif isinstance(v, list):
            stack.extend((f"{where}[{i}]", x) for i, x in enumerate(v))


# The page is built for a family's research, not for a catalogue. Past these sizes it slows down.
MANY = {"places": 2000, "people": 5000, "records in one place": 300, "events of one person": 300}


def check_size(rep, data):
    def many(where, what, n):
        if n > MANY[what]:
            rep.warn(where, f"{n:,} {what}: the page is made for up to about {MANY[what]:,}, and will be slow")
    places = data.get("places") if isinstance(data.get("places"), list) else []
    people = data.get("people") if isinstance(data.get("people"), list) else []
    many("places", "places", len(places))
    many("people", "people", len(people))
    for kind, items, key, what in (("places", places, "records", "records in one place"), ("people", people, "events", "events of one person")):
        for i, x in enumerate(items):
            if isinstance(x, dict) and isinstance(x.get(key), list):
                many(f"{kind}[{i}]", what, len(x[key]))


def validate(data):
    """Return a Report for a parsed data file."""
    rep = Report()
    if not isinstance(data, dict):
        rep.error("(file)", "the top level must be a JSON object")
        return rep
    check_text(rep, data)
    check_size(rep, data)
    check_unknown(rep, "(top level)", data, "root")
    sv = data.get("schema_version")
    if sv is None:
        rep.error("schema_version", 'is required; use "1.0"')
    elif not isinstance(sv, str) or not VERSION_RE.fullmatch(sv):
        rep.error("schema_version", f'must be text like "1.0", not {json.dumps(sv)}')
    elif int(sv.split(".")[0]) != SUPPORTED_MAJOR:
        rep.error("schema_version", f'this tool reads schema version {SUPPORTED_MAJOR}.x, not "{sv}"')

    extra_types, extra_events = set(), set()
    if data.get("site") is not None:
        extra_types, extra_events = check_site(rep, data["site"])

    places = data.get("places")
    place_ids = {}
    if not isinstance(places, list) or not places:
        rep.error("places", "is required and must be a list with at least one place")
        places = []
    for i, p in enumerate(places):
        where = f"places[{i}]"
        if not isinstance(p, dict):
            rep.error(where, "must be an object")
            continue
        pid = p.get("id")
        if isinstance(pid, str) and pid:
            where += f' "{pid}"'
        check_unknown(rep, where, p, "place")
        if not isinstance(pid, str) or not ID_RE.fullmatch(pid):
            rep.error(where, f'"id" is required: lower-case letters, digits, _ or -, starting with a letter or digit (got {json.dumps(pid)})')
        elif pid in place_ids:
            rep.error(where, f'"id" "{pid}" is already used by places[{place_ids[pid]}]')
        else:
            place_ids[pid] = i
        check_str(rep, where, p, "name", required=True)
        check_str(rep, where, p, "modern_name")
        check_str(rep, where, p, "notes")
        check_strs(rep, where, p, "alt_names")
        check_strs(rep, where, p, "families")
        check_point(rep, where, p)
        check_links(rep, where, p, "_", "links")
        js = p.get("jurisdictions")
        if js is not None:
            if not isinstance(js, list):
                rep.error(where, '"jurisdictions" must be a list')
            else:
                for j, x in enumerate(js):
                    w = f"{where} > jurisdictions[{j}]"
                    if isinstance(x, str):
                        continue
                    if not isinstance(x, dict):
                        rep.error(w, 'must be text or an object like {"name": "Galicia, Austria", "from": 1772, "to": 1918}')
                        continue
                    check_str(rep, w, x, "name", required=True)
                    f, to = check_year(rep, w, x, "from"), check_year(rep, w, x, "to")
                    if f is not None and to is not None and to < f:
                        rep.error(w, f'"to" ({to}) is earlier than "from" ({f})')
        recs = p.get("records")
        if recs is None:
            pass  # a place with no records yet is drawn hollow
        elif not isinstance(recs, list):
            rep.error(where, '"records" must be a list')
        else:
            seen = {}
            for j, r in enumerate(recs):
                w = f"{where} > records[{j}]"
                check_record(rep, w, r, extra_types)
                if isinstance(r, dict) and isinstance(r.get("id"), str):
                    if r["id"] in seen:
                        rep.error(w, f'"id" "{r["id"]}" is already used by records[{seen[r["id"]]}] of this place')
                    seen[r["id"]] = j

    sets = data.get("record_sets")
    set_ids = {}
    if sets is not None and not isinstance(sets, list):
        rep.error("record_sets", "must be a list (or leave it out)")
    elif sets:
        for i, r in enumerate(sets):
            where = f"record_sets[{i}]"
            check_record(rep, where, r, extra_types, "record_set")
            if not isinstance(r, dict):
                continue
            check_str(rep, where, r, "title", required=True)
            check_str(rep, where, r, "covers")
            sid = r.get("id")
            if not isinstance(sid, str) or not ID_RE.fullmatch(sid):
                rep.error(where, f'"id" is required: lower-case letters, digits, _ or - (got {json.dumps(sid)})')
            elif sid in set_ids:
                rep.error(where, f'"id" "{sid}" is already used by record_sets[{set_ids[sid]}]')
            else:
                set_ids[sid] = i

    people = data.get("people")
    if people is not None:
        if not isinstance(people, list):
            rep.error("people", "must be a list (or leave it out)")
            people = []
        person_ids = {}
        for i, p in enumerate(people):
            where = f"people[{i}]"
            if not isinstance(p, dict):
                rep.error(where, "must be an object")
                continue
            pid = p.get("id")
            if isinstance(pid, str) and pid:
                where += f' "{pid}"'
            check_unknown(rep, where, p, "person")
            if not isinstance(pid, str) or not ID_RE.fullmatch(pid):
                rep.error(where, f'"id" is required: lower-case letters, digits, _ or - (got {json.dumps(pid)})')
            elif pid in person_ids:
                rep.error(where, f'"id" "{pid}" is already used by people[{person_ids[pid]}]')
            else:
                person_ids[pid] = i
            check_str(rep, where, p, "name", required=True)
            check_str(rep, where, p, "notes")
            check_strs(rep, where, p, "alt_names")
            if p.get("url") is not None:
                check_url(rep, where, "url", p["url"])
            b, d = check_year(rep, where, p, "birth_year"), check_year(rep, where, p, "death_year")
            if b is not None and d is not None and d < b:
                rep.error(where, f'"death_year" ({d}) is earlier than "birth_year" ({b})')
            evs = p.get("events")
            if evs is None:
                evs = []
            elif not isinstance(evs, list):
                rep.error(where, '"events" must be a list')
                evs = []
            for j, e in enumerate(evs):
                w = f"{where} > events[{j}]"
                if not isinstance(e, dict):
                    rep.error(w, "must be an object")
                    continue
                check_unknown(rep, w, e, "event")
                t = check_str(rep, w, e, "type", required=True)
                if isinstance(t, str) and t.strip():
                    if not ID_RE.fullmatch(t):
                        rep.error(w, f'"type" must be lower-case letters, digits, _ or -, not {json.dumps(t)}')
                    elif t not in EVENT_TYPES and t not in extra_events:
                        rep.warn(w, f'"type" "{t}" is not a built-in event type and is not defined in site.event_types; '
                                    "its label on the timeline will be the key itself")
                rs = e.get("record_sets")
                if rs is not None:
                    check_strs(rep, w, e, "record_sets")
                    for x in rs if isinstance(rs, list) else []:
                        if isinstance(x, str) and x not in set_ids:
                            rep.error(w, f'"record_sets" names "{x}", which is not the id of a record set in this file')
                    if isinstance(rs, list) and len(set(x for x in rs if isinstance(x, str))) < len([x for x in rs if isinstance(x, str)]):
                        rep.error(w, '"record_sets" names the same set more than once')
                y = None
                if e.get("date") is not None:
                    y = check_date(rep, w, "date", e["date"])
                    if e.get("year") is not None:
                        rep.warn(w, 'has both "date" and "year"; "date" is used')
                elif e.get("year") is not None:
                    y = check_year(rep, w, e, "year")
                else:
                    rep.warn(w, 'has neither "date" nor "year": it ties the person to the place but draws no line')
                if y is not None and b is not None and y < b and t not in ("other",):
                    rep.warn(w, f"is dated {y}, before the person's birth_year ({b})")
                if "approximate" in e and not isinstance(e["approximate"], bool):
                    rep.error(w, '"approximate" must be true or false')
                pl = e.get("place")
                if pl is not None:
                    if not isinstance(pl, str) or pl not in place_ids:
                        rep.error(w, f'"place" must be the id of a place in this file; {json.dumps(pl)} is not one. '
                                     'For a place that is not on the map, use "place_name" instead.')
                check_str(rep, w, e, "place_name")
                check_str(rep, w, e, "notes")
                if e.get("url") is not None:
                    check_url(rep, w, "url", e["url"])
    return rep


class _NotJSON(Exception):
    pass


def _no_constants(name):
    raise _NotJSON(f"{name} is not allowed in JSON (use a number, or leave the field out)")


def main(argv):
    args = [a for a in argv[1:] if not a.startswith("--")]
    flags = {a for a in argv[1:] if a.startswith("--")}
    if len(args) != 1 or flags - {"--strict", "--unknown", "--quiet"}:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    try:
        with open(args[0], encoding="utf-8") as f:
            data = json.load(f, parse_constant=_no_constants)
    except _NotJSON as e:
        print(f"ERROR  {args[0]} is not valid JSON: {e}", file=sys.stderr)
        return 2
    except OSError as e:
        print(f"ERROR  cannot read {args[0]}: {e.strerror}", file=sys.stderr)
        return 2
    except json.JSONDecodeError as e:
        print(f"ERROR  {args[0]} is not valid JSON: {e.msg} at line {e.lineno}, column {e.colno}", file=sys.stderr)
        return 2
    except UnicodeDecodeError:
        print(f"ERROR  {args[0]} is not UTF-8 text", file=sys.stderr)
        return 2
    except (ValueError, RecursionError) as e:
        why = "it is nested too deeply" if isinstance(e, RecursionError) else "it has a number too long to read"
        print(f"ERROR  {args[0]} cannot be read as JSON: {why}", file=sys.stderr)
        return 2
    rep = validate(data)
    for m in rep.errors:
        print("ERROR  " + m)
    if "--quiet" not in flags:
        for m in rep.warnings:
            print("WARN   " + m)
        if "--unknown" in flags:
            for m in rep.unknown:
                print("NOTE   " + m)
    places = data.get("places") if isinstance(data, dict) and isinstance(data.get("places"), list) else []
    people = data.get("people") if isinstance(data, dict) and isinstance(data.get("people"), list) else []
    nrec = sum(len(p.get("records") or []) for p in places if isinstance(p, dict) and isinstance(p.get("records"), list))
    failed = bool(rep.errors) or ("--strict" in flags and bool(rep.warnings))
    print(f"{'INVALID' if failed else 'OK'}: {args[0]}: {len(places)} places, {nrec} records, {len(people)} people; "
          f"{len(rep.errors)} errors, {len(rep.warnings)} warnings")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
