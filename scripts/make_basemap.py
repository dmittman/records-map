#!/usr/bin/env python3
"""Cut a basemap for the Records Map out of Natural Earth data.

Usage:
  python3 scripts/make_basemap.py SOURCE_DIR [--out src/basemap.json]
      [--bbox WEST,SOUTH,EAST,NORTH] [--tolerance DEG] [--min-island DEG]
      [--min-lake DEG] [--river-rank N] [--rivers "Name,Name,..."]

SOURCE_DIR holds Natural Earth files as GeoJSON (they are not part of this repository):

  ne_50m_admin_0_countries.geojson   required: land and today's borders
  ne_50m_lakes.geojson               optional
  ne_10m_rivers.geojson              optional (or ne_50m_rivers_lake_centerlines.geojson)

Natural Earth (https://www.naturalearthdata.com/) is in the public domain. It is published as
shapefiles; GeoJSON copies are in its repository, https://github.com/nvkelso/natural-earth-vector
(folder "geojson"), or convert the shapefiles with ogr2ogr.

Options (the defaults are the ones the shipped basemap was made with):

  --bbox         the area to keep, in degrees: west,south,east,north    (default -11,34,62,71.5)
  --tolerance    how far, in degrees, an outline may be moved to simplify it  (default 0.03)
  --min-island   drop pieces of land smaller than this, in degrees across     (default 0.25)
  --min-lake     drop lakes smaller than this, in degrees across              (default 0.5)
  --river-rank   keep rivers of Natural Earth "scalerank" up to this           (default 5)
  --rivers       and these rivers by name, whatever their rank

The output has "countries" (name and outline rings), "lakes", "rivers", and "extent", the
bbox, which scripts/validate.py reads to warn about places that fall outside the map.
Everything is cut at the bbox. Standard library only.
"""
import json
import math
import os
import sys

DEFAULT_BBOX = (-11.0, 34.0, 62.0, 71.5)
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


def make(folder, bbox, tol, min_island, min_lake, river_rank, river_names):
    out = {"extent": {"west": bbox[0], "south": bbox[1], "east": bbox[2], "north": bbox[3]},
           "countries": [], "lakes": [], "rivers": []}
    countries = load(folder, "ne_50m_admin_0_countries.geojson")
    if countries is None:
        raise SystemExit(f"ERROR  {folder} has no ne_50m_admin_0_countries.geojson; see the top of this script")
    for f in countries:
        rings = []
        for poly in polygons(f["geometry"]):
            r = clip_ring(poly[0], bbox)
            if not r or across(r) < min_island:
                continue
            r = tidy(r, tol, True)
            if r:
                rings.append(r)
        if rings:
            out["countries"].append({"n": f["properties"].get("NAME") or f["properties"].get("name") or "", "r": rings})
    for f in load(folder, "ne_50m_lakes.geojson") or []:
        for poly in polygons(f["geometry"]):
            r = clip_ring(poly[0], bbox)
            if not r or across(r) < min_lake:
                continue
            r = tidy(r, tol * 0.6, True)
            if r:
                out["lakes"].append(r)
    rivers = load(folder, "ne_10m_rivers.geojson") or load(folder, "ne_50m_rivers_lake_centerlines.geojson") or []
    for f in rivers:
        p = f["properties"]
        name = p.get("name") or p.get("name_en") or ""
        rank = p.get("scalerank")
        if not (name in river_names or (name and rank is not None and rank <= river_rank)):
            continue
        for line in lines(f["geometry"]):
            for run in clip_line(line, bbox):
                r = tidy(run, tol * 0.6, False)
                if r and len(r) > 3:
                    out["rivers"].append({"n": name, "l": r})
    return out


def main(argv):
    opts = {"--out": os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "basemap.json"),
            "--bbox": ",".join(str(v) for v in DEFAULT_BBOX), "--tolerance": "0.03", "--min-island": "0.25",
            "--min-lake": "0.5", "--river-rank": "5", "--rivers": DEFAULT_RIVERS}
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
    try:
        out = make(args[0], bbox, float(opts["--tolerance"]), float(opts["--min-island"]), float(opts["--min-lake"]),
                   float(opts["--river-rank"]), {n.strip() for n in opts["--rivers"].split(",") if n.strip()})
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
