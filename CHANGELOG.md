# Changelog

The tool's version and the data schema's version are numbered separately. The schema's version is the `schema_version` of a data file.

## Tool 1.0.0, schema 1.0 (unreleased)

First version as a standalone tool, made from the single-page draft of 27 Dec 2026.

### Fixed

- On an iPhone, dragging a zoomed timeline with one finger moves it through the years. The redraw during the drag used to remove the element under the finger, so Safari lost track of the finger and took the next one for half of a pinch.

### Added

- **Dark colors**, used when the reader's device asks for them. `data-theme="light"` on the map's container keeps it light.
- A person's `url` is linked as "More about this person" (`person_page` in `site.strings`), in their own view and above the timeline of a place tied to them.
- **Records not tied to one place**: a top-level `record_sets` list for records organized by person (consular death reports, tracing-service files). A set closes a gap only for the events that name it, never for a whole place.
- **Copy link** copies the page's address with its present state: the place, person, search or year, filtered records, timeline years, Gaps, borders, and the map's view. Opening the link brings the page back to that state.
- Search matches the beginnings of words, in any order: "jos mit" finds Joseph MITTMAN.
- A chosen person's events are listed in every place tied to them, and clicking their name in a place opens their details instead of clearing them.
- Selecting a place no longer moves or zooms the map. The **◎** button now centers on the selected place (or fits a chosen person's places) at the current zoom, and is marked when the selected place is out of view. **All places** still returns to the full map.
- Gaps is one switch (no separate "List of gaps" and "Turn off" buttons). It keeps the current selection, combines with a chosen person, search, or year, and rings gap places in red by the number of uncovered events.
- One JSON data file drives the page: `site`, `places` with their `records`, and optional `people` with their `events`. Documented in `docs/data-dictionary.md` and `schema/records-map.schema.json`.
- `scripts/validate.py`, `scripts/build.py`, and `scripts/convert_draft.py` (from the draft's `records-data.json`).
- Two builds: a loader (`records-map.js`, `records-map.css`, and a data file named in a `data-records-map` attribute) for adding the map to a website, and one self-contained HTML file.
- Gaps: a **Gaps** view listing the places where people's dated events fall in years with no online record, and the places with people and no records at all; a **People** row of ticks on each place's timeline, red where there is no online record; hollow dots for places with people and no records. `site.gap_rule` chooses whether any record type or only the matching type closes a gap.
- Licensed under the Apache License 2.0 (`LICENSE`, `NOTICE`).
- The timeline can be zoomed and moved sideways: **+**, **−**, and **Reset** buttons; pinch, or Ctrl/⌘ and the wheel, to zoom about the pointer; drag, Shift and the wheel, or a sideways scroll to move; arrow keys, **+**, **−**, **0**, and Home from the keyboard. It zooms in to about ten years and never out past the full span. The axis spacing adapts (50, 20, 10, 5, 2, or 1 years), the People row's ticks are grouped again for the visible scale, and bars that run past an edge are cut and notched. The zoom is kept per place.
- **The records**: a third list on the opening view, after **The places** and **The people**, of every record set in the data, grouped by the archive or website that holds it (`repository`, else `site`), with the number of record sets and places in each group. Selecting a line opens its place with the list filtered to that record. The search box also finds record sets by repository, site, reference, or title. Each of the three headings shows its count.
- People with no placed event are searchable and have their own view, but are not listed as a separate group.
- A built-in record type `emigration`, "Emigration lists", for passenger departure lists kept at a port or by an emigration office, with its own row on the timeline after deaths. Under the `same_type` gap rule an emigration event is answered only by an emigration list, and an immigration event only by an immigration record.
- People: they can be searched; choosing one rings their places on the map and draws their dated events as labeled lines on the timelines; each place lists its people. All of this is absent when the data has no people.
- Selecting a bar on the timeline, or a row's name, filters the list of records, with a **Clear filter** button.
- A note under the legend saying that its colors apply to the whole page.
- Legend labels and colors, record types, event types, the map's starting view and lettering, and the page's wording can be set in the data file.
- Keyboard use of the map (arrow keys, **+**, **−**, Enter) and of the timeline; visible focus; reduced motion respected.
- Sample data with real towns and invented families.

### Security

Found in a review before release; none was in a published version.

- `scripts/build.py` filled its page template with chained replacements, so a template token inside the data (`{{JS}}`) was expanded and could run script in the single-file page. The template is now filled in one pass, and data is never read for tokens.
- Addresses such as `java<tab>script:…`, `\\other.example/x`, and `/\other.example/y` passed as relative links. The page now reads an address the way a browser does and makes a link only for `http`, `https`, `mailto`, and relative addresses that stay on the same site; the validator refuses spaces, control characters, and backslashes in addresses.
- `<!--` in the data broke the single-file page. Inlined JSON now has every `<`, `>`, and `&` written as a `\u` escape.
- Names that every JavaScript object answers to (`constructor`, `__proto__`) used as an id, a repository, or an access category crashed the page, and such an access category counted as an online record. Lookup tables keyed by data no longer have a prototype.
- `NaN` and `Infinity` in a data file are refused by the build and the validator with a plain error.
- A year in the millions made the timeline loop without end. The page ignores years outside 0 to 3000 and caps the number of axis labels.
- The page no longer writes `style` attributes, so the loader build runs under a Content-Security-Policy with no inline-style exception; the built `index.html` carries that policy. See "Deploying safely" in the README.

### Changed from the draft

- The basemap is wider: Europe to the Urals, the Caucasus, and Asia Minor (11 west to 62 east, 34 to 71.5 north), in place of Central and Eastern Europe only. It is cut at its edges instead of squeezed against them, is about 170 KB (was 62 KB), and records its own extent, which the validator reads. `scripts/make_basemap.py` cuts a basemap for any region from Natural Earth GeoJSON. The map can be zoomed out far enough to show all of it on a phone.
- The mouse wheel no longer zooms the map on its own: an ordinary scroll over the map scrolls the page, and a brief hint ("Hold Ctrl to zoom", or ⌘ on Apple devices) appears. Ctrl or ⌘ with the wheel, or a trackpad pinch, zooms. Dragging and the **+** and **−** buttons are unchanged.
- Selecting a bar on the timeline no longer scrolls the page to the record.
- Timelines are drawn at the width of the screen, so their lettering stays readable on a phone; on a narrow screen each row's name is above its bars.
- Styles are scoped to the map's container, so the map can sit inside another site's page.
- Map lettering (provinces, seas, reference towns) comes from the data file instead of the script.
- A memorial book's year is `published`, not `from`.
- Larger touch targets for places and bars.
- The map is not redrawn in full for every movement of a drag: the places slide with the outlines and are laid out again at intervals. A label that has no room appears when the pointer or the keyboard is on its place. Long lists scroll inside a fixed height. Checked with 250 places and 800 people.

### Removed

- The "DRAFT" ribbon.
