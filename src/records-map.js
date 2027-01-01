/*! Records Map 0.2.1 - a map and timeline of records availability. No dependencies.
 *  Copyright 2026 David Mittman. Licensed under the Apache License, Version 2.0. */
(function (root) {
'use strict';

var VERSION = '0.2.1';
// scripts/build.py replaces the next value with the contents of src/basemap.json.
var BASEMAP = /*RM_BASEMAP*/null;

/* ------------------------------------------------------------------ *
 * Part 1. Pure functions (no DOM). Exported for tests as RecordsMap.core.
 * ------------------------------------------------------------------ */

var ACCESS_ORDER = ['indexed_scans', 'scans', 'index', 'offline', 'unknown', 'none', 'lost'];
var DEFAULT_ACCESS = {
  indexed_scans: {label: 'Indexed, with page images', description: 'A name index and images of the pages are both online', color: '#2f6b4f'},
  scans: {label: 'Page images only', description: 'Images are online, but there is no name index: you browse the register', color: '#c28a1e'},
  index: {label: 'Index only', description: 'A name index is online; the page itself is not', color: '#3d6f8e'},
  offline: {label: 'In an archive, not online', description: 'The record exists but must be requested or visited', color: '#9a8468'},
  unknown: {label: 'Not yet determined', description: 'What survives has not been established', color: '#b9ad95'},
  none: {label: 'Searched, nothing found', description: 'A search found no record series', color: '#d9cdb0'},
  lost: {label: 'Lost or destroyed', description: 'Known not to survive', color: '#8c2f1f'}
};
var DEFAULT_TYPES = [
  ['births', 'Births'], ['marriages', 'Marriages'], ['deaths', 'Deaths'], ['emigration', 'Emigration lists'], ['census', 'Censuses'],
  ['residents', 'Residents\u2019 lists'], ['directories', 'Directories'], ['land', 'Land records'],
  ['cemetery', 'Cemeteries'], ['court', 'Courts'], ['military', 'Military records'],
  ['immigration', 'Immigration records'], ['holocaust', 'Holocaust records'],
  ['memorial_book', 'Memorial books'], ['other', 'Other']
];
var DEFAULT_EVENTS = {
  birth: ['Birth', 'b.'], baptism: ['Baptism', 'bap.'], marriage: ['Marriage', 'm.'], divorce: ['Divorce', 'div.'],
  death: ['Death', 'd.'], burial: ['Burial', 'bur.'], residence: ['Residence', 'res.'], census: ['Census', 'cen.'],
  emigration: ['Emigration', 'em.'], immigration: ['Immigration', 'imm.'], other: ['Event', 'ev.']
};
var STR = {
  search_label: 'Search',
  search_placeholder: 'Search a place, an archive, or a year',
  search_placeholder_people: 'Search a place, a person, an archive, or a year',
  all_places: 'All places',
  copy_link: 'Copy link', link_copied: 'Link copied. It opens the map just as it is now.', link_manual: 'Copy this link:',
  borders: 'Today\u2019s borders',
  zoom_in: 'Zoom in', zoom_out: 'Zoom out', zoom_fit: 'Center on the selected place',
  map_label: 'Map of the places with records. Drag to move; pinch, hold Ctrl or Command and scroll, or use the buttons to zoom.',
  legend_note: 'The same colors are used everywhere on this page: the dots on the map, the bars on each place\u2019s timeline, the place details, and the list of records.',
  places_heading: 'The places',
  people_heading: 'The people',
  all_records_heading: 'The records',
  records_results: 'Records',
  source_unknown: 'Source not noted',
  group_count: '{records}, {places}', n_sets: '{n} record sets', one_set: '1 record set', n_places: '{n} places', one_place: '1 place',
  people_here: 'People here',
  records_heading: 'The records, with where and how to read them',
  records_none: 'No records are listed for this place yet.',
  also: 'also', today: 'today', families: 'Families here',
  filter_status: 'Showing {n} of {total} records for this place.',
  clear_filter: 'Clear filter',
  clear_person: 'Clear person',
  person_details: 'Person\u2019s details',
  person_page: 'More about this person',
  person_chip: 'Places tied to {name} are ringed; lines on the timelines mark their dated events.',
  person_key: 'Lines mark events in the life of {name}; dashed lines are events that took place somewhere other than here.',
  events_heading: 'Events',
  person_places_heading: 'Records in this person\u2019s places',
  person_more_places: 'More places tied to this person:',
  no_dated: 'No dated records are listed here.',
  covers: 'Records that cover {year}',
  matching: 'Matching \u201c{q}\u201d',
  nothing: 'Nothing matches. Try another spelling, the name of an archive or website, or a four-digit year.',
  n_records: '{n} record series', one_record: '1 record series',
  years_unknown: 'years not established', about: 'about', published: 'published',
  open: 'Open', index: 'Index', checked: 'Checked',
  timeline_label: 'Timeline of records for {name}',
  timeline_hint: 'Select a bar, or a row\u2019s name, to show only those records below.',
  load_error: 'The records map could not load its data.',
  load_error_file: 'A page opened straight from a folder cannot fetch a data file: use the single-file build, or serve the folder with a web server.',
  credit: 'Map outlines: Natural Earth (public domain), with today\u2019s borders for orientation.',
  gaps: 'Gaps',
  gaps_heading: 'Gaps: where people have events and no online record is noted',
  gaps_none: 'No gaps found: every dated event of a person falls in a year with an online record at its place.',
  gaps_events: '{n} dated events in years with no online record', gaps_event_one: '1 dated event in a year with no online record',
  dated_events: '{n} dated events', dated_event_one: '1 dated event',
  gap_tag: 'no online record noted for this year',
  record_sets_heading: 'Records not tied to one place',
  record_sets_note: 'Each of these sets is organized by person and covers many places. A set answers only for the people found in it, never for a whole place.',
  record_sets_here: 'Records not tied to one place, for people here',
  set_covers: 'Covers', set_people: 'Found in it', found_in: 'found in',
  sets_only: 'No records of this place are listed; the events here were found in records not tied to one place',
  no_records_people: 'People here, records not yet looked for',
  n_people: '{n} people', one_person: '1 person',
  people_row: 'People',
  ticks_key: 'Ticks in the People row are dated events of people at this place; a red tick falls in a year with no online record.',
  place_gaps: '{n} of {total} dated events of people here fall in years with no online record.',
  tl_zoom_in: 'Zoom in on the timeline', tl_zoom_out: 'Zoom out on the timeline', tl_reset: 'Reset', tl_reset_label: 'Show the whole timeline',
  tl_box: '{label}. Left and right arrows move through the years; plus and minus zoom; 0 or Home shows everything.',
  tl_hint: 'Zoom with + and \u2212, with a pinch, or with Ctrl or \u2318 and the scroll wheel; when zoomed, drag sideways to move through the years.',
  wheel_hint_ctrl: 'Hold Ctrl to zoom', wheel_hint_cmd: 'Hold \u2318 to zoom',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
  });
}
// Data chooses many of the keys this script looks things up by (ids, types, repository names), so every such
// table is an object with no prototype, and fixed tables are tested with own(): a key such as "constructor" or
// "__proto__" is then just another name.
var hasOwn = Object.prototype.hasOwnProperty;
function dict() { return Object.create(null); }
function own(o, k) { return o != null && (typeof k === 'string' || typeof k === 'number') && hasOwn.call(o, k); }
function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return own(o, k) && o[k] != null ? o[k] : ''; }); }
function norm(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0142\u0141]/g, 'l').replace(/\u00df/g, 'ss').replace(/[\u00f8\u00d8]/g, 'o').replace(/[\u0111\u0110]/g, 'd')
    .toLowerCase();
}
// Which addresses may become links: http, https and mailto, and relative addresses that stay on this site.
// The address is read the way a browser reads it (control characters and tabs dropped, backslashes as slashes,
// resolved against the page), so "java\tscript:..." or "/\\other.example" cannot pass as harmless.
// Returns the address to use, or '' when it must not be a link.
function safeUrl(u, base) {
  if (typeof u !== 'string') return '';
  u = u.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!u || typeof URL !== 'function') return '';
  var b = base || (root && root.document && root.document.baseURI) || 'https://records-map.invalid/', p, bb;
  try { p = new URL(u, b); bb = new URL(b); } catch (err) { return ''; }
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return p.protocol === 'http:' || p.protocol === 'https:' || p.protocol === 'mailto:' ? p.href : '';
  return p.protocol === bb.protocol && p.host === bb.host && u.indexOf('\\') < 0 ? u : '';
}
function isColor(c) { return typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim()); }
// A year is a number from 0 to 3000; anything else is treated as not given, so that a careless or hostile
// file cannot ask for a timeline a million years long.
var YEAR_LO = 0, YEAR_HI = 3000;
function toYear(v) {
  if (typeof v === 'string' && /^\s*\d{3,4}\s*$/.test(v)) v = +v;
  if (typeof v !== 'number' || !isFinite(v)) return null;
  v = Math.round(v);
  return v >= YEAR_LO && v <= YEAR_HI ? v : null;
}
// "1874", "1874-05", "1874-05-12" -> {year, month, day, t} where t is a decimal year.
function parseDate(v) {
  if (typeof v === 'number') { var ny = toYear(v); return ny == null ? null : {year: ny, month: null, day: null, t: ny + 0.5}; }
  var m = /^\s*(\d{3,4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?\s*$/.exec(String(v == null ? '' : v));
  if (!m) return null;
  var y = +m[1], mo = m[2] ? +m[2] : null, d = m[3] ? +m[3] : null;
  if (mo != null && (mo < 1 || mo > 12)) return null;
  if (d != null && (d < 1 || d > 31)) return null;
  var t = mo == null ? y + 0.5 : y + (mo - 1) / 12 + (d == null ? 1 / 24 : (d - 1) / 372);
  return {year: y, month: mo, day: d, t: t};
}
function formatDate(d, months, approx, about) {
  if (!d) return '';
  var s = (d.day ? d.day + ' ' : '') + (d.month ? (months || STR.months)[d.month - 1] + ' ' : '') + d.year;
  return approx ? (about || 'about') + ' ' + s : s;
}
function linkList(v, single) {
  var out = [];
  var add = function (x) {
    if (!x) return;
    // an address that may not be a link keeps its label, which is then shown as plain text
    if (typeof x === 'string') { if (safeUrl(x)) out.push({url: safeUrl(x), label: ''}); }
    else if (typeof x === 'object' && (safeUrl(x.url) || txt(x.label))) out.push({url: safeUrl(x.url), label: txt(x.label)});
  };
  if (Array.isArray(v)) v.forEach(add); else add(v);
  if (single) add(single);
  return out;
}
// Text from the data: a string as it is, a number as its digits, anything else (a list, an object, true) as nothing,
// so that a badly made file can never put "[object Object]" on the page.
function txt(v) { return typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : ''; }
function isId(v) { return (typeof v === 'string' && v !== '') || (typeof v === 'number' && isFinite(v)); }
function isMonths(v) { return Array.isArray(v) && v.length === 12 && v.every(function (m) { return typeof m === 'string'; }); }
// A point the map can draw: the Mercator projection has no place for the poles.
function onMap(lat, lon) { return typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) < 86 && Math.abs(lon) <= 180; }
function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x != null && x !== ''; }) : (v == null || v === '' ? [] : [v]); }
function titleCase(k) { k = String(k).replace(/[_-]+/g, ' '); return k.charAt(0).toUpperCase() + k.slice(1); }

function jurisdictionText(j) {
  if (typeof j === 'string') return j;
  if (!j || !txt(j.name)) return '';
  var f = toYear(j.from), t = toYear(j.to);
  var span = f != null && t != null ? f + '\u2013' + t : f != null ? 'from ' + f : t != null ? 'to ' + t : '';
  return txt(j.name) + (span ? ' (' + span + ')' : '');
}

