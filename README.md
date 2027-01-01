# Records Map

[![Tests](https://github.com/dmittman/records-map/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/dmittman/records-map/actions/workflows/tests.yml)
[![Release](https://img.shields.io/github/v/release/dmittman/records-map)](https://github.com/dmittman/records-map/releases/latest)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)

A map and timeline of records availability, for family-history research.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot.png" alt="The sample map: towns of Central and Eastern Europe as colored dots, and below it the timeline of records for Lemberg, today Lviv">
</picture>

**Try the sample:** [dmittman.github.io/records-map](https://dmittman.github.io/records-map/), with real towns and invented families.

**See it in use:** [Records of the Old Country](https://www.davidmittman.org/genealogy/records-map/), the map this tool was made for, and [a small map of one town and its neighbors](https://www.davidmittman.org/genealogy/records-map-milejczyce/), made to answer a single question.

You list the places you research and, for each, the records that exist: which years, and how they can be read (indexed with page images, page images only, index only, in an archive, lost, …). The tool draws a historical-style map with a dot for each place, a color-coded timeline for each place, and a list that says where and how to read each record. Optionally you list people and their events; choosing a person shows their places on the map and marks their birth, marriage, death, and other dates on the timelines, so you can see at a glance whether a register survives for the year you need.

Its main use is finding gaps: places where you have people but have not looked for records, and events that fall in years for which no online record is noted.

Everything is driven by **one JSON data file**. There are no dependencies, no build tools beyond two Python scripts, no CDN, and no trackers. The result is static files that work on any web host, or one self-contained HTML file that works straight from a folder.

## Quick start

Download the source from the [latest release](https://github.com/dmittman/records-map/releases/latest) and unpack it, or clone this repository. You need Python 3.9 or later (standard library only); the one that comes with a Mac will do. Type these commands in a terminal, in the tool's folder. On Windows, type `python` or `py` in place of `python3`.

```sh
python3 scripts/validate.py sample/records-map.sample.json
python3 scripts/build.py sample/records-map.sample.json
```

Then open `dist/records-map.single.html` in a browser. That is the sample: real towns, invented families, illustrative records.

To see the other build, which loads its data from a separate file, it must come from a web server:

```sh
python3 -m http.server 8000 --directory dist
```

and open `http://localhost:8000/`.

## Using the page

- **Map.** Drag to move. To zoom, pinch, use **+** and **−**, or hold Ctrl (⌘ on a Mac) and scroll. An ordinary scroll over the map scrolls the page, and a short "Hold Ctrl to zoom" hint appears; **All places** shows everything again. Select a dot to see the place. Selecting a place, on the map or in a list, does not move the map, so neighboring places can be compared; **◎** centers the map on the selected place, and turns dark when that place is out of view. The dot's color is the best access among that place's records. From the keyboard: Tab to the map or to a place, arrow keys to move, **+** and **−** to zoom, Enter to select.
- **Search.** Type part of a place's name (any of its names), a surname, a person's name, the name of an archive or website (or a call number, or a record's title), or a four-digit year. A year shows the places with a record that covers it, and draws a red line on the timelines. Several words may be typed in any order, and each may be only the beginning of a word: "jos mit" finds Joseph MITTMAN.
- **Copy link.** Copies the page's address with everything as it stands: the selected place and person, the search or year, a filtered list of records, the timeline's years, Gaps, borders, and the map's position. The state is in the part of the address after `#`, which browsers do not send to the server. A link names places and people by their `id`, so keep ids stable; a record set without an `id` is named by its type and years.
- **Timeline.** One row per type of record (births, marriages, deaths, emigration lists, censuses, and so on), colored by access. Select a bar to show only that record in the list below; select a row's name to show only that type. **Clear filter** brings the whole list back.
- **Zooming the timeline.** It starts with the whole span in view. **+** and **−** zoom, down to a window of about ten years, and **Reset** shows everything again. You can also pinch, or hold Ctrl (⌘ on a Mac) and scroll, to zoom about the pointer. When zoomed, drag sideways to move through the years, or use Shift and scroll, or a sideways scroll. From the keyboard, with the timeline focused: left and right arrows move, **+** and **−** zoom, **0** or Home resets. The axis changes its spacing as you zoom (from 50 years down to 1), clusters in the People row come apart, and a bar that runs past an edge is cut there with a small notch. The zoom belongs to the place: it is kept while you filter, switch Gaps, or choose a person, and dropped when you choose another place. In a person's view, the timelines of that person's places zoom together.
- **The places, the people, the records.** Before anything is selected, the page lists all three, each with its count. **The records** lists every record set under the archive or website that holds it, with the number of record sets and places for each; within a group they are in order of place, type, and first year. Selecting a record set opens its place with the list showing that record alone, as selecting its bar on the timeline does; **Clear filter** brings the others back.
- **People.** Choosing a person rings their places on the map, dims the others, and draws labeled lines for their dated events on the timelines (solid for events at that place, dashed for events elsewhere). They stay chosen as you move from place to place: a place tied to them lists their events above its timeline, and another place shows their dates as dashed lines where its timeline covers those years. Their name opens their details, and **Clear person** removes them. Each place lists the people tied to it.
- **Gaps.** The **Gaps** button is a switch, like **Today's borders**. Turned on, it rings in red each place to go after (a wider ring for more events), dims the rest, and, when no place is selected, lists those places: the ones where a person's dated event falls in a year that no online record covers (most such events first), and the ones that have people and no records noted at all. It stays on while you select places, people, or years, and adds to those filters; press it again to turn it off.
- **Hollow dots.** A place with people and no records noted is drawn as a hollow, dashed dot.
- **Legend.** One set of colors is used everywhere on the page: the map, the timelines, the place details, and the list of records.

## Write your own data file

1. Copy `sample/records-map.sample.json` and replace its contents with your own. Any name will do; `my-records.json` is used below.
2. Follow `docs/data-dictionary.md`, which describes every field. The smallest valid file is:

   ```json
   {
     "schema_version": "1.0",
     "places": [
       {
         "id": "brody", "name": "Brody", "lat": 50.08, "lon": 25.15,
         "records": [
           { "type": "births", "from": 1815, "to": 1861, "access": "index" }
         ]
       }
     ]
   }
   ```

3. Check it, and fix what it reports. Each message names the place and the record:

   ```sh
   python3 scripts/validate.py my-records.json
   ```

   Add `--unknown` to list fields the tool does not know, which catches misspelled field names; `--strict` to treat warnings as errors.
4. Build it:

   ```sh
   python3 scripts/build.py my-records.json
   ```

The data file is published as it is, so put in it only what you would put on a public page. See the note on privacy in the data dictionary before adding people.

If your editor understands JSON Schema, point it at `schema/records-map.schema.json` (the sample does this with its `$schema` line) and it will check the file as you type.

## What the build makes

`python3 scripts/build.py DATAFILE [--out DIR]` validates the file and writes to `dist/` (or `DIR`):

| File | What it is |
|---|---|
| `records-map.js` | The script, with the basemap inside it |
| `records-map.css` | The styles. Every rule is scoped to the map's container, so it does not disturb the rest of a page |
| `records-map.json` | Your data, minified |
| `index.html` | A plain page that loads the three files above. Needs a web server |
| `records-map.single.html` | Everything in one file. Works when opened from a folder, sent by email, or uploaded anywhere |

## Add it to a website

Copy `records-map.js`, `records-map.css`, and `records-map.json` into your site, and put this where the map should appear:

```html
<link rel="stylesheet" href="/records-map/records-map.css">
<div data-records-map="/records-map/records-map.json"></div>
<script src="/records-map/records-map.js" defer></script>
```

That is all. The script fills every element that has a `data-records-map` attribute with the data file named in it.

- **Updating the data** means replacing `records-map.json`. The script and styles change only when the tool does. You may also keep your data file in your site's own repository and point `data-records-map` at it directly, without building, as long as it passes the validator.
- **Dark colors.** The map turns dark when the reader's device is set to dark. If your page is always light, add `data-theme="light"` to the map's `div`.
- **Headings.** The map's title is an `<h2>`, with `<h3>` and `<h4>` below it. If the map is the whole page, add `data-heading-level="1"`. If your page has its own heading for the map, leave `site.title` out of the data.
- **Width.** The map fills its container, up to 1100 pixels. It is laid out for phones from 380 pixels wide.
- **Site generators** (Jekyll, Hugo, Eleventy, Astro, …): put the three files with your static assets, and the three lines above in a page or a layout.
- **Content Security Policy.** See "Deploying safely" below. The loader build needs no inline script or style.
- **Another basemap.** Add `data-basemap="/path/to/basemap.json"` to use your own outlines in the format of `src/basemap.json` (`countries`, `rivers`, `lakes`, as lists of `[lon, lat]` points), or `data-basemap="none"` for no outlines.
- **From your own script.** `RecordsMap.init(element)` fills one element and returns a promise for an object with `selectPlace(id)`, `selectPerson(id)`, and `clear()`.

## Deploying safely

The page shows whatever is in the data file, so treat the data file as part of your site.

- **Prefer the loader build on a website.** `records-map.js` and `records-map.css` are plain files, and the script puts no inline script, inline style, or event-handler attribute into the page, so it runs under a strict Content-Security-Policy. The single-file build is for opening from a folder or sending to someone: its script and styles are inline, so it cannot run under such a policy.
- **Recommended policy** for the page that holds the map (the built `index.html` carries the same policy in a `<meta>` tag, except for `frame-ancestors`, which only works as a header):

  ```
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'
  ```

  Add to it whatever the rest of your page needs. Category colors set in the data still work: the script sets them as CSS custom properties, which the policy allows.
- **Host the data file on the same site** as the page. The script fetches the address in `data-records-map` and shows what it gets; do not point it at a file that someone else controls.
- **Run the validator in your site's build**, and fail the build on errors: `python3 scripts/validate.py my-records.json`. `scripts/build.py` does this for you. The page defends itself as well (all text is escaped; only `http`, `https`, and `mailto` addresses, and relative addresses on the same site, become links; absurd years are ignored), but the validator tells you what is wrong and where.
- **Subresource Integrity** is needed only if you serve the script or styles from another origin (a CDN). Served from your own site, it adds nothing.
- **Links** in the data open in a new tab with `rel="noopener noreferrer"`.
- **Privacy.** The data file is public to anyone who can open the page, including fields the page does not show.

## Cut a basemap for another region

The outlines in `src/basemap.json` were cut from Natural Earth with `scripts/make_basemap.py`. To make your own you need three Natural Earth files as GeoJSON, which are not part of this repository: `ne_50m_admin_0_countries.geojson`, `ne_50m_lakes.geojson`, and `ne_10m_rivers_lake_centerlines.geojson` (the script also reads it under the name `ne_10m_rivers.geojson`). Natural Earth publishes shapefiles at [naturalearthdata.com](https://www.naturalearthdata.com/downloads/); GeoJSON copies are in the `geojson` folder of its repository, [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector). Put them in one folder and run:

```sh
python3 scripts/make_basemap.py FOLDER --bbox -11,34,62,71.5 --tolerance 0.03
python3 scripts/build.py my-records.json
```

`--bbox` is west, south, east, north in degrees. `--tolerance` is how far, in degrees, an outline may move when it is simplified: smaller is finer and larger. `--min-island`, `--min-lake`, `--river-rank`, and `--rivers` choose what is kept; run the script with no arguments for the details. The file records its own `extent`, which the validator uses to warn about places that fall outside it. Region, sea, and town lettering is not in the basemap: it comes from `site.map.labels` in your data.

A basemap can have two levels of detail. `--detail-bbox` names a box inside `--bbox` that is cut with the options above; the rest is cut more coarsely, with `--coarse-tolerance` (0.15 by default), `--coarse-min-island`, `--coarse-min-lake`, `--coarse-river-rank`, and `--coarse-rivers`. An outline that crosses the edge of the box stays one line, a border comes out the same for the countries on both sides of it, and a river drawn in the box is followed to the end of its line outside. The shipped file was made this way (about 350 KB):

```sh
python3 scripts/make_basemap.py FOLDER --bbox -180,-58,180,84 --detail-bbox -11,29,62,71.5
```

To put your own region in detail and keep the rest of the world around it, change `--detail-bbox`. For a small file with one region only, as in the first command, leave `--detail-bbox` out: the Europe of that command is about 170 KB.

## Check the tool itself

```sh
node --check src/records-map.js
node tests/sanity.cjs                 # the search, filter, timeline, and safety checks, on the sample
node tests/sanity.cjs my-records.json # the same, on your data
python3 tests/test_build.py           # the build and the validator against hostile and broken files
python3 tests/test_consistency.py     # the script, schema, validator, and documents agree
python3 tests/test_page.py            # the built pages, opened in headless Chrome or Chromium
```

They run automatically on GitHub for every change. Node is needed only for the first three, and Chrome or Chromium only for the last, which is skipped without one. Neither is needed to build or use the tool.

## What is in this folder

| Path | What |
|---|---|
| `src/` | The script, the styles, the page template, and the basemap |
| `schema/records-map.schema.json` | JSON Schema for the data file |
| `docs/data-dictionary.md` | Every field, and every rule the validator checks |
| `sample/records-map.sample.json` | Sample data: real towns, invented families |
| `scripts/validate.py` | Checks a data file |
| `scripts/build.py` | Builds `dist/` from a data file |
| `scripts/make_basemap.py` | Cuts a basemap for any region from Natural Earth GeoJSON |
| `tests/` | The checks described above |
| `AGENTS.md` | Instructions for an AI agent asked to write a data file or deploy the map |
| `LICENSE`, `NOTICE` | The Apache License 2.0, and the notices that go with copies |
| `dist/`, `local/` | Build output and private working files; not committed |

## Limits

- The Gaps view compares years only, and by default counts any online record at the place: a marriage register that covers 1851 hides a birth in 1851. Set `"gap_rule": "same_type"` in `site` to require a births register for a birth, a marriages register for a marriage, a deaths register for a death, a deaths register or a cemetery record for a burial, an emigration list for an emigration, and an immigration record for an immigration.
- Built for a few hundred places and about a thousand people. The script's own checks run a file of 250 places and 800 people, and the validator warns about a file much larger than that. A person's view draws timelines for their first 24 places and lists the rest by name.
- The basemap covers the world from 58 south to 84 north. Europe to the Urals, the Caucasus, Asia Minor, and the Levant (longitude 11 west to 62 east, latitude 29 to 71.5 north) are drawn in detail; the rest of the world is drawn more coarsely, enough to show where a place is and not the shape of a harbor. To put another region in detail, cut another basemap (see "Cut a basemap for another region"). A place beyond those latitudes is still drawn and can be selected, on blank paper, and the validator warns.
- The access categories are fixed at seven; their labels and colors can be changed.
- On a touch screen, a finger on the map moves the map, not the page; scroll the page from outside the map. On a timeline, a vertical swipe scrolls the page and a sideways one moves the timeline.

## Credits

Map outlines (coastlines, rivers, lakes, and today's borders) are from [Natural Earth](https://www.naturalearthdata.com/), which is in the public domain, cut to the region and simplified.

## Prior art and acknowledgments

records-map stands on ideas that others worked out first. No code or data was copied from any of them, but they deserve the credit for the idea.

The closest is [Zeydele](https://zeydele.com/), Leo Katz's finding aid, whose town pages show "What survives, by decade": a grid of births, marriages, and deaths marked as online, catalogued only, or indexed, with the archive and shelfmark for each book. Our color-coded timeline and click-to-filter record list follow the same idea. Miriam Weiner's [Routes to Roots Foundation](https://www.rtrfoundation.org/) archive database established the town-by-town inventory of surviving records. The [JRI-Poland Town Explorer](https://jri-poland.org/town/) and [Geneteka](https://geneteka.genealodzy.pl/) each show what exists or is indexed for a locality. [Duck Inspector](https://inspector.duckarchive.com/en) links archive references to wherever the scans live. The [Gesher Galicia Map Room](https://maps.geshergalicia.org/) and the [Meyers Gazetteer](https://www.meyersgaz.org/) show how much a historical map adds to place research. The FamilySearch Research Wiki's "index only" and "index & images" labels shaped our vocabulary for access.

records-map differs in scope. Those are large, hosted databases that cover every town in a region. records-map is a small static page that you host yourself, driven by one JSON file that you write about the places your own family came from. One schema ties together a family's places, the record sets for each, and the people being researched, so a person's dated events can be drawn against what survives and the gaps stand out. It is a notebook for one family's research, not a catalogue, and no substitute for the sources above; use them to fill it in.

If we have missed a project that belongs here, please open an issue.

## Questions and problems

Please [open an issue](https://github.com/dmittman/records-map/issues). To report a security problem privately, see [SECURITY.md](SECURITY.md). This is version 0.1, made by one person for a family's research, so expect changes; they are listed in [CHANGELOG.md](CHANGELOG.md).

## License

Copyright 2026 David Mittman.

Licensed under the [Apache License, Version 2.0](LICENSE). You may use, change, and share this tool under its terms; keep the `NOTICE` file with copies you pass on. The software is provided as is, without warranties of any kind.

The Natural Earth data in `src/basemap.json` is in the public domain. The sample data is invented.
