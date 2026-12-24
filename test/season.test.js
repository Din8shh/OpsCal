// The operations calendar's shared rules (site/season.js), on made-up data only.
// 1. The rule cases in season-cases.js must give the answers in season.expect.json. Those answers were worked out
//    by the frozen design's own engine, run on the same made-up data, so the Calendar page keeps the design's maths.
// 2. The Sheet converters, the first plan, IDs, two people editing, and undo.
const assert = require('assert');
const C = require('../site/season.js');
const { SAMPLE_DATA } = require('../site/sample-data.js');
const { cases } = require('./season-cases.js');
const EXPECT = require('./season.expect.json');
const TABS = Object.keys(C.TABS);
const copyDb = db => { const o = {}; TABS.forEach(k => { o[k] = (db[k] || []).map(r => Object.assign({}, r)); }); return o; };
const D1 = C.fromRows(SAMPLE_DATA, '2027-03-19');
let n = 0;

// 1. rule cases
const { out, days } = cases(C, D1);
assert.deepStrictEqual(Object.keys(out).sort(), Object.keys(EXPECT).sort(), 'the same cases as the expected answers');
for (const k in EXPECT) { assert.deepStrictEqual(out[k], EXPECT[k], k); n++; }

// 2a. the month range follows the data
C.use(D1);
assert.strictEqual(C.K.FIRST, '2027-02'); assert.strictEqual(C.K.LAST, '2028-03'); n += 2;
assert.deepStrictEqual(D1.set.kharif.lead, { appr: 6, order: 3, vendor: 18, spare: 5 }, 'lead times come from the Seasons tab'); n++;

// 2b. rows to D and back keep everything
const db0 = copyDb(SAMPLE_DATA), db1 = C.toRows(C.clone(D1), copyDb(SAMPLE_DATA), C.nextFree);
TABS.forEach(k => { assert.strictEqual(db1[k].length, db0[k].length, k + ' rows'); n++; });
const D1b = C.fromRows(db1, '2027-03-19');
assert.deepStrictEqual(D1b, D1, 'rows round trip'); n++;
// (an empty "expected" box left by a recorded step is not a row value, so it is dropped on the way back)
const tidy = D => { D = C.clone(D); ['kharif', 'rabi'].forEach(se => Object.values(D.fact[se]).forEach(f => { if (f.exp && !Object.keys(f.exp).length) delete f.exp; })); return D; };
days.forEach((D, i) => { const rows = C.toRows(C.clone(D), copyDb(SAMPLE_DATA), C.nextFree), back = C.fromRows(rows, D.today);
  assert.deepStrictEqual(back, tidy(D), 'day ' + (i + 1) + ' round trip'); assert.deepStrictEqual(C.model(back).seasons.map(s => s.health), C.model(D).seasons.map(s => s.health)); n += 2; });

// 2c. the first plan is written once and kept through later plan changes
let r = C.apply(D1, Object.assign(C.openers.plan(D1, { se: 'kharif', k: 'appr', L: ['MP'] }), { from: '2027-02-26', to: '2027-03-26', why: 'Finance closes the year', who: 'Strategy team' }));
assert.ok(r.saved, r.err);
let db = C.toRows(r.D, copyDb(SAMPLE_DATA), C.nextFree);
const mpAppr = d => d.seasonSteps.find(x => x.season === 'kharif' && x.state === 'Madhya Pradesh' && x.step === 'Approval');
assert.deepStrictEqual([mpAppr(db).origFrom, mpAppr(db).origTo, mpAppr(db).from, mpAppr(db).to], ['2027-02-26', '2027-03-04', '2027-02-26', '2027-03-26']); n++;
assert.strictEqual(db.planChanges.length, 1); assert.strictEqual(db.planChanges[0].id, 'C-001'); assert.strictEqual(db.planChanges[0].why, 'Finance closes the year'); n += 3;
const D2 = C.fromRows(db, '2027-03-19');
r = C.apply(D2, Object.assign(C.openers.plan(D2, { se: 'kharif', k: 'appr', L: ['MP'] }), { from: '2027-02-26', to: '2027-03-29', why: 'Still waiting', who: 'Strategy team' }));
db = C.toRows(r.D, db, C.nextFree);
assert.deepStrictEqual([mpAppr(db).origFrom, mpAppr(db).origTo, mpAppr(db).to], ['2027-02-26', '2027-03-04', '2027-03-29'], 'first plan never changes'); n++;
assert.deepStrictEqual(db.planChanges.map(x => x.id), ['C-001', 'C-002']); n++;

// 2d. items: a new item gets the next ID; edit and remove find the item by its ID
r = C.apply(D1, Object.assign(C.openers.add(D1, {}), { title: 'Safety audit', from: '2027-03-23', where: 'PB' }));
db = C.toRows(r.D, copyDb(SAMPLE_DATA), C.nextFree);
assert.deepStrictEqual(db.calItems.map(x => x.id), ['I-001', 'I-002', 'I-003']); assert.strictEqual(db.calItems[2].where, 'Punjab'); n += 2;
const D3 = C.fromRows(db, '2027-03-19'), x = D3.extra.findIndex(e => e.id === 'I-003');
const Fe = C.openers.add(D3, { x }); assert.strictEqual(Fe.id, 'I-003'); n++;
const D3less = C.clone(D3); D3less.extra.splice(0, 1); // someone removed the first item meanwhile
r = C.apply(D3less, Object.assign(Fe, { title: 'Safety audit, Punjab' }));
assert.deepStrictEqual([r.err, r.saved, r.D.extra.map(e => e.id + ' ' + e.title)], ['', 'Safety audit, Punjab updated', ['I-002 Safety refresher for technicians', 'I-003 Safety audit, Punjab']], 'edit finds the item by ID'); n++;
r = C.apply(D3, { type: 'remove', id: 'I-003', x });
assert.deepStrictEqual([r.saved, r.D.extra.length], ['Safety audit removed', 2]); n++;
r = C.apply(D1, { type: 'remove', id: 'I-009', x: 0 });
assert.strictEqual(r.err, 'That item is no longer in the calendar. Refresh to see the latest.'); n++;