// Turn a data file into the model the page works from. Forgiving: skips what it cannot use.
function normalize(raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  var site = raw.site && typeof raw.site === 'object' ? raw.site : {};
  var str = dict(), k;
  for (k in STR) str[k] = STR[k];
  if (site.strings && typeof site.strings === 'object') for (k in site.strings) if (own(STR, k) && own(site.strings, k) && (typeof STR[k] === 'string' ? typeof site.strings[k] === 'string' : isMonths(site.strings[k]))) str[k] = site.strings[k];

  var access = dict();
  ACCESS_ORDER.forEach(function (a) {
    var o = (site.access_categories && own(site.access_categories, a) && site.access_categories[a]) || {}, d = DEFAULT_ACCESS[a];
    access[a] = {label: txt(o.label) || d.label, description: txt(o.description) || d.description, color: isColor(o.color) ? o.color.trim() : d.color};
  });
  var types = new Map(DEFAULT_TYPES);
  if (site.record_types && typeof site.record_types === 'object') for (k in site.record_types) {
    var tv = site.record_types[k];
    types.set(k, txt(tv) || txt(tv && tv.label) || titleCase(k));
  }
  var events = dict();
  for (k in DEFAULT_EVENTS) events[k] = {label: DEFAULT_EVENTS[k][0], abbr: DEFAULT_EVENTS[k][1]};
  if (site.event_types && typeof site.event_types === 'object') for (k in site.event_types) {
    var ev = site.event_types[k];
    var el = txt(ev) || txt(ev && ev.label) || titleCase(k);
    events[k] = {label: el, abbr: txt(ev) || txt(ev && ev.abbr) || el};
  }

  function readRecord(r, i) {
    var type = txt(r.type) || 'other';
    if (!types.has(type)) types.set(type, titleCase(type));
    var from = toYear(r.from), to = toYear(r.to);
    if (from == null && to != null) { from = null; }
    if (from != null && to != null && to < from) to = from;
    return {
      i: i, id: isId(r.id) ? String(r.id) : '', type: type, title: txt(r.title), community: txt(r.community),
      from: from, to: to, end: from == null ? null : (to == null ? from : to), upTo: from == null ? to : null,
      published: toYear(r.published), approximate: !!r.approximate,
      access: own(DEFAULT_ACCESS, r.access) ? r.access : 'unknown',
      repository: txt(r.repository), reference: txt(r.reference), site: txt(r.site),
      urls: linkList(r.urls, r.url), index_urls: linkList(r.index_urls, r.index_url),
      notes: txt(r.notes), verified: txt(r.verified)
    };
  }
  // Record sets organized by person rather than by place (consular death reports, tracing-service files). An event
  // names the sets it was found in; a set answers for those events only, never for a place.
  var setById = dict();
  var sets = arr(raw.record_sets).filter(function (r) { return r && typeof r === 'object' && isId(r.id); }).map(function (r, i) {
    var o = readRecord(r, i);
    o.covers = txt(r.covers); o.people = [];
    o.hay = norm([o.title, o.repository, o.site, o.reference, o.covers].join('\n')); o.hayw = words(o.hay);
    setById[o.id] = o;
    return o;
  });
  var placeById = dict(), sameType = site.gap_rule === 'same_type';
  var places = arr(raw.places).filter(function (p) {
    return p && typeof p === 'object' && isId(p.id) && onMap(p.lat, p.lon);
  }).map(function (p) {
    var recs = arr(p.records).filter(function (r) { return r && typeof r === 'object'; }).map(readRecord);
    var o = {
      id: String(p.id), name: txt(p.name) || String(p.id), alt_names: arr(p.alt_names).map(txt).filter(Boolean), modern_name: txt(p.modern_name),
      lat: p.lat, lon: p.lon, jurisdictions: arr(p.jurisdictions).map(jurisdictionText).filter(Boolean),
      families: arr(p.families).map(txt).filter(Boolean), notes: txt(p.notes), links: linkList(p.links), records: recs, people: [], events: [], gaps: 0
    };
    o.hay = norm([o.name, o.modern_name].concat(o.alt_names, o.jurisdictions, o.families).join('\n')); o.hayw = words(o.hay);
    recs.forEach(function (r) { r.hay = norm([r.title, r.repository, r.site, r.reference].join('\n')); r.hayw = words(r.hay); });
    placeById[o.id] = o;
    return o;
  });

  var personById = dict();
  var people = arr(raw.people).filter(function (p) { return p && typeof p === 'object' && isId(p.id); }).map(function (p) {
    var evs = arr(p.events).filter(function (e) { return e && typeof e === 'object'; }).map(function (e) {
      var type = txt(e.type) || 'other';
      var def = events[type] || (events[type] = {label: titleCase(type), abbr: titleCase(type)});
      var d = parseDate(e.date != null ? e.date : e.year);
      var place = e.place != null && placeById[String(e.place)] ? String(e.place) : null;
      return {
        type: type, label: def.label, abbr: def.abbr, date: d, t: d ? d.t : null, year: d ? d.year : null, approximate: !!e.approximate,
        dateText: formatDate(d, str.months, !!e.approximate, str.about), short: def.abbr + (d ? ' ' + (e.approximate ? 'c. ' : '') + d.year : ''),
        place: place, placeName: place ? placeById[place].name : (txt(e.place_name)),
        notes: txt(e.notes), url: safeUrl(e.url),
        sets: arr(e.record_sets).map(function (id) { return isId(id) ? setById[String(id)] : null; }).filter(function (x, n, all) { return x && all.indexOf(x) === n; }).slice(0, 50)
      };
    }).sort(function (a, b) { return (a.t == null ? 1e9 : a.t) - (b.t == null ? 1e9 : b.t); });
    var by = toYear(p.birth_year), dy = toYear(p.death_year);
    evs.forEach(function (e) { if (by == null && e.type === 'birth' && e.year != null) by = e.year; if (dy == null && e.type === 'death' && e.year != null) dy = e.year; });
    var o = {
      id: String(p.id), name: txt(p.name) || String(p.id), alt_names: arr(p.alt_names).map(txt).filter(Boolean), birth_year: by, death_year: dy,
      life: by != null || dy != null ? (by != null ? by : '?') + '\u2013' + (dy != null ? dy : '?') : '',
      notes: txt(p.notes), url: safeUrl(p.url), events: evs, places: []
    };
    o.hay = norm([o.name].concat(o.alt_names).join('\n')); o.hayw = words(o.hay);
    evs.forEach(function (e) { if (e.place && o.places.indexOf(e.place) < 0) o.places.push(e.place); });
    o.places.forEach(function (id) { placeById[id].people.push(o); });
    // A gap: a dated event at a place where no online record covers its year.
    evs.forEach(function (e) {
      e.gap = false;
      e.sets.forEach(function (x) { if (x.people.indexOf(o) < 0) x.people.push(o); });
      if (!e.place || e.year == null) return;
      var pl = placeById[e.place];
      var need = sameType && own(EVENT_RECORD, e.type) ? EVENT_RECORD[e.type] : null;
      e.gap = !hasOnline(pl, e.year, need) && !e.sets.some(function (x) { return own(ONLINE, x.access) && (!need || need.indexOf(x.type) >= 0); });
      pl.events.push({t: e.t, year: e.year, gap: e.gap, person: o, e: e});
      if (e.gap) pl.gaps++;
    });
    personById[o.id] = o;
    return o;
  });
  people.sort(function (a, b) { return a.name.localeCompare(b.name); });
  places.forEach(function (p) { p.people.sort(function (a, b) { return (a.birth_year == null ? 1e9 : a.birth_year) - (b.birth_year == null ? 1e9 : b.birth_year) || a.name.localeCompare(b.name); }); });

  var map = site.map && typeof site.map === 'object' ? site.map : {};
  var b = map.bounds, bounds = null;
  if (b && [b.west, b.south, b.east, b.north].every(function (n) { return typeof n === 'number' && isFinite(n); }) && b.west < b.east && b.south < b.north && onMap(b.south, b.west) && onMap(b.north, b.east)) bounds = {west: b.west, south: b.south, east: b.east, north: b.north};
  var lab = map.labels && typeof map.labels === 'object' ? map.labels : {};
  var pt = function (x) { return x && typeof x.name === 'string' && x.name && onMap(x.lat, x.lon); };
  var label = function (x) { return {name: x.name, lat: x.lat, lon: x.lon, span: typeof x.span === 'number' && x.span > 0 && x.span <= 360 ? x.span : 1.5}; };
  return {
    schema_version: txt(raw.schema_version),
    title: txt(site.title), subtitle: txt(site.subtitle), intro: txt(site.intro),
    footnote: txt(site.footnote), bounds: bounds, borders: !!map.show_modern_borders,
    labels: {regions: arr(lab.regions).filter(pt).map(label), seas: arr(lab.seas).filter(pt).map(label), towns: arr(lab.towns).filter(pt).map(label)},
    access: access, types: types, events: events, str: str, places: places, placeById: placeById, sets: sets, setById: setById, people: people, personById: personById,
    unplaced: people.filter(function (p) { return !p.places.length; }),
    records: places.reduce(function (all, p) { p.records.forEach(function (r) { all.push({place: p, rec: r}); }); return all; }, []), gapRule: sameType ? 'same_type' : 'any'
  };
}

