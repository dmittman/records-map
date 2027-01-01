# Data dictionary

Schema version **1.0**. One JSON file drives the whole page. This document says what every field means and what the rules are. The same rules are in `schema/records-map.schema.json` (for editors and other tools) and are checked by `python3 scripts/validate.py DATAFILE`.

A complete example is `sample/records-map.sample.json`.

## General rules

- The file is UTF-8 JSON. Names are written as they should appear, with their own letters (`Przemyśl`, `Iași`).
- **Required** fields are marked. Everything else may be left out. Leave a field out instead of giving it an empty value.
- **Unknown fields are ignored**, so you may keep your own fields (a private note, the name of a source file) beside the documented ones. `scripts/validate.py --unknown` lists them, which catches misspelled field names.
- All text is shown as plain text. HTML in a text field is shown as written, not interpreted.
- A **year** is a whole number from 1000 to 2100 (`1874`, not `"1874"`). The page itself, which may be handed a file that was never validated, ignores any year outside 0 to 3000.
- An **id** is lower-case letters, digits, `_`, and `-`, starting with a letter or digit (`lviv`, `mendel-tannenwald`). Ids are never shown; they tie things together and must not change once other entries point to them.
- A **web address** starts with `http://` or `https://` (or `mailto:`), or is a relative address on the same site. It has no spaces, tabs, line breaks, control characters, or backslashes. Anything else (`javascript:`, for example, however it is disguised) is refused by the validator and is never made into a link by the page; if such a link has a `label`, the label is shown as plain text.
- A **link** is either a web address or an object `{"label": "Catalog", "url": "https://…"}`.

## Top level

| Field | Type | Required | Meaning |
|---|---|---|---|
| `schema_version` | text | yes | `"1.0"`. The page reads any `1.x` file. |
| `site` | object | no | Titles, the map's starting view and lettering, and the wording and colors of the legend. |
| `places` | list of places | yes | At least one. |
| `people` | list of people | no | Leave it out and the page has no people features: the search box searches places and years only. |
| `record_sets` | list of record sets | no | Records organized by person and not tied to one place. See below. |
| `$schema` | text | no | A path to the schema, for editors that check JSON as you type. |

## `site`

| Field | Type | Meaning |
|---|---|---|
| `title` | text | The heading, and the built page's title. |
| `subtitle` | text | A line under the heading. |
| `intro` | text | A paragraph above the search box. |
| `footnote` | text | A paragraph at the foot. The credit for the map outlines is added after it. |
| `language` | text | Language tag of the built page (`"en"`). |
| `map` | object | See below. |
| `access_categories` | object | New wording or colors for the legend. See below. |
| `record_types` | object | More record types, or new labels for the built-in ones. See below. |
| `event_types` | object | More event types for people, or new labels for the built-in ones. See below. |
| `gap_rule` | text | How the Gaps view decides that a person's event has an online record. `"any"` (the default): any online record at the place that covers the year. `"same_type"`: a `birth` or `baptism` needs a `births` record, a `marriage` a `marriages` record, a `death` a `deaths` record, a `burial` a `deaths` or a `cemetery` record, an `emigration` event an `emigration` record (a departure list), and an `immigration` event an `immigration` record (an arrival list); every other event (`residence`, `census`, `divorce`, `other`, and any type of your own) accepts any record. |
| `strings` | object | Replacements for the page's own wording (button names, headings), for translation. The keys are listed in `STR` near the top of `src/records-map.js`; a key that is not in that list is ignored. |

### `site.map`

| Field | Type | Meaning |
|---|---|---|
| `bounds` | object | The area the map shows at first and after **All places**: four numbers, `west`, `south`, `east`, `north`, in decimal degrees. Left out, the map fits all the places. |
| `show_modern_borders` | true/false | Whether **Today's borders** starts switched on. Default `false`. |
| `labels.regions` | list | Lettering for provinces or countries: `name`, `lat`, `lon` (the middle of the lettering), and `span`, the width it should cover in degrees of longitude (default 1.5). |
| `labels.seas` | list | Lettering for seas: `name`, `lat`, `lon`. |
| `labels.towns` | list | Reference towns that are drawn small, for orientation, where there is room: `name`, `lat`, `lon`. A town with the same name as one of your places is not drawn twice. |

