#!/usr/bin/env python3
"""Convert the draft's records-data.json to a Records Map data file (schema 1.0).

Usage:  python3 scripts/convert_draft.py DRAFT.json OUTPUT.json [--title TEXT] [--subtitle TEXT]

Field by field (draft -> schema 1.0):

  place.other_names -> alt_names         record.label  -> title
  place.modern      -> modern_name       record.holder -> repository
  place.historical  -> jurisdictions     record.ref    -> reference
  place.note        -> notes             record.how    -> notes
  place.families    -> families          record.approx -> approximate
                                         record.url    -> urls
  record.from on a memorial_book -> published (a book has one year, and is not drawn on the timeline)
  record.source_file is dropped (it names a private notes file)
  record.overview is dropped (the draft did not use it)
  record.type is kept as it is. The draft had no type for passenger departure lists; after converting, give
  those the type "emigration" by hand (they were usually entered as "other").

"historical" is split at each ";". A part that ends in "(to 1918)", "(from 1918)" or
"(1918-1939)" becomes {"name", "from", "to"}; any other part is kept whole as text.
The draft's map lettering (provinces, seas, reference towns) is written to site.map.labels,
so the converted map looks the same. The draft has no people; add "people" by hand.

The output is checked with scripts/validate.py before it is written. Standard library only.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate as validator  # noqa: E402

REGIONS = [("Galicia", 49.6, 23.2, 2.4), ("Bukovina", 48.05, 25.75, 1.1), ("Bessarabia", 47.1, 28.6, 1.5),
           ("Moldavia", 46.7, 26.9, 1.3), ("Hungary", 47.1, 19.6, 2.6), ("Transylvania", 46.3, 24.2, 1.7),
           ("Russian Poland", 52.0, 20.8, 2.2), ("Bohemia", 49.9, 14.6, 1.8), ("Moravia", 49.3, 17.1, 1.2),
           ("Podolia", 48.8, 27.6, 1.4), ("Volhynia", 50.9, 26.4, 1.5), ("Wallachia", 44.6, 25.6, 1.8),
           ("Prussia", 53.6, 15.8, 2.2), ("Silesia", 50.9, 17.4, 1.3), ("Lower Austria", 48.3, 15.7, 1.0)]
TOWNS = [("Lemberg", 49.84, 24.03), ("Krakau", 50.06, 19.94), ("Warsaw", 52.23, 21.01), ("Budapest", 47.5, 19.04),
         ("Prague", 50.08, 14.43), ("Jassy", 47.16, 27.59), ("Kiev", 50.45, 30.52), ("Odessa", 46.48, 30.73),
         ("Bucharest", 44.43, 26.1), ("Berlin", 52.52, 13.4), ("Breslau", 51.11, 17.03), ("Lublin", 51.25, 22.57),
         ("Brody", 50.08, 25.15), ("Przemy\u015bl", 49.78, 22.77), ("Kolomea", 48.53, 25.04),
         ("Klausenburg", 46.77, 23.6), ("Pressburg", 48.15, 17.11), ("Minsk", 53.9, 27.56), ("Wilna", 54.69, 25.28),
         ("K\u00f6nigsberg", 54.71, 20.51), ("Danzig", 54.35, 18.65), ("Triest", 45.65, 13.78),
         ("Agram", 45.81, 15.98), ("Belgrade", 44.82, 20.46)]
SEAS = [("Baltic Sea", 55.2, 17.5), ("Black Sea", 43.6, 31.5), ("Adriatic", 44.0, 14.0), ("North Sea", 56.2, 3.0),
        ("Mediterranean Sea", 35.4, 18.5), ("Caspian Sea", 42.0, 50.6), ("Atlantic Ocean", 46.5, -7.5)]
SPAN_RE = re.compile(r"^(.*\S)\s*\((?:(to|from)\s+(\d{4})|(\d{4})\s*[-\u2013]\s*(\d{4}))\)$")


def text(v):
    return v.strip() if isinstance(v, str) else ""


def jurisdictions(historical):
    out = []
    for part in text(historical).split(";"):
        part = part.strip()
        if not part:
            continue
        m = SPAN_RE.match(part)
        if not m:
            out.append(part)
            continue
        j = {"name": m.group(1)}
        if m.group(2) == "to":
            j["to"] = int(m.group(3))
        elif m.group(2) == "from":
            j["from"] = int(m.group(3))
        else:
            j["from"], j["to"] = int(m.group(4)), int(m.group(5))
        if "from" in j and "to" in j and j["to"] < j["from"]:
            out.append(part)
        else:
            out.append(j)
    return out


def convert_record(r):
    o = {"type": text(r.get("type")) or "other"}
    if text(r.get("label")):
        o["title"] = text(r["label"])
    f, t = r.get("from"), r.get("to")
    if o["type"] == "memorial_book":
        if isinstance(f, int):
            o["published"] = f
    else:
        if isinstance(f, int):
            o["from"] = f
        if isinstance(t, int):
            o["to"] = max(t, f) if isinstance(f, int) else t
    if r.get("approx"):
        o["approximate"] = True
    o["access"] = r.get("access") if r.get("access") in validator.ACCESS else "unknown"
    for old, new in (("holder", "repository"), ("ref", "reference"), ("site", "site")):
        if text(r.get(old)):
            o[new] = text(r[old])
    url = text(r.get("url"))
    if re.match(r"^https?://\S+$", url):
        o["urls"] = [{"url": url}]
    if text(r.get("how")):
        o["notes"] = text(r["how"])
    return o


def convert(draft, title, subtitle):
    places = []
    for p in draft.get("places", []):
        o = {"id": p["id"], "name": p.get("name") or p["id"]}
        if p.get("other_names"):
            o["alt_names"] = [x for x in p["other_names"] if text(x)]
        if text(p.get("modern")):
            o["modern_name"] = text(p["modern"])
        o["lat"], o["lon"] = p.get("lat"), p.get("lon")
        js = jurisdictions(p.get("historical"))
        if js:
            o["jurisdictions"] = js
        if p.get("families"):
            o["families"] = [x for x in p["families"] if text(x)]
        if text(p.get("note")):
            o["notes"] = text(p["note"])
        o["records"] = [convert_record(r) for r in p.get("records", [])]
        places.append(o)
    named = lambda rows, keys: [dict(zip(keys, row)) for row in rows]
    return {
        "schema_version": "1.0",
        "site": {
            "title": title,
            "subtitle": subtitle,
            "footnote": "Compiled from our own research notes; a blank stretch of years means only that we have not "
                        "found or needed a record there, not that none exists. The lettering gives the provinces as "
                        "they were before 1918.",
            "map": {"labels": {"regions": named(REGIONS, ("name", "lat", "lon", "span")),
                               "seas": named(SEAS, ("name", "lat", "lon")),
                               "towns": named(TOWNS, ("name", "lat", "lon"))}},
        },
        "places": places,
    }


def main(argv):
    args, opts, i = [], {}, 1
    while i < len(argv):
        if argv[i] in ("--title", "--subtitle") and i + 1 < len(argv):
            opts[argv[i][2:]] = argv[i + 1]
            i += 2
        else:
            args.append(argv[i])
            i += 1
    if len(args) != 2 or any(a.startswith("--") for a in args):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    with open(args[0], encoding="utf-8") as f:
        draft = json.load(f)
    data = convert(draft, opts.get("title", "Records of the Old Country"),
                   opts.get("subtitle", "A map of the places we have searched, and for each, the years for which "
                                        "registers survive and how they can be read"))
    rep = validator.validate(data)
    for m in rep.errors:
        print("ERROR  " + m)
    for m in rep.warnings:
        print("WARN   " + m)
    os.makedirs(os.path.dirname(os.path.abspath(args[1])), exist_ok=True)
    with open(args[1], "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    n = sum(len(p["records"]) for p in data["places"])
    print(f"Wrote {args[1]}: {len(data['places'])} places, {n} records; {len(rep.errors)} errors, {len(rep.warnings)} warnings")
    return 1 if rep.errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