var ONLINE = {indexed_scans: 1, scans: 1, index: 1};
// Under the "same_type" gap rule, the types of record that answer for each of these events; an event that is
// not listed here is answered by a record of any type. A burial is answered by a deaths register or a cemetery record.
var EVENT_RECORD = {birth: ['births'], baptism: ['births'], marriage: ['marriages'], death: ['deaths'], burial: ['deaths', 'cemetery'], emigration: ['emigration'], immigration: ['immigration']};
// Is there an online record at this place that covers year y (of one of the given record types, if any are given)?
function hasOnline(place, y, types) {
  return place.records.some(function (r) { return own(ONLINE, r.access) && r.from != null && r.from <= y && r.end >= y && (!types || types.indexOf(r.type) >= 0); });
}
// uncovered events at a place: its gap events; a place with people, no records, and no dated event counts as one
function gapCount(p) { return p.records.length || p.events.length ? p.gaps : (p.people.length ? 1 : 0); }
// the record sets that the events of people at a place were found in
function setsAt(p) {
  var out = [];
  p.people.forEach(function (o) { o.events.forEach(function (e) { if (e.place === p.id) e.sets.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); }); });
  return out;
}
function isGapPlace(p) { return gapCount(p) > 0; }
// Places to go after: most events without an online record first, then places with people and no records at all.
function gapPlaces(model) {
  return model.places.filter(isGapPlace).sort(function (a, b) { return gapCount(b) - gapCount(a) || b.people.length - a.people.length || a.name.localeCompare(b.name); });
}
function rank(a) { var i = ACCESS_ORDER.indexOf(a); return i < 0 ? 99 : i; }
function covers(r, y) { return r.from != null && r.from <= y && r.end >= y; }
// The most accessible category among a place's dated records (all of them, or those covering year y).
function bestAccess(place, y) {
  var b = null;
  place.records.forEach(function (r) {
    if (r.from == null) return;
    if (y != null && !covers(r, y)) return;
    if (b == null || rank(r.access) < rank(b)) b = r.access;
  });
  return b;
}
function yearsText(r, str) {
  str = str || STR;
  if (r.from == null) {
    if (r.published != null) return str.published + ' ' + r.published;
    if (r.upTo != null) return 'to ' + r.upTo;
    return str.years_unknown;
  }
  return (r.approximate ? str.about + ' ' : '') + r.from + (r.end !== r.from ? '\u2013' + r.end : '');
}
function recordTitle(r, model) {
  return r.title || (model.types.get(r.type) || titleCase(r.type)) + (r.community ? ' (' + r.community + ')' : '');
}
// Search places and people by text, or places by a four-digit year.
// The words of a text, for matching a search word against the beginning of any of them.
function words(s) { return ' ' + norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
// Does a text match what was typed? Either the typing appears in it as it stands, or each word typed begins some
// word of the text, in any order: "jos mit" finds Joseph MITTMAN.
function matcher(typed) {
  var n = norm(typed), w = words(typed).trim(), parts = w ? w.split(' ') : [];
  return function (o) {
    return o.hay.indexOf(n) >= 0 || (parts.length > 0 && parts.every(function (t) { return o.hayw.indexOf(' ' + t) >= 0; }));
  };
}
// A link to the page as it stands. The state is a plain object of text and numbers; anything in a link that does
// not name something in the data, or is not a sensible number, is ignored.
var LINK_KEYS = ['place', 'person', 'q', 'rec', 'years', 'gaps', 'borders', 'map'];
function encodeLink(o) {
  return LINK_KEYS.filter(function (k) { return o[k] != null && o[k] !== ''; }).map(function (k) {
    return k + '=' + encodeURIComponent(String(o[k])).replace(/%2C/g, ',').replace(/%20/g, '+');
  }).join('&');
}
function decodeLink(hash) {
  var o = {}, any = false;
  String(hash || '').replace(/^#/, '').slice(0, 2000).split('&').forEach(function (part) {
    var i = part.indexOf('='), k = part.slice(0, i), v;
    if (i < 1 || LINK_KEYS.indexOf(k) < 0) return;
    try { v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' ')); } catch (err) { return; }
    o[k] = v; any = true;
  });
  if (!any) return null;
  ['years', 'map'].forEach(function (k) {
    if (o[k] == null) return;
    var a = o[k].split(',').map(Number), n = k === 'map' ? 3 : 2;
    if (a.length === n && a.every(isFinite) && (k === 'map' ? Math.abs(a[0]) < 85 && Math.abs(a[1]) <= 180 && a[2] > 0 && a[2] <= 360 : a[0] < a[1])) o[k] = a; else delete o[k];
  });
  return o;
}
// A link names a record set by its id or, without one, by its type and years, with a number when several share them.
function recordKeys(p) {
  var seen = dict();
  return p.records.map(function (r) {
    var k = (r.id || [r.type, r.from == null ? '' : r.from, r.to == null ? '' : r.to].join('.')).replace(/,/g, '');
    seen[k] = (seen[k] || 0) + 1;
    return seen[k] > 1 ? k + '.' + seen[k] : k;
  });
}
function search(model, q) {
  var v = String(q == null ? '' : q).trim();
  if (/^\d{4}$/.test(v)) {
    var y = +v;
    var ps = model.places.filter(function (p) { return bestAccess(p, y); }).sort(function (a, b) { return rank(bestAccess(a, y)) - rank(bestAccess(b, y)) || a.name.localeCompare(b.name); });
    return {kind: 'year', year: y, query: v, places: ps, people: [], sets: [], records: []};
  }
  if (v.length < 2) return {kind: 'empty', year: null, query: v, places: [], people: [], sets: [], records: []};
  var ok = matcher(v);
  return {
    kind: 'text', year: null, query: v,
    places: model.places.filter(ok),
    people: model.people.filter(ok),
    sets: model.sets.filter(ok),
    records: sortRecords(model.records.filter(function (x) { return ok(x.rec); }), model)
  };
}
// Record sets in list order: by place name, then record type (in timeline order), then first year.
function sortRecords(list, model) {
  var order = dict(), n = 0;
  model.types.forEach(function (label, t) { order[t] = n++; });
  return list.slice().sort(function (a, b) {
    return a.place.name.localeCompare(b.place.name) || order[a.rec.type] - order[b.rec.type] ||
      (a.rec.from == null ? 1e9 : a.rec.from) - (b.rec.from == null ? 1e9 : b.rec.from) || a.rec.i - b.rec.i;
  });
}
// Every record set, grouped by where it is held or read: the repository if given, else the site, else one last
// group for those with neither. Groups are in alphabetical order.
function recordGroups(model) {
  var by = dict(), names = [];
  model.records.forEach(function (x) {
    var name = x.rec.repository || x.rec.site || '', k = norm(name);
    if (!by[k]) { by[k] = {name: name, items: []}; names.push(k); }
    by[k].items.push(x);
  });
  return names.sort(function (a, b) { return (a === '') - (b === '') || by[a].name.localeCompare(by[b].name); }).map(function (k) {
    var g = by[k], seen = dict();
    g.items = sortRecords(g.items, model);
    g.places = g.items.filter(function (x) { return seen[x.place.id] ? false : (seen[x.place.id] = true); }).length;
    if (!g.name) g.name = model.str.source_unknown;
    return g;
  });
}
// The records to list for a place: all of them in type order, or only those in the filter (a Set of record numbers).
function filterRecords(place, model, filter) {
  var order = Array.from(model.types.keys());
  var rs = place.records.slice().sort(function (a, b) { return order.indexOf(a.type) - order.indexOf(b.type) || a.i - b.i; });
  return filter ? rs.filter(function (r) { return filter.has(r.i); }) : rs;
}
function yearToX(y, y0, y1, x0, x1) { return x0 + (y - y0) / (y1 - y0) * (x1 - x0); }
function yearSpan(places, events) {
  var lo = Infinity, hi = -Infinity;
  places.forEach(function (p) { p.records.forEach(function (r) { if (r.from != null) { lo = Math.min(lo, r.from); hi = Math.max(hi, r.end); } }); });
  (events || []).forEach(function (e) { if (e.t != null) { lo = Math.min(lo, Math.floor(e.t)); hi = Math.max(hi, Math.floor(e.t)); } });
  if (lo === Infinity) return null;
  var y0 = Math.floor(lo / 10) * 10, y1 = Math.ceil((hi + 1) / 10) * 10;
  if (y1 - y0 < 40) y1 = y0 + 40;
  return [y0, y1];
}
// The timeline's visible window, in years. It is never wider than the full span [y0, y1], never narrower than
// minSpan years (or the full span, if that is shorter), and never runs past either end.
var TL_MIN_SPAN = 10, TICK_STEPS = [1, 2, 5, 10, 20, 50, 100, 200];
function clampWindow(v0, v1, y0, y1, minSpan) {
  var full = y1 - y0, w = Math.min(full, Math.max(Math.min(minSpan == null ? TL_MIN_SPAN : minSpan, full), v1 - v0));
  if (!(w > 0) || !isFinite(v0)) return [y0, y1];
  var a = Math.max(y0, Math.min(y1 - w, v0));
  return [a, a + w];
}
// Zoom by a factor (less than 1 zooms in) keeping the anchor year where it is on the screen.
function zoomWindow(win, full, factor, anchor, minSpan) {
  var w = win[1] - win[0], a = anchor == null ? (win[0] + win[1]) / 2 : Math.max(win[0], Math.min(win[1], anchor)), fr = (a - win[0]) / w;
  var nw = Math.min(full[1] - full[0], Math.max(Math.min(minSpan == null ? TL_MIN_SPAN : minSpan, full[1] - full[0]), w * factor));
  return clampWindow(a - fr * nw, a - fr * nw + nw, full[0], full[1], minSpan);
}
function panWindow(win, full, years) { return clampWindow(win[0] + years, win[1] + years, full[0], full[1], 0); }
// The smallest spacing of axis labels, in years, that leaves each at least minPx pixels.
function tickStep(years, px, minPx) {
  for (var i = 0; i < TICK_STEPS.length; i++) if (px / (years / TICK_STEPS[i]) >= (minPx || 40)) return TICK_STEPS[i];
  return TICK_STEPS[TICK_STEPS.length - 1];
}
// What a turn of the wheel does. Over the map or a timeline it zooms only with Ctrl or Command held (which is also
// how a pinch on a trackpad arrives); otherwise the page scrolls as usual. Returns the zoom factor, or 0 for "leave it".
function wheelZoom(e, strength, limit) {
  if (!e || !(e.ctrlKey || e.metaKey)) return 0;
  var dy = (e.deltaY || 0) * (e.deltaMode === 1 ? 16 : 1);
  return Math.exp(Math.max(-limit, Math.min(limit, dy)) * strength);
}
// Geometry of one place's timeline, in pixels, for a drawing W wide.
// o.v0 and o.v1, if given, are the visible window; everything is laid out for that window.
// o: {W, y0, y1, events:[{t, text, here, title}], year}
// The most event labels drawn on one timeline, and the most timelines drawn in a person's view. A person with
// more places than that has the rest listed by name; each opens with its own timeline.
var MAX_MARKS = 60, MAX_PERSON_TIMELINES = 24;
function timelineLayout(place, model, o) {
  o = o || {};
  var rs = place.records.filter(function (r) { return r.from != null; });
  var tk = (o.ticks || []).filter(function (k) { return k.t != null; });
  if (!rs.length && !tk.length) return null;
  var W = Math.max(240, o.W || 1000), narrow = W < 600;
  var evs = (o.events || []).filter(function (e) { return e.t != null; });
  var span = o.y0 != null && o.y1 != null ? [o.y0, o.y1] : yearSpan([place], evs.filter(function (e) { return e.here; }).concat(tk));
  var y0 = span[0], y1 = span[1];
  var LW = narrow ? 0 : Math.min(170, Math.round(W * 0.2)), x0 = LW + (narrow ? 8 : 0), x1 = W - 14;
  var vw = o.v0 != null && o.v1 != null ? clampWindow(o.v0, o.v1, y0, y1) : [y0, y1], v0 = vw[0], v1 = vw[1], EPS = 1e-6;
  var zoomed = v0 > y0 + EPS || v1 < y1 - EPS;
  var x = function (y) { return yearToX(y, v0, v1, x0, x1); };
  var RH = narrow ? 28 : 22, BH = RH - 7;

  var rows = [], byType = dict();
  rs.forEach(function (r) { (byType[r.type] || (byType[r.type] = [])).push(r); });
  model.types.forEach(function (label, t) {
    if (!byType[t]) return;
    var lanes = [];
    byType[t].sort(function (a, b) { return a.from - b.from || rank(a.access) - rank(b.access); }).forEach(function (r) {
      var l = null;
      for (var j = 0; j < lanes.length; j++) if (lanes[j][lanes[j].length - 1].end < r.from) { l = lanes[j]; break; }
      if (!l) { l = []; lanes.push(l); }
      l.push(r);
    });
    lanes.forEach(function (l, j) { rows.push({type: t, label: label, first: j === 0, recs: l}); });
  });

  // person's events: labels in as many rows as needed so they do not overlap
  var marks = evs.filter(function (e) { return e.t >= v0 && e.t <= v1; }).map(function (e) {
    var w = e.text.length * 6.6 + 10, cx = x(e.t);
    return {t: e.t, text: e.text, here: !!e.here, title: e.title || e.text, x: cx, w: w, lx: Math.max(w / 2 + 1, Math.min(W - w / 2 - 1, cx)), row: 0};
  });
  if (marks.length > MAX_MARKS) marks = marks.filter(function (m) { return m.here; }).concat(marks.filter(function (m) { return !m.here; })).slice(0, MAX_MARKS);
  marks.sort(function (a, b) { return a.x - b.x; });
  var ends = [];
  marks.forEach(function (m) {
    var r = 0;
    while (ends[r] != null && ends[r] > m.lx - m.w / 2) r++;
    ends[r] = m.lx + m.w / 2 + 2; m.row = r;
  });
  var top = marks.length ? ends.length * 16 + 4 : (o.year != null ? 4 : 2);

  var y = top, people = null;
  if (tk.length) {
    // one tick per 12 pixels of the visible window; events that bunch share a tick and show a count,
    // so a cluster comes apart as the timeline is zoomed in
    var buckets = dict(), BW = 12;
    tk.forEach(function (k) {
      if (k.t < v0 || k.t > v1) return;
      var b = Math.floor((x(k.t) - x0) / BW), c = buckets[b] || (buckets[b] = {x: x0 + b * BW + BW / 2, n: 0, gaps: 0, names: []});
      c.n++; if (k.gap) c.gaps++; if (c.names.length < 8) c.names.push(k.label || '');
    });
    people = {ticks: Object.keys(buckets).map(function (b) { return buckets[b]; }).sort(function (a, b) { return a.x - b.x; })};
    if (narrow) { people.labelY = y + 12; y += 15; } else people.labelY = y + 20;
    people.y = y; people.h = 24; y += 28;
  }
  rows.forEach(function (row) {
    if (narrow && row.first) { row.labelY = y + 12; y += 17; } else if (row.first) row.labelY = y + BH - 3;
    row.y = y; row.h = BH;
    // a bar that runs past an edge of the window is cut there and marked (cl, cr); one wholly outside is left out
    row.segs = [];
    row.recs.forEach(function (r) {
      if (r.end + 1 <= v0 + EPS || r.from >= v1 - EPS) return;
      var a = x(r.from), b = Math.max(x(r.end + 1), a + (narrow ? 9 : 6)), cl = r.from < v0 - EPS, cr = r.end + 1 > v1 + EPS;
      if (cl) a = x0;
      if (cr) b = x1;
      row.segs.push({i: r.i, rec: r, x: a, w: Math.max(2, b - a), cl: cl, cr: cr});
    });
    y += RH;
  });
  var bottom = y + 2, H = bottom + 22;
  var step = tickStep(v1 - v0, x1 - x0, 40), ticks = [];
  for (var ty = Math.ceil((v0 - EPS) / step) * step; ty <= v1 + EPS && ticks.length < 400; ty += step) ticks.push({year: ty, x: x(ty)});
  return {W: W, H: H, y0: y0, y1: y1, v0: v0, v1: v1, zoomed: zoomed, step: step, x0: x0, x1: x1, LW: LW, narrow: narrow, top: top, bottom: bottom, rows: rows, people: people, ticks: ticks, marks: marks,
    yearX: o.year != null && o.year + 0.5 >= v0 && o.year + 0.5 <= v1 ? x(o.year + 0.5) : null, x: x};
}
// Mercator, in map units.
var K = 60;
// The furthest the map zooms out: far enough to show the whole shipped basemap on a small phone.
var MIN_K = 0.015;
function mx(lon) { return lon * K; }
function my(lat) { return -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI * K; }
function unmx(X) { return X / K; }
function unmy(Y) { return Math.atan(Math.exp(-Y / K * Math.PI / 180)) * 360 / Math.PI - 90; }
// The view {x, y, k} that shows the box [x0, y0, x1, y1] (map units) in a w by h drawing.
function fitBox(x0, y0, x1, y1, w, h, maxK) {
  var k = Math.min(w / Math.max(x1 - x0, 1e-6), h / Math.max(y1 - y0, 1e-6), maxK || 60);
  return {k: k, x: w / 2 - k * (x0 + x1) / 2, y: h / 2 - k * (y0 + y1) / 2};
}

