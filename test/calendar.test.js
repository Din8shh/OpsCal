// The operations calendar on the Apps Script side: Code.gs against a fake Google Sheet, with a made-up template.
const vm = require('vm'), assert = require('assert');
const { makeEnv } = require('./fake-gas.js');
const C = require('../site/season.js');
const CAL = ['Seasons', 'Season states', 'Season steps', 'OSM counts', 'Plan changes', 'Calendar items'];
// Made-up starting template (the real one is pasted only into the Sheet's own copy of Code.gs)
const T = { machines: { MP: 40, HR: 20, PB: 10, RJ: 30 }, seasons: [
  { id: 'kharif', name: 'Kharif 2027', short: 'Kharif', ready: '2027-06-03', end: '2027-08-27', lead: { appr: 5, order: 3, vendor: 10, spare: 4 }, steps: { est: ['2027-02-08', '2027-02-20'], appr: ['2027-02-22', '2027-03-02'], order: ['2027-03-03', '2027-03-05'], parts: ['2027-03-06', '2027-03-17'], osm: ['2027-04-19', '2027-05-28'] } },
  { id: 'rabi', name: 'Rabi 2027', short: 'Rabi', ready: '2027-10-18', end: '2027-12-27', lead: { appr: 5, order: 3, vendor: 10, spare: 4 }, moves: ['2027-09-01', '2027-09-10'], steps: { est: ['2027-08-02', '2027-08-09'], appr: ['2027-08-10', '2027-08-16'], order: ['2027-08-17', '2027-08-18'], parts: ['2027-08-19', '2027-09-01'], osm: ['2027-09-20', '2027-10-12'] } }],
  items: [{ title: 'Fleet review', from: '2027-03-29', where: 'ALL', rep: 1 }, { title: 'Vendor meeting', from: '2027-04-05', where: 'HO' }] };
let n = 0;
const env = (template) => {
  const E = makeEnv('2027-03-19');
  vm.runInContext("VIEW_CODE = 'see-goals'; EDIT_PASSCODE = 'edit-goals';", E.ctx);
  if (template) vm.runInContext('START_SEASONS = ' + JSON.stringify(template) + ';', E.ctx);
  E.get = () => JSON.parse(E.ctx.doGet({ parameter: { code: 'see-goals' } }).text);
  E.post = (action, data, passcode = 'edit-goals', who = 'Strategy team') => JSON.parse(E.ctx.doPost({ postData: { contents: JSON.stringify({ passcode, who, action, data }) } }).text);
  E.D = d => C.fromRows(d || E.get().data, '2027-03-19');
  return E;
};

// 1. Setup writes the template once; running it again adds nothing
let E = env(T);
assert.strictEqual(E.ctx.setup(), 'Setup done');
CAL.forEach(t => { assert.ok(E.sheets[t], t + ' tab made'); n++; });
let d = E.get().data;
const counts = d => [d.seasons.length, d.seasonStates.length, d.seasonSteps.length, d.osmCounts.length, d.planChanges.length, d.calItems.length];
assert.deepStrictEqual(counts(d), [2, 7, 33, 0, 0, 2]); n++;
assert.deepStrictEqual(d.calItems.map(x => x.id), ['I-001', 'I-002'], 'template items get their own IDs'); n++;
assert.strictEqual(E.ctx.setup(), 'Setup done');
assert.deepStrictEqual(counts(E.get().data), [2, 7, 33, 0, 0, 2], 'setup twice adds nothing twice'); n++;
const sheetHead = E.sheets.Seasons.data[0];
assert.deepStrictEqual(sheetHead.slice(0, 6), ['Season ID', 'Season', 'Short name', 'Machines ready by', 'Last day', 'Machines a technician does a day']); n++;
assert.strictEqual(C.problem(E.D()), ''); n++;

// 2. A save, and its undo
let r0 = E.post('calendar', { form: Object.assign(C.openers.rec(E.D(), { se: 'kharif', k: 'est', L: ['MP', 'HR', 'PB', 'RJ'] }), { done: '2027-02-19' }) });
assert.ok(r0.ok, r0.error); assert.strictEqual(r0.result.saved, 'Parts estimate updated for all 4 states'); n++;
let D = E.D(), F = Object.assign(C.openers.rec(D, { se: 'kharif', k: 'appr', L: ['MP'] }), { bh: '2027-02-26', done: '2027-03-01' });
let r = E.post('calendar', { form: F });
assert.ok(r.ok, r.error); assert.strictEqual(r.result.saved, 'Approval updated for Madhya Pradesh'); n += 2;
const step = (d, se, st, k) => d.seasonSteps.find(x => x.season === se && x.state === st && x.step === k);
assert.deepStrictEqual([step(r.data, 'kharif', 'Madhya Pradesh', 'Approval').bh, step(r.data, 'kharif', 'Madhya Pradesh', 'Approval').done], ['2027-02-26', '2027-03-01']); n++;
const up = r.data.updates.find(u => /^Calendar: Approval updated/.test(u.text)); assert.ok(up, 'save logged in Updates'); assert.strictEqual(up.item, 'Calendar'); assert.strictEqual(up.who, 'Strategy team'); n += 3;
const undoMP = r.result.undo;
r = E.post('calendarUndo', { rows: undoMP, what: 'Approval updated for Madhya Pradesh' });
assert.ok(r.ok, r.error); assert.strictEqual(r.result, 'Undone');
assert.strictEqual(step(r.data, 'kharif', 'Madhya Pradesh', 'Approval').done, '', 'undo puts the row back'); n += 3;

