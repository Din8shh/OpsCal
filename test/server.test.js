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
const { ctx, sheets, props } = makeEnv();
assert.throws(() => ctx.setup(), /Change VIEW_CODE/, 'default codes refused');
vm.runInContext("VIEW_CODE = 'see-goals'; EDIT_PASSCODE = 'edit-goals';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done');
vm.runInContext("VIEW_CODE = 'change-me-view'; EDIT_PASSCODE = 'change-me-edit';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done', 'rerun with blanked codes keeps stored ones');
assert.ok(!sheets.Sheet1, 'blank Sheet1 removed');
assert.deepStrictEqual(Object.keys(sheets).sort(), ['Goals', 'Settings', 'Tasks', 'Teams & People']);
const get = code => JSON.parse(ctx.doGet({ parameter: { code } }).text);
const post = (action, data, passcode = 'edit-goals') => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ passcode, action, data }) } }).text);
assert.strictEqual(get('nope').error, 'wrong-view-code');
assert.strictEqual(get('see-goals').ok, true);
assert.strictEqual(post('checkPasscode', {}, 'bad').error, 'wrong-passcode');
// Add the MP goal and plan backwards
let r = post('addGoal', { title: 'Start Madhya Pradesh operations', doneMeans: 'First shift running at the MP site', target: '2027-06-15', owner: 'Sunil P.', ownerTeam: 'Operations', finalMilestone: 'Go-live: first shift' });
assert.ok(r.ok, r.error); assert.strictEqual(r.result, 'G-01');
assert.strictEqual(r.data.tasks.length, 1); const golive = r.data.tasks[0].id;
r = post('addTask', { goal: 'G-01', beforeTaskId: golive, title: 'Install and test machines', category: 'Maintenance', team: 'Maintenance', owner: 'Ravi K.', start: '2027-05-16', end: '2027-06-04', due: '2027-06-05', milestone: true });
assert.ok(r.ok, r.error);
const install = r.result;
assert.deepStrictEqual(r.data.tasks.find(t => t.id === golive).dependsOn, [install]);
assert.strictEqual(r.data.people.length, 2, 'Ravi K. saved automatically');
r = post('addTask', { goal: 'G-01', beforeTaskId: install, title: 'Business Head approval', category: 'Finance', team: 'Business Head', owner: 'Arjun M.', due: '2027-03-15' });
assert.ok(r.ok, r.error); const appr = r.result;
// status rules
assert.match(post('updateStatus', { id: appr, status: 'Delayed' }).error, /revised due date/);
assert.match(post('updateStatus', { id: appr, status: 'Blocked' }).error, /reason/);
r = post('updateStatus', { id: appr, status: 'In progress' }); assert.ok(r.ok);
let g = r.data.goals[0]; if (process.env.DBG) console.log(JSON.stringify(r.data.tasks.map(t=>[t.id,t.dependsOn,t.dependents])), sheets.Tasks.data.map(r=>r.slice(0,9).join("|")));
assert.strictEqual(g.health, 'At risk'); assert.strictEqual(g.holdup, 'Business Head approval, overdue by 4 days'); assert.strictEqual(g.holdupWaiting, 2);
// Sheet auto columns written
const gRow = sheets.Goals.data[1]; assert.strictEqual(gRow[6], 'At risk'); assert.strictEqual(gRow[11], 'Business Head approval, overdue by 4 days');
const tHead = sheets.Tasks.data[0]; const tRow = sheets.Tasks.data.find(x => x[0] === install);
assert.strictEqual(tRow[tHead.indexOf('Waiting on')], 'Business Head (Arjun M.)');
// cannot remove started task; can remove not-started one and links are cleaned
assert.match(post('removeTask', { id: appr }).error, /Only Not started/);
r = post('removeTask', { id: install }); assert.ok(r.ok);
assert.deepStrictEqual(r.data.tasks.find(t => t.id === golive).dependsOn, []);
// Delayed pushes past target -> Late
r = post('addTask', { goal: 'G-01', title: 'Parts delivered', category: 'Maintenance', team: 'Maintenance', owner: 'Ravi K.', due: '2027-06-10' }); assert.ok(r.ok);
r = post('updateStatus', { id: r.result, status: 'Delayed', revisedDue: '2027-06-20', delayReason: 'Vendor slipped' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.goals[0].health, 'Late'); assert.strictEqual(r.data.goals[0].daysToSpare, -5);
// Done records date
r = post('updateStatus', { id: appr, status: 'Done' }); assert.strictEqual(r.data.tasks.find(t => t.id === appr).doneOn, TODAY);
// new person needs a team
assert.match(post('addTask', { goal: 'G-01', title: 'X', category: 'HR', team: '', owner: 'New Person', due: '2027-04-01' }).error, /Missing: team/);
// goal state and removal
assert.match(post('removeGoal', { id: 'G-01' }).error, /Dropped/);
r = post('updateGoal', { id: 'G-01', state: 'On hold' }); assert.ok(r.ok, r.error);
assert.match(post('updateGoal', { id: 'G-01', state: 'Maybe' }).error, /State must be/);
assert.strictEqual(post('nonsense', {}).error, 'Unknown action');
console.log('server: all checks pass');
