// Runs Code.gs against a fake Google Sheet, to test setup, the API and the rules.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const TODAY = process.env.TODAY || '2027-03-19';
function fakeSheet(name) {
  const s = { name, data: [], frozen: 0 };
  const ensure = (r, c) => { while (s.data.length < r) s.data.push([]); s.data.forEach(row => { while (row.length < c) row.push(''); }); };
  s.getLastRow = () => { let n = 0; s.data.forEach((r, i) => { if (r.some(v => v !== '' && v !== null)) n = i + 1; }); return n; };
  s.getRange = (r, c, nr = 1, nc = 1) => {
    ensure(r + nr - 1, c + nc - 1);
    const rg = {
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { s.data[r - 1 + i][c - 1 + j] = x; })); return rg; },
      setValue(v) { s.data[r - 1][c - 1] = v; return rg; },
      clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) s.data[r - 1 + i][c - 1 + j] = ''; return rg; },
      setFontWeight() { return rg; }, setNumberFormat() { return rg; }
    };
    return rg;
  };
  s.getDataRange = () => ({ getValues: () => { const n = s.getLastRow(); const w = Math.max(0, ...s.data.map(r => r.length)); return s.data.slice(0, n).map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; }); } });
  s.setFrozenRows = n => { s.frozen = n; };
  return s;
}
function makeEnv() {
  const sheets = { Sheet1: fakeSheet('Sheet1') };
  const props = {};
  const triggers = [];
  const ss = {
    getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = fakeSheet(n)),
    getSheets: () => Object.values(sheets), deleteSheet: s => { delete sheets[s.name]; },
    getSpreadsheetTimeZone: () => 'Asia/Kolkata'
  };
  const pad = n => String(n).padStart(2, '0');
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getActive: () => ss },
    PropertiesService: { getScriptProperties: () => ({ setProperty: (k, v) => { props[k] = v; }, getProperty: k => props[k] ?? null }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger() {}, newTrigger: h => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => triggers.push({ getHandlerFunction: () => h }) }) }) }) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    Utilities: {
      formatDate: (d, tz, f) => (d.__day ? d.__day : TODAY),
      parseDate: (s) => { const d = vm.runInContext('new Date(' + JSON.stringify(s + 'T00:00:00Z') + ')', ctx); d.__day = s; return d; }
    },
    console
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
  return { ctx, sheets, props };
}
const { ctx, sheets } = makeEnv();
assert.throws(() => ctx.setup(), /Change VIEW_CODE/, 'default codes refused');
vm.runInContext("VIEW_CODE = 'see-goals'; EDIT_PASSCODE = 'edit-goals';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done');
vm.runInContext("VIEW_CODE = 'change-me-view'; EDIT_PASSCODE = 'change-me-edit';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done', 'rerun with blanked codes keeps stored ones');
assert.ok(!sheets.Sheet1, 'blank Sheet1 removed');
assert.deepStrictEqual(Object.keys(sheets).sort(), ['Goals', 'Milestones', 'Settings', 'Tasks', 'Teams & People', 'Updates']);
const get = code => JSON.parse(ctx.doGet({ parameter: { code } }).text);
const post = (action, data, passcode = 'edit-goals') => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ passcode, who: 'Dinesh Y.', action, data }) } }).text);
const L = require('../site/logic.js');
const computed = r => L.compute(r.data, r.data.today);
assert.strictEqual(get('nope').error, 'wrong-view-code');
assert.strictEqual(get('see-goals').ok, true);
assert.strictEqual(get('see-goals').data.settings.areas.length, 7);
assert.strictEqual(post('checkPasscode', {}, 'bad').error, 'wrong-passcode');
assert.strictEqual(post('checkPasscode', {}).ok, true);

// A goal with milestones and first tasks in one go
let r = post('addGoal', { title: 'Start Madhya Pradesh operations', doneMeans: 'First shift running', target: '2027-06-15', owner: 'Sunil P.', ownerTeam: 'Operations', area: 'Operations', priority: 'High',
  milestones: [{ title: 'Equipment ordered', due: '2027-03-20' }, { title: 'First shift running', due: '2027-06-15' }],
  tasks: [{ title: 'Get vendor quotes', owner: 'Ravi K.', ownerTeam: 'Maintenance', due: '2027-02-28', milestoneIndex: 0 }] });
