# Instructions for AI agents

You have been asked to write or update a Records Map data file, or to deploy the map. Follow these steps exactly. Paths are relative to this repository's root.

## Facts

- The page is driven by one JSON file. Its format is schema version `1.0`.
- Schema: `schema/records-map.schema.json` (JSON Schema, draft 2020-12).
- Field meanings and rules: `docs/data-dictionary.md`. Read it before writing data.
- Worked example: `sample/records-map.sample.json`.
- Validate: `python3 scripts/validate.py DATAFILE` (exit 0 = valid, 1 = errors, 2 = not JSON).
- Build: `python3 scripts/build.py DATAFILE --out OUTDIR` (validates first; refuses to build on errors).
- Requirements: Python 3.9 or later, standard library only. Node is optional, for `tests/sanity.cjs`.
- Do not edit `dist/`; it is build output. Do not edit `src/` to change content; content lives only in the data file.

## Writing a data file

1. Start from this skeleton. `schema_version` and `places` are required.

   ```json
   {
     "schema_version": "1.0",
     "site": { "title": "…", "subtitle": "…" },
     "places": [],
     "people": []
   }
   ```

2. For each place, give `id`, `name`, `lat`, `lon`, and what you know of `alt_names`, `modern_name`, `jurisdictions`, `notes`, `records`.
3. For each record series, give `type` (for a passenger departure list kept at a port or by an emigration office, `emigration`; for an arrival list, `immigration`; do not file either under `other`) and `access`, and what you know of `from`, `to`, `community`, `repository`, `reference`, `site`, `urls`, `index_urls`, `notes`, `verified`.
4. Add `people` only when asked to. Each event's `place` must be the `id` of a place in the file. When an event's place is unknown, or known only as a country or region, leave `place` out and put what is known in `place_name`; do not guess a town. A person with no placed event is valid: the search box finds them, and they are not on the map.
   A place where people lived and no records have been looked for is entered with `"records": []`. That is the point of the tool: it shows the gap.
5. Run the validator. Fix every `ERROR`. Read every `WARN` and fix it or tell the user why it stands. Run it once more with `--unknown` and correct any misspelled field names it lists.
6. Run `node tests/sanity.cjs DATAFILE` if Node is available.

## Rules

- **Do not invent.** Enter only what the user's sources say. A year range, a call number, or a web address that you have not seen in a source is left out, not guessed. If the source is unsure, say so in `notes`, and set `approximate` for uncertain years.
- **Choose `access` by what can be done today:**
  - `indexed_scans`: a name index and page images are both online.
  - `scans`: page images are online, with no name index.
  - `index`: a name index is online; the page is not. Also for years when the register is lost and only its original index book survives online: write one entry, and say so in `title` or `notes`.
  - `offline`: the record exists, and must be requested or visited.
  - `unknown`: what survives has not been established.
  - `none`: a search was made and found nothing. Say in `notes` what was searched and when.
  - `lost`: known not to survive, and no index survives either.
- **Each note stands alone.** The page filters and rearranges records, so never write "above," "below," or "the next entry" in `notes`. Name the record and its years.
- **One entry per stretch of years with one kind of access.** If births are indexed for 1830–1870 and only scanned for 1871–1900, write two records.
- **A blank is not a claim.** Do not add `none` or `lost` entries to fill gaps. A gap on the timeline means only that nothing is entered. The Gaps view is computed by the page (see "Gaps" in the data dictionary); there is no gap field to write.
- **Coordinates** are decimal degrees, `lat` then `lon`, north and east positive, two to four decimals. The shipped basemap covers the world from 58 south to 84 north, so the validator cannot tell that `lat` and `lon` are swapped: check each pair against the place's country (a place in Europe has a `lat` between about 35 and 71). The validator warns only when a place falls outside the basemap's extent; such a place is still drawn, so say so to the user instead of moving it.
- **Ids** are lower-case ASCII letters, digits, `_`, and `-`. Keep existing ids when updating a file: events refer to places by id.
- **Years** are JSON numbers (`1874`). **Dates** of events are text: `"1874"`, `"1874-05"`, or `"1874-05-12"`. `verified` is a full date, `"2026-12-27"`: the day the entry was actually checked, not today's date by default.
- **Web addresses** start with `https://` or `http://`. Never put credentials, session tokens, or personal data in an address.
- **Privacy.** The data file is published exactly as written, and is readable by anyone who can open the page. Do not add living people, or private notes, without the user's explicit instruction. Fields the page does not use are still in the published file: remove private ones.
- **Text is plain text.** No HTML or Markdown in any field.
- **Extra fields** are ignored by the page and allowed by the schema. Do not rely on them being displayed.
- When updating an existing file, change only what you were asked to change, and keep the order of places and records.

