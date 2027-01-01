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
    assert.deepStrictEqual(core.gapPlaces(M).map(p => p.id + ':' + p.gaps), ['iasi:2', 'hamburg:1', 'stanislau:1']);
    // the port: an emigration list with its own row; one sailing is on it, one is after it ends
    const hh = M.placeById.hamburg, TH = core.timelineLayout(hh, M, { W: 800 });
    assert.deepStrictEqual(TH.rows.map(r => r.label), ['Emigration lists']);
    assert.strictEqual(core.recordTitle(hh.records[0], M), 'Emigration lists');
    assert.deepStrictEqual(hh.events.map(k => k.person.id + ':' + k.year + ':' + k.gap), ['chana-zilberfaden:1938:true', 'hersch-zilberfaden:1905:false']);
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
test('the shipped basemap: the world, with Europe in detail; its size; nothing drawn outside it', () => {
  const file = path.join(__dirname, '..', 'src', 'basemap.json'), bm = JSON.parse(fs.readFileSync(file, 'utf8')), e = bm.extent, d = bm.detail;
  assert.ok(e.west <= -179 && e.east >= 179 && e.south <= -55 && e.north >= 83, 'the inhabited world');
  assert.ok(d && d.west <= -10 && d.east >= 60 && d.south <= 30 && d.north >= 71, 'in detail: Europe to the Urals, the Caucasus, and the Levant');
  assert.ok(d.west >= e.west && d.east <= e.east && d.south >= e.south && d.north <= e.north);
  assert.ok(fs.statSync(file).size < 400 * 1024, 'under 400 KB');
  const inside = p => p[0] >= e.west - 1e-9 && p[0] <= e.east + 1e-9 && p[1] >= e.south - 1e-9 && p[1] <= e.north + 1e-9;
  bm.countries.forEach(c => c.r.forEach(r => { assert.ok(r.length >= 4 && r.every(inside), c.n); assert.deepStrictEqual(r[0], r[r.length - 1]); }));
  bm.lakes.forEach(r => assert.ok(r.every(inside)));
  bm.rivers.forEach(r => assert.ok(r.l.length > 1 && r.l.every(inside)));
  const names = bm.countries.map(c => c.n);
  ['Russia', 'Estonia', 'Georgia', 'Turkey', 'Portugal', 'Norway', 'Ukraine', 'Poland', 'Israel', 'United States of America', 'Cuba', 'Uruguay', 'South Africa', 'Australia']
    .forEach(n => assert.ok(names.includes(n), n));
  // outlines are finer inside the detail box: more points for each degree of outline there than outside it
  const inD = p => p[0] >= d.west && p[0] <= d.east && p[1] >= d.south && p[1] <= d.north;
  let fine = 0, fineLen = 0, coarse = 0, coarseLen = 0;
  bm.countries.forEach(c => c.r.forEach(r => { for (let i = 1; i < r.length; i++) {
    const len = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
    if (inD(r[i]) && inD(r[i - 1])) { fine++; fineLen += len; } else if (!inD(r[i]) && !inD(r[i - 1])) { coarse++; coarseLen += len; }
  } }));
  assert.ok(fineLen / fine < 0.5 * coarseLen / coarse, 'segments in the detail box are less than half as long: ' + (fineLen / fine).toFixed(3) + ' against ' + (coarseLen / coarse).toFixed(3));
  // the projection and the fit hold at the edges, and the whole map fits a phone within the zoom limits
  [e.south, e.north].forEach(lat => assert.ok(Number.isFinite(core.my(lat))));
  assert.ok(core.my(e.north) < core.my(e.south));
  const v = core.fitBox(core.mx(e.west), core.my(e.north), core.mx(e.east), core.my(e.south), 352, 440, 60);
  assert.ok(v.k >= core.MIN_K && v.k < 0.35, 'needs the lower zoom-out limit: k = ' + v.k);
  const vd = core.fitBox(core.mx(d.west), core.my(d.north), core.mx(d.east), core.my(d.south), 352, 440, 60);
  assert.ok(vd.k > 0.07 && vd.k < 0.35, 'the detail box on a phone: k = ' + vd.k);
  // every place in the data file under test sits inside it
  M.places.forEach(p => { if (!inside([p.lon, p.lat])) console.log('    note: ' + p.name + ' is outside the basemap'); });
});
test('security: links are read the way a browser reads them', () => {
  const base = 'https://site.example/map/index.html';
  for (const u of ['java\tscript:alert(1)', 'java\nscript:alert(1)', 'java\rscript:alert(1)', '\u0001javascript:alert(1)', ' \u0000JaVaScRiPt:alert(1)',
    'javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'blob:https://site.example/x', 'file:///etc/passwd',
    '\\\\evil.example/x', '/\\evil.example/y', '\\/evil.example/y', '//evil.example/z', '/\t/evil.example/q', '', null, undefined, 7, {}])
    assert.strictEqual(core.safeUrl(u, base), '', JSON.stringify(u));
  assert.strictEqual(core.safeUrl('https://ok.example/a?b=c#d', base), 'https://ok.example/a?b=c#d');
  assert.strictEqual(core.safeUrl('HTTP://ok.example/', base), 'http://ok.example/');
  assert.strictEqual(core.safeUrl('ht\ttps://ok.example/', base), 'https://ok.example/', 'a tab inside is dropped, as a browser drops it, and the result is still https');
  assert.strictEqual(core.safeUrl('mailto:someone@example.org', base), 'mailto:someone@example.org');
  assert.strictEqual(core.safeUrl('pages/a.html', base), 'pages/a.html');
  assert.strictEqual(core.safeUrl('/a/b.html', base), '/a/b.html');
  assert.strictEqual(core.safeUrl('../x?y=1#z', base), '../x?y=1#z');
  assert.strictEqual(core.safeUrl('pages/a.html'), 'pages/a.html', 'works with no page to resolve against');
  // a refused address is never a link; its label, if it has one, is kept as plain text
  const m = core.normalize({ places: [{ id: 'a', name: 'A', lat: 50, lon: 20, links: ['java\tscript:x', { label: 'CLICKME', url: 'java\tscript:x' }, 'https://ok.example/'],
    records: [{ type: 'births', access: 'index', url: '\u0001javascript:x', urls: ['/\\evil.example/y'], index_url: 'javascript:x' }] }],
    people: [{ id: 'p', name: 'P', url: 'java\tscript:x', events: [{ type: 'birth', date: '1900', place: 'a', url: 'java\nscript:x' }] }] });
  assert.deepStrictEqual(m.places[0].links, [{ url: '', label: 'CLICKME' }, { url: 'https://ok.example/', label: '' }]);
  assert.deepStrictEqual(m.places[0].records[0].urls, []); assert.deepStrictEqual(m.places[0].records[0].index_urls, []);
  assert.strictEqual(m.people[0].url, ''); assert.strictEqual(m.people[0].events[0].url, '');
});
test('security: names every object answers to are ordinary names here', () => {
  const names = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'prototype'];
  const before = Object.getOwnPropertyNames(Object.prototype).sort().join();
  const raw = JSON.parse(JSON.stringify({ schema_version: '1.0',
    site: { strings: { constructor: 'x', toString: 'y', open: 'Open it' }, record_types: { constructor: 'C' }, event_types: { toString: { label: 'T' } },
      access_categories: { constructor: { label: 'bad', color: '#000' } } },
    places: names.map((n, i) => ({ id: n, name: n, alt_names: names, families: names, lat: 45 + i, lon: 20, records: names.map(r => ({ type: r, access: r, from: 1800, to: 1900, repository: r, site: r, title: r, reference: r })) })),
    people: names.map(n => ({ id: n, name: n, events: names.concat(['nowhere']).map(pl => ({ type: n, date: '1850', place: pl })) })) })
    .replace('"schema_version"', '"__proto__":{"polluted":1},"schema_version"'));
  const m = core.normalize(raw);
  assert.strictEqual(m.places.length, names.length); assert.strictEqual(m.people.length, names.length);
  m.places.forEach(p => p.records.forEach(r => assert.strictEqual(r.access, 'unknown', 'an unknown category is never taken for a real one')));
  m.places.forEach(p => { assert.strictEqual(p.gaps, p.events.length, 'and so never counts as an online record'); assert.strictEqual(m.placeById[p.id], p); });
  m.people.forEach(p => { assert.strictEqual(m.personById[p.id], p); assert.strictEqual(p.places.length, names.length); });
  assert.strictEqual(m.placeById.nowhere, undefined); assert.strictEqual(m.placeById.hasOwnProperty, m.places[3]);
  const g = core.recordGroups(m);
  assert.deepStrictEqual(g.map(x => x.name).sort(), names.slice().sort());
  g.forEach(x => { assert.strictEqual(x.items.length, names.length); assert.strictEqual(x.places, names.length); });
  assert.strictEqual(core.search(m, 'constructor').records.length, names.length);
  m.places.forEach(p => assert.ok(core.timelineLayout(p, m, { W: 800, ticks: p.events.map(k => ({ t: k.t, gap: k.gap, label: 'x' })) })));
  assert.strictEqual(m.str.open, 'Open it'); assert.strictEqual(typeof m.str.toString, 'undefined');
  assert.strictEqual(m.access.constructor, undefined);
  assert.strictEqual(core.normalize({ places: [{ id: 'a', name: 'A', lat: 1, lon: 1 }], people: [{ id: 'p', name: 'P', events: [{ type: 'birth', date: '1900', place: 'constructor' }, { type: 'birth', date: '1900', place: '__proto__' }] }] }).people[0].places.length, 0);
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(Object.getOwnPropertyNames(Object.prototype).sort().join(), before, 'Object.prototype is untouched');
});
test('security: absurd years cannot freeze the page', () => {
  for (const v of [1e9, 1e300, 2 ** 53, -5, 3001, Infinity, NaN, '99999', '1e9', {}, [], true]) assert.strictEqual(core.toYear(v), null, String(v));
  assert.strictEqual(core.toYear(0), 0); assert.strictEqual(core.toYear(3000), 3000); assert.strictEqual(core.toYear('1874'), 1874); assert.strictEqual(core.toYear(1874.4), 1874);
  assert.strictEqual(core.parseDate(1e12), null); assert.strictEqual(core.parseDate(2 ** 60), null);
  const t0 = Date.now();
  for (const to of [1e6, 1e8, 1e9, 2 ** 53, 1e300]) {
    const m = core.normalize({ places: [{ id: 'a', name: 'A', lat: 49, lon: 24, records: [{ type: 'births', from: 1000, to, access: 'index' }, { type: 'deaths', from: -1e9, to: 1e9, access: 'index' }] }],
      people: [{ id: 'p', name: 'P', birth_year: 1e15, events: [{ type: 'birth', year: 1e15, place: 'a' }, { type: 'death', date: 1e15, place: 'a' }] }] });
    const r = m.places[0].records[0];
    assert.ok(r.from === 1000 && r.end === 1000, 'an absurd end year is dropped');
    assert.strictEqual(m.places[0].records[1].from, null);
    assert.strictEqual(m.people[0].birth_year, null); assert.strictEqual(m.places[0].events.length, 0);
    const T = core.timelineLayout(m.places[0], m, { W: 1000 });
    assert.ok(T.ticks.length <= 400 && T.y1 - T.y0 <= 3000);
  }
  // the widest span a file can ask for is drawn with a handful of labels
  const wide = core.normalize({ places: [{ id: 'a', name: 'A', lat: 49, lon: 24, records: [{ type: 'births', from: 0, to: 3000, access: 'index' }] }] });
  for (const W of [240, 352, 1040, 100000]) assert.ok(core.timelineLayout(wide.places[0], wide, { W }).ticks.length <= 400);
  assert.ok(Date.now() - t0 < 500);
});
test('search: each word typed may begin any word of a name, in any order', () => {
  const m = core.normalize({ places: [{ id: 'a', name: 'Nowe Miasto', lat: 49, lon: 24, records: [{ type: 'births', from: 1850, repository: 'State Archive in Lviv' }] }],
    people: [['1', 'Joseph MITTMAN'], ['2', 'Ephram Joshua MITTMAN'], ['3', 'Joseph MANTELL'], ['4', 'Frank Joseph MITTMANN']].map(x => ({ id: x[0], name: x[1] })) });
  const ids = q => core.search(m, q).people.map(p => p.id).sort().join('');
  assert.strictEqual(ids('jos mit'), '124'); assert.strictEqual(ids('mit jos'), '124'); assert.strictEqual(ids('mit, jos'), '124');
  assert.strictEqual(ids('joseph mit'), '14'); assert.strictEqual(ids('ittma'), '124', 'part of a word still matches by itself');
  assert.strictEqual(ids('jos ittma'), '', 'with several words, each begins a word');
  assert.strictEqual(core.search(m, 'mia now').places.length, 1); assert.strictEqual(core.search(m, 'lviv state').records.length, 1);
  assert.strictEqual(core.search(m, ', ,').people.length, 0);
});
test('links: a state goes into a link and comes back; nonsense is ignored', () => {
  const o = { place: 'nowe miasto', person: 'i3956', q: 'jos & m\u00edt=1', rec: 'births.1850.,births.1850..2', years: '1880.0,1900.5', gaps: 1, borders: 0, map: '49.250,24.100,3.500' };
  const link = core.encodeLink(o); assert.ok(!/[\s"<>]/.test(link));
  const back = core.decodeLink('#' + link);
  assert.deepStrictEqual(back, { place: o.place, person: o.person, q: o.q, rec: o.rec, years: [1880, 1900.5], gaps: '1', borders: '0', map: [49.25, 24.1, 3.5] });
  assert.strictEqual(core.decodeLink(''), null); assert.strictEqual(core.decodeLink('#section-2'), null);
  assert.deepStrictEqual(core.decodeLink('#place=x&map=NaN,1,1&years=9,1&evil=1&__proto__=1'), { place: 'x' });
  assert.deepStrictEqual(core.decodeLink('#place=%E0%A4%A&gaps=1'), { gaps: '1' });
  assert.ok(Math.abs(core.unmy(core.my(49.4)) - 49.4) < 1e-9 && Math.abs(core.unmx(core.mx(24.6)) - 24.6) < 1e-9);
  const m = core.normalize({ places: [{ id: 'a', name: 'A', lat: 49, lon: 24, records: [{ type: 'births', from: 1850 }, { type: 'births', from: 1850 }, { id: 'z,1', type: 'deaths' }] }] });
  assert.deepStrictEqual(core.recordKeys(m.places[0]), ['births.1850.', 'births.1850..2', 'z1']);
});
test('security: the script writes no inline styles or handlers into its markup', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'records-map.js'), 'utf8');
  assert.ok(!/style\s*=\s*\\?["']/.test(src), 'no style attribute in generated markup');
  assert.ok(!/setAttribute\(\s*['"]style/.test(src) && !/cssText/.test(src));
  assert.ok(!/\son[a-z]+\s*=\s*\\?["']/.test(src), 'no inline event handlers');
  assert.ok(!/\beval\s*\(|new Function|document\.write|insertAdjacentHTML|outerHTML\s*=/.test(src));
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'records-map.css'), 'utf8');
  core.ACCESS_ORDER.forEach(a => ['.rm-bg-', '.rm-fill-', '.rm .rm-card.rm-edge-'].forEach(c => assert.ok(css.includes(c + a + '{'), c + a))); // the edge rule must outrank .rm-card's own border
});
test('same_type: a burial is answered by a deaths register or a cemetery record; a death only by a deaths register', () => {
  assert.deepStrictEqual([core.EVENT_RECORD.burial, core.EVENT_RECORD.death], [['deaths', 'cemetery'], ['deaths']]);
  const file = (rule, recs, sets) => Object.assign({ schema_version: '1.0', site: rule ? { gap_rule: rule } : {}, places: [{ id: 'town', name: 'Town', lat: 51.7, lon: 19.4, records:
    recs.map(t => typeof t === 'string' ? { type: t, from: 1892, to: 1961, access: 'scans' } : t) }],
    people: [{ id: 'p', name: 'P', events: [{ type: 'death', date: '1940-10-16', place: 'town' }, { type: 'burial', date: '1940-10-16', place: 'town' }, { type: 'burial', date: '1970', place: 'town' }]
      .map(e => sets ? Object.assign({ record_sets: ['set'] }, e) : e) }] }, sets ? { record_sets: [sets] } : {});
  const gaps = (rule, recs, sets) => core.normalize(file(rule, recs, sets)).people[0].events.map(e => e.gap);
  assert.deepStrictEqual(gaps('same_type', ['cemetery']), [true, false, true], 'a cemetery record answers the burial in its years, not the death');
  assert.deepStrictEqual(gaps('same_type', ['deaths']), [false, false, true]);
  assert.deepStrictEqual(gaps('same_type', ['births', 'marriages', 'residents', 'other']), [true, true, true]);
  assert.deepStrictEqual(gaps('same_type', [{ type: 'cemetery', from: 1892, to: 1961, access: 'offline' }]), [true, true, true], 'a cemetery record that is not online answers nothing');
  assert.deepStrictEqual(gaps('same_type', [{ type: 'cemetery', access: 'scans' }]), [true, true, true], 'an undated cemetery record answers nothing');
  // a record set of type cemetery, named by the events, answers the burials and not the death
  assert.deepStrictEqual(gaps('same_type', [], { id: 'set', title: 'Graves', type: 'cemetery', access: 'index' }), [true, false, false]);
  // the default rule is unchanged
  assert.deepStrictEqual(gaps(null, ['cemetery']), [false, false, true]);
});
test('emigration lists: a built-in type, in its place, and its part in the same_type gap rule', () => {
  const keys = core.DEFAULT_TYPES.map(t => t[0]);
  assert.deepStrictEqual(keys.slice(0, 5), ['births', 'marriages', 'deaths', 'emigration', 'census']);
  assert.strictEqual(new Map(core.DEFAULT_TYPES).get('emigration'), 'Emigration lists');
  assert.strictEqual(keys[keys.length - 1], 'other');
  assert.deepStrictEqual([core.EVENT_RECORD.emigration, core.EVENT_RECORD.immigration, core.EVENT_RECORD.residence], [['emigration'], ['immigration'], undefined]);
  const file = (rule, types) => ({ schema_version: '1.0', site: rule ? { gap_rule: rule } : {}, places: [{ id: 'port', name: 'Port', lat: 53.5, lon: 10, records:
    types.map(t => typeof t === 'string' ? { type: t, from: 1850, to: 1934, access: 'index' } : t) }],
    people: [{ id: 'p', name: 'P', events: [{ type: 'emigration', date: '1905', place: 'port' }, { type: 'immigration', date: '1906', place: 'port' },
      { type: 'residence', date: '1907', place: 'port' }, { type: 'emigration', date: '1938', place: 'port' }] }] });
  const gaps = (rule, types) => core.normalize(file(rule, types)).people[0].events.map(e => e.gap);
  // same_type: only an emigration list answers an emigration; only an immigration record answers an immigration; a residence takes any record
  assert.deepStrictEqual(gaps('same_type', ['emigration']), [false, true, false, true]);
  assert.deepStrictEqual(gaps('same_type', ['immigration']), [true, false, false, true]);
  assert.deepStrictEqual(gaps('same_type', ['births', 'marriages', 'deaths', 'census', 'other']), [true, true, false, true]);
  assert.deepStrictEqual(gaps('same_type', ['emigration', 'immigration']), [false, false, false, true]);
  assert.deepStrictEqual(gaps('same_type', [{ type: 'emigration', from: 1850, to: 1934, access: 'offline' }]), [true, true, true, true], 'a list that is not online answers nothing');
  // the default rule is unchanged: any online record covers any event in its years
  assert.deepStrictEqual(gaps(null, ['births']), [false, false, false, true]);
  assert.deepStrictEqual(gaps('any', ['emigration']), [false, false, false, true]);
  // rows: the emigration list sits after deaths and before censuses
  const m = core.normalize(file(null, ['other', 'census', 'emigration', 'deaths', 'births']));
  assert.deepStrictEqual(core.timelineLayout(m.places[0], m, { W: 800 }).rows.map(r => r.type), ['births', 'deaths', 'emigration', 'census', 'other']);
  assert.strictEqual(core.recordGroups(m)[0].items.map(x => x.rec.type).join(), 'births,deaths,emigration,census,other');
  // an older file that entered the list as "other" with a title still works, in the Other row, and (being "other") does not answer under same_type
  const old = core.normalize(file('same_type', [{ type: 'other', title: 'Hamburg passenger lists', from: 1850, to: 1934, access: 'indexed_scans' }]));
  const T = core.timelineLayout(old.places[0], old, { W: 800 });
  assert.deepStrictEqual(T.rows.map(r => r.label), ['Other']);
  assert.strictEqual(core.recordTitle(old.places[0].records[0], old), 'Hamburg passenger lists');
  assert.strictEqual(core.search(old, 'passenger').records.length, 1);
  assert.deepStrictEqual(old.people[0].events.map(e => e.gap), [true, true, false, true]);
  assert.deepStrictEqual(core.normalize(file(null, [{ type: 'other', title: 'Hamburg passenger lists', from: 1850, to: 1934, access: 'indexed_scans' }])).people[0].events.map(e => e.gap), [false, false, false, true]);
});
test('record sets not tied to a place answer only for the events that name them', () => {
  const file = (type, access) => ({ schema_version: '1.0', site: { gap_rule: 'same_type' },
    record_sets: [{ id: 'abroad', title: 'Deaths abroad', type, access, from: 1835, to: 1974, covers: 'Citizens' }],
    places: [{ id: 'bcn', name: 'Barcelona', lat: 41.4, lon: 2.2 }],
    people: [{ id: 'a', name: 'A', events: [{ type: 'death', date: '1971', place: 'bcn', record_sets: ['abroad'] }] },
      { id: 'b', name: 'B', events: [{ type: 'death', date: '1960', place: 'bcn' }] }] });
  const m = core.normalize(file('deaths', 'indexed_scans')), gap = (x) => x.personById.a.events[0].gap;
  assert.deepStrictEqual([gap(m), m.personById.b.events[0].gap, m.places[0].gaps, core.gapCount(m.places[0])], [false, true, 1, 1]);
  assert.deepStrictEqual(m.sets[0].people.map(p => p.id), ['a']);
  assert.strictEqual(core.setsAt(m.places[0]).length, 1);
  assert.strictEqual(m.records.length, 0, 'a set is not a record of any place');
  assert.strictEqual(core.search(m, 'abroad').sets.length, 1);
  assert.strictEqual(gap(core.normalize(file('holocaust', 'indexed_scans'))), true, 'the type must answer the event');
  assert.strictEqual(gap(core.normalize(file('deaths', 'offline'))), true, 'and the set must be online');
});
test('values of the wrong kind are left out, never printed', () => {
  const junk = [{}, [], [[]], { a: 1 }, true, NaN, Infinity, null];
  for (const j of junk) {
    const m = core.normalize({ schema_version: j, site: { title: j, subtitle: j, intro: j, footnote: j, strings: { months: j, open: j, about: j },
      access_categories: { scans: { label: j, description: j, color: j } }, record_types: { births: j, deeds: { label: j } }, event_types: { birth: j, bris: { label: j, abbr: j } },
      map: { bounds: { west: -1, south: 40, east: 1e21, north: 50 }, labels: { regions: [{ name: j, lat: 50, lon: 20 }, { name: 'R', lat: 1e21, lon: 20 }, { name: 'S', lat: 50, lon: 20, span: j }], seas: [j], towns: [{ name: 'T', lat: j, lon: j }] } } },
      places: [{ id: 'a', name: j, alt_names: [j, 'Alt'], modern_name: j, lat: 50, lon: 20, jurisdictions: [j, { name: j, from: j }], families: [j], notes: j, links: [j, { url: j, label: j }],
        records: [{ id: j, type: j, title: j, community: j, from: j, to: j, published: j, access: j, repository: j, reference: j, site: j, urls: j, url: j, index_urls: [j], notes: j, verified: j }] },
        { id: j, name: 'No id', lat: 50, lon: 20 }, { id: 'pole', name: 'Pole', lat: 90, lon: 0 }],
      record_sets: [{ id: 's', title: j, covers: j, type: j, access: j }, { id: j }],
      people: [{ id: 'p', name: j, alt_names: j, notes: j, url: j, birth_year: j, events: [{ type: j, date: j, year: j, place: 'a', place_name: j, notes: j, url: j, record_sets: j }] }, { id: j, name: 'No id' }] });
    const seen = JSON.stringify(m, (k, v) => (v instanceof Map ? [...v] : k === 'people' && Array.isArray(v) ? v.map(p => p.id || p) : k === 'person' || k === 'placeById' || k === 'personById' || k === 'setById' ? undefined : v));
    assert.ok(!/\[object|NaN|undefined|Infinity|"true"/.test(seen), String(JSON.stringify(j)) + ': ' + (seen.match(/.{60}(\[object|NaN|undefined|Infinity|"true")/) || [''])[0]);
    assert.deepStrictEqual([m.places.length, m.people.length, m.sets.length, m.bounds, m.labels.regions.length, m.labels.towns.length], [1, 1, 1, null, 1, 0]);
    assert.strictEqual(m.labels.regions[0].span, 1.5);
    assert.strictEqual(m.places[0].name, 'a');
    assert.strictEqual(m.str.months.length, 12);
  }
  assert.strictEqual(core.normalize({ places: [{ id: 7, name: 1850, lat: 50, lon: 20 }] }).places[0].name, '1850', 'a number is read as its digits');
});
test('a file made to be slow: repeated sets, a type for every record, a person with hundreds of events', () => {
  const t0 = Date.now();
  const many = core.normalize({ record_sets: [{ id: 's', title: 'S', access: 'index' }], places: [{ id: 'a', name: 'A', lat: 50, lon: 20 }],
    people: [{ id: 'p', name: 'P', events: [{ type: 'death', date: '1900', place: 'a', record_sets: Array(100000).fill('s') }] }] });
  assert.strictEqual(many.people[0].events[0].sets.length, 1, 'a set named many times counts once');
  const types = core.normalize({ places: [{ id: 'a', name: 'A', lat: 50, lon: 20, records: Array.from({ length: 12000 }, (_, i) => ({ type: 't' + i, from: 1800 + (i % 100), access: 'scans' })) }] });
  assert.strictEqual(core.timelineLayout(types.places[0], types, { W: 1000 }).rows.length, 12000);
  assert.strictEqual(core.sortRecords(types.records, types).length, 12000);
  const busy = core.normalize({ places: [{ id: 'a', name: 'A', lat: 50, lon: 20, records: [{ type: 'births', from: 1800, to: 1900, access: 'scans' }] }] });
  const evs = Array.from({ length: 900 }, (_, i) => ({ t: 1800 + i / 9, text: 'b. ' + i, here: i % 3 === 0 }));
  const T = core.timelineLayout(busy.places[0], busy, { W: 1000, events: evs });
  assert.strictEqual(T.marks.length, core.MAX_MARKS);
  assert.ok(T.marks.every(m => m.here), 'events at this place are kept first');
  assert.ok(core.MAX_PERSON_TIMELINES <= 30);
  assert.ok(Date.now() - t0 < 4000, 'took ' + (Date.now() - t0) + ' ms');
});
console.log(n + ' checks passed (' + path.basename(file) + ': ' + M.places.length + ' places, ' + M.people.length + ' people)');