assert.ok(r.ok, r.error); assert.strictEqual(r.result, 'G-01');
assert.strictEqual(r.data.milestones.length, 2); assert.strictEqual(r.data.tasks.length, 1);
assert.strictEqual(r.data.tasks[0].milestone, 'M-001'); assert.strictEqual(r.data.tasks[0].team, 'Maintenance');
assert.strictEqual(r.data.people.length, 2, 'new people saved with their team');
assert.strictEqual(r.data.updates[0].who, 'Dinesh Y.'); assert.strictEqual(r.data.updates[0].text, 'Created the goal');
const quotes = r.data.tasks[0].id;
// new person without a team is refused, with a plain message
assert.match(post('addTask', { goal: 'G-01', title: 'X', owner: 'New Person', due: '2027-04-01' }).error, /is new here/);
// approval, planned backwards
r = post('addTask', { goal: 'G-01', milestone: 'M-001', type: 'Approval', title: 'Business Head approval', owner: 'Arjun M.', ownerTeam: 'Business Head', due: '2027-03-15' }); assert.ok(r.ok, r.error);
const appr = r.result;
r = post('addTask', { goal: 'G-01', milestone: 'M-001', title: 'Place parts order', owner: 'Ravi K.', dependsOn: [appr], due: '2027-03-20' }); assert.ok(r.ok, r.error);
const order = r.result;
r = post('addTask', { goal: 'G-01', milestone: 'M-001', title: 'Compare quotes', owner: 'Ravi K.', due: '2027-03-01', beforeTaskId: appr }); assert.ok(r.ok, r.error);
assert.deepStrictEqual(r.data.tasks.find(t => t.id === appr).dependsOn, [r.result], 'add step before links the later task');
// loops refused
assert.match(post('updateTask', { id: appr, dependsOn: [order] }).error, /loop/);
// status rules
assert.match(post('updateStatus', { id: appr, status: 'Done' }).error, /Status should be one of: Not started, Waiting, Approved, Sent back/);
assert.match(post('updateStatus', { id: appr, status: 'Sent back' }).error, /why it was sent back/);
r = post('updateStatus', { id: appr, status: 'Waiting' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.tasks.find(t => t.id === appr).statusSince, TODAY);
assert.match(post('updateStatus', { id: order, status: 'Delayed', delayReason: 'x' }).error, /new date/);
assert.match(post('updateStatus', { id: order, status: 'Blocked' }).error, /in the way/);
let c = computed(r);
assert.strictEqual(c.goals[0].health, 'At risk', 'overdue work inside');
// Sheet auto columns written
const gHead = sheets.Goals.data[0], gRow = sheets.Goals.data[1];
assert.strictEqual(gRow[gHead.indexOf('Health')], 'At risk');
assert.strictEqual(gRow[gHead.indexOf('Holding things up')], 'Get vendor quotes (19 days overdue)');
const tHead = sheets.Tasks.data[0], tRow = sheets.Tasks.data.find(x => x[0] === appr);
assert.strictEqual(tRow[tHead.indexOf('Needs attention')], '4 days late');
assert.strictEqual(tRow[tHead.indexOf('Type')], 'Approval');
assert.strictEqual(sheets.Milestones.data[1][sheets.Milestones.data[0].indexOf('Health')], 'At risk');
// approve: counts as done, records date
r = post('updateStatus', { id: appr, status: 'Approved' }); assert.ok(r.ok, r.error); assert.ok(post('updateStatus', { id: quotes, status: 'Done' }).ok); r = post('updateStatus', { id: quotes, status: 'Not started' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.tasks.find(t => t.id === appr).doneOn, TODAY);
// delayed past the target -> off track; original due kept
r = post('updateStatus', { id: order, status: 'Delayed', revisedDue: '2027-06-20', delayReason: 'Vendor slipped' }); assert.ok(r.ok, r.error);
c = computed(r); assert.strictEqual(c.goals[0].health, 'Off track'); assert.strictEqual(c.goals[0].daysToSpare, -5);
assert.strictEqual(r.data.tasks.find(t => t.id === order).due, '2027-03-20');
assert.match(r.data.updates[r.data.updates.length - 1].text, /Delayed, new date 20 Jun 2027\. Reason: Vendor slipped/);
// notes
r = post('addNote', { item: order, text: 'Chasing the vendor daily' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.updates[r.data.updates.length - 1].goal, 'G-01');
// deletes
assert.match(post('removeTask', { id: order }).error, /Only tasks that have not started/);
r = post('removeTask', { id: quotes }); assert.ok(r.ok, r.error);
r = post('removeMilestone', { id: 'M-001' }); assert.ok(r.ok, r.error);
assert.ok(r.data.tasks.every(t => t.milestone !== 'M-001'), 'tasks kept, moved out of the milestone');
assert.match(post('removeGoal', { id: 'G-01' }).error, /Dropped/);
r = post('updateGoal', { id: 'G-01', state: 'On hold' }); assert.ok(r.ok, r.error);
assert.strictEqual(computed(r).goals[0].health, 'On hold');
assert.match(post('updateGoal', { id: 'G-01', state: 'Maybe' }).error, /State should be/);
assert.match(post('updateGoal', { id: 'G-01', area: 'Space' }).error, /Area should be/);
assert.strictEqual(post('nonsense', {}).error, 'Unknown action');
// a fresh read gives the same records back
const again = get('see-goals').data;
assert.strictEqual(again.tasks.length, r.data.tasks.length); assert.deepStrictEqual(again.tasks.find(t => t.id === order).dependsOn, [appr]);
console.log('server: all checks pass');
