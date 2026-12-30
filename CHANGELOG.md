# Changelog

The tool's version and the data schema's version are numbered separately. The schema's version is the `schema_version` of a data file.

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