The basemap that ships with the tool (`src/basemap.json`, from Natural Earth) covers the world from 58 south to 84 north. Europe to the Urals, the Caucasus, Asia Minor, and the Levant (longitude 11 west to 62 east, latitude 29 to 71.5 north) are drawn in detail, and the rest of the world more coarsely. The extent is written in the file itself (`extent`), and so is the box drawn in detail (`detail`). A place outside the extent is still drawn and can be selected, but sits on blank paper with no outlines around it, and the validator warns. To put another region in detail, cut a basemap with `scripts/make_basemap.py` (see the README).

Nothing on the map is fixed in the script: the lettering for regions, seas, and reference towns all comes from `site.map.labels`, so a map of another area, or a wider one, needs its own.

### `site.access_categories`

Every record belongs to one of seven access categories. The seven keys are fixed; their labels, descriptions, and colors can be changed. The order below is the order of the legend, and also the ranking used to color a place's dot: the dot takes the color of the most accessible category among its dated records.

| Key | Default label | Default color |
|---|---|---|
| `indexed_scans` | Indexed, with page images | `#2f6b4f` |
| `scans` | Page images only | `#c28a1e` |
| `index` | Index only | `#3d6f8e` |
| `offline` | In an archive, not online | `#9a8468` |
| `unknown` | Not yet determined | `#b9ad95` |
| `none` | Searched, nothing found | `#d9cdb0` |
| `lost` | Lost or destroyed | `#8c2f1f` |

To change one, give any of `label`, `description` (shown when the pointer rests on the legend), and `color` (a hex color, `#rgb` or `#rrggbb`):

```json
"access_categories": { "scans": { "label": "Scans, no index", "color": "#b5651d" } }
```

The default colors have brighter versions for dark mode. A color given here is used in both light and dark, so choose one that shows on both.

One color per category is used everywhere: the map's dots, the timeline's bars, and the left edge and swatch of each record in the list. `none` and `lost` are also drawn with a dashed outline, so they do not depend on color alone.

### `site.record_types` and `site.event_types`

Built-in record types, in the order of their rows on the timeline: `births`, `marriages`, `deaths`, `emigration`, `census`, `residents`, `directories`, `land`, `cemetery`, `court`, `military`, `immigration`, `holocaust`, `memorial_book`, `other`.

`emigration` ("Emigration lists") is for passenger departure lists kept at a port or by an emigration office: the Hamburg lists, for example. `immigration` is for the lists made on arrival.

Built-in event types: `birth` (b.), `baptism` (bap.), `marriage` (m.), `divorce` (div.), `death` (d.), `burial` (bur.), `residence` (res.), `census` (cen.), `emigration` (em.), `immigration` (imm.), `other` (ev.).

To add a type or rename one, map its key to a label; an event type may also have `abbr`, the short form drawn on the timeline:

```json
"record_types": { "school": "School records" },
"event_types": { "naturalization": { "label": "Naturalization", "abbr": "nat." } }
```

A type that is used but not defined still works: it gets a label made from its key, and the validator warns.

