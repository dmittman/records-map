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
console.log(n + ' checks passed (' + path.basename(file) + ': ' + M.places.length + ' places, ' + M.people.length + ' people)');
