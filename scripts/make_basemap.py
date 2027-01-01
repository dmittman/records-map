#!/usr/bin/env python3
"""Cut a basemap for the Records Map out of Natural Earth data.

Usage:
  python3 scripts/make_basemap.py SOURCE_DIR [--out src/basemap.json]
      [--bbox WEST,SOUTH,EAST,NORTH] [--tolerance DEG] [--min-island DEG]
      [--min-lake DEG] [--river-rank N] [--rivers "Name,Name,..."]
      [--detail-bbox WEST,SOUTH,EAST,NORTH] [--coarse-tolerance DEG] [--coarse-min-island DEG]
      [--coarse-min-lake DEG] [--coarse-river-rank N] [--coarse-rivers "Name,Name,..."]

SOURCE_DIR holds Natural Earth files as GeoJSON (they are not part of this repository):

  ne_50m_admin_0_countries.geojson   required: land and today's borders
  ne_50m_lakes.geojson               optional
  ne_10m_rivers.geojson              optional; Natural Earth names it ne_10m_rivers_lake_centerlines.geojson,
                                     and either name is read (or ne_50m_rivers_lake_centerlines.geojson)

Natural Earth (https://www.naturalearthdata.com/) is in the public domain. It is published as
shapefiles; GeoJSON copies are in its repository, https://github.com/nvkelso/natural-earth-vector
(folder "geojson"), or convert the shapefiles with ogr2ogr.

Options:

  --bbox         the area to keep, in degrees: west,south,east,north    (default -11,34,62,71.5)
  --tolerance    how far, in degrees, an outline may be moved to simplify it  (default 0.03)
  --min-island   drop pieces of land smaller than this, in degrees across     (default 0.25)
  --min-lake     drop lakes smaller than this, in degrees across              (default 0.5)
  --river-rank   keep rivers of Natural Earth "scalerank" up to this           (default 5)
  --rivers       and these rivers by name, whatever their rank

Two levels of detail in one file. With --detail-bbox, the options above apply inside that box, and
the --coarse options apply to the rest of --bbox: outlines there are simplified further and given
to one decimal place, and fewer islands, lakes, and rivers are kept. An outline that crosses the
edge of the box is one unbroken line, fine on one side and coarse on the other.

  --detail-bbox         the box drawn in full detail                         (default: all of --bbox)
  --coarse-tolerance    as --tolerance, outside the box                      (default 0.15)
  --coarse-min-island   as --min-island, outside the box                     (default 1.0)
  --coarse-min-lake     as --min-lake, outside the box                       (default 1.5)
  --coarse-river-rank   as --river-rank, outside the box                     (default 3)
  --coarse-rivers       and these rivers by name, outside the box

The basemap that ships with the tool is the world from 58 south to 84 north, with Europe to the
Urals, the Caucasus, Asia Minor, and the Levant in detail (about 350 KB):

  python3 scripts/make_basemap.py SOURCE_DIR --bbox -180,-58,180,84 --detail-bbox -11,29,62,71.5

The output has "countries" (name and outline rings), "lakes", "rivers", and "extent", the
bbox, which scripts/validate.py reads to warn about places that fall outside the map; with
--detail-bbox it also has "detail", that box. Everything is cut at the bbox. Standard library only.
"""
import json
import math
import os
import sys

DEFAULT_BBOX = (-11.0, 34.0, 62.0, 71.5)
DEFAULT_COARSE_RIVERS = "Hudson,Ohio,Uruguay,Jordan,Rio Grande,Colorado,Tigris,Dicle"
DEFAULT_RIVERS = ("Danube,Donau,Dniester,Prut,Vistula,Dnieper,Dnipro,Dnepre,Tisza,Tisa,Siret,San,Bug,Western Bug,"
                  "Southern Bug,Oder,Elbe,Vltava,Sava,Drava,Pripyat,Neman,Warta,Olt,Mure\u0219,Mures,Narew,Morava,"
                  "Don,Rhine,Rhein,Rhin,Volga,Kama,Po,Rh\u00f4ne,Main,Daugava,Kuban,Terek,Kura")


