# Changelog

The tool's version and the data schema's version are numbered separately. The schema's version is the `schema_version` of a data file.

## 0.2.1 (tool), schema 1.0

### Fixed

- Under the `same_type` gap rule, a burial was answered only by a `deaths` record, so a burial in a year covered by an online cemetery record (a burial register, a card file, a list of graves) was still shown as having no online record. A burial is now answered by a `deaths` or a `cemetery` record. A death still needs a `deaths` record. Data files need no changes.

### Changed

- The basemap that ships with the tool covers the world from 58 south to 84 north; it used to stop at 34 north and 11 west. Europe to the Urals, the Caucasus, and Asia Minor are drawn as before, and that detail now reaches south to 29 north, to take in the Levant. The rest of the world is drawn more coarsely. `src/basemap.json` is about 350 KB (it was 170 KB), so `records-map.js` grows from about 263 KB to about 442 KB (83 KB to 140 KB compressed). A page that sets `site.map.bounds` opens where it did; a page that does not still opens on its own places.
- The map zooms out further: far enough to show the whole basemap on a phone.
- The validator's warning for a place outside the basemap now concerns only places beyond those latitudes. It used to catch most cases of a swapped `lat` and `lon`, and no longer does.

### Added

- `scripts/make_basemap.py` cuts a basemap with two levels of detail: `--detail-bbox` names the box drawn in full, and `--coarse-tolerance`, `--coarse-min-island`, `--coarse-min-lake`, `--coarse-river-rank`, and `--coarse-rivers` govern the rest. An outline that crosses the edge of the box is one line, a border is simplified the same way for the countries on both sides, and a river drawn in the box is followed to the end of its line outside it. The file records the box as `detail`. Without `--detail-bbox` the script's output is unchanged.

## 0.2.0 (tool), schema 1.0

A security and quality review of 0.1.0, by an independent reviewer and by scrambling the sample data. It found no way for a data file or a link to run script in the page. It did find ways to make the page slow or to confuse the scripts, fixed here. Data files need no changes.

### Security

- A data file that the validator passed could freeze the page: one event naming the same record set 100,000 times, a person with events in hundreds of places, or a place with thousands of record types. A set named twice now counts once (and the validator refuses it); a person's view draws at most 24 timelines and lists the other places by name; a timeline shows at most 60 event labels; and records are sorted and laid out without searching the list of types each time.
- A link to such a person could replace the whole page with an error. A link that cannot be opened now leaves the page as it was.
- `scripts/build.py` could stop half-way and leave the output folder with new scripts and an empty data file, when a string held half of a two-part character (`"\ud800"`). The validator now refuses such strings, and the build encodes everything before it writes anything.
- `scripts/validate.py` and `scripts/build.py` printed ids and field names from the data as they were, so a file could erase or forge lines of their report on a terminal. Control characters are now printed as codes.
- The validator accepted an id, a date, or a version followed by a line break, and digits of other scripts in a date. It now matches whole values and ASCII digits only.
- Unreadable files (not UTF-8, nested too deeply, a number thousands of digits long) and malformed map source files end with a plain error instead of a Python traceback.

### Fixed

- A value of the wrong kind in a data file that was never validated (a list or an object where text belongs) is left out, not shown as "[object Object]" or "NaN". Map lettering and bounds off the map are ignored.
- During a touch drag on a timeline, a tap on the drawing held under the finger could raise an error.
- The tests run on Python 3.9, the version that comes with a Mac. `scripts/build.py` prints plain paths.

### Added

- `SECURITY.md`: how to report a problem privately, and what counts as one.
- The validator warns when a file is larger than the page is made for (2,000 places, 5,000 people, 300 records in a place, 300 events of a person).
- `site.strings.person_more_places`, the wording for the list of a person's further places.

## 0.1.0 (tool), schema 1.0

First public release.

### The page

- **A map** of the places you research, drawn in a historical style with today's borders as an option. Each dot is colored by the best access to any record there; a hollow dot is a place with people and no records noted.
- **A timeline** for each place, one row for each type of record, color-coded by how the record can be read. It zooms and moves with the mouse, a finger, or the keyboard. Selecting a bar filters the list of records.
- **Gaps**: the places where a person's dated event falls in a year that no online record covers, and the places with people and no records at all. `site.gap_rule` chooses whether any record closes a gap or only one of the matching type.
- **People** (optional): choosing a person rings their places and draws their dated events on the timelines. A person or an event can link to a page about it.
- **Record sets** not tied to one place, such as consular death reports. They answer only for the events that name them.
- **Search** by place, former name, year, person, archive, website, or call number.
- **Copy link**: the address reproduces the page's present state.
- Light and dark colors, phone and desktop layouts, and keyboard use of the map and the timelines.

### The data and the build

- One JSON data file drives the page. It is described in `docs/data-dictionary.md` and `schema/records-map.schema.json`, checked by `scripts/validate.py`, and shown in `sample/records-map.sample.json` (real towns, invented families).
- `scripts/build.py` makes files for a website, which run under a strict Content-Security-Policy, and one self-contained HTML file.
- `scripts/make_basemap.py` cuts a basemap for any region from Natural Earth data. The one supplied covers Europe to the Urals, the Caucasus, and Asia Minor.
- Titles, labels, colors, record types, event types, and the page's wording can be set in the data file.
- `AGENTS.md` tells an AI agent how to write a data file and deploy the map.
- Checks of the script, the build, the documents, and the finished page in a real browser.
