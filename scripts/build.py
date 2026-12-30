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
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import validate as validator  # noqa: E402


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def write_all(out, files):
    """Write every file, or none: all the text is encoded before the first file is opened, so text that cannot
    be saved stops the build before it has touched the output folder."""
    encoded = [(os.path.join(out, name), text.encode("utf-8")) for name, text in files]
    os.makedirs(out, exist_ok=True)
    for path, raw in encoded:
        with open(path, "wb") as f:
            f.write(raw)
        shown = os.path.relpath(path)
        print(f"  {path if shown.startswith('..') else shown}  ({len(raw):,} bytes)")


# The policy the loader page is built for. The single-file page cannot use it: its script and styles are inline.
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; "
       "base-uri 'none'; object-src 'none'")


def no_constants(name):
    raise ValueError(f"{name} is not allowed in JSON")


def load_json(path):
    """Read strict JSON: NaN and Infinity, which Python would accept, are refused."""
    with open(path, encoding="utf-8") as f:
        return json.load(f, parse_constant=no_constants)


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def json_for_script(text):
    """Make JSON safe inside a <script> element, or inside JavaScript source.

    Every "<", ">" and "&" becomes a \\uXXXX escape, which is legal JSON wherever those characters can occur
    (they only occur inside strings), so the text can hold neither "</script" nor "<!--". U+2028 and U+2029
    are escaped as well, for JavaScript engines that treat them as line ends.
    """
    return (text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
            .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"))


def js_for_script(text):
    """Make this tool's own JavaScript safe inside a <script> element ("</" only occurs in its string literals)."""
    if "<!--" in text or re.search(r"<script", text, re.I):
        raise ValueError("the script contains '<!--' or '<script', which cannot be inlined safely")
    return text.replace("</", "<\\/")


def fill_template(page, parts):
    """Put each part in its place in ONE pass, so that text that has been put in is never read again for tokens."""
    return re.sub(r"\{\{([A-Z]+)\}\}", lambda m: parts[m.group(1)] if m.group(1) in parts else m.group(0), page)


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
        data = load_json(args[0])
    except RecursionError:
        print(f"ERROR  cannot read {args[0]} as JSON: it is nested too deeply", file=sys.stderr)
        return 2
    except (OSError, ValueError) as e:
        print(f"ERROR  cannot read {args[0]} as JSON: {validator.printable(str(e))}", file=sys.stderr)
        return 2
    if not isinstance(data, dict):
        print(f"ERROR  {args[0]}: the top level must be a JSON object", file=sys.stderr)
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

    basemap = json_for_script(compact(load_json(os.path.join(ROOT, "src", "basemap.json"))))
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
    try:
        data_json = compact(data)
    except ValueError as e:
        print(f"ERROR  {args[0]} cannot be written as JSON: {e}", file=sys.stderr)
        return 2

    def fill(meta, css_part, container, js_part):
        return fill_template(page, {"LANG": lang, "TITLE": title, "META": meta, "CSS": css_part,
                                    "CONTAINER": container, "JS": js_part})

    files = [("records-map.js", js), ("records-map.css", css), ("records-map.json", data_json), ("index.html", fill(
        '<meta http-equiv="Content-Security-Policy" content="' + html.escape(CSP, quote=True) + '">\n',
        '<link rel="stylesheet" href="records-map.css">',
        '<div data-records-map="records-map.json" data-heading-level="1"></div>',
        '<script src="records-map.js" defer></script>')), ("records-map.single.html", fill(
        "",
        "<style>\n" + css + "</style>",
        '<div data-records-map data-heading-level="1"><script type="application/json">' + json_for_script(data_json) + "</script></div>",
        "<script>\n" + js_for_script(js) + "</script>"))]
    try:
        print(f"Built from {args[0]}:")
        write_all(out, files)
    except UnicodeEncodeError:
        print(f"ERROR  {args[0]} has text that cannot be saved as UTF-8; nothing was written", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