var core = {
  mx: mx, my: my, unmx: unmx, unmy: unmy, MIN_K: MIN_K, encodeLink: encodeLink, decodeLink: decodeLink, recordKeys: recordKeys,
  VERSION: VERSION, MAX_MARKS: MAX_MARKS, MAX_PERSON_TIMELINES: MAX_PERSON_TIMELINES, ACCESS_ORDER: ACCESS_ORDER, DEFAULT_ACCESS: DEFAULT_ACCESS, DEFAULT_TYPES: DEFAULT_TYPES, DEFAULT_EVENTS: DEFAULT_EVENTS, STR: STR,
  esc: esc, norm: norm, safeUrl: safeUrl, toYear: toYear, isColor: isColor, parseDate: parseDate, formatDate: formatDate, normalize: normalize, bestAccess: bestAccess,
  covers: covers, yearsText: yearsText, recordTitle: recordTitle, search: search, filterRecords: filterRecords, yearToX: yearToX, yearSpan: yearSpan,
  sortRecords: sortRecords, recordGroups: recordGroups, EVENT_RECORD: EVENT_RECORD, timelineLayout: timelineLayout, clampWindow: clampWindow, zoomWindow: zoomWindow, panWindow: panWindow, tickStep: tickStep, wheelZoom: wheelZoom, TL_MIN_SPAN: TL_MIN_SPAN, hasOnline: hasOnline, setsAt: setsAt, gapCount: gapCount, isGapPlace: isGapPlace, gapPlaces: gapPlaces, mx: mx, my: my, fitBox: fitBox, jurisdictionText: jurisdictionText
};

/* ------------------------------------------------------------------ *
 * Part 2. The page.
 * ------------------------------------------------------------------ */

var NS = 'http://www.w3.org/2000/svg';
var mounts = 0;