// 2e. two people: season settings send every box, so a box one person did not change takes the other's save
const Fa = C.openers.set(D1, { se: 'kharif' }), seen = C.clone(Fa);
r = C.apply(D1, Object.assign(C.openers.set(D1, { se: 'kharif' }), { ready: '2027-06-07' })); // the other person moves the ready date
const Dlater = r.D;
Fa.rate = '2'; // the first person only changes the rate, on the copy opened before
const Fb = C.rebase(Dlater, Fa, seen);
r = C.apply(Dlater, Fb);
assert.deepStrictEqual([r.err, r.D.set.kharif.ready, r.D.set.kharif.rate], ['', '2027-06-07', 2], 'both saves count'); n++;
assert.strictEqual(C.rebase(Dlater, Fa, null), Fa, 'no snapshot, no change'); n++;

// 2f. undo sends the opposite row change, and is refused once someone changed those rows
db = copyDb(SAMPLE_DATA); const before = copyDb(db);
r = C.apply(C.fromRows(db, '2027-03-19'), Object.assign(C.openers.rec(D1, { se: 'kharif', k: 'appr', L: ['MP'] }), { done: '2027-03-19' }));
C.toRows(r.D, db, C.nextFree);
const P = C.diffRows(before, db);
assert.ok(P.length >= 1 && P.every(p => C.TABS[p.tab])); n++;
assert.deepStrictEqual(C.undoRows(copyDb(db), P), before, 'undo restores the rows'); n++;
const dbx = copyDb(db); mpAppr(dbx).expected = '2027-03-25';
assert.throws(() => C.undoRows(dbx, P), /Someone changed the calendar after this save/); n++;
r = C.apply(C.fromRows(db, '2027-03-19'), Object.assign(C.openers.add(D1, {}), { title: 'Call', from: '2027-03-30' }));
const db2 = copyDb(db); C.toRows(r.D, db2, C.nextFree);
const P2 = C.diffRows(db, db2); assert.deepStrictEqual(P2.map(p => p.tab + ' ' + (p.was ? 'changed' : 'added')), ['calItems added']); n++;
assert.deepStrictEqual(C.undoRows(copyDb(db2), P2), db, 'undo of an added item takes it out'); n++;

// 2g. a starting template, and what is missing
const T = { machines: { MP: 40, HR: 20, PB: 10, RJ: 30 }, seasons: [
  { id: 'kharif', name: 'Kharif 2030', short: 'Kharif', ready: '2030-06-03', end: '2030-08-30', lead: { appr: 5, order: 3, vendor: 10, spare: 4 }, steps: { est: ['2030-02-04', '2030-02-20'], appr: ['2030-02-21', '2030-02-27'], order: ['2030-02-28', '2030-03-01'], parts: ['2030-03-02', '2030-03-15'], osm: ['2030-04-15', '2030-05-25'] } },
  { id: 'rabi', name: 'Rabi 2030', short: 'Rabi', ready: '2030-10-14', end: '2030-12-30', lead: { appr: 5, order: 3, vendor: 10, spare: 4 }, moves: ['2030-09-01', '2030-09-10'], steps: { est: ['2030-08-01', '2030-08-08'], appr: ['2030-08-09', '2030-08-15'], order: ['2030-08-16', '2030-08-17'], parts: ['2030-08-18', '2030-08-31'], osm: ['2030-09-16', '2030-10-08'] } }] };
const Dt = C.fromTemplate(T, '2030-01-10');
assert.strictEqual(C.problem(Dt), ''); assert.deepStrictEqual(Dt.orig, Dt.plan); n += 2;
const dbt = C.toRows(Dt, {}, C.nextFree);
assert.deepStrictEqual([dbt.seasons.length, dbt.seasonStates.length, dbt.seasonSteps.length], [2, 7, 33]); n++;
const Dt2 = C.fromRows(dbt, '2030-01-10'); C.use(Dt2);
assert.deepStrictEqual([C.K.FIRST, C.K.LAST, C.model(Dt2).seasons.map(s => s.phase).join()], ['2030-02', '2031-03', 'before,before']); n++;
assert.strictEqual(C.fromRows({ seasons: [] }, '2030-01-10'), null); assert.strictEqual(C.problem(null), 'No seasons are set up yet.'); n += 2;
const dbm = copyDb(dbt); dbm.seasonSteps = dbm.seasonSteps.filter(x => !(x.state === 'Punjab' && x.step === 'OSM' && x.season === 'kharif'));
assert.strictEqual(C.problem(C.fromRows(dbm, '2030-01-10')), 'Kharif 2030, Punjab: osm has no plan dates in the Season steps tab.'); n++;

console.log('season.test.js:', n, 'checks passed');