## Deploying

Ask the user before publishing anything. Then:

1. `python3 scripts/build.py DATAFILE --out OUTDIR`
2. For an existing website, copy `OUTDIR/records-map.js`, `OUTDIR/records-map.css`, and `OUTDIR/records-map.json` into the site's static files, and add to the page:

   ```html
   <link rel="stylesheet" href="/PATH/records-map.css">
   <div data-records-map="/PATH/records-map.json"></div>
   <script src="/PATH/records-map.js" defer></script>
   ```

   Use `data-heading-level="1"` on the `div` only if the map's title is the page's main heading.
3. For a page with no site, use `OUTDIR/records-map.single.html`: it holds everything.
4. Check the result: the page returns 200; the browser console has no errors; the number of dots on the map equals the number of places; selecting a place shows its timeline and its records; if the file has people, searching a person's name finds them, and the **Gaps** button lists places; "The records" lists every record set under its archive or website, and selecting one opens its place with that record alone in the list.
5. When only the data has changed, replace `records-map.json` alone, after validating it.

## Changing the tool

- `src/records-map.js` has two parts: pure functions (exported as `RecordsMap.core`, covered by `tests/sanity.cjs`) and the page. Keep new logic in the first part and add a check for it.
- The tool is under the Apache License 2.0 (`LICENSE`, `NOTICE`). Do not add code or data under terms that conflict with it, and do not fill in the README's "Prior art and acknowledgments" section unless asked.
- The wheel never takes over page scrolling: over the map or a timeline it zooms only with Ctrl or Command held (`core.wheelZoom`). Keep it that way.
- The timeline's zoom is a window in years (`st.tl`), clamped by `core.clampWindow`; `core.timelineLayout` lays everything out for that window. Change the window, then call `tlRedraw()`, which redraws only the timelines.
- Security rules for the script: every string from the data goes through `esc()` before it enters markup; every address goes through `safeUrl()`; no `style=` attribute, inline handler, `eval`, or `document.write` in generated markup (colors are classes: `rm-bg-`, `rm-fill-`, `rm-edge-`); every lookup table whose keys come from the data is made with `dict()` (no prototype), and fixed tables are tested with `own()`. In `scripts/build.py`, data is inlined only through `json_for_script()` and the template is filled in one pass by `fill_template()`. `tests/sanity.cjs` and `tests/test_build.py` hold a regression test for each; add one with any change in these areas.
- No dependencies, no network requests other than the data file, no build tooling beyond the Python scripts.
- A new optional data field raises the schema's second number. Update, together: `schema/records-map.schema.json`, `docs/data-dictionary.md`, `scripts/validate.py` (including its `KNOWN` lists), the sample, and `CHANGELOG.md`.
- After any change: `node --check src/records-map.js && node tests/sanity.cjs && python3 tests/test_build.py && python3 tests/test_consistency.py && python3 tests/test_page.py && python3 scripts/validate.py sample/records-map.sample.json && python3 scripts/build.py sample/records-map.sample.json`.