// 3. Two people on stale copies: both saves count
const stale = E.D(), Fa = C.openers.set(stale, { se: 'kharif' }), seen = C.clone(Fa);
r = E.post('calendar', { form: Object.assign(C.openers.set(stale, { se: 'kharif' }), { ready: '2027-06-07' }), seen: C.clone(seen) }); assert.ok(r.ok, r.error);
Fa.rate = '2';
r = E.post('calendar', { form: Fa, seen }); assert.ok(r.ok, r.error);
const ks = r.data.seasons.find(x => x.id === 'kharif');
assert.deepStrictEqual([ks.ready, String(ks.rate)], ['2027-06-07', '2'], 'the rate save keeps the other ready date'); n++;
// a count typed by one person and an item added by another, both on the same old copy
r = E.post('calendar', { form: Object.assign(C.openers.add(stale, {}), { title: 'Audit', from: '2027-04-12' }) }); assert.ok(r.ok, r.error);
r = E.post('calendar', { form: Object.assign(C.openers.add(stale, {}), { title: 'Training', from: '2027-04-14' }) }); assert.ok(r.ok, r.error);
assert.deepStrictEqual(r.data.calItems.map(x => x.id + ' ' + x.title), ['I-001 Fleet review', 'I-002 Vendor meeting', 'I-003 Audit', 'I-004 Training']); n++;

// 4. Undo is refused once someone changed those rows
D = E.D(); r = E.post('calendar', { form: Object.assign(C.openers.rec(D, { se: 'kharif', k: 'appr', L: ['HR'] }), { bh: '2027-02-27' }) }); assert.ok(r.ok, r.error);
const undoHR = r.result.undo;
D = E.D(r.data); r = E.post('calendar', { form: Object.assign(C.openers.rec(D, { se: 'kharif', k: 'appr', L: ['HR'] }), { done: '2027-03-02' }) }); assert.ok(r.ok, r.error);
r = E.post('calendarUndo', { rows: undoHR });
assert.strictEqual(r.ok, false); assert.match(r.error, /Someone changed the calendar after this save/); n += 2;
// removing an item someone else removed first
D = E.D(); const x = D.extra.findIndex(e => e.title === 'Audit');
r = E.post('calendar', { form: { type: 'remove', id: D.extra[x].id, x } }); assert.ok(r.ok, r.error); assert.strictEqual(r.result.saved, 'Audit removed');
r = E.post('calendar', { form: { type: 'remove', id: D.extra[x].id, x } }); assert.strictEqual(r.ok, false); assert.match(r.error, /no longer in the calendar/); n += 3;
// nothing changed, nothing saved
D = E.D(); r = E.post('calendar', { form: C.openers.set(D, { se: 'rabi' }) }); assert.strictEqual(r.ok, false); n++;
// a bad form is refused with the page's own words
r = E.post('calendar', { form: Object.assign(C.openers.plan(D, { se: 'kharif', k: 'osm', L: ['HR'] }), { to: '2027-05-31' }) }); assert.strictEqual(r.ok, false); assert.match(r.error, /Add a reason/); n += 2;

// 5. The view code cannot save
r = E.post('calendar', { form: Object.assign(C.openers.add(D, {}), { title: 'Sneaky', from: '2027-04-20' }) }, 'see-goals');
assert.strictEqual(r.error, 'wrong-passcode'); assert.ok(!E.get().data.calItems.some(i => i.title === 'Sneaky')); n += 2;

// 6. Left as null, setup makes empty calendar tabs, and the calendar asks for seasons
E = env(null); E.ctx.setup();
d = E.get().data; assert.deepStrictEqual(counts(d), [0, 0, 0, 0, 0, 0]); n++;
r = E.post('calendar', { form: { type: 'add', title: 'X', from: '2027-04-01' } }); assert.strictEqual(r.ok, false); assert.match(r.error, /has no seasons yet/); n += 2;

// 7. An older Sheet with the new Code.gs pasted but setup not run yet: no calendar tabs, and everything else still works
E = env(null); E.ctx.setup(); CAL.forEach(t => { delete E.sheets[t]; });
let g = E.get(); assert.ok(g.ok, g.error); assert.deepStrictEqual(counts(g.data), [0, 0, 0, 0, 0, 0]); n += 2;
r = E.post('addGoal', { title: 'Open a depot', target: '2027-06-15', owner: 'Sunil P.', ownerTeam: 'Operations', area: 'Operations' }); assert.ok(r.ok, r.error); n++;
E.ctx.dailyRecalc(); assert.ok(!E.sheets.Seasons, 'recalc does not make calendar tabs'); n++;
r = E.post('calendar', { form: { type: 'add', title: 'X', from: '2027-04-01' } }); assert.strictEqual(r.ok, false); assert.match(r.error, /not switched on yet/); n += 2;
assert.ok(E.get().data.goals.length === 1); n++;
// then setup adds the tabs (and, with a template, the seasons) without touching the goals
vm.runInContext('START_SEASONS = ' + JSON.stringify(T) + ';', E.ctx); E.ctx.setup();
g = E.get().data; assert.deepStrictEqual([g.goals.length, g.seasons.length, g.seasonSteps.length], [1, 2, 33]); n++;

console.log('calendar.test.js:', n, 'checks passed');