function mount(container, raw, basemap) {
  var M = normalize(raw), S = M.str, doc = container.ownerDocument, win = doc.defaultView || root;
  var uid = 'rm' + (++mounts);
  var el = function (t, a, p) { var e = doc.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  var reduce = function () { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); };
  var hasPeople = M.people.length > 0;
  var L = Math.max(1, Math.min(4, parseInt(container.getAttribute('data-heading-level'), 10) || 2));
  var H1 = 'h' + L, H2 = 'h' + (L + 1), H3 = 'h' + (L + 2);
  // Colors are applied by class (rm-bg-, rm-fill-, rm-edge- plus the category), never by a style attribute, so the
  // page works under a Content-Security-Policy that allows no inline styles.
  var cat = function (a) { return own(DEFAULT_ACCESS, a) ? a : 'unknown'; };
  var col = function (a) { return 'var(--rm-a-' + cat(a) + ')'; };
  var sw = function (a) { return '<i class="rm-sw rm-sw-' + cat(a) + ' rm-bg-' + cat(a) + '"></i>'; };
  var P = M.places.map(function (p) { p.X = mx(p.lon); p.Y = my(p.lat); p.n = p.records.length; return p; });

  container.classList.add('rm');
  // The stylesheet holds the default colors, light and dark; only a color changed in the data is set here, for both.
  ACCESS_ORDER.forEach(function (a) { if (M.access[a].color !== DEFAULT_ACCESS[a].color) container.style.setProperty('--rm-a-' + a, M.access[a].color); });
  container.innerHTML =
    (M.title || M.subtitle ? '<header class="rm-head">' + (M.title ? '<' + H1 + ' class="rm-title">' + esc(M.title) + '</' + H1 + '>' : '') + (M.subtitle ? '<p>' + esc(M.subtitle) + '</p>' : '') + '</header>' : '') +
    (M.intro ? '<p class="rm-intro">' + esc(M.intro) + '</p>' : '') +
    '<div class="rm-bar"><label class="rm-vh" for="' + uid + 'q">' + esc(S.search_label) + '</label>' +
    '<input id="' + uid + 'q" class="rm-q" type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(hasPeople ? S.search_placeholder_people : S.search_placeholder) + '">' +
    '<button type="button" class="rm-all">' + esc(S.all_places) + '</button>' +
    (hasPeople ? '<button type="button" class="rm-gaps" aria-pressed="false">' + esc(S.gaps) + '</button>' : '') +
    (basemap ? '<button type="button" class="rm-bord" aria-pressed="false">' + esc(S.borders) + '</button>' : '') +
    '<button type="button" class="rm-copy">' + esc(S.copy_link) + '</button></div>' +
    '<div class="rm-linkbox" role="status"></div>' +
    '<div class="rm-chip" hidden></div>' +
    '<div class="rm-mapbox"><svg class="rm-map" tabindex="0" role="group" aria-label="' + esc(S.map_label) + '"><g class="rm-base"></g><g class="rm-over"></g><g class="rm-fix"></g></svg>' +
    '<div class="rm-wheelhint" aria-hidden="true">' + esc(/Mac|iPhone|iPad|iPod/.test((win.navigator && (win.navigator.platform || win.navigator.userAgent)) || '') ? S.wheel_hint_cmd : S.wheel_hint_ctrl) + '</div>' +
    '<div class="rm-zoom"><button type="button" class="rm-zi" aria-label="' + esc(S.zoom_in) + '">+</button><button type="button" class="rm-zo" aria-label="' + esc(S.zoom_out) + '">\u2212</button><button type="button" class="rm-zf" aria-label="' + esc(S.zoom_fit) + '">\u25ce</button></div></div>' +
    '<div class="rm-legend">' + ACCESS_ORDER.map(function (a) { return '<span title="' + esc(M.access[a].description) + '">' + sw(a) + esc(M.access[a].label) + '</span>'; }).join('') +
    (hasPeople ? '<span><i class="rm-sw rm-sw-people"></i>' + esc(S.no_records_people) + '</span>' : '') + '</div>' +
    '<p class="rm-legend-note">' + esc(S.legend_note) + '</p>' +
    '<div class="rm-pane"></div>' +
    '<p class="rm-foot">' + (M.footnote ? esc(M.footnote) + ' ' : '') + (basemap ? esc(S.credit) : '') + '</p>';

  var $ = function (s) { return container.querySelector(s); };
  var svg = $('.rm-map'), base = $('.rm-base'), over = $('.rm-over'), pane = $('.rm-pane'), q = $('.rm-q'), chip = $('.rm-chip'), bord = $('.rm-bord'), fix = $('.rm-fix'), gapsBtn = $('.rm-gaps');
  var st = {sel: null, person: null, year: null, hits: null, res: null, filter: null, gaps: false, tl: null, view: {x: 0, y: 0, k: 1}, borders: M.borders};

  /* ---- map ---- */
  var path = function (r, close) { return 'M' + r.map(function (p) { return mx(p[0]).toFixed(1) + ' ' + my(p[1]).toFixed(1); }).join('L') + (close ? 'Z' : ''); };
  var bordersEl = null;
  if (basemap) {
    var all = (basemap.countries || []).map(function (c) { return c.r.map(function (r) { return path(r, 1); }).join(''); }).join('');
    el('path', {d: all, 'class': 'rm-coast'}, base); el('path', {d: all, 'class': 'rm-land'}, base);
    bordersEl = el('path', {d: all, 'class': 'rm-border'}, base);
    (basemap.rivers || []).filter(function (r) { return r.l.length > 3; }).forEach(function (r) { el('path', {d: path(r.l, 0), 'class': 'rm-river'}, base); });
    (basemap.lakes || []).forEach(function (r) { el('path', {d: path(r, 1), 'class': 'rm-lake'}, base); });
  }
  function setBorders(on) { st.borders = on; if (bordersEl) bordersEl.style.display = on ? '' : 'none'; if (bord) { bord.setAttribute('aria-pressed', on ? 'true' : 'false'); bord.classList.toggle('rm-on', on); } }
  function size() { var r = svg.getBoundingClientRect(); return [r.width || 600, r.height || 400]; }
  function fit(list, pad) {
    if (!list.length) return;
    var s = size(), xs = list.map(function (p) { return p.X; }), ys = list.map(function (p) { return p.Y; });
    st.view = fitBox(Math.min.apply(null, xs) - pad, Math.min.apply(null, ys) - pad, Math.max.apply(null, xs) + pad, Math.max.apply(null, ys) + pad, s[0], s[1], 7);
    renderMap();
  }
  function home() {
    if (M.bounds) { var s = size(); st.view = fitBox(mx(M.bounds.west), my(M.bounds.north), mx(M.bounds.east), my(M.bounds.south), s[0], s[1], 60); renderMap(); }
    else fit(P, 60);
  }
  function hit(box, boxes) {
    for (var i = 0; i < boxes.length; i++) { var b = boxes[i]; if (!(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3])) return true; }
    return false;
  }
  var have = dict(), drawn = {x: 0, y: 0, k: 1}, timer = 0, lastDraw = 0;
  P.forEach(function (p) { have[norm(p.name)] = 1; p.alt_names.forEach(function (n) { have[norm(n)] = 1; }); });
  // The full drawing of the places and their labels. Not called for every frame of a drag: see nudge().
  function renderMap() {
    clearTimeout(timer); timer = 0; lastDraw = Date.now();
    var v = st.view, s = size(), w = s[0], h = s[1];
    var sx = function (X) { return X * v.k + v.x; }, sy = function (Y) { return Y * v.k + v.y; };
    var focusId = over.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-id') : null;
    drawn = {x: v.x, y: v.y, k: v.k};
    markCenter();
    base.setAttribute('transform', 'translate(' + v.x + ',' + v.y + ') scale(' + v.k + ')');
    over.removeAttribute('transform');
    over.textContent = '';
    M.labels.regions.forEach(function (r) {
      var fs = Math.max(9, Math.min(46, r.span * K * v.k / (r.name.length * 0.95)));
      el('text', {x: sx(mx(r.lon)), y: sy(my(r.lat)), 'class': 'rm-region', 'font-size': fs}, over).textContent = r.name;
    });
    M.labels.seas.forEach(function (r) { el('text', {x: sx(mx(r.lon)), y: sy(my(r.lat)), 'class': 'rm-sealab', 'font-size': Math.max(11, 9 * v.k)}, over).textContent = r.name; });
    var boxes = [], tied = st.person ? st.person.places : null, hits = st.hits ? new Set(st.hits) : null;
    var seen = P.filter(function (p) { var x = sx(p.X), y = sy(p.Y); return !(x < -40 || y < -40 || x > w + 40 || y > h + 40); });
    // labels go first to the selected place, then a chosen person's places, then the places with the most records
    seen.sort(function (a, b) { return (b === st.sel) - (a === st.sel) || (tied ? (tied.indexOf(b.id) >= 0) - (tied.indexOf(a.id) >= 0) : 0) || b.n - a.n || b.people.length - a.people.length; });
    var groups = [];
    seen.forEach(function (p) {
      var x = sx(p.X), y = sy(p.Y);
      var a = bestAccess(p, st.year), isTied = !!tied && tied.indexOf(p.id) >= 0, norec = !p.records.length && p.people.length > 0;
      var gapN = gapCount(p);
      var dim = (hits ? !hits.has(p) : tied ? !isTied && p !== st.sel : (st.year != null && !a)) || (st.gaps && !gapN && p !== st.sel);
      var g = el('g', {'class': 'rm-pl' + (p === st.sel ? ' rm-sel' : '') + (isTied ? ' rm-tied' : '') + (dim ? ' rm-dim' : '') + (norec ? ' rm-norec' : '') + (st.gaps && gapN ? ' rm-gapon' : ''), tabindex: 0, role: 'button', 'data-id': p.id,
        'aria-label': p.name + (a ? ': ' + M.access[a].label : norec ? ': ' + S.no_records_people : '') + (isTied ? ' (' + st.person.name + ')' : ''), 'aria-pressed': p === st.sel ? 'true' : 'false'});
      var r = 5 + Math.min(5, Math.sqrt(p.n));
      el('circle', {cx: x, cy: y, r: Math.max(r + 3, 14), 'class': 'rm-touch'}, g);
      el('circle', {cx: x, cy: y, r: r + 3, 'class': 'rm-ring'}, g);
      if (st.gaps && gapN) el('circle', {cx: x, cy: y, r: r + 2 + Math.min(5, Math.sqrt(gapN)) / 2, 'class': 'rm-gapring', 'stroke-width': 1.5 + Math.min(5, Math.sqrt(gapN))}, g);
      var dot = el('circle', {cx: x, cy: y, r: r, 'class': 'rm-dot'}, g);
      if (!norec) dot.style.fill = a ? col(a) : 'var(--rm-empty)';
      var tw = p.name.length * 7.2 + 6, lx = x + r + 6, ly = y + 4, anchor = 'start', ok = false;
      var tries = [[r + 6, 4, 'start'], [-(r + 6), 4, 'end'], [0, -(r + 7), 'middle'], [0, r + 16, 'middle']];
      for (var i = 0; i < tries.length; i++) {
        var dx = tries[i][0], dy = tries[i][1], an = tries[i][2];
        var bx = an === 'start' ? x + dx : an === 'end' ? x + dx - tw : x - tw / 2, box = [bx, y + dy - 12, bx + tw, y + dy + 3];
        if (!hit(box, boxes)) { lx = x + dx; ly = y + dy; anchor = an; boxes.push(box); ok = true; break; }
      }
      boxes.push([x - r - 3, y - r - 3, x + r + 3, y + r + 3]);
      // a place whose label has no room shows it when the pointer or the keyboard is on it
      el('text', {x: lx, y: ly, 'text-anchor': anchor, 'class': ok || p === st.sel || isTied ? '' : 'rm-hid'}, g).textContent = p.name;
      el('title', {}, g).textContent = p.name + (p.modern_name ? ' (' + p.modern_name + ')' : '');
      groups.push(g);
    });
    for (var gi = groups.length - 1; gi >= 0; gi--) over.appendChild(groups[gi]);
    M.labels.towns.forEach(function (t) {
      if (have[norm(t.name)]) return;
      var X = mx(t.lon), Y = my(t.lat), x = sx(X), y = sy(Y);
      if (x < 0 || y < 0 || x > w || y > h) return;
      var tw = t.name.length * 6.4 + 4, box = [x - 3, y - 9, x + 5 + tw, y + 5];
      if (hit(box, boxes)) return;
      boxes.push(box);
      var g = el('g', {'class': 'rm-town'}, over);
      el('rect', {x: x - 2.2, y: y - 2.2, width: 4.4, height: 4.4}, g); el('text', {x: x + 6, y: y + 4}, g).textContent = t.name;
    });
    fix.innerHTML = '<g class="rm-rose" transform="translate(34,' + (h - 40) + ')"><circle r="20"/><circle r="14"/><path d="M0-26L5 0L0 26L-5 0Z"/><path d="M-26 0L0-5L26 0L0 5Z"/><path class="rm-n" d="M0-26L5 0L-5 0Z"/><text y="-29">N</text></g>';
    if (focusId != null) { var f = Array.prototype.filter.call(over.querySelectorAll('.rm-pl'), function (g) { return g.getAttribute('data-id') === focusId; })[0]; if (f) f.focus({preventScroll: true}); }
  }
  // While the map is being dragged or zoomed: move the outlines at once, slide the places along with them,
  // and redraw the places and labels in full at most once every `ms` milliseconds.
  function nudge(ms) {
    var v = st.view;
    base.setAttribute('transform', 'translate(' + v.x + ',' + v.y + ') scale(' + v.k + ')');
    if (v.k === drawn.k) over.setAttribute('transform', 'translate(' + (v.x - drawn.x) + ',' + (v.y - drawn.y) + ')');
    if (!timer) timer = setTimeout(renderMap, Math.max(0, ms - (Date.now() - lastDraw)));
  }
  // pan and zoom
  var pts = new Map(), moved = 0;
  function zoomAt(f, cx, cy, draw) {
    var v = st.view, k = Math.max(MIN_K, Math.min(60, v.k * f)); f = k / v.k;
    v.x = cx - (cx - v.x) * f; v.y = cy - (cy - v.y) * f; v.k = k;
    if (draw !== false) renderMap();
  }
  svg.addEventListener('pointerdown', function (e) { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; });
  svg.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId)) return;
    var prev = Array.from(pts.values()).map(function (a) { return a.slice(); });
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    var cur = Array.from(pts.values());
    if (cur.length === 1) {
      var dx = cur[0][0] - prev[0][0], dy = cur[0][1] - prev[0][1];
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4) { try { svg.setPointerCapture(e.pointerId); } catch (err) {} st.view.x += dx; st.view.y += dy; nudge(140); }
    } else if (cur.length === 2) {
      var d = function (a) { return Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); }, c = function (a) { return [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; };
      var f = d(cur) / (d(prev) || 1), cc = c(cur), pc = c(prev), r = svg.getBoundingClientRect();
      moved += 10;
      zoomAt(f, cc[0] - r.left, cc[1] - r.top, false); st.view.x += cc[0] - pc[0]; st.view.y += cc[1] - pc[1]; nudge(50);
    }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { svg.addEventListener(n, function (e) { pts.delete(e.pointerId); if (timer) renderMap(); }); });
  // The wheel zooms the map only with Ctrl or Command held; without it the page scrolls, and a short hint says how.
  var hintEl = $('.rm-wheelhint'), hintTimer = 0;
  svg.addEventListener('wheel', function (e) {
    var f = wheelZoom(e, -0.012, 30);
    if (!f) {
      if (hintEl) { hintEl.classList.add('rm-show'); clearTimeout(hintTimer); hintTimer = setTimeout(function () { hintEl.classList.remove('rm-show'); }, 1100); }
      return;
    }
    e.preventDefault();
    if (hintEl) hintEl.classList.remove('rm-show');
    var r = svg.getBoundingClientRect(); zoomAt(f, e.clientX - r.left, e.clientY - r.top, false); nudge(30);
  }, {passive: false});
  var mid = function (f) { var s = size(); zoomAt(f, s[0] / 2, s[1] / 2); };
  $('.rm-zi').addEventListener('click', function () { mid(1.5); });
  $('.rm-zo').addEventListener('click', function () { mid(1 / 1.5); });
  $('.rm-zf').addEventListener('click', recenter);
  if (bord) bord.addEventListener('click', function () { setBorders(!st.borders); });
  var placeOf = function (t) { var g = t && t.closest ? t.closest('.rm-pl') : null; return g ? M.placeById[g.getAttribute('data-id')] : null; };
  svg.addEventListener('click', function (e) { if (moved > 4) return; var p = placeOf(e.target); if (p) choose(p); });
  svg.addEventListener('keydown', function (e) {
    var p = placeOf(e.target);
    if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(p, true); return; }
    var step = 60, k = e.key;
    if (k === 'ArrowLeft') st.view.x += step; else if (k === 'ArrowRight') st.view.x -= step; else if (k === 'ArrowUp') st.view.y += step; else if (k === 'ArrowDown') st.view.y -= step;
    else if (k === '+' || k === '=') { e.preventDefault(); mid(1.5); return; } else if (k === '-' || k === '_') { e.preventDefault(); mid(1 / 1.5); return; } else return;
    e.preventDefault(); renderMap();
  });

  /* ---- pane ---- */
  function links(list, dflt) {
    return list.map(function (u, i) {
      if (!u.url) return ' \u00b7 ' + esc(u.label);
      return ' \u00b7 <a href="' + esc(u.url) + '" target="_blank" rel="noopener noreferrer">' + esc(u.label || dflt + (list.length > 1 ? ' ' + (i + 1) : '')) + '</a>';
    }).join('');
  }
  function card(r, place) {
    var title = recordTitle(r, M);
    return '<div class="rm-card rm-edge-' + cat(r.access) + '"><div><b>' + esc(title) + '</b>, ' + esc(yearsText(r, S)) + (place ? ' \u00b7 ' + esc(place.name) : '') + '</div>' +
      '<div class="rm-meta">' + sw(r.access) + esc(M.access[r.access].label) + (r.title && r.community ? ' \u00b7 ' + esc(r.community) : '') + (r.site ? ' \u00b7 ' + esc(r.site) : '') + links(r.urls, S.open) + links(r.index_urls, S.index) + '</div>' +
      (r.repository || r.reference ? '<div class="rm-meta">' + esc([r.repository, r.reference].filter(Boolean).join(', ')) + '</div>' : '') +
      (r.notes ? '<div>' + esc(r.notes) + '</div>' : '') +
      (r.verified ? '<div class="rm-meta">' + esc(S.checked) + ' ' + esc(formatDate(parseDate(r.verified), S.months) || r.verified) + '</div>' : '') + '</div>';
  }
  function setCard(x, here) {
    var who = here ? x.people.filter(function (o) { return o.events.some(function (e) { return e.place === here.id && e.sets.indexOf(x) >= 0; }); }) : x.people;
    who = who.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    return '<div class="rm-set">' + card(x) + (x.covers ? '<p class="rm-meta">' + esc(S.set_covers) + ': ' + esc(x.covers) + '</p>' : '') +
      (who.length ? '<p class="rm-meta">' + esc(S.set_people) + ': ' + who.map(function (o) { return '<button type="button" class="rm-link" data-act="person" data-id="' + esc(o.id) + '">' + esc(o.name) + '</button>' + (o.life ? ' (' + esc(o.life) + ')' : ''); }).join('; ') + '</p>' : '') + '</div>';
  }
  function setsHTML() {
    return heading(S.record_sets_heading, M.sets.length) + '<p class="rm-hint">' + esc(S.record_sets_note) + '</p><div class="rm-sets">' + M.sets.map(function (x) { return setCard(x); }).join('') + '</div>';
  }
  function tlWidth() { return Math.max(260, Math.floor(pane.clientWidth || 800)); }
  function personEvents(place) {
    if (!st.person) return [];
    return st.person.events.filter(function (e) { return e.t != null; }).map(function (e) {
      return {t: e.t, text: e.short, here: e.place === place.id, title: e.label + ', ' + e.dateText + (e.placeName ? ', ' + e.placeName : '') + (e.notes ? ': ' + e.notes : '')};
    });
  }
  // The timeline's zoom belongs to the selected place (or, in a person's view, to that person): it is dropped
  // when another is chosen, and kept through every other redrawing of the pane.
  var tlGeo = dict();
  function tlKey() { return st.sel ? 'p:' + st.sel.id : st.person ? 'r:' + st.person.id : ''; }
  function tlWindow() { if (st.tl && st.tl.key !== tlKey()) st.tl = null; return st.tl; }
  function personSpan(pr) { return yearSpan(pr.places.map(function (id) { return M.placeById[id]; }), pr.events.filter(function (e) { return e.place; })); }
  function tlControls() {
    return '<div class="rm-tlctl"><button type="button" data-act="tl-in" aria-label="' + esc(S.tl_zoom_in) + '">+</button><button type="button" data-act="tl-out" aria-label="' + esc(S.tl_zoom_out) + '">\u2212</button>' +
      '<button type="button" data-act="tl-reset" aria-label="' + esc(S.tl_reset_label) + '">' + esc(S.tl_reset) + '</button></div>';
  }
  function tlBox(p, span, controls) {
    var t = timeline(p, span);
    return t ? '<div class="rm-tlbox" tabindex="0" role="group" data-place="' + esc(p.id) + '" aria-label="' + esc(fmt(S.tl_box, {label: fmt(S.timeline_label, {name: p.name})})) + '">' + (controls ? tlControls() : '') + '<div class="rm-tlsvg">' + t + '</div></div>' : '';
  }
  function timeline(p, span) {
    var zw = tlWindow();
    var o = {W: tlWidth(), v0: zw ? zw.v0 : null, v1: zw ? zw.v1 : null, events: personEvents(p), year: st.year, ticks: p.events.map(function (k) { return {t: k.t, gap: k.gap, label: k.person.name + ' ' + k.e.short}; })};
    if (span) { o.y0 = span[0]; o.y1 = span[1]; }
    var T = timelineLayout(p, M, o);
    if (!T) return '';
    tlGeo[p.id] = {W: T.W, x0: T.x0, x1: T.x1, v0: T.v0, v1: T.v1, y0: T.y0, y1: T.y1};
    var f = function (n) { return n.toFixed(1); };
    var s = '<svg class="rm-tl' + (T.narrow ? ' rm-narrow' : '') + '" data-place="' + esc(p.id) + '" width="' + T.W + '" height="' + T.H + '" viewBox="0 0 ' + T.W + ' ' + T.H + '" role="group" aria-label="' + esc(fmt(S.timeline_label, {name: p.name})) + '">';
    T.ticks.forEach(function (t) { s += '<line class="rm-tick" x1="' + f(t.x) + '" x2="' + f(t.x) + '" y1="' + T.top + '" y2="' + T.bottom + '"/><text class="rm-axis" x="' + f(t.x) + '" y="' + (T.H - 6) + '">' + t.year + '</text>'; });
    if (T.people) {
      s += '<text class="rm-prow" x="4" y="' + T.people.labelY + '">' + esc(S.people_row) + '</text>';
      T.people.ticks.forEach(function (k) {
        s += '<g class="rm-pk' + (k.gaps ? ' rm-gap' : '') + '"><title>' + esc(k.names.join('; ') + (k.n > k.names.length ? '; \u2026' : '')) + '</title>' +
          '<rect class="rm-pkhit" x="' + f(k.x - 6) + '" y="' + T.people.y + '" width="12" height="' + T.people.h + '"/>' +
          (k.n > 1 ? '<text x="' + f(k.x) + '" y="' + (T.people.y + 10) + '">' + k.n + '</text>' : '') +
          '<rect class="rm-pktick" x="' + f(k.x - (k.n > 1 ? 2.5 : 1.5)) + '" y="' + (T.people.y + 13) + '" width="' + (k.n > 1 ? 5 : 3) + '" height="11"/></g>';
      });
    }
    T.rows.forEach(function (row) {
      if (row.first) s += '<text class="rm-rowlab" tabindex="0" role="button" data-act="type" data-t="' + esc(row.type) + '" x="4" y="' + row.labelY + '">' + esc(row.label) + '</text>';
      row.segs.forEach(function (g) {
        var r = g.rec, tip = recordTitle(r, M) + ', ' + yearsText(r, S) + ': ' + M.access[r.access].label;
        s += '<rect class="rm-seg rm-fill-' + cat(r.access) + '" tabindex="0" role="button" aria-pressed="false" data-act="seg" data-i="' + r.i + '" aria-label="' + esc(tip) + '" x="' + f(g.x) + '" y="' + row.y + '" width="' + f(g.w) + '" height="' + row.h + '" rx="1.5"' + (r.access === 'none' || r.access === 'lost' ? ' stroke-dasharray="3 2"' : '') + '><title>' + esc(tip) + '</title></rect>';
        var m = row.y + row.h / 2, e = g.x + g.w;
        if (g.cl) s += '<path class="rm-more" d="M' + f(g.x + 1.5) + ' ' + m + 'L' + f(g.x + 7) + ' ' + (row.y + 2.5) + 'L' + f(g.x + 7) + ' ' + (row.y + row.h - 2.5) + 'Z"/>';
        if (g.cr) s += '<path class="rm-more" d="M' + f(e - 1.5) + ' ' + m + 'L' + f(e - 7) + ' ' + (row.y + 2.5) + 'L' + f(e - 7) + ' ' + (row.y + row.h - 2.5) + 'Z"/>';
      });
    });
    if (T.yearX != null) s += '<line class="rm-yr" x1="' + f(T.yearX) + '" x2="' + f(T.yearX) + '" y1="' + (T.top - 2) + '" y2="' + T.bottom + '"><title>' + st.year + '</title></line>';
    // every line first, then the labels, so that no line crosses a label
    T.marks.forEach(function (m) {
      s += '<g class="rm-ev rm-evline' + (m.here ? '' : ' rm-away') + '"><line x1="' + f(m.x) + '" x2="' + f(m.x) + '" y1="' + (m.row * 16 + 15) + '" y2="' + T.bottom + '"/></g>';
    });
    T.marks.forEach(function (m) {
      var ly = m.row * 16 + 12;
      s += '<g class="rm-ev rm-evlab' + (m.here ? '' : ' rm-away') + '"><title>' + esc(m.title) + '</title>' +
        '<rect x="' + f(m.lx - m.w / 2) + '" y="' + (ly - 11) + '" width="' + f(m.w) + '" height="14" rx="2"/><text x="' + f(m.lx) + '" y="' + ly + '">' + esc(m.text) + '</text></g>';
    });
    return s + '</svg>';
  }
  function personKey() {
    return st.person ? '<p class="rm-key"><span class="rm-keyline"></span>' + esc(fmt(S.person_key, {name: st.person.name})) + '</p>' : '';
  }
  function personLine(pr, place) {
    var evs = place ? pr.events.filter(function (e) { return e.place === place.id; }) : [];
    return '<li><button type="button" class="rm-link' + (pr === st.person ? ' rm-on' : '') + '" data-act="person" data-id="' + esc(pr.id) + '"' + (pr === st.person ? ' aria-current="true"' : '') + '>' + esc(pr.name) + '</button>' +
      (pr.life ? ' <span class="rm-meta">(' + esc(pr.life) + ')</span>' : '') +
      (evs.length ? ' <span class="rm-meta">\u00b7 ' + evs.map(function (e) { return e.gap ? '<span class="rm-gaptxt" title="' + esc(S.gap_tag) + '">' + esc(e.short) + '</span>' : esc(e.short); }).join(', ') + '</span>' : '') + '</li>';
  }
  function placeHTML(p) {
    var sub = [p.jurisdictions.join('; '), p.modern_name && S.today + ' ' + p.modern_name].filter(Boolean).join(' \u00b7 ');
    return '<' + H2 + ' class="rm-h2">' + esc(p.name) + '</' + H2 + '>' +
      (p.alt_names.length ? '<p class="rm-subl">' + esc(S.also) + ' ' + esc(p.alt_names.join(', ')) + '</p>' : '') +
      (sub ? '<p class="rm-subl">' + esc(sub) + '</p>' : '') +
      (p.families.length ? '<p class="rm-fam">' + esc(S.families) + ': ' + esc(p.families.join(', ')) + '</p>' : '') +
      (p.notes ? '<p>' + esc(p.notes) + '</p>' : '') +
      (p.links.length ? '<p class="rm-meta">' + links(p.links, S.open).replace(/^ \u00b7 /, '') + '</p>' : '') +
      (!p.records.length && p.people.length ? '<p class="rm-gapnote"><i class="rm-sw rm-sw-people"></i>' + esc(isGapPlace(p) ? S.no_records_people : S.sets_only) + '.</p>' : '') +
      (p.gaps && p.records.length ? '<p class="rm-gapnote">' + esc(fmt(S.place_gaps, {n: p.gaps, total: p.events.length})) + '</p>' : '') +
      personHere(p) +
      (function () {
        var t = tlBox(p, null, true);
        return t ? t + '<p class="rm-hint">' + (p.records.some(function (r) { return r.from != null; }) ? esc(S.timeline_hint) + ' ' : '') + esc(S.tl_hint) + '</p>' + (p.events.length ? '<p class="rm-key"><span class="rm-keytick"></span>' + esc(S.ticks_key) + '</p>' : '') + personKey() : '';
      })() +
      (p.people.length ? '<' + H3 + ' class="rm-h3">' + esc(S.people_here) + '</' + H3 + '><ul class="rm-people" tabindex="0" aria-label="' + esc(S.people_here) + '">' + p.people.map(function (pr) { return personLine(pr, p); }).join('') + '</ul>' : '') +
      '<' + H3 + ' class="rm-h3">' + esc(S.records_heading) + '</' + H3 + '><div class="rm-recs"></div>' +
      (function (here) { return here.length ? '<' + H3 + ' class="rm-h3">' + esc(S.record_sets_here) + '</' + H3 + '>' + here.map(function (x) { return setCard(x, p); }).join('') : ''; })(setsAt(p));
  }
  function renderRecs(keepHeight) {
    var box = pane.querySelector('.rm-recs'), p = st.sel;
    if (!box || !p) return;
    // Keep the page from jumping when the list gets shorter.
    box.style.minHeight = keepHeight && st.filter ? box.offsetHeight + 'px' : '';
    var allRecs = filterRecords(p, M, null), shown = filterRecords(p, M, st.filter);
    box.innerHTML = (st.filter ? '<div class="rm-filter" role="status"><span>' + esc(fmt(S.filter_status, {n: shown.length, total: allRecs.length})) + '</span> <button type="button" data-act="clear-filter">' + esc(S.clear_filter) + '</button></div>' : '') +
      (allRecs.length ? shown.map(function (r) { return card(r); }).join('') : '<p>' + esc(S.records_none) + '</p>');
    markSegs();
  }
  function markSegs() {
    Array.prototype.forEach.call(pane.querySelectorAll('.rm-seg'), function (s) {
      var on = !!st.sel && !!st.filter && st.filter.has(+s.getAttribute('data-i'));
      s.classList.toggle('rm-hl', on); s.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  /* ---- timeline zoom and pan ---- */
  function tlGeoNow() { var b = pane.querySelector('.rm-tlbox'); return b ? tlGeo[b.getAttribute('data-place')] : null; }
  function tlMarkControls() {
    var g = tlGeoNow(), zoomed = !!st.tl, atMin = !!g && g.v1 - g.v0 <= Math.min(TL_MIN_SPAN, g.y1 - g.y0) + 1e-6;
    Array.prototype.forEach.call(pane.querySelectorAll('.rm-tlctl button'), function (b) {
      var a = b.getAttribute('data-act'), off = a === 'tl-in' ? atMin : !zoomed;
      b.setAttribute('aria-disabled', off ? 'true' : 'false');
    });
    Array.prototype.forEach.call(pane.querySelectorAll('.rm-tlbox'), function (b) { b.classList.toggle('rm-zoomed', zoomed); });
  }
  // Draw the timelines again for the current window, without touching the rest of the pane.
  function tlRedraw() {
    var span = st.sel ? null : st.person ? personSpan(st.person) : null;
    var a = doc.activeElement, box = a && a.closest ? a.closest('.rm-tlbox') : null, inner = box && a !== box && !a.closest('.rm-tlctl');
    var fa = inner ? a.getAttribute('data-act') : null, fv = inner ? (a.getAttribute('data-i') || a.getAttribute('data-t')) : null;
    Array.prototype.forEach.call(pane.querySelectorAll('.rm-tlbox'), function (b) {
      var p = M.placeById[b.getAttribute('data-place')], h = b.querySelector('.rm-tlsvg');
      if (!p || !h) return;
      var kept = tdrag && tdrag.box === b && tdrag.held && h.contains(tdrag.held) ? tdrag.held : null;
      if (!kept) { h.innerHTML = timeline(p, span); return; }
      // A finger is on the old drawing. Safari stops reporting a finger once the element under it is removed, so the
      // old drawing stays in the page, invisible, until the finger is lifted.
      Array.prototype.slice.call(h.children).forEach(function (n) { if (n !== kept) h.removeChild(n); });
      kept.setAttribute('class', 'rm-tlheld'); kept.setAttribute('aria-hidden', 'true');
      Array.prototype.slice.call(kept.querySelectorAll('[tabindex],[data-act]')).forEach(function (n) { n.removeAttribute('tabindex'); n.removeAttribute('data-act'); });
      var fresh = doc.createElement('div'); fresh.innerHTML = timeline(p, span);
      while (fresh.firstChild) h.appendChild(fresh.firstChild);
    });
    markSegs(); tlMarkControls();
    if (inner) {
      var again = Array.prototype.filter.call(box.querySelectorAll('[data-act="' + fa + '"]'), function (n) { return (n.getAttribute('data-i') || n.getAttribute('data-t')) === fv; })[0];
      (again || box).focus({preventScroll: true});
    }
  }
  function tlSet(w, g) {
    var full = w[0] <= g.y0 + 1e-6 && w[1] >= g.y1 - 1e-6;
    if (full && !st.tl) return;
    st.tl = full ? null : {key: tlKey(), v0: w[0], v1: w[1]};
    tlRedraw();
  }
  function tlZoom(factor, anchor) { var g = tlGeoNow(); if (g) tlSet(zoomWindow([g.v0, g.v1], [g.y0, g.y1], factor, anchor), g); }
  function tlPan(years) { var g = tlGeoNow(); if (g && st.tl) tlSet(panWindow([g.v0, g.v1], [g.y0, g.y1], years), g); }
  function tlReset() { if (st.tl) { st.tl = null; tlRedraw(); } }
  function tlYearAt(box, clientX) {
    var g = tlGeo[box.getAttribute('data-place')], el2 = box.querySelector('.rm-tl');
    if (!g || !el2) return null;
    var r = el2.getBoundingClientRect(), px = (clientX - r.left) * (g.W / (r.width || g.W));
    return g.v0 + (px - g.x0) / (g.x1 - g.x0) * (g.v1 - g.v0);
  }
  var tp = new Map(), tdrag = null, tlMoved = false;
  var tlBoxOf = function (t) { return t && t.closest && !t.closest('.rm-tlctl') ? t.closest('.rm-tlbox') : null; };
  function tlDragEnd() {
    if (!tdrag) return;
    var held = tdrag.held;
    tdrag.box.classList.remove('rm-drag'); tdrag = null;
    if (held && held.getAttribute('class') === 'rm-tlheld' && held.parentNode) held.parentNode.removeChild(held);
  }
  pane.addEventListener('pointerdown', function (e) {
    var box = tlBoxOf(e.target);
    if (!box || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // the first finger down starts afresh, whatever became of the fingers before it
    if (e.isPrimary && tp.size) { tp.clear(); tlDragEnd(); }
    if (!tp.size) { tlMoved = false; tdrag = {box: box, sx: e.clientX, held: e.target.closest('.rm-tl')}; }
    tp.set(e.pointerId, [e.clientX, e.clientY]);
  });
  pane.addEventListener('pointermove', function (e) {
    if (!tdrag || !tp.has(e.pointerId)) return;
    var prev = Array.from(tp.values()).map(function (a) { return a.slice(); });
    tp.set(e.pointerId, [e.clientX, e.clientY]);
    var cur = Array.from(tp.values()), g = tlGeo[tdrag.box.getAttribute('data-place')];
    if (!g) return;
    var ypp = (g.v1 - g.v0) / (g.x1 - g.x0);
    if (cur.length === 1) {
      // a small movement is still a click, so that selecting a bar keeps working
      if (!tlMoved && Math.abs(e.clientX - tdrag.sx) <= 5) return;
      if (!tlMoved) { tlMoved = true; try { tdrag.box.setPointerCapture(e.pointerId); } catch (err) {} tdrag.box.classList.add('rm-drag'); }
      tlPan(-(cur[0][0] - prev[0][0]) * ypp);
    } else if (cur.length === 2) {
      tlMoved = true;
      var d0 = Math.abs(prev[0][0] - prev[1][0]) || 1, d1 = Math.abs(cur[0][0] - cur[1][0]) || 1, m0 = (prev[0][0] + prev[1][0]) / 2, m1 = (cur[0][0] + cur[1][0]) / 2;
      var w = zoomWindow([g.v0, g.v1], [g.y0, g.y1], Math.max(0.5, Math.min(2, d0 / d1)), tlYearAt(tdrag.box, m1));
      tlSet(panWindow(w, [g.y0, g.y1], -(m1 - m0) * (w[1] - w[0]) / (g.x1 - g.x0)), g);
    }
  });
  ['pointerup', 'pointercancel'].forEach(function (n) {
    win.addEventListener(n, function (e) {
      tp.delete(e.pointerId);
      if (!tp.size) tlDragEnd();
    });
  });
  pane.addEventListener('wheel', function (e) {
    var box = tlBoxOf(e.target), g = box ? tlGeo[box.getAttribute('data-place')] : null;
    if (!g) return;
    var unit = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit, f = wheelZoom(e, 0.01, 50);
    if (f) { e.preventDefault(); tlZoom(f, tlYearAt(box, e.clientX)); }
    else if (st.tl && (e.shiftKey || Math.abs(dx) > Math.abs(dy))) {
      e.preventDefault();
      tlPan((Math.abs(dx) > Math.abs(dy) ? dx : dy) * (g.v1 - g.v0) / (g.x1 - g.x0));
    }
  }, {passive: false});
  pane.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !e.target.closest || !e.target.closest('.rm-tlbox')) return;
    var g = tlGeoNow(), k = e.key;
    if (!g) return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { if (!st.tl) return; tlPan((k === 'ArrowLeft' ? -0.2 : 0.2) * (g.v1 - g.v0)); }
    else if (k === '+' || k === '=') tlZoom(0.5);
    else if (k === '-' || k === '_') tlZoom(2);
    else if (k === '0' || k === 'Home') tlReset();
    else return;
    e.preventDefault();
  });
  function count(n, one, many) { return n === 1 ? S[one] : fmt(S[many], {n: n}); }
  function hitHTML(p, y, gaps) {
    var rs = p.records.filter(function (r) { return y == null || covers(r, y); }), meta;
    var who = p.people.length ? ' \u00b7 ' + esc(count(p.people.length, 'one_person', 'n_people')) : '';
    if (y != null) meta = rs.map(function (r) { return '<span class="rm-nb">' + sw(r.access) + esc(recordTitle(r, M)) + ' ' + esc(yearsText(r, S)) + '</span>'; }).join(' ');
    else if (!p.records.length && p.people.length) meta = '<i class="rm-sw rm-sw-people"></i>' + esc(isGapPlace(p) ? S.no_records_people : S.sets_only) + (gaps && p.gaps ? ' \u00b7 <span class="rm-gaptxt">' + esc(count(p.gaps, 'dated_event_one', 'dated_events')) + '</span>' : '') + who;
    else if (gaps) meta = '<span class="rm-gaptxt">' + esc(count(p.gaps, 'gaps_event_one', 'gaps_events')) + '</span>' + who;
    else meta = esc(count(rs.length, 'one_record', 'n_records')) + who;
    return '<li><button type="button" class="rm-hit" data-act="place" data-id="' + esc(p.id) + '"><b>' + esc(p.name) + '</b> <span class="rm-subl">' + esc(p.jurisdictions[0] || p.modern_name || '') + '</span><br><span class="rm-meta">' + meta + '</span></button></li>';
  }
  function peopleList(list, label) {
    return '<ul class="rm-people rm-tall" tabindex="0" aria-label="' + esc(label) + '">' + list.map(function (pr) { return personLine(pr); }).join('') + '</ul>';
  }
  // One record set as a line in a list. Selecting it opens its place with the record list filtered to it.
  function recLine(x) {
    var r = x.rec;
    return '<li><button type="button" class="rm-hit rm-rec" data-act="record" data-id="' + esc(x.place.id) + '" data-i="' + r.i + '">' + sw(r.access) + '<b>' + esc(recordTitle(r, M)) + '</b>, ' + esc(yearsText(r, S)) +
      ' \u00b7 ' + esc(x.place.name) + (r.reference ? '<br><span class="rm-meta">' + esc(r.reference) + '</span>' : '') + '</button></li>';
  }
  function heading(text, n) { return '<' + H2 + ' class="rm-h2">' + esc(text) + ' <span class="rm-life">' + n + '</span></' + H2 + '>'; }
  function recordsHTML() {
    var groups = recordGroups(M);
    return heading(S.all_records_heading, M.records.length) + '<div class="rm-recgroups" tabindex="0" role="group" aria-label="' + esc(S.all_records_heading) + '">' + groups.map(function (g) {
      return '<div class="rm-recg" role="heading" aria-level="' + (L + 2) + '">' + esc(g.name) + ' <span class="rm-meta">' + esc(fmt(S.group_count, {records: count(g.items.length, 'one_set', 'n_sets'), places: count(g.places, 'one_place', 'n_places')})) + '</span></div>' +
        '<ul class="rm-hits">' + g.items.map(recLine).join('') + '</ul>';
    }).join('') + '</div>';
  }
  function placesList(list, y, gaps) {
    return '<ul class="rm-hits" tabindex="0" aria-label="' + esc(S.places_heading) + '">' + list.map(function (p) { return hitHTML(p, y, gaps); }).join('') + '</ul>';
  }
  function listHTML() {
    var res = st.res, s = '';
    if (!res && st.gaps) {
      var gp = gapPlaces(M);
      return '<' + H2 + ' class="rm-h2">' + esc(S.gaps_heading) + '</' + H2 + '>' + (gp.length ? placesList(gp, null, true) : '<p>' + esc(S.gaps_none) + '</p>');
    }
    if (!res) {
      s = heading(S.places_heading, P.length) + placesList(P.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }), null);
      if (hasPeople) s += heading(S.people_heading, M.people.length) + peopleList(M.people, S.people_heading);
      if (M.records.length) s += recordsHTML();
      if (M.sets.length) s += setsHTML();
      return s;
    }
    s = '<' + H2 + ' class="rm-h2">' + esc(res.kind === 'year' ? fmt(S.covers, {year: res.year}) : fmt(S.matching, {q: res.query})) + '</' + H2 + '>';
    if (!res.places.length && !res.people.length && !res.records.length && !res.sets.length) return s + '<p>' + esc(S.nothing) + '</p>';
    var several = (res.people.length > 0) + (res.places.length > 0) + (res.records.length > 0) + (res.sets.length > 0) > 1;
    if (res.people.length) s += '<' + H3 + ' class="rm-h3">' + esc(S.people_heading) + '</' + H3 + '>' + peopleList(res.people, S.people_heading);
    if (res.places.length) s += (several ? '<' + H3 + ' class="rm-h3">' + esc(S.places_heading) + '</' + H3 + '>' : '') + placesList(res.places, res.year);
    if (res.records.length) s += '<' + H3 + ' class="rm-h3">' + esc(S.records_results) + ' <span class="rm-life">' + res.records.length + '</span></' + H3 + '><ul class="rm-hits" tabindex="0" aria-label="' + esc(S.records_results) + '">' + res.records.map(recLine).join('') + '</ul>';
    if (res.sets.length) s += '<' + H3 + ' class="rm-h3">' + esc(S.record_sets_heading) + ' <span class="rm-life">' + res.sets.length + '</span></' + H3 + '>' + res.sets.map(function (x) { return setCard(x); }).join('');
    return s;
  }
  function eventItems(pr, here) {
    return pr.events.map(function (e) {
        return '<li><span class="rm-evd">' + esc(e.dateText || '\u2014') + '</span> <b>' + esc(e.label) + '</b>' +
          (e.place && here && e.place === here.id ? ' \u00b7 <b>' + esc(e.placeName) + '</b>' : e.place ? ' \u00b7 <button type="button" class="rm-link" data-act="place" data-id="' + esc(e.place) + '">' + esc(e.placeName) + '</button>' : e.placeName ? ' \u00b7 ' + esc(e.placeName) : '') +
          (e.sets.length ? ' \u00b7 ' + esc(S.found_in) + ' ' + esc(e.sets.map(function (x) { return recordTitle(x, M); }).join('; ')) : '') +
          (e.gap ? ' \u00b7 <span class="rm-gaptxt">' + esc(S.gap_tag) + '</span>' : '') +
          (e.notes ? ' \u00b7 ' + esc(e.notes) : '') + (e.url ? ' \u00b7 <a href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer">' + esc(S.open) + '</a>' : '') + '</li>';
      }).join('');
  }
  // In a place tied to the chosen person, their events stay in view above the timeline.
  function personHere(p) {
    var pr = st.person;
    if (!pr || pr.places.indexOf(p.id) < 0) return '';
    return '<div class="rm-pnote"><button type="button" class="rm-link" data-act="person-view">' + esc(pr.name) + '</button>' + (pr.life ? ' <span class="rm-meta">(' + esc(pr.life) + ')</span>' : '') +
      (pr.url ? ' <span class="rm-meta">\u00b7 <a href="' + esc(pr.url) + '" target="_blank" rel="noopener noreferrer">' + esc(S.person_page) + '</a></span>' : '') +
      '<ul class="rm-events">' + eventItems(pr, p) + '</ul></div>';
  }
  function personHTML(pr) {
    var tied = pr.places.map(function (id) { return M.placeById[id]; });
    var span = personSpan(pr);
    return '<div class="rm-ph"><' + H2 + ' class="rm-h2">' + esc(pr.name) + (pr.life ? ' <span class="rm-life">' + esc(pr.life) + '</span>' : '') + '</' + H2 + '><button type="button" data-act="clear-person">' + esc(S.clear_person) + '</button></div>' +
      (pr.alt_names.length ? '<p class="rm-subl">' + esc(S.also) + ' ' + esc(pr.alt_names.join(', ')) + '</p>' : '') +
      (pr.notes ? '<p>' + esc(pr.notes) + '</p>' : '') +
      (pr.url ? '<p class="rm-meta"><a href="' + esc(pr.url) + '" target="_blank" rel="noopener noreferrer">' + esc(S.person_page) + '</a></p>' : '') +
      (pr.events.length ? '<' + H3 + ' class="rm-h3">' + esc(S.events_heading) + '</' + H3 + '><ul class="rm-events">' + eventItems(pr) + '</ul>' : '') +
      (tied.length ? '<' + H3 + ' class="rm-h3">' + esc(S.person_places_heading) + '</' + H3 + '>' + personKey() + (span ? tlControls() : '') + tied.slice(0, MAX_PERSON_TIMELINES).map(function (p) {
        return '<div class="rm-pt"><button type="button" class="rm-link rm-ptn" data-act="place" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button> <span class="rm-subl">' + esc(p.jurisdictions[0] || p.modern_name || '') + '</span>' +
          (tlBox(p, span, false) || '<p class="rm-meta">' + esc(S.no_dated) + '</p>') + '</div>';
      }).join('') + (tied.length > MAX_PERSON_TIMELINES ? '<p class="rm-meta">' + esc(S.person_more_places) + ' ' + tied.slice(MAX_PERSON_TIMELINES).map(function (p) {
        return '<button type="button" class="rm-link" data-act="place" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button>';
      }).join(', ') + '</p>' : '') : '');
  }
  function renderChip() {
    var pr = st.person, s = '';
    if (pr) s += '<div class="rm-strip"><span>' + esc(fmt(S.person_chip, {name: pr.name + (pr.life ? ' (' + pr.life + ')' : '')})) + '</span> ' +
      (st.sel || st.res ? '<button type="button" data-act="person-view">' + esc(S.person_details) + '</button> ' : '') + '<button type="button" data-act="clear-person">' + esc(S.clear_person) + '</button></div>';
    chip.hidden = !s; chip.innerHTML = s;
    if (gapsBtn) { gapsBtn.setAttribute('aria-pressed', st.gaps ? 'true' : 'false'); gapsBtn.classList.toggle('rm-on', st.gaps); }
  }
  function setGaps(on, list) {
    st.gaps = on;
    if (list) { st.sel = null; st.res = null; st.hits = null; st.year = null; st.filter = null; st.person = null; q.value = ''; }
    renderMap(); renderPane();
  }
  var paneW = 0;
  function renderPane() {
    paneW = pane.clientWidth;
    if (st.sel) { pane.innerHTML = placeHTML(st.sel); renderRecs(); }
    else if (st.person && !st.res) { pane.innerHTML = personHTML(st.person); markSegs(); }
    else pane.innerHTML = listHTML();
    tlMarkControls();
    renderChip();
  }
  function toPane() {
    if (win.matchMedia && win.matchMedia('(max-width:700px)').matches && pane.scrollIntoView) pane.scrollIntoView({behavior: reduce() ? 'auto' : 'smooth', block: 'start'});
  }

  /* ---- actions ---- */
  // Selecting a place never moves the map, so that neighbors can be compared; recenter() does that on request.
  function choose(p, quiet) {
    st.sel = p; st.hits = null; st.res = null; st.filter = null;
    renderMap(); renderPane();
    if (!quiet) toPane();
  }
  function recenter() {
    if (st.sel) { var s = size(), k = st.view.k; st.view = {k: k, x: s[0] / 2 - k * st.sel.X, y: s[1] / 2 - k * st.sel.Y}; renderMap(); }
    else if (st.person && st.person.places.length) fit(st.person.places.map(function (id) { return M.placeById[id]; }), 70);
  }
  // The button is off when there is nothing to center on, and marked when the selected place is out of view.
  function markCenter() {
    var b = $('.rm-zf'), s = size(), v = st.view, out = false;
    if (st.sel) { var x = st.sel.X * v.k + v.x, y = st.sel.Y * v.k + v.y; out = x < 0 || y < 0 || x > s[0] || y > s[1]; }
    b.disabled = !st.sel && !(st.person && st.person.places.length);
    b.classList.toggle('rm-on', out);
  }
  function choosePerson(pr, keepPlace) {
    st.person = pr; st.hits = null; st.res = null; st.year = null; q.value = '';
    if (!keepPlace) { st.sel = null; st.filter = null; }
    var tied = pr.places.map(function (id) { return M.placeById[id]; });
    if (!st.sel && tied.length) fit(tied, 70); else renderMap();
    // keep a chosen timeline filter when only the person changes
    var f = st.filter; renderPane(); if (f && st.sel) { st.filter = f; renderRecs(); }
  }
  function showPerson() { st.sel = null; st.res = null; st.hits = null; st.filter = null; st.year = null; q.value = ''; renderMap(); renderPane(); toPane(); }
  function clearPerson() { st.person = null; renderMap(); var f = st.filter; renderPane(); if (f && st.sel) { st.filter = f; renderRecs(); } }
  function overview(refit) {
    st.sel = null; st.hits = null; st.res = null; st.year = null; st.filter = null; st.person = null; st.gaps = false; q.value = '';
    if (refit) home(); else renderMap();
    renderPane();
  }
  function act(t, viaKey) {
    var b = t.closest ? t.closest('[data-act]') : null;
    if (!b || !container.contains(b)) return false;
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    if (a === 'place') {
      var p = M.placeById[id];
      if (p) choose(p);
    } else if (a === 'record') {
      // as a click on the record's bar would do: its place, with the list showing that record alone
      var rp = M.placeById[id];
      if (rp) { choose(rp); st.filter = new Set([+b.getAttribute('data-i')]); renderRecs(); }
    } else if (a === 'person') {
      var pr = M.personById[id];
      if (pr) { if (pr === st.person && st.sel) showPerson(); else choosePerson(pr, !!st.sel); }
    } else if (a === 'clear-person') clearPerson();
    else if (a === 'person-view') showPerson();
    else if (a === 'tl-in') tlZoom(0.5);
    else if (a === 'tl-out') tlZoom(2);
    else if (a === 'tl-reset') tlReset();
    else if (a === 'clear-filter') {
      st.filter = null; renderRecs();
      var first = pane.querySelector('.rm-seg'); if (first && viaKey) first.focus({preventScroll: true});
    } else if (a === 'seg' || a === 'type') {
      var svgEl = b.closest('.rm-tl'), place = svgEl ? M.placeById[svgEl.getAttribute('data-place')] : null;
      if (!place) return true;
      var set;
      if (a === 'seg') { var i = +b.getAttribute('data-i'); set = st.sel === place && st.filter && st.filter.size === 1 && st.filter.has(i) ? null : new Set([i]); }
      else { var ty = b.getAttribute('data-t'); set = new Set(place.records.filter(function (r) { return r.type === ty; }).map(function (r) { return r.i; })); }
      if (st.sel !== place) { choose(place, true); st.filter = set; renderRecs(); }
      else { st.filter = set; renderRecs(true); }
    }
    return true;
  }
  container.addEventListener('click', function (e) {
    // the click that ends a drag of the timeline selects nothing
    if (tlMoved && e.target.closest && e.target.closest('.rm-tlbox')) { tlMoved = false; return; }
    if (!svg.contains(e.target)) act(e.target, e.detail === 0);
  });
  pane.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.namespaceURI === NS && e.target.hasAttribute('data-act')) { e.preventDefault(); act(e.target, true); }
  });
  function runSearch() {
    var res = search(M, q.value);
    st.sel = null; st.filter = null;
    if (res.kind === 'empty') { st.res = null; st.hits = null; st.year = null; if (q.value.trim()) return; renderMap(); renderPane(); return; }
    st.year = res.year; st.res = res;
    // on the map, keep the places that match and the places of the record sets that match
    st.hits = res.places.concat(res.records.map(function (x) { return x.place; }).filter(function (p, i, all) { return res.places.indexOf(p) < 0 && all.indexOf(p) === i; }));
    if (res.kind === 'text' && res.places.length === 1 && !res.people.length && !res.records.length && !res.sets.length) { var v = q.value; choose(res.places[0], true); q.value = v; return; }
    if (res.kind === 'text' && res.people.length === 1 && !res.places.length && !res.records.length && !res.sets.length) { var pr = res.people[0], v2 = q.value; choosePerson(pr); q.value = v2; return; }
    renderMap(); renderPane();
  }
  q.addEventListener('input', runSearch);

  /* ---- links to the page as it stands ---- */
  function linkState() {
    var s = size(), v = st.view, w = tlWindow(), o = {};
    if (st.sel) o.place = st.sel.id;
    if (st.person) o.person = st.person.id;
    if (st.res || st.year != null) o.q = q.value.trim();
    if (st.sel && st.filter) { var keys = recordKeys(st.sel); o.rec = st.sel.records.filter(function (r) { return st.filter.has(r.i); }).map(function (r) { return keys[st.sel.records.indexOf(r)]; }).join(','); }
    if (w) o.years = w.v0.toFixed(1) + ',' + w.v1.toFixed(1);
    if (st.gaps) o.gaps = 1;
    if (st.borders !== M.borders) o.borders = st.borders ? 1 : 0;
    // the map's center and the width it shows, in degrees, so that a link fits a screen of another size
    o.map = [unmy((s[1] / 2 - v.y) / v.k).toFixed(3), unmx((s[0] / 2 - v.x) / v.k).toFixed(3), (unmx((s[0] - v.x) / v.k) - unmx(-v.x / v.k)).toFixed(3)].join(',');
    return o;
  }
  function openLink(o) {
    overview(true);
    if (o.borders != null) setBorders(o.borders === '1');
    var pr = o.person != null ? M.personById[o.person] : null, p = o.place != null ? M.placeById[o.place] : null;
    if (pr) choosePerson(pr);
    if (o.gaps === '1' && gapsBtn) st.gaps = true;
    if (o.q) { q.value = o.q.slice(0, 200); runSearch(); }
    if (p) {
      choose(p, true);
      if (o.rec) {
        var keys = recordKeys(p), want = o.rec.split(','), set = new Set(p.records.filter(function (r, i) { return want.indexOf(keys[i]) >= 0; }).map(function (r) { return r.i; }));
        if (set.size) st.filter = set;
      }
    }
    if (o.map) {
      var s = size(), k = Math.max(MIN_K, Math.min(60, s[0] / Math.max(1e-6, mx(o.map[1] + o.map[2] / 2) - mx(o.map[1] - o.map[2] / 2))));
      st.view = {k: k, x: s[0] / 2 - k * mx(o.map[1]), y: s[1] / 2 - k * my(o.map[0])};
    } else if (p) recenter();
    var f = st.filter;
    renderMap(); renderPane();
    if (f && st.sel) { st.filter = f; renderRecs(); }
    if (o.years) { var g = tlGeoNow(); if (g) tlSet(clampWindow(o.years[0], o.years[1], g.y0, g.y1), g); }
  }
  var linkbox = $('.rm-linkbox'), linkTimer = 0;
  $('.rm-copy').addEventListener('click', function () {
    var url = String(win.location.href).split('#')[0] + '#' + encodeLink(linkState());
    var done = function () { linkbox.textContent = S.link_copied; clearTimeout(linkTimer); linkTimer = setTimeout(function () { linkbox.textContent = ''; }, 5000); };
    var byHand = function () {
      clearTimeout(linkTimer);
      linkbox.innerHTML = '<label>' + esc(S.link_manual) + ' <input class="rm-link-url" type="text" readonly value="' + esc(url) + '"></label>';
      var i = linkbox.querySelector('input'); i.focus(); i.select();
    };
    if (win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) win.navigator.clipboard.writeText(url).then(done, byHand); else byHand();
  });
  // A link that cannot be opened leaves the page as it was.
  function fromAddress() { try { var o = decodeLink(win.location && win.location.hash); if (o) openLink(o); } catch (err) { try { overview(true); } catch (err2) { /* the page stays as it is */ } } }
  win.addEventListener('hashchange', fromAddress);
  $('.rm-all').addEventListener('click', function () { overview(true); });
  if (gapsBtn) gapsBtn.addEventListener('click', function () { setGaps(!st.gaps); });
  var rt = null;
  win.addEventListener('resize', function () {
    renderMap();
    clearTimeout(rt);
    rt = setTimeout(function () { if (Math.abs(pane.clientWidth - paneW) > 8) { var f = st.filter; renderPane(); if (f && st.sel) { st.filter = f; renderRecs(); } } }, 150);
  });

  setBorders(st.borders);
  home(); renderPane(); fromAddress();
  return {
    model: M, state: st,
    selectPlace: function (id) { var p = M.placeById[id]; if (p) { choose(p, true); recenter(); } },
    selectPerson: function (id) { var p = M.personById[id]; if (p) choosePerson(p); },
    showGaps: function (on) { setGaps(on !== false); },
    clear: function () { overview(true); }
  };
}

