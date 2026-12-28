# Changelog

The tool's version and the data schema's version are numbered separately. The schema's version is the `schema_version` of a data file.

## Tool 1.0.0, schema 1.0 (unreleased)

First version as a standalone tool, made from the single-page draft of 27 Dec 2026.

### Added

- One JSON data file drives the page: `site`, `places` with their `records`, and optional `people` with their `events`. Documented in `docs/data-dictionary.md` and `schema/records-map.schema.json`.
- `scripts/validate.py`, `scripts/build.py`, and `scripts/convert_draft.py` (from the draft's `records-data.json`).
- Two builds: a loader (`records-map.js`, `records-map.css`, and a data file named in a `data-records-map` attribute) for adding the map to a website, and one self-contained HTML file.
- People: they can be searched; choosing one rings their places on the map and draws their dated events as labeled lines on the timelines; each place lists its people. All of this is absent when the data has no people.
- Selecting a bar on the timeline, or a row's name, filters the list of records, with a **Clear filter** button.
- A note under the legend saying that its colors apply to the whole page.
- Legend labels and colors, record types, event types, the map's starting view and lettering, and the page's wording can be set in the data file.
- Keyboard use of the map (arrow keys, **+**, **−**, Enter) and of the timeline; visible focus; reduced motion respected.
- Sample data with real towns and invented families.

### Changed from the draft

- Selecting a bar on the timeline no longer scrolls the page to the record.
- Timelines are drawn at the width of the screen, so their lettering stays readable on a phone; on a narrow screen each row's name is above its bars.
- Styles are scoped to the map's container, so the map can sit inside another site's page.
- Map lettering (provinces, seas, reference towns) comes from the data file instead of the script.
- A memorial book's year is `published`, not `from`.
- Larger touch targets for places and bars.

### Removed

- The "DRAFT" ribbon.