def simplify(pts, tol):
    """Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        worst, at = 0.0, -1
        for i in range(a + 1, b):
            if length > 1e-11:
                d = abs(dy * (pts[i][0] - x1) - dx * (pts[i][1] - y1)) / length
            else:
                d = math.hypot(pts[i][0] - x1, pts[i][1] - y1)
            if d > worst:
                worst, at = d, i
        if worst > tol:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(pts, keep) if k]


def clip_ring(ring, bbox):
    """Sutherland-Hodgman: the part of a closed ring inside the bbox."""
    w, s, e, n = bbox
    edges = ((0, w, 1), (0, e, -1), (1, s, 1), (1, n, -1))  # axis, limit, sign: inside when sign * (v - limit) >= 0
    pts = [tuple(p[:2]) for p in ring]
    if pts and pts[0] == pts[-1]:
        pts = pts[:-1]
    for axis, limit, sign in edges:
        if not pts:
            break
        out = []
        prev = pts[-1]
        pin = sign * (prev[axis] - limit) >= 0
        for cur in pts:
            cin = sign * (cur[axis] - limit) >= 0
            if cin != pin:
                t = (limit - prev[axis]) / (cur[axis] - prev[axis])
                cross = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]
                cross[axis] = limit
                out.append(tuple(cross))
            if cin:
                out.append(cur)
            prev, pin = cur, cin
        pts = out
    if len(pts) < 3:
        return None
    return pts + [pts[0]]


def clip_line(line, bbox):
    """The runs of a line that lie inside the bbox (whole points only: fine for thin rivers)."""
    w, s, e, n = bbox
    runs, run = [], []
    for p in line:
        if w <= p[0] <= e and s <= p[1] <= n:
            run.append((p[0], p[1]))
        else:
            if len(run) > 1:
                runs.append(run)
            run = []
    if len(run) > 1:
        runs.append(run)
    return runs


def tidy(pts, tol, closed):
    out = [pts[0]]
    for p in pts[1:]:
        if p != out[-1]:
            out.append(p)
    out = simplify(out, tol)
    out = [[round(x, 2), round(y, 2)] for x, y in out]
    dedup = [out[0]]
    for p in out[1:]:
        if p != dedup[-1]:
            dedup.append(p)
    if closed and len(dedup) < 4:
        return None
    if not closed and len(dedup) < 2:
        return None
    return dedup


def inside(p, box, margin=0.0):
    return box[0] - margin <= p[0] <= box[2] + margin and box[1] - margin <= p[1] <= box[3] + margin


def tidy_zoned(pts, tol, ctol, detail, closed, shared=None):
    """tidy() with two tolerances: tol for the stretches inside the detail box, ctol for the rest.
    The line is cut where it enters or leaves the box (grown by a margin, so the change of detail
    falls just outside it), each stretch is simplified on its own, and the stretches are joined
    again at the cut points, which are always kept. Points outside the box get one decimal place.

    shared, if given, maps a point to the set of outlines that pass through it. The line is then
    also cut wherever that set changes (where a border meets a coast or a third country), so a
    border is simplified the same way for the countries on both sides and no gap opens between them."""
    if detail is None:
        return tidy(pts, tol, closed)
    margin = 2 * ctol
    clean = [pts[0]]
    for p in pts[1:]:
        if p != clean[-1]:
            clean.append(p)
    n = len(clean)
    flags = [inside(p, detail, margin) for p in clean]
    cut = [False] * n
    for i in range(1, n):
        if flags[i] != flags[i - 1]:              # both ends of the crossing, so that the cut is the same
            cut[i - 1] = cut[i] = True            # whichever way round the outline is followed
    if shared is not None:
        sig = [shared.get(key(p)) for p in clean]
        last = n - 2 if closed and n > 1 and clean[0] == clean[-1] else n - 1   # a closed ring repeats its first point
        for i in range(n):
            before = sig[i - 1] if i > 0 else (sig[last] if closed else sig[i])
            after = sig[i + 1] if i < n - 1 else (sig[1] if closed and n > 1 else sig[i])
            if sig[i] != before or sig[i] != after:
                cut[i] = True
    def place(q):                                 # a point outside the box (and its margin) gets one decimal place
        digits = 2 if inside(q, detail, margin) else 1
        return [round(q[0], digits), round(q[1], digits)]

    out, start = [], 0
    for i in range(1, n):
        if cut[i] or i == n - 1:
            run = clean[start:i + 1]
            both = flags[start] and flags[i] if i - start == 1 else flags[start + 1]   # the stretch's own zone
            if key(run[0]) > key(run[-1]):        # always simplify from the same end, so a shared border
                run = simplify(run[::-1], tol if both else ctol)[::-1]   # comes out the same for both countries
            else:
                run = simplify(run, tol if both else ctol)
            run = [place(q) for q in run]
            out += run if not out else run[1:]
            start = i
    if not out:
        return None
    if closed and out[0] != out[-1]:
        out[-1] = out[0]
    dedup = [out[0]]
    for p in out[1:]:
        if p != dedup[-1]:
            dedup.append(p)
    if closed and len(dedup) < 4:
        return None
    if not closed and len(dedup) < 2:
        return None
    return dedup


def key(p):
    return (round(p[0], 5), round(p[1], 5))


def touches(pts, box):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return not (max(xs) < box[0] or min(xs) > box[2] or max(ys) < box[1] or min(ys) > box[3])


def across(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return max(max(xs) - min(xs), max(ys) - min(ys))


def polygons(geom):
    if not geom:
        return []
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    return []


def lines(geom):
    if not geom:
        return []
    if geom["type"] == "LineString":
        return [geom["coordinates"]]
    if geom["type"] == "MultiLineString":
        return geom["coordinates"]
    return []


def load(folder, name):
    path = os.path.join(folder, name)
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)["features"]


def make(folder, bbox, tol, min_island, min_lake, river_rank, river_names,
         detail=None, ctol=0.15, cmin_island=1.0, cmin_lake=1.5, criver_rank=3, criver_names=()):
    """detail: a box inside bbox that keeps the fine settings; the c... settings apply outside it.
    With detail=None the whole bbox is cut with the fine settings."""
    out = {"extent": {"west": bbox[0], "south": bbox[1], "east": bbox[2], "north": bbox[3]},
           "countries": [], "lakes": [], "rivers": []}
    if detail is not None:
        out["detail"] = {"west": detail[0], "south": detail[1], "east": detail[2], "north": detail[3]}
    fine = lambda r: detail is None or touches(r, detail)   # does this piece reach the detail box?
    countries = load(folder, "ne_50m_admin_0_countries.geojson")
    if countries is None:
        raise SystemExit(f"ERROR  {folder} has no ne_50m_admin_0_countries.geojson; see the top of this script")
    kept = []                                   # (country, ring) for every piece of land that is kept
    for f in countries:
        for poly in polygons(f["geometry"]):
            r = clip_ring(poly[0], bbox)
            if not r or across(r) < (min_island if fine(r) else cmin_island):
                continue
            kept.append((f, r))
    shared = None
    if detail is not None:                      # which outlines pass through each point: see tidy_zoned
        shared = {}
        for i, (_, r) in enumerate(kept):
            for q in r:
                shared.setdefault(key(q), set()).add(i)
        shared = {k: frozenset(v) for k, v in shared.items()}
    by_country = {}
    for f, r in kept:
        r = tidy_zoned(r, tol, ctol, detail, True, shared)
        if r:
            by_country.setdefault(id(f), (f, []))[1].append(r)
    for f, rings in by_country.values():
        out["countries"].append({"n": f["properties"].get("NAME") or f["properties"].get("name") or "", "r": rings})
    for f in load(folder, "ne_50m_lakes.geojson") or []:
        for poly in polygons(f["geometry"]):
            r = clip_ring(poly[0], bbox)
            if not r or across(r) < (min_lake if fine(r) else cmin_lake):
                continue
            r = tidy_zoned(r, tol * 0.6, ctol * 0.6, detail, True)
            if r:
                out["lakes"].append(r)
    rivers = (load(folder, "ne_10m_rivers.geojson") or load(folder, "ne_10m_rivers_lake_centerlines.geojson")
              or load(folder, "ne_50m_rivers_lake_centerlines.geojson") or [])
    for f in rivers:
        p = f["properties"]
        name = p.get("name") or p.get("name_en") or ""
        rank = p.get("scalerank")
        keep_fine = name in river_names or (name and rank is not None and rank <= river_rank)
        keep_coarse = detail is not None and (name in criver_names or (name and rank is not None and rank <= criver_rank))
        if not (keep_fine or keep_coarse):
            continue
        for line in lines(f["geometry"]):
            for run in clip_line(line, bbox):
                if detail is None:
                    parts = [(run, True)]
                else:                                   # cut the river where it enters or leaves the detail box
                    parts, start = [], 0
                    flags = [inside(q, detail) for q in run]
                    for i in range(1, len(run) + 1):
                        if i == len(run) or flags[i] != flags[start]:
                            parts.append((run[start:min(i + 1, len(run))], flags[start]))
                            start = i
                crosses = keep_fine and len(parts) > 1 and any(z for _, z in parts)
                for part, is_fine in parts:
                    # a river drawn inside the box is followed to the end of its line outside it, not cut at the edge
                    if not (keep_fine if is_fine else (keep_coarse or crosses)) or len(part) < 2:
                        continue
                    if detail is None or is_fine:
                        r = tidy(part, tol * 0.6, False)
                    else:
                        r = simplify(part, ctol * 0.6)
                        r = [[round(x, 1), round(y, 1)] for x, y in r]
                        r = [q for i, q in enumerate(r) if i == 0 or q != r[i - 1]]
                    if r and len(r) > 3:
                        out["rivers"].append({"n": name, "l": r})
    return out


def main(argv):
    opts = {"--out": os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "basemap.json"),
            "--bbox": ",".join(str(v) for v in DEFAULT_BBOX), "--tolerance": "0.03", "--min-island": "0.25",
            "--min-lake": "0.5", "--river-rank": "5", "--rivers": DEFAULT_RIVERS,
            "--detail-bbox": "", "--coarse-tolerance": "0.15", "--coarse-min-island": "1.0",
            "--coarse-min-lake": "1.5", "--coarse-river-rank": "3", "--coarse-rivers": DEFAULT_COARSE_RIVERS}
    args, i = [], 1
    while i < len(argv):
        if argv[i] in opts and i + 1 < len(argv):
            opts[argv[i]] = argv[i + 1]
            i += 2
        else:
            args.append(argv[i])
            i += 1
    if len(args) != 1 or args[0].startswith("--"):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    try:
        bbox = tuple(float(v) for v in opts["--bbox"].split(","))
        assert len(bbox) == 4 and bbox[0] < bbox[2] and bbox[1] < bbox[3] and -180 <= bbox[0] and bbox[2] <= 180 and -85 <= bbox[1] and bbox[3] <= 85
    except (ValueError, AssertionError):
        print("ERROR  --bbox must be west,south,east,north in degrees, within -180,-85,180,85", file=sys.stderr)
        return 2
    detail = None
    if opts["--detail-bbox"]:
        try:
            detail = tuple(float(v) for v in opts["--detail-bbox"].split(","))
            assert len(detail) == 4 and bbox[0] <= detail[0] < detail[2] <= bbox[2] and bbox[1] <= detail[1] < detail[3] <= bbox[3]
        except (ValueError, AssertionError):
            print("ERROR  --detail-bbox must be west,south,east,north in degrees, inside --bbox", file=sys.stderr)
            return 2
    try:
        names = lambda key: {n.strip() for n in opts[key].split(",") if n.strip()}
        out = make(args[0], bbox, float(opts["--tolerance"]), float(opts["--min-island"]), float(opts["--min-lake"]),
                   float(opts["--river-rank"]), names("--rivers"), detail, float(opts["--coarse-tolerance"]),
                   float(opts["--coarse-min-island"]), float(opts["--coarse-min-lake"]),
                   float(opts["--coarse-river-rank"]), names("--coarse-rivers"))
    except (KeyError, TypeError, ValueError, AttributeError, IndexError, RecursionError) as e:
        print(f"ERROR  the files in {args[0]} are not the Natural Earth GeoJSON this script expects "
              f"({type(e).__name__}); see the top of this script", file=sys.stderr)
        return 2
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(opts["--out"], "w", encoding="utf-8") as f:
        f.write(text)
    points = (sum(len(r) for c in out["countries"] for r in c["r"]) + sum(len(r) for r in out["lakes"])
              + sum(len(r["l"]) for r in out["rivers"]))
    print(f"Wrote {opts['--out']}: {len(text.encode('utf-8')):,} bytes; {len(out['countries'])} countries, "
          f"{len(out['lakes'])} lakes, {len(out['rivers'])} river parts, {points:,} points")
    print("Rivers: " + ", ".join(sorted({r["n"] for r in out["rivers"]})))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
