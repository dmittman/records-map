#!/usr/bin/env python3
"""Build the Records Map from a data file.

Usage:  python3 scripts/build.py DATAFILE [--out DIR] [--no-validate]

Writes to DIR (default: dist/):

  records-map.js            the script, with the basemap inside it
  records-map.css           the styles
  records-map.json          your data, minified
  index.html                a page that loads the three files above (needs a web server)
  records-map.single.html   everything in one file (works when opened from a folder)

To add the map to an existing website, copy records-map.js, records-map.css and
records-map.json to it and see "Add it to a website" in README.md.
Standard library only.
"""
import html
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import validate as validator  # noqa: E402


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"  {os.path.relpath(path)}  ({len(text.encode('utf-8')):,} bytes)")


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def for_script(text):
    """Make JSON or JavaScript safe to put inside a <script> element."""
    return text.replace("</", "<\\/").replace("<!--", "<\\!--")


def main(argv):
    args = [a for a in argv[1:] if not a.startswith("--")]
    out = os.path.join(ROOT, "dist")
    if "--out" in argv:
        i = argv.index("--out")
        if i + 1 >= len(argv):
            print("--out needs a folder", file=sys.stderr)
            return 2
        out = os.path.abspath(argv[i + 1])
        args = [a for a in args if os.path.abspath(a) != out]
    if len(args) != 1:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    try:
        with open(args[0], encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        print(f"ERROR  cannot read {args[0]}: {e}", file=sys.stderr)
        return 2

    if "--no-validate" not in argv:
        rep = validator.validate(data)
        for m in rep.errors:
            print("ERROR  " + m)
        for m in rep.warnings:
            print("WARN   " + m)
        if rep.errors:
            print(f"Not built: {len(rep.errors)} errors in {args[0]}. Fix them, or run scripts/validate.py for the list.")
            return 1

    basemap = compact(json.loads(read("src", "basemap.json")))
    js = read("src", "records-map.js")
    marker = "/*RM_BASEMAP*/null"
    if js.count(marker) != 1:
        print("ERROR  src/records-map.js: the basemap marker is missing", file=sys.stderr)
        return 2
    js = js.replace(marker, basemap)
    css = read("src", "records-map.css")
    page = read("src", "page.html")
    site = data.get("site") if isinstance(data.get("site"), dict) else {}
    title = html.escape(str(site.get("title") or "Records map"))
    lang = html.escape(str(site.get("language") or "en"), quote=True)
    data_json = compact(data)

    def fill(css_part, container, js_part):
        return (page.replace("{{LANG}}", lang).replace("{{TITLE}}", title).replace("{{CSS}}", css_part)
                .replace("{{CONTAINER}}", container).replace("{{JS}}", js_part))

    os.makedirs(out, exist_ok=True)
    print(f"Built from {args[0]}:")
    write(os.path.join(out, "records-map.js"), js)
    write(os.path.join(out, "records-map.css"), css)
    write(os.path.join(out, "records-map.json"), data_json)
    write(os.path.join(out, "index.html"), fill(
        '<link rel="stylesheet" href="records-map.css">',
        '<div data-records-map="records-map.json" data-heading-level="1"></div>',
        '<script src="records-map.js" defer></script>'))
    write(os.path.join(out, "records-map.single.html"), fill(
        "<style>\n" + css + "</style>",
        '<div data-records-map data-heading-level="1"><script type="application/json">' + for_script(data_json) + "</script></div>",
        "<script>\n" + for_script(js) + "</script>"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