## A place

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | id | yes | Unique among places. |
| `name` | text | yes | The name shown on the map; usually the name used in the records. |
| `alt_names` | list of text | no | Other and historical names. All are searched. |
| `modern_name` | text | no | Today's name, with its country (`"Lviv, Ukraine"`). |
| `lat`, `lon` | number | yes | Decimal degrees; north and east are positive. Latitude from -85 to 85. |
| `jurisdictions` | list | no | The states or provinces the place belonged to, oldest first. Each is an object with `name` (required) and optional `from` and `to` years, or plain text when the dates do not fit that form. Shown as "Galicia, Austria (1772–1918); Poland (from 1918)". |
| `families` | list of text | no | Surnames tied to the place. Shown, and searched. |
| `notes` | text | no | A paragraph about the place and its records. |
| `links` | list of links | no | Pages about the place. |
| `records` | list of records | no | See below. May be empty or left out: a place where people lived and no records have been looked for yet. Such a place is drawn as a hollow, dashed dot, is marked "People here, records not yet looked for", and is listed in the Gaps view. |

## A record

One entry is one series of records for one stretch of years with one kind of access. When a register is indexed for some years and only scanned for others, write two entries.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `type` | id | yes | A record type (above). Records of one type share a row on the timeline. |
| `access` | text | yes | One of the seven access categories. |
| `from` | year | no | The first year covered. |
| `to` | year | no | The last year covered. Left out, the record covers the one year in `from`. Must not be earlier than `from`. |
| `approximate` | true/false | no | The years are approximate; shown as "about 1790–1880". |
| `published` | year | no | For a book or other publication, the year it appeared, in place of `from` and `to`. |
| `title` | text | no | What to call the entry. Left out, it is named from its type and community: "Births (Jewish)". |
| `community` | text | no | The faith or community that kept the register (`"Jewish"`, `"Roman Catholic"`). |
| `repository` | text | no | The archive or office that holds the original. |
| `reference` | text | no | The call number there: fonds, series, volume, film. |
| `site` | text | no | The name of the website where it is read. |
| `urls` | list of links | no | Where to read it. `url` (one address) is accepted too. |
| `index_urls` | list of links | no | Where the name index is, when it is somewhere else. `index_url` is accepted too. |
| `notes` | text | no | How to use it, and what to watch for. |
| `verified` | date | no | The day this entry was last checked, as `YYYY-MM-DD`. |
| `id` | text | no | Your own identifier; unique within the place if given. |

A record with `from` is drawn on the timeline. A record without it (undated, or with only `published`) is listed below the timeline but not drawn.

## A record set not tied to one place

Some records are organized by person and cover many places: consular reports of deaths abroad, passport applications, a tracing service's files. Listed at every place, such a set would make each of them look covered. Put it in the top-level `record_sets` list instead. It is shown under "Records not tied to one place", with the people found in it, and at each place where someone's event was found in it.

A record set has the same fields as a record, with these differences:

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | id | yes | Unique among record sets. An event's `record_sets` points to it. |
| `title` | text | yes | What to call it. |
| `covers` | text | no | Whom it covers: `"American citizens who died outside the United States"`. |

A record set never closes a gap for a place. It answers only for the events that name it (`record_sets` on the event), when it is online and, under the `same_type` rule, when its `type` is one that answers for that kind of event.

## A person

People are optional. They add these things to the page:

- people can be searched;
- choosing a person rings their places on the map and dims the rest, and draws their dated events as labeled lines across the timelines;
- each place lists the people tied to it, and its timeline has a **People** row with a tick for every dated event of those people;
- the **Gaps** view (below);
- a person with no event at any place in the file is still valid, is found by the search box, and has their own view; they are simply not on the map.

**Privacy: the data file is published as it is.** Put in it only what you would put on a public page. Leave out living people, or get their consent.

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | id | yes | Unique among people. |
| `name` | text | yes | The name shown. |
| `alt_names` | list of text | no | Other names (a married name, another spelling). All are searched. |
| `birth_year`, `death_year` | year | no | Shown after the name. Left out, they are taken from the person's `birth` and `death` events. |
| `notes` | text | no | A line or two about the person. |
| `url` | web address | no | A page about the person, linked from their view. The link's wording is `person_page` in `site.strings`. |
| `events` | list of events | no | See below. |

### An event