function getJSON(url) {
  return fetch(url, {credentials: 'same-origin'}).then(function (r) { if (!r.ok) throw new Error(url + ': HTTP ' + r.status); return r.json(); });
}
// Fill one container. Its data comes from a JSON script inside it, or from the address in data-records-map.
function init(container) {
  if (container.__recordsMap) return Promise.resolve(container.__recordsMap);
  var inline = container.querySelector('script[type="application/json"]');
  var src = container.getAttribute('data-records-map'), bsrc = container.getAttribute('data-basemap');
  var data = inline ? Promise.resolve().then(function () { return JSON.parse(inline.textContent); }) : src ? getJSON(src) : Promise.reject(new Error('no data: set data-records-map to the address of a data file'));
  var bm = bsrc === 'none' ? Promise.resolve(null) : bsrc ? getJSON(bsrc).catch(function () { return BASEMAP; }) : Promise.resolve(BASEMAP);
  container.__recordsMap = Promise.all([data, bm]).then(function (r) { return mount(container, r[0], r[1]); });
  return container.__recordsMap.catch(function (err) {
    container.classList.add('rm');
    container.innerHTML = '<p class="rm-error" role="alert">' + esc(STR.load_error) + ' ' + (root.location && root.location.protocol === 'file:' ? esc(STR.load_error_file) + ' ' : '') + '<small>' + esc(err && err.message) + '</small></p>';
    if (root.console) root.console.error('[records-map]', err);
    return null;
  });
}
function initAll() { Array.prototype.forEach.call(root.document.querySelectorAll('[data-records-map]'), init); }

var api = {version: VERSION, mount: mount, init: init, initAll: initAll, core: core};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (root && root.document) {
  root.RecordsMap = api;
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', initAll); else initAll();
}
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
