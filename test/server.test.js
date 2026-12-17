// Runs Code.gs against a fake Google Sheet, to test setup, the API and the rules.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const TODAY = process.env.TODAY || '2027-03-19';
const { makeEnv } = require('./fake-gas.js');
const { ctx, sheets, cache } = makeEnv(TODAY);
assert.throws(() => ctx.setup(), /Change VIEW_CODE/, 'default codes refused');
vm.runInContext("VIEW_CODE = 'see-goals'; EDIT_PASSCODE = 'edit-goals';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done');
vm.runInContext("VIEW_CODE = 'change-me-view'; EDIT_PASSCODE = 'change-me-edit';", ctx);
assert.strictEqual(ctx.setup(), 'Setup done', 'rerun with blanked codes keeps stored ones');
assert.ok(!sheets.Sheet1, 'blank Sheet1 removed');
assert.deepStrictEqual(Object.keys(sheets).sort(), ['Goal states', 'Goals', 'Milestones', 'Settings', 'Tasks', 'Teams & People', 'Updates']);
const get = code => JSON.parse(ctx.doGet({ parameter: { code } }).text);
const post = (action, data, passcode = 'edit-goals') => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ passcode, who: 'Dinesh Y.', action, data }) } }).text);
const L = require('../site/logic.js');
const computed = r => L.compute(r.data, r.data.today);
assert.strictEqual(get('nope').error, 'wrong-view-code');
assert.strictEqual(get('see-goals').ok, true);
assert.strictEqual(get('see-goals').data.settings.areas.length, 7);
assert.deepStrictEqual(get('see-goals').data.settings.approvalChain, ['Head office', 'Business Head', 'Finance']);
assert.deepStrictEqual(get('see-goals').data.settings.escalateDays, [1, 3]);
assert.strictEqual(get('see-goals').data.settings.states.length, 11); assert.ok(get('see-goals').data.settings.states.includes('Andhra Pradesh'));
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
// steps: kept in the Steps column, one line each, and ticked one at a time
r = post('updateTask', { id: order, steps: 'Get the PO number\nSend the order' }); assert.ok(r.ok, r.error);
assert.strictEqual(sheets.Tasks.data.find(x => x[0] === order)[tHead.indexOf('Steps')], '[ ] Get the PO number\n[ ] Send the order');
r = post('tickStep', { id: order, index: 1, done: true, title: 'Send the order' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.tasks.find(t => t.id === order).steps, '[ ] Get the PO number\n[x ' + TODAY + '] Send the order');
assert.strictEqual(L.compute(r.data, r.data.today).tasks.find(t => t.id === order).stepsDone, 1);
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
assert.match(post('removeTask', { id: order }).error, /Only work that has not started/);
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

// ---- States: one goal, a date per state
r = post('addGoal', { title: 'Open regional warehouses', owner: 'Sunil P.', states: ['Punjab', 'Haryana'], stateTargets: { Punjab: '2027-06-30', Haryana: '2027-05-31' } });
assert.ok(r.ok, r.error); const W = r.result;
assert.strictEqual(r.data.goals.find(g => g.id === W).target, '2027-06-30', 'overall target is the latest state date');
assert.strictEqual(r.data.goalStates.filter(x => x.goal === W).length, 2);
assert.match(post('addGoal', { title: 'X', owner: 'Sunil P.', states: ['Goa'], stateTargets: { Goa: '2027-01-01' } }).error, /not on the list of states/);
assert.match(post('addTask', { goal: W, title: 'X', owner: 'Ravi K.', due: '2027-04-01', states: ['Gujarat'] }).error, /not one of this goal's states/);
// done once for all
r = post('addTask', { goal: W, title: 'Pick a warehouse design', owner: 'Ravi K.', due: '2027-03-25', states: ['Punjab', 'Haryana'] }); assert.ok(r.ok, r.error);
assert.deepStrictEqual(r.data.tasks.find(t => t.id === r.result).states, [], 'all states stored as empty');
// repeat for each state
r = post('addTask', { goal: W, title: 'Sign the lease', repeat: true, perState: [{ state: 'Punjab', owner: 'Ravi K.', due: '2027-05-01' }, { state: 'Haryana', owner: 'Sunil P.', due: '2027-04-10' }] });
assert.ok(r.ok, r.error);
let lease = r.data.tasks.filter(t => t.title === 'Sign the lease');
assert.strictEqual(lease.length, 2); assert.ok(lease[0].group && lease[0].group === lease[1].group);
assert.deepStrictEqual(lease.map(t => t.states[0]), ['Punjab', 'Haryana']);
r = post('updateTask', { id: lease[0].id, title: 'Sign the warehouse lease', renameGroup: true }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.tasks.filter(t => t.title === 'Sign the warehouse lease').length, 2, 'rename all copies');
c = computed(r); const wg = c.goals.find(g => g.id === W);
assert.strictEqual(wg.byState.Haryana.target, '2027-05-31'); assert.strictEqual(wg.byState.Haryana.total, 2); assert.strictEqual(wg.byState.Punjab.total, 2);
// Goal states auto columns
const gsH = sheets['Goal states'].data[0]; assert.ok(sheets['Goal states'].data.slice(1).every(x => x[gsH.indexOf('Health')]));

// owners of repeated copies are not made state heads behind anyone's back
assert.strictEqual(r.data.people.find(x => x.person === 'Ravi K.').state || '', '');
r = post('setStateHead', { state: 'Haryana', person: 'Manoj T.', team: 'Operations' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.people.find(x => x.person === 'Manoj T.').state, 'Haryana');
assert.strictEqual(sheets['Teams & People'].data.find(x => x[1] === 'Manoj T.')[sheets['Teams & People'].data[0].indexOf('State head of')], 'Haryana');
r = post('setStateHead', { state: 'Haryana', person: 'Sunil P.' }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.people.find(x => x.person === 'Manoj T.').state, '', 'one head per state');
assert.match(post('setStateHead', { state: 'Goa', person: 'X' }).error, /not on the list/);
// team directory
r = post('savePerson', { person: 'Deepak R.', team: 'Maintenance', role: 'Engineer', states: ['Haryana', 'Punjab'] }); assert.ok(r.ok, r.error);
assert.deepStrictEqual(r.data.people.find(x => x.person === 'Deepak R.').states, ['Haryana', 'Punjab']);
assert.match(post('savePerson', { person: 'Deepak R.', team: 'Maintenance' }).error, /already on the list/);
r = post('savePerson', { original: 'Deepak R.', person: 'Deepak Rao', team: 'Maintenance', headOf: 'Punjab', active: true }); assert.ok(r.ok, r.error);
assert.strictEqual(r.data.people.find(x => x.person === 'Deepak Rao').state, 'Punjab');
assert.strictEqual(r.data.people.find(x => x.person === 'Ravi K.').state, '', 'Punjab has one head');
const tp = sheets['Teams & People'].data; assert.strictEqual(tp.find(x => x[1] === 'Deepak Rao')[tp[0].indexOf('Works in states')], 'Haryana, Punjab');
// first tasks of a new goal can be repeated in each state, each with its own owner
r = post('addGoal', { title: 'Park the machines', owner: 'Sunil P.', target: '2027-08-31', states: ['Punjab', 'Haryana'], tasks: [{ title: 'Move machines to parking', due: '2027-05-31', repeat: true, perState: [{ state: 'Punjab', owner: 'Ravi K.', due: '2027-05-31' }, { state: 'Haryana', owner: 'Sunil P.', due: '2027-05-20' }] }] });
assert.ok(r.ok, r.error);
const mv = r.data.tasks.filter(t => t.goal === r.result);
assert.deepStrictEqual(mv.map(t => [t.states[0], t.owner, t.due]), [['Punjab', 'Ravi K.', '2027-05-31'], ['Haryana', 'Sunil P.', '2027-05-20']]);
assert.ok(mv[0].group && mv[0].group === mv[1].group);

// ---- Approval chain: request -> Head office -> Business Head -> Finance (Business Head left out)
r = post('addTask', { goal: W, title: 'Prepare the lease proposal', owner: 'Ravi K.', due: '2027-03-22' }); const reqId = r.result;
r = post('addApprovalChain', { goal: W, subject: 'Warehouse lease', requestId: reqId, steps: [
  { label: 'Head office', owner: 'Meera S.', ownerTeam: 'Head office', due: '2027-03-26' },
  { label: 'Business Head', owner: 'Arjun M.', due: '2027-03-28', include: false },
  { label: 'Finance', owner: 'Priya N.', ownerTeam: 'Finance', due: '2027-03-30' }] });
assert.ok(r.ok, r.error);
let chain = r.data.tasks.filter(t => /approval: Warehouse lease/.test(t.title));
assert.deepStrictEqual(chain.map(t => t.title), ['Head office approval: Warehouse lease', 'Finance approval: Warehouse lease']);
assert.deepStrictEqual(chain.map(t => t.status), ['Not started', 'Not started']);
assert.deepStrictEqual(chain[0].dependsOn, [reqId]); assert.deepStrictEqual(chain[1].dependsOn, [chain[0].id]);
assert.match(post('addApprovalChain', { goal: W, subject: 'X', steps: [{ label: 'Finance', include: false }] }).error, /at least one/);
// request done -> HO waiting
r = post('updateStatus', { id: reqId, status: 'Done' }); assert.strictEqual(r.data.tasks.find(t => t.id === chain[0].id).status, 'Waiting');
// HO approves -> Finance waiting
r = post('updateStatus', { id: chain[0].id, status: 'Approved' }); assert.strictEqual(r.data.tasks.find(t => t.id === chain[1].id).status, 'Waiting');
// Finance sends back -> request reopened with the reason
r = post('updateStatus', { id: chain[1].id, status: 'Sent back', delayReason: 'Rent is above budget' }); assert.ok(r.ok, r.error);
let req = r.data.tasks.find(t => t.id === reqId);
assert.strictEqual(req.status, 'In progress'); assert.strictEqual(req.doneOn, ''); assert.match(req.delayReason, /Sent back by Priya N\.: Rent is above budget/);
// resubmit -> the whole chain again: HO checks the changed request first, Finance waits its turn
r = post('updateStatus', { id: reqId, status: 'Done' });
assert.strictEqual(r.data.tasks.find(t => t.id === chain[0].id).status, 'Waiting');
assert.strictEqual(r.data.tasks.find(t => t.id === chain[1].id).status, 'Not started');
assert.match(post('updateStatus', { id: chain[1].id, status: 'Approved' }).error, /comes first in this approval chain/);
r = post('updateStatus', { id: chain[0].id, status: 'Approved' }); assert.strictEqual(r.data.tasks.find(t => t.id === chain[1].id).status, 'Waiting');
assert.strictEqual(r.data.tasks.find(t => t.id === reqId).delayReason, '');

// ---- Blockers with escalation
r = post('addPerson', { person: 'Arjun M.', team: 'Business Head' });
assert.match(post('updateStatus', { id: lease[1].id, status: 'Blocked', delayReason: 'x', blockerType: 'Bad' }).error, /kind of blocker/);
r = post('updateStatus', { id: lease[1].id, status: 'Blocked', delayReason: 'Landlord has not replied', blockerType: 'External party', clearBy: 'Sunil P.', clearDate: '2027-03-21' }); assert.ok(r.ok, r.error);
let bt = r.data.tasks.find(t => t.id === lease[1].id); assert.strictEqual(bt.blockerType, 'External party'); assert.strictEqual(bt.clearDate, '2027-03-21');
const esc = (since, today) => L.compute({ ...r.data, tasks: r.data.tasks.map(t => t.id === bt.id ? { ...t, statusSince: since } : t) }, today).tasks.find(t => t.id === bt.id);
assert.strictEqual(esc('2027-03-19', '2027-03-19').escalationLevel, 0);
assert.strictEqual(esc('2027-03-19', '2027-03-20').escalatedTo, 'Arjun M.', 'Sunil P. owns both the task and the goal, so it goes to the Business Head, never to the same person');
assert.strictEqual(esc('2027-03-19', '2027-03-22').escalatedTo, 'Arjun M.', 'Business Head after 3 days');
assert.strictEqual(esc('2027-03-19', '2027-03-23').clearOverdueBy, 2);
r = post('updateStatus', { id: bt.id, status: 'In progress', note: 'Landlord signed' }); bt = r.data.tasks.find(t => t.id === bt.id);
assert.strictEqual(bt.blockerType, ''); assert.strictEqual(bt.clearDate, ''); assert.match(r.data.updates[r.data.updates.length - 1].text, /^Unblocked/);

// ---- Confidential goals never reach view-code-only users
r = post('updateGoal', { id: W, confidential: true }); assert.ok(r.ok, r.error);
assert.strictEqual(sheets.Goals.data.find(x => x[0] === W)[sheets.Goals.data[0].indexOf('Confidential')], 'Yes');
let seen = get('see-goals').data;
assert.ok(!seen.goals.some(g => g.id === W)); assert.ok(!seen.tasks.some(t => t.goal === W)); assert.ok(!seen.goalStates.some(x => x.goal === W));
assert.ok(!seen.milestones.some(x => x.goal === W)); assert.ok(!seen.updates.some(x => x.goal === W));
// the passcode never goes in the web address: a GET with it still hides confidential goals
assert.ok(!JSON.parse(ctx.doGet({ parameter: { code: 'see-goals', pass: 'edit-goals' } }).text).data.goals.some(g => g.id === W));
assert.strictEqual(get('edit-goals').error, 'wrong-view-code');
const full = post('load', {}).data;
assert.ok(full.goals.some(g => g.id === W && g.confidential === true));
assert.strictEqual(post('load', {}, 'wrong').error, 'wrong-passcode');
// a public task waiting on a confidential one sees "hidden", never its ID
const pubDep = post('addTask', { goal: 'G-01', title: 'Public step after secret', owner: 'Ravi K.', due: '2027-04-20', dependsOn: [lease[0].id] });
assert.ok(pubDep.ok, pubDep.error);
seen = get('see-goals').data;
assert.deepStrictEqual(seen.tasks.find(t => t.id === pubDep.result).dependsOn, ['hidden']);
assert.deepStrictEqual(L.compute(seen, seen.today).tasks.find(t => t.id === pubDep.result).waitingOn, ['hidden']);
// text people type stays text in the Sheet
r = post('addNote', { goal: 'G-01', text: '=IMPORTXML("http://x","//a")' }); assert.ok(r.ok, r.error);
assert.strictEqual(sheets.Updates.data.slice(1).filter(x => x[0]).pop()[5], '\'=IMPORTXML("http://x","//a")');
assert.strictEqual(r.data.updates[r.data.updates.length - 1].text, '=IMPORTXML("http://x","//a")', 'read back without the quote');
// file links are saved in their own column
r = post('updateGoal', { id: 'G-01', link: 'https://docs.google.com/spreadsheets/d/xyz/edit' }); assert.ok(r.ok, r.error);
assert.strictEqual(sheets.Goals.data.find(x => x[0] === 'G-01')[sheets.Goals.data[0].indexOf('File link')], 'https://docs.google.com/spreadsheets/d/xyz/edit');
assert.strictEqual(r.data.goals.find(g => g.id === 'G-01').link, 'https://docs.google.com/spreadsheets/d/xyz/edit');
// IDs are never reused after a delete
const gone = post('addTask', { goal: 'G-01', title: 'Temp', owner: 'Ravi K.', due: '2027-04-21' }).result;
assert.ok(post('removeTask', { id: gone }).ok);
const after = post('addTask', { goal: 'G-01', title: 'Temp 2', owner: 'Ravi K.', due: '2027-04-21' }).result;
assert.notStrictEqual(after, gone);
assert.match(sheets.Settings.data.find(x => /^Last IDs/.test(x[0]))[1], /T-\d+/);
// someone else's change is not overwritten
r = post('updateTask', { id: after, title: 'Temp 3', _was: { title: 'Temp 2' } }); assert.ok(r.ok, r.error);
assert.match(post('updateTask', { id: after, title: 'Temp 4', _was: { title: 'Temp 2' } }).error, /Dinesh Y\. changed this .*while you were editing/);
// ---- Speed: version tags, cached answers, and only changed rows written
const v1 = get('see-goals').v; assert.ok(v1, 'answers carry a version');
const same = JSON.parse(ctx.doGet({ parameter: { code: 'see-goals', v: v1 } }).text);
assert.deepStrictEqual(same, { ok: true, same: true, v: v1 }, 'nothing changed: a tiny answer');
const reads = () => Object.values(sheets).reduce((n, s) => n + (s.reads || 0), 0);
let n0 = reads(); get('see-goals'); get('see-goals'); assert.strictEqual(reads(), n0, 'repeat reads come from the cache, not the Sheet');
const fullV = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ passcode: 'edit-goals', action: 'load', v: v1 }) } }).text);
assert.ok(fullV.ok && fullV.same, 'edit load can also answer "same"');
// a change: new version, and the next reader gets it from the cache straight away
const openTask = get('see-goals').data.tasks.find(t => t.status === 'Not started' && t.type === 'Task');
const wBefore = {}; Object.keys(sheets).forEach(k => { wBefore[k] = sheets[k].writes || 0; });
r = post('updateStatus', { id: openTask.id, status: 'In progress' }); assert.ok(r.ok, r.error);
assert.notStrictEqual(r.v, v1, 'a change bumps the version');
assert.ok((sheets.Tasks.writes - wBefore.Tasks) <= 3, 'one status change writes only a few task rows, not the whole tab (' + (sheets.Tasks.writes - wBefore.Tasks) + ')');
assert.strictEqual(sheets.Updates.writes - wBefore.Updates, 1, 'one update row appended');
assert.strictEqual(sheets['Teams & People'].writes - wBefore['Teams & People'], 0, 'untouched tabs are not written');
n0 = reads(); const after1 = get('see-goals'); assert.strictEqual(reads(), n0, 'served from the cache after a change');
assert.strictEqual(after1.v, r.v); assert.strictEqual(after1.data.tasks.find(t => t.id === openTask.id).status, 'In progress');
// what was sent after the change is exactly what a fresh read gives
const freshRead = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ passcode: 'edit-goals', action: 'load', fresh: true }) } }).text);
assert.strictEqual(freshRead.v, r.v, 'a fresh read of an unchanged Sheet keeps the version');
assert.deepStrictEqual(freshRead.data, r.data, 'the copy after a change equals a fresh read');
// the visible copy in the cache never holds confidential goals
assert.ok(!after1.data.goals.some(g => g.confidential), 'view-code copy has no confidential goals');
// partial writes leave the Sheet exactly as a full rewrite would
const snapSheets = () => JSON.stringify(Object.keys(sheets).sort().map(k => [k, sheets[k].data.map(row => row.map(x => x instanceof Object && x.__day ? x.__day : x))]));
const partial = snapSheets();
vm.runInContext('(function () { var db = load_(); fillAuto_(db); save_(db, true); })()', ctx);
assert.strictEqual(snapSheets(), partial, 'row-by-row writes match a full rewrite');
// someone edits the Sheet by hand: onEdit drops the saved copy
const vBefore = get('see-goals').v; ctx.onEdit({}); assert.notStrictEqual(get('see-goals').v, vBefore, 'onEdit bumps the version');
// a hand edit that onEdit missed: Refresh (fresh=1) finds it and gives everyone the new version
const tRowIx = sheets.Tasks.data.findIndex(x => x[0] === openTask.id);
sheets.Tasks.data[tRowIx][sheets.Tasks.data[0].indexOf('Remarks')] = 'typed in the Sheet';
const stale = get('see-goals'); assert.notStrictEqual(stale.data.tasks.find(t => t.id === openTask.id).remarks, 'typed in the Sheet', 'cache still has the old copy');
const healed = JSON.parse(ctx.doGet({ parameter: { code: 'see-goals', v: stale.v, fresh: '1' } }).text);
assert.notStrictEqual(healed.v, stale.v, 'fresh read with a difference bumps the version');
assert.strictEqual(healed.data.tasks.find(t => t.id === openTask.id).remarks, 'typed in the Sheet');
assert.strictEqual(get('see-goals').v, healed.v, 'everyone gets the new version');
// a new team is kept in Settings
r = post('addTeam', { team: 'Legal' }); assert.ok(r.ok, r.error);
assert.ok(r.data.settings.teams.includes('Legal'));
assert.match(sheets.Settings.data.find(x => x[0] === 'Teams')[1], /Legal$/);
assert.match(post('addTeam', { team: 'legal' }).error, /already a team/);
assert.ok(get('see-goals').data.settings.teams.includes('Legal'), 'read back from the Sheet');
// goals have a start date (the day they were planned) and the Sheet shows time used and work done
r = post('addGoal', { title: 'Pace test goal', owner: 'Sunil P.', target: '2027-07-01' }); assert.ok(r.ok, r.error);
const pg = r.data.goals.find(g => g.id === r.result); assert.strictEqual(pg.start, TODAY);
const gh = sheets.Goals.data[0], prow = sheets.Goals.data.find(x => x[0] === r.result);
assert.strictEqual(prow[gh.indexOf('Time used')], '0%'); assert.strictEqual(prow[gh.indexOf('Work done')], '');
assert.match(post('updateGoal', { id: r.result, start: '2027-08-01' }).error, /start date is after the target/);
r = post('addGoal', { title: 'Past target goal', owner: 'Sunil P.', target: '2027-01-01' }); assert.ok(r.ok, 'a past target still saves: ' + r.error);
// 30 wrong passcodes in an hour lock editing, even with the right one
for (let i = 0; i < 28; i++) post('checkPasscode', {}, 'guess' + i);
assert.strictEqual(post('checkPasscode', {}).error, 'locked');
// setup again keeps everything
const nBefore = get('see-goals').data.tasks.length; ctx.setup(); assert.strictEqual(get('see-goals').data.tasks.length, nBefore);
console.log('server: all checks pass');