| Field | Type | Required | Meaning |
|---|---|---|---|
| `type` | id | yes | An event type (above). |
| `date` | text | no | `"1874"`, `"1874-05"`, or `"1874-05-12"`. `year` (a number) is accepted in its place. An event with neither ties the person to the place but draws no line. |
| `approximate` | true/false | no | Shown as "about 1851", and "b. c. 1851" on the timeline. |
| `place` | id | no | The `id` of a place in this file. This is what ties a person to a place. Leave it out when the place is unknown, is known only as a country, or is not on the map. |
| `record_sets` | list of ids | no | The record sets (above) in which this event was found. |
| `place_name` | text | no | Free text for an event with no `place`: `"Galicia"`, `"Russia"`, `"New York City, NY"`. It is shown, and ties the person to nothing. |
| `notes` | text | no | A remark. |
| `url` | web address | no | A page for the event or its record. |

On a place's timeline, an event that happened at that place is a solid line with a filled label; an event that happened elsewhere is a dashed line with an outlined label, because it still tells you which years to look at.

### Gaps

An event is a **gap** when it has a `place` and a date, and no online record at that place covers its year. Online means the access categories `indexed_scans`, `scans`, and `index`; a record that is `offline`, `unknown`, `none`, or `lost` does not close a gap, and neither does an undated record. Only the year is compared. By default any type of record counts. Under the stricter rule (`site.gap_rule` set to `"same_type"`), a birth is answered only by a births register, a marriage by a marriages register, a death by a deaths register, a burial by a deaths register or a cemetery record, an emigration by an emigration list at the place the person left from, and an immigration by an immigration record at the place of arrival.

The Gaps view lists the places with at least one gap, the most gaps first, and the places that have people and no records at all. Every type of event counts, emigration included: a departure is as much a reason to look for a record as a birth. Events with no date and events with no `place` are never gaps: nothing can be said about them.

A gap means only that this file notes no online record for that year. It is a prompt to look, not a finding that nothing exists.

## What the validator checks

Errors (the file is not built):

- the file is not JSON, or its top level is not an object;
- `schema_version` is missing or is not `1.x`;
- `places` is missing or empty;
- a required field is missing, or a field has the wrong type;
- an `id` is malformed or used twice (places, people, and a place's record ids);
- `lat` or `lon` is out of range;
- a year is not a whole number from 1000 to 2100; `to` is earlier than `from`; `death_year` is earlier than `birth_year`;
- `access` is not one of the seven categories; a key in `site.access_categories` is not one of them; a color is not a hex color;
- a date is not `YYYY`, `YYYY-MM`, or `YYYY-MM-DD`, or is not a real date; `verified` is not a full real date;
- a web address has a scheme other than `http`, `https`, or `mailto`, starts with `//`, or contains a space, tab, line break, control character, or backslash;
- the file contains `NaN` or `Infinity`, which are not JSON;
- an event's `place` is not the id of a place in the file, or its `record_sets` names a set that is not in the file, or names one twice;
- a string or field name holds half of a two-part character (an unpaired surrogate, such as `"\ud800"`);
- `site.gap_rule` is not `any` or `same_type`.

Warnings (the file is built; `--strict` turns them into errors):

- a place is outside the extent of the shipped basemap (read from `src/basemap.json`). With the whole world in the basemap this is rare, and it no longer catches a swapped `lat` and `lon`: a swapped pair usually lands somewhere else on the map, so look at where each place is drawn;
- a record or event type is neither built in nor defined in `site`;
- a record has `to` without `from`;
- an event has no date, or is dated before the person's `birth_year`;
- the file is larger than the page is made for: more than 2,000 places, 5,000 people, 300 records in one place, or 300 events of one person.

## Changes to the schema

A file says which version it was written for in `schema_version`. A change that old files survive (a new optional field) raises the second number; the page keeps reading every `1.x` file. A change that would break old files raises the first number, and comes with a converter. See `CHANGELOG.md`.
