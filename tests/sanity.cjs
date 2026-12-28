// Headless checks of the pure functions. Run: node tests/sanity.cjs [DATAFILE]
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { core } = require('../src/records-map.js');
const file = process.argv[2] || path.join(__dirname, '..', 'sample', 'records-map.sample.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const isSample = !process.argv[2];
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

const M = core.normalize(raw);

test('normalize keeps every place and record', () => {
  assert.strictEqual(M.places.length, raw.places.length);
  raw.places.forEach((p, i) => assert.strictEqual(M.places[i].records.length, (p.records || []).length));
  M.places.forEach(p => p.records.forEach(r => { assert.ok(core.DEFAULT_ACCESS[r.access]); if (r.from != null) assert.ok(r.end >= r.from); }));
});
test('normalize is forgiving', () => {
  const m = core.normalize({ places: [{ id: 'a', name: 'A', lat: 50, lon: 20, extra: 1, records: [{ type: 'births', access: 'bogus', from: '1850', to: 1840, zzz: true }, null] }, { id: 'bad' }, 7], people: [{ id: 'p', name: 'P', events: [{ type: 'birth', date: '1850-13-01', place: 'nowhere' }] }] });
  assert.strictEqual(m.places.length, 1);
  assert.strictEqual(m.places[0].records.length, 1);
  assert.strictEqual(m.places[0].records[0].access, 'unknown');
  assert.strictEqual(m.places[0].records[0].end, 1850);
  assert.strictEqual(m.people[0].events[0].t, null);
  assert.strictEqual(m.people[0].places.length, 0);
  assert.strictEqual(core.normalize(null).places.length, 0);
  assert.strictEqual(core.normalize({}).people.length, 0);
});
test('dates', () => {
  assert.strictEqual(core.parseDate('1874').year, 1874);
  assert.ok(Math.abs(core.parseDate('1874-07-01').t - 1874.5) < 0.01);
  assert.ok(core.parseDate('1874-01-01').t < core.parseDate('1874-01-02').t);
  assert.ok(core.parseDate('1874-12-31').t < 1875);
  assert.strictEqual(core.parseDate('May 1874'), null);
  assert.strictEqual(core.formatDate(core.parseDate('1874-05-12')), '12 May 1874');
  assert.strictEqual(core.formatDate(core.parseDate('1874-05')), 'May 1874');
});
test('year to x', () => {
  assert.strictEqual(core.yearToX(1800, 1800, 1900, 100, 900), 100);
  assert.strictEqual(core.yearToX(1900, 1800, 1900, 100, 900), 900);
  assert.strictEqual(core.yearToX(1850, 1800, 1900, 100, 900), 500);
});
test('links and text are made safe', () => {
  assert.strictEqual(core.safeUrl('javascript:alert(1)'), '');
  assert.strictEqual(core.safeUrl('//evil.example/x'), '');
  assert.strictEqual(core.safeUrl('https://example.org/a'), 'https://example.org/a');
  assert.strictEqual(core.safeUrl('pages/a.html'), 'pages/a.html');
  assert.strictEqual(core.esc('<b a="1">&\''), '&lt;b a=&quot;1&quot;&gt;&amp;&#39;');
  assert.ok(core.isColor('#2f6b4f') && !core.isColor('red;background:url(x)'));
});
test('search: year', () => {
  const dated = M.places.flatMap(p => p.records.filter(r => r.from != null));
  const y = dated[0].from;
  const res = core.search(M, String(y));
  assert.strictEqual(res.kind, 'year');
  const want = M.places.filter(p => p.records.some(r => r.from != null && r.from <= y && r.end >= y));
  assert.strictEqual(res.places.length, want.length);
  assert.strictEqual(core.search(M, '0999').places.length, 0);
});
test('search: place names ignore accents and case', () => {
  M.places.forEach(p => assert.ok(core.search(M, core.norm(p.name).toUpperCase()).places.includes(p), p.name));
  assert.strictEqual(core.search(M, 'x').kind, 'empty');
  assert.strictEqual(core.search(M, 'qqqqzzzz').places.length, 0);
});
test('timeline layout at desktop and phone widths', () => {
  for (const W of [1040, 352]) for (const p of M.places) {
    const T = core.timelineLayout(p, M, { W });
    const dated = p.records.filter(r => r.from != null);
    if (!dated.length) { assert.strictEqual(T, null); continue; }
    const segs = T.rows.flatMap(r => r.segs);
    assert.strictEqual(segs.length, dated.length);
    segs.forEach(s => { assert.ok(s.x >= T.x0 - 0.01 && s.x + s.w <= W + 0.01, p.id + ' seg in view'); assert.ok(s.w >= 6); });
    T.rows.forEach(row => { for (let i = 1; i < row.segs.length; i++) assert.ok(row.recs[i].from > row.recs[i - 1].end, 'no overlap in a lane'); });
    assert.ok(T.ticks.length >= 2 && T.H > 30);
    for (let i = 1; i < T.ticks.length; i++) assert.ok(T.ticks[i].x - T.ticks[i - 1].x >= 39, 'tick labels have room');
  }
});
test('record filter', () => {
  const p = M.places.find(x => x.records.length > 2);
  const all = core.filterRecords(p, M, null);
  assert.strictEqual(all.length, p.records.length);
  const one = core.filterRecords(p, M, new Set([p.records[1].i]));
  assert.strictEqual(one.length, 1); assert.strictEqual(one[0], p.records[1]);
  const t = p.records[0].type, byType = core.filterRecords(p, M, new Set(p.records.filter(r => r.type === t).map(r => r.i)));
  assert.ok(byType.length >= 1 && byType.every(r => r.type === t));
});
test('map projection and fit', () => {
  assert.ok(core.my(50) < core.my(45), 'north is up');
  const v = core.fitBox(core.mx(10), core.my(52), core.mx(30), core.my(44), 380, 300, 60);
  const cx = (core.mx(10) + core.mx(30)) / 2 * v.k + v.x;
  assert.ok(Math.abs(cx - 190) < 1e-6);
  assert.ok(core.mx(10) * v.k + v.x >= -1e-6 && core.mx(30) * v.k + v.x <= 380 + 1e-6);
});
test('a file with no people still works', () => {
  const m = core.normalize({ schema_version: '1.0', places: raw.places });
  assert.strictEqual(m.people.length, 0);
  assert.deepStrictEqual(core.search(m, 'tannenwald').people, []);
  m.places.forEach(p => assert.strictEqual(p.people.length, 0));
});
if (isSample) {
  test('sample: people, their places, and their lines on the timeline', () => {
    assert.strictEqual(core.search(M, 'tannenwald').people.length, 5); // three by name, two by a married name in alt_names
    assert.ok(core.search(M, 'krakau').places.some(p => p.id === 'krakow'));
    assert.ok(core.search(M, 'TANNENWALD').places.length >= 3, 'families match places');
    const mendel = M.personById['mendel-tannenwald'];
    assert.deepStrictEqual(mendel.places, ['brody', 'lviv', 'vienna']);
    assert.strictEqual(mendel.life, '1848\u20131915');
    assert.ok(M.placeById.lviv.people.includes(mendel));
    assert.strictEqual(M.placeById.przemysl.people.length, 0);
    const evs = mendel.events.map(e => ({ t: e.t, text: e.short, here: e.place === 'lviv' }));
    for (const W of [1040, 352]) {
      const T = core.timelineLayout(M.placeById.lviv, M, { W, events: evs });
      assert.strictEqual(T.marks.length, 4);
      assert.deepStrictEqual(T.marks.map(m => m.text), ['b. 1848', 'm. 1872', 'cen. 1880', 'd. 1915']);
      assert.strictEqual(T.marks.filter(m => m.here).length, 2);
      const m72 = T.marks[1];
      assert.ok(Math.abs(m72.x - T.x(1872 + 5 / 12 + 17 / 372)) < 1e-6);
      // labels in the same row do not overlap, and all stay inside the drawing
      T.marks.forEach(a => { assert.ok(a.lx - a.w / 2 >= 0 && a.lx + a.w / 2 <= W); T.marks.forEach(b => { if (a !== b && a.row === b.row) assert.ok(Math.abs(a.lx - b.lx) >= (a.w + b.w) / 2); }); });
    }
    // an event here that falls outside the records widens the timeline
    const leib = M.personById['leib-zilberfaden'];
    const T2 = core.timelineLayout(M.placeById.brody, M, { W: 800, events: [{ t: 1790.5, text: 'b. 1790', here: true }] });
    assert.ok(T2.y0 <= 1790);
    assert.ok(leib.events[0].approximate && leib.events[0].short === 'b. c. 1851');
    assert.strictEqual(M.personById['chana-zilberfaden'].events[3].placeName, 'New York City, NY');
    assert.strictEqual(M.types.get('school'), 'School records');
    assert.strictEqual(core.yearsText(M.placeById.tarnow.records[5], M.str), 'published 1954');
    assert.strictEqual(core.bestAccess(M.placeById.tarnow, 1855), 'index'); // births are lost, but marriages are indexed
    assert.strictEqual(core.bestAccess(M.placeById.tarnow, 1870), 'indexed_scans');
    // the sample's gaps: two late events at Jassy; a place with a person and no records; one person with no place
    assert.deepStrictEqual(core.gapPlaces(M).map(p => p.id + ':' + p.gaps), ['iasi:2', 'stanislau:1']);
    assert.deepStrictEqual(M.unplaced.map(p => p.id), ['feige-tannenwald']);
  });
}
test('gaps: events with no online record, places with people and no records, people with no place', () => {
  const m = core.normalize({ schema_version: '1.0', places: [
    { id: 'a', name: 'A', lat: 50, lon: 20, records: [{ type: 'births', from: 1850, to: 1860, access: 'index' }, { type: 'deaths', from: 1850, to: 1900, access: 'offline' }] },
    { id: 'b', name: 'B', lat: 50, lon: 21, records: [] },
    { id: 'c', name: 'C', lat: 50, lon: 22 },
    { id: 'd', name: 'D', lat: 50, lon: 23, records: [{ type: 'marriages', from: 1800, to: 1900, access: 'scans' }] }],
    people: [
      { id: 'p1', name: 'One', events: [{ type: 'birth', date: '1855', place: 'a' }, { type: 'death', date: '1880', place: 'a' }, { type: 'marriage', place: 'a' }] },
      { id: 'p2', name: 'Two', events: [{ type: 'birth', date: '1840', place: 'a' }, { type: 'residence', date: '1870', place: 'b' }, { type: 'birth', date: '1850', place: 'd' }] },
      { id: 'p3', name: 'Three', events: [{ type: 'birth', date: '1850', place_name: 'Russia' }, { type: 'death', year: 1900 }] }] });
  const [A, B, C, D] = m.places;
  assert.strictEqual(A.gaps, 2, 'death 1880 (offline only) and birth 1840 (before the index)');
  assert.strictEqual(A.events.length, 3, 'the undated marriage draws no tick');
  assert.strictEqual(B.gaps, 1); assert.strictEqual(C.gaps, 0); assert.strictEqual(D.gaps, 0);
  assert.deepStrictEqual(core.gapPlaces(m).map(p => p.id), ['a', 'b']);
  assert.ok(!core.isGapPlace(C) && !core.isGapPlace(D));
  assert.deepStrictEqual(m.unplaced.map(p => p.id), ['p3']);
  assert.strictEqual(m.personById.p3.events[0].placeName, 'Russia');
  assert.strictEqual(core.search(m, 'three').people[0].places.length, 0);
  // the stricter rule: a birth needs a births register
  const strict = core.normalize({ schema_version: '1.0', site: { gap_rule: 'same_type' }, places: [{ id: 'd', name: 'D', lat: 50, lon: 23, records: [{ type: 'marriages', from: 1800, to: 1900, access: 'scans' }] }], people: [{ id: 'p', name: 'P', events: [{ type: 'birth', date: '1850', place: 'd' }, { type: 'residence', date: '1851', place: 'd' }] }] });
  assert.strictEqual(strict.places[0].gaps, 1);
  // ticks: a timeline exists for a place with people and no records; bunched events share a tick with a count
  const ticks = [1870.5, 1870.6, 1871.5, 1899.5].map(t => ({ t, gap: true, label: 'x' }));
  const T = core.timelineLayout(B, m, { W: 352, ticks });
  assert.ok(T && T.rows.length === 0 && T.people.ticks.length >= 2);
  assert.strictEqual(T.people.ticks.reduce((n, k) => n + k.n, 0), 4);
  assert.ok(T.people.ticks[0].n >= 2 && T.people.ticks[0].gaps === T.people.ticks[0].n);
  assert.strictEqual(core.timelineLayout(C, m, { W: 352 }), null);
});
test('scale: 250 places and 800 people stay fast', () => {
  const places = [], people = [];
  for (let i = 0; i < 250; i++) places.push({ id: 'p' + i, name: 'Place ' + i, alt_names: ['Ort ' + i, 'Miasto ' + i], lat: 44 + (i % 25) * 0.4, lon: 14 + Math.floor(i / 25) * 1.5,
    records: i < 50 ? Array.from({ length: 6 }, (_, j) => ({ type: ['births', 'marriages', 'deaths'][j % 3], from: 1800 + j * 15, to: 1830 + j * 15, access: core.ACCESS_ORDER[j % 7] })) : [] });
  for (let i = 0; i < 800; i++) people.push({ id: 'x' + i, name: 'Person ' + i + ' SURNAME' + (i % 90), events: i % 20 === 0 ? [{ type: 'birth', date: '1850' }] : [
    { type: 'birth', date: String(1800 + i % 110), place: 'p' + (i * 7) % 250 }, { type: 'marriage', date: String(1825 + i % 110), place: 'p' + (i * 11) % 250 }, { type: 'death', date: String(1860 + i % 110), place: 'p' + (i * 13) % 250 }] });
  let t = process.hrtime.bigint();
  const m = core.normalize({ schema_version: '1.0', places, people });
  const tNorm = Number(process.hrtime.bigint() - t) / 1e6;
  t = process.hrtime.bigint();
  for (const q of ['pl', 'surname1', 'miasto 2', '1850', 'person 79']) core.search(m, q);
  const tSearch = Number(process.hrtime.bigint() - t) / 1e6 / 5;
  t = process.hrtime.bigint();
  const gp = core.gapPlaces(m);
  for (const p of m.places) core.timelineLayout(p, m, { W: 352, ticks: p.events.map(k => ({ t: k.t, gap: k.gap, label: k.person.name })) });
  const tLay = Number(process.hrtime.bigint() - t) / 1e6;
  console.log(`    normalize ${tNorm.toFixed(1)} ms; one search ${tSearch.toFixed(2)} ms; gaps + 250 timelines ${tLay.toFixed(1)} ms`);
  assert.strictEqual(m.unplaced.length, 40);
  assert.ok(gp.length > 200 && gp[0].gaps >= gp[gp.length - 1].gaps);
  assert.ok(tNorm < 500 && tSearch < 20 && tLay < 500);
});
test('timeline window: clamping, zooming about a point, panning', () => {
  const full = [1800, 1950];
  assert.deepStrictEqual(core.clampWindow(1700, 2100, 1800, 1950), [1800, 1950], 'never wider than the span');
  assert.deepStrictEqual(core.clampWindow(1850, 1852, 1800, 1950), [1850, 1860], 'never narrower than ten years');
  assert.deepStrictEqual(core.clampWindow(1790, 1820, 1800, 1950), [1800, 1830], 'clamped at the start');
  assert.deepStrictEqual(core.clampWindow(1940, 1970, 1800, 1950), [1920, 1950], 'clamped at the end');
  assert.deepStrictEqual(core.clampWindow(1800, 1806, 1800, 1806), [1800, 1806], 'a span shorter than ten years is shown whole');
  assert.deepStrictEqual(core.clampWindow(NaN, NaN, 1800, 1950), [1800, 1950]);
  const z = core.zoomWindow(full, full, 0.5, 1900);
  assert.ok(Math.abs((z[1] - z[0]) - 75) < 1e-9);
  assert.ok(Math.abs((1900 - z[0]) / 75 - (1900 - 1800) / 150) < 1e-9, 'the anchor year stays where it was');
  let w = full; for (let i = 0; i < 12; i++) w = core.zoomWindow(w, full, 0.5, 1873);
  assert.ok(Math.abs((w[1] - w[0]) - 10) < 1e-9 && w[0] <= 1873 && w[1] >= 1873, 'zooming in stops at ten years');
  for (let i = 0; i < 12; i++) w = core.zoomWindow(w, full, 2, 1873);
  assert.deepStrictEqual(w, full, 'zooming out stops at the full span');
  assert.deepStrictEqual(core.panWindow([1850, 1870], full, 15), [1865, 1885]);
  assert.deepStrictEqual(core.panWindow([1850, 1870], full, 500), [1930, 1950]);
  assert.deepStrictEqual(core.panWindow([1850, 1870], full, -500), [1800, 1820]);
});
test('axis spacing adapts to the zoom, with room for every label', () => {
  assert.strictEqual(core.tickStep(150, 800), 10);
  assert.strictEqual(core.tickStep(150, 330), 20);
  assert.strictEqual(core.tickStep(400, 330), 50);
  assert.strictEqual(core.tickStep(40, 330), 5);
  assert.strictEqual(core.tickStep(10, 330), 2);
  assert.strictEqual(core.tickStep(10, 800), 1);
  for (const years of [10, 17, 33, 75, 150, 420]) for (const px of [330, 820]) {
    const s = core.tickStep(years, px);
    assert.ok([1, 2, 5, 10, 20, 50, 100, 200].includes(s) && px / (years / s) >= 40);
  }
});
test('the wheel zooms only with Ctrl or Command held', () => {
  assert.strictEqual(core.wheelZoom({ deltaY: 100 }, 0.01, 50), 0, 'an ordinary scroll is left to the page');
  assert.strictEqual(core.wheelZoom({ deltaY: 100, shiftKey: true }, 0.01, 50), 0);
  assert.ok(core.wheelZoom({ deltaY: 100, ctrlKey: true }, 0.01, 50) > 1);
  assert.ok(core.wheelZoom({ deltaY: -3, metaKey: true }, 0.01, 50) < 1);
  assert.ok(core.wheelZoom({ deltaY: -100, ctrlKey: true }, -0.012, 30) > 1, 'the map zooms in when the wheel is turned away');
  assert.ok(core.wheelZoom({ deltaY: 9999, ctrlKey: true }, 0.01, 50) <= Math.exp(0.5) + 1e-9, 'one turn cannot jump too far');
});
test('a zoomed timeline: visible-window mapping, clipped bars, re-bucketed ticks', () => {
  const m = core.normalize({ schema_version: '1.0', places: [{ id: 'a', name: 'A', lat: 50, lon: 20, records: [
    { type: 'births', from: 1800, to: 1899, access: 'index' }, { type: 'marriages', from: 1860, to: 1865, access: 'scans' },
    { type: 'deaths', from: 1800, to: 1810, access: 'scans' }, { type: 'deaths', from: 1890, to: 1899, access: 'offline' }] }] });
  const p = m.places[0];
  const ticks = []; for (let i = 0; i < 85; i++) ticks.push({ t: 1860 + (i % 12) + 0.5, gap: i % 3 === 0, label: 'P' + i });
  const marks = [{ t: 1862.5, text: 'b. 1862', here: true }, { t: 1820.5, text: 'm. 1820', here: true }];
  for (const W of [1040, 352]) {
    const full = core.timelineLayout(p, m, { W, ticks, events: marks });
    assert.ok(!full.zoomed && full.v0 === full.y0 && full.v1 === full.y1 && full.y0 === 1800 && full.y1 === 1900);
    const T = core.timelineLayout(p, m, { W, ticks, events: marks, v0: 1855, v1: 1875, year: 1861 });
    assert.ok(T.zoomed && T.v0 === 1855 && T.v1 === 1875 && T.y0 === 1800 && T.y1 === 1900, 'the full span is still reported');
    assert.ok(Math.abs(T.x(1855) - T.x0) < 1e-9 && Math.abs(T.x(1875) - T.x1) < 1e-9 && Math.abs(T.x(1865) - (T.x0 + T.x1) / 2) < 1e-9);
    const segs = T.rows.flatMap(r => r.segs);
    assert.deepStrictEqual(segs.map(s => s.rec.type), ['births', 'marriages'], 'bars outside the window are left out');
    const b = segs[0], mg = segs[1];
    assert.ok(b.cl && b.cr && Math.abs(b.x - T.x0) < 1e-9 && Math.abs(b.x + b.w - T.x1) < 1e-9, 'a bar that runs off both edges is cut at both and marked');
    assert.ok(!mg.cl && !mg.cr && Math.abs(mg.x - T.x(1860)) < 1e-9 && Math.abs(mg.x + mg.w - T.x(1866)) < 1e-9);
    assert.strictEqual(T.rows.length, full.rows.length, 'rows keep their places while zooming');
    assert.deepStrictEqual(T.marks.map(k => k.text), ['b. 1862'], 'only the events inside the window are drawn');
    assert.ok(Math.abs(T.yearX - T.x(1861.5)) < 1e-9);
    assert.strictEqual(core.timelineLayout(p, m, { W, ticks, v0: 1880, v1: 1895, year: 1861 }).yearX, null);
    T.ticks.forEach((k, i) => { assert.ok(k.year >= 1855 && k.year <= 1875 && k.year % T.step === 0); if (i) assert.ok(k.x - T.ticks[i - 1].x >= 39.9); });
    assert.ok(T.step < full.step, 'finer axis when zoomed in');
    // the same 85 events: a few big bunches when zoomed out, more and smaller ones when zoomed in, none lost
    const n = t => t.people.ticks.reduce((a, k) => a + k.n, 0), big = t => Math.max(...t.people.ticks.map(k => k.n));
    assert.strictEqual(n(full), 85); assert.strictEqual(n(T), 85);
    assert.ok(T.people.ticks.length > full.people.ticks.length && big(T) < big(full));
    assert.strictEqual(T.people.ticks.reduce((a, k) => a + k.gaps, 0), 29);
    T.people.ticks.forEach(k => assert.ok(k.x >= T.x0 && k.x <= T.x1 + 6));
    const half = core.timelineLayout(p, m, { W, ticks, v0: 1866, v1: 1876 });
    assert.ok(n(half) < 85 && n(half) > 0, 'events outside the window are not counted');
    // a window that is out of range is brought back inside the span
    const far = core.timelineLayout(p, m, { W, v0: 1990, v1: 2050 });
    assert.ok(far.v1 === 1900 && far.v0 === 1840);
  }
});
test('the records: grouped by holder, sorted, searchable', () => {
  const m = core.normalize({ schema_version: '1.0', places: [
    { id: 'b', name: 'Brody', lat: 50, lon: 25, records: [
      { type: 'deaths', from: 1820, access: 'index', repository: 'Zeta Archive', reference: 'fond 9' },
      { type: 'births', from: 1850, to: 1860, access: 'scans', repository: 'Alpha Archive', title: 'Birth register B' },
      { type: 'births', from: 1815, access: 'index', repository: 'alpha archive' },
      { type: 'other', access: 'unknown' }] },
    { id: 'a', name: 'Adamow', lat: 50, lon: 22, records: [
      { type: 'marriages', from: 1870, access: 'scans', site: 'ExampleSearch' },
      { type: 'births', from: 1900, access: 'offline', repository: 'Alpha Archive', site: 'ExampleSearch' }] },
    { id: 'c', name: 'Empty', lat: 50, lon: 23 }],
    people: [{ id: 'p', name: 'Pat', events: [{ type: 'emigration', date: '1905', place: 'b' }, { type: 'birth', date: '1851', place: 'b' }] }] });
  assert.strictEqual(m.records.length, 6);
  const g = core.recordGroups(m);
  assert.deepStrictEqual(g.map(x => x.name), ['Alpha Archive', 'ExampleSearch', 'Zeta Archive', 'Source not noted'], 'alphabetical; the repository wins over the site; the unnamed group is last');
  assert.deepStrictEqual(g.map(x => [x.items.length, x.places]), [[3, 2], [1, 1], [1, 1], [1, 1]]);
  assert.deepStrictEqual(g[0].items.map(x => x.place.name + ' ' + x.rec.from), ['Adamow 1900', 'Brody 1815', 'Brody 1850'], 'by place, then type, then first year');
  assert.strictEqual(g.reduce((n, x) => n + x.items.length, 0), m.records.length, 'every record set is in exactly one group');
  assert.deepStrictEqual(core.search(m, 'alpha').records.map(x => x.place.id + x.rec.i), ['a1', 'b2', 'b1']);
  assert.strictEqual(core.search(m, 'FOND 9').records.length, 1);
  assert.strictEqual(core.search(m, 'register b').records.length, 1);
  assert.strictEqual(core.search(m, 'examplesearch').records.length, 2);
  assert.strictEqual(core.search(m, 'brody').records.length, 0, 'a place name finds the place, not each of its records');
  assert.deepStrictEqual(core.search(m, '1850').records, []);
  // every kind of event counts toward gaps, emigration included
  assert.strictEqual(m.places[0].gaps, 1);
  assert.ok(m.personById.p.events.find(e => e.type === 'emigration').gap && !m.personById.p.events.find(e => e.type === 'birth').gap);
});
test('the shipped basemap: extent, size, and nothing drawn outside it', () => {
  const file = path.join(__dirname, '..', 'src', 'basemap.json'), bm = JSON.parse(fs.readFileSync(file, 'utf8')), e = bm.extent;
  assert.ok(e.west <= -10 && e.east >= 60 && e.south <= 35 && e.north >= 71, 'Europe to the Urals and the Caucasus');
  assert.ok(fs.statSync(file).size < 250 * 1024, 'under 250 KB');
  const inside = p => p[0] >= e.west - 1e-9 && p[0] <= e.east + 1e-9 && p[1] >= e.south - 1e-9 && p[1] <= e.north + 1e-9;
  bm.countries.forEach(c => c.r.forEach(r => { assert.ok(r.length >= 4 && r.every(inside), c.n); assert.deepStrictEqual(r[0], r[r.length - 1]); }));
  bm.lakes.forEach(r => assert.ok(r.every(inside)));
  bm.rivers.forEach(r => assert.ok(r.l.length > 1 && r.l.every(inside)));
  const names = bm.countries.map(c => c.n);
  ['Russia', 'Estonia', 'Georgia', 'Turkey', 'Portugal', 'Norway', 'Ukraine', 'Poland'].forEach(n => assert.ok(names.includes(n), n));
  // the projection and the fit hold at the edges, and the whole map fits a phone within the zoom limits
  [e.south, e.north].forEach(lat => assert.ok(Number.isFinite(core.my(lat))));
  assert.ok(core.my(e.north) < core.my(e.south));
  const v = core.fitBox(core.mx(e.west), core.my(e.north), core.mx(e.east), core.my(e.south), 352, 440, 60);
  assert.ok(v.k > 0.07 && v.k < 0.35, 'needs the lower zoom-out limit: k = ' + v.k);
  // every place in the data file under test sits inside it
  M.places.forEach(p => { if (!inside([p.lon, p.lat])) console.log('    note: ' + p.name + ' is outside the basemap'); });
});
console.log(n + ' checks passed (' + path.basename(file) + ': ' + M.places.length + ' places, ' + M.people.length + ' people)');
