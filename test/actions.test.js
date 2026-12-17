// The rules found in the QA pass (14 Dec 2026). Each check is one fix.
const assert = require('assert');
global.GoalLogic = require('../site/logic.js'); const L = GoalLogic; const A = require('../site/actions.js');
const ctx = { today: '2027-03-01', now: '2027-03-01 10:00', who: 'QA' };
const db0 = () => ({ goals: [], milestones: [], tasks: [], updates: [], goalStates: [], settings: { states: L.DEFAULT_STATES },
  people: [{ team: 'Business Head', person: 'BH', active: true }, { team: 'Operations', person: 'Ravi', active: true }, { team: 'Operations', person: 'Asha', active: true, state: 'Punjab' }, { team: 'Operations', person: 'Uday', active: true, state: 'Haryana' }] });
const run = (db, a, d, c) => A.run(db, a, d, c || ctx);
const goal = (db, x) => run(db, 'addGoal', Object.assign({ title: 'G', target: '2027-06-01', owner: 'Ravi' }, x || {}));
const task = (db, g, x) => run(db, 'addTask', Object.assign({ goal: g, title: 'A', owner: 'Ravi', due: '2027-04-01' }, x || {}));
const T = (db, id) => db.tasks.find(t => t.id === id);

// real dates only
assert.throws(() => goal(db0(), { target: '2027-02-31' }), /should be a date/);
assert.throws(() => goal(db0(), { target: '2027-13-01' }), /should be a date/);
// IDs never reused
{ const db = db0(), g = goal(db); task(db, g); const t2 = task(db, g); run(db, 'removeTask', { id: t2 }); assert.notStrictEqual(task(db, g), t2);
  run(db, 'removeGoal', { id: g }); assert.strictEqual(goal(db), 'G-02'); }
// removing a state: unstarted copy deleted, started copy cancelled, nothing becomes "all states"
{ const db = db0(), g = goal(db, { states: ['Punjab', 'Haryana', 'Gujarat'] });
  run(db, 'addTask', { goal: g, title: 'Licence', due: '2027-04-01', repeat: true, perState: [{ state: 'Punjab', owner: 'Asha' }, { state: 'Haryana', owner: 'Uday' }, { state: 'Gujarat', owner: 'Ravi' }] });
  const hr = db.tasks.find(t => t.states[0] === 'Haryana').id; run(db, 'updateStatus', { id: hr, status: 'In progress' });
  run(db, 'updateGoal', { id: g, states: ['Punjab'] });
  assert.ok(!db.tasks.some(t => t.states[0] === 'Gujarat'), 'unstarted Gujarat copy deleted');
  assert.strictEqual(T(db, hr).status, 'Cancelled'); assert.deepStrictEqual(T(db, hr).states, ['Haryana']);
  const c = L.compute(db, ctx.today); assert.strictEqual(c.goals[0].byState.Punjab.total, 1); assert.strictEqual(c.goals[0].total, 1); }
// adding a state doesn't spread existing work to it
{ const db = db0(), g = goal(db, { states: ['Punjab'] }); const t = task(db, g, { states: ['Punjab'] });
  run(db, 'updateGoal', { id: g, states: ['Punjab', 'Haryana'] }); assert.deepStrictEqual(L.compute(db, ctx.today).tasks[0].statesEff, ['Punjab']); }
// repeat owners are not made state heads
{ const db = db0(), g = goal(db, { states: ['Punjab', 'Gujarat'] });
  run(db, 'addTask', { goal: g, title: 'X', due: '2027-04-01', repeat: true, perState: [{ state: 'Punjab', owner: 'Asha' }, { state: 'Gujarat', owner: 'Ravi' }] });
  assert.ok(!db.people.find(p => p.person === 'Ravi').state); }
// changing the type keeps a valid status
{ const db = db0(), g = goal(db), t = task(db, g); run(db, 'updateStatus', { id: t, status: 'In progress' }); run(db, 'updateTask', { id: t, type: 'Approval' });
  assert.strictEqual(T(db, t).status, 'Waiting'); }
// dates on status changes
{ const db = db0(), g = goal(db), t = task(db, g);
  assert.throws(() => run(db, 'updateStatus', { id: t, status: 'Delayed', revisedDue: '2027-04-01', delayReason: 'x' }), /after the planned date/);
  assert.throws(() => run(db, 'updateStatus', { id: t, status: 'Done', doneOn: '2027-05-01' }), /future/);
  run(db, 'updateStatus', { id: t, status: 'Delayed', revisedDue: '2027-04-20', delayReason: 'vendor' });
  const c = L.compute(db, ctx.today); assert.match(c.tasks[0].attention.why, /^Moved to 20 Apr \(\+19 days\)/); assert.strictEqual(c.goals[0].health, 'On track'); }
// approval chains: dates in order, approvals in order, delete/undo/resubmit keep the chain moving
{ const db = db0(), g = goal(db), r = task(db, g, { title: 'Draft' });
  assert.throws(() => run(db, 'addApprovalChain', { goal: g, subject: 'Lease', requestId: r, steps: [{ label: 'Head office', owner: 'Asha', due: '2027-04-10' }, { label: 'Business Head', owner: 'BH', due: '2027-04-05' }] }), /dated before/);
  run(db, 'addApprovalChain', { goal: g, subject: 'Lease', requestId: r, steps: [{ label: 'Head office', owner: 'Asha', due: '2027-04-03' }, { label: 'Business Head', owner: 'BH', due: '2027-04-05' }] });
  const [ho, bh] = db.tasks.filter(t => t.type === 'Approval').map(t => t.id);
  assert.throws(() => run(db, 'updateStatus', { id: bh, status: 'Approved' }), /comes first/);
  run(db, 'updateStatus', { id: r, status: 'Done' }); assert.strictEqual(T(db, ho).status, 'Waiting');
  const raw = T(db, r);
  run(db, 'updateStatus', { id: r, status: 'Not started', _undo: true, doneOn: '', statusSince: '2027-02-20' });
  assert.strictEqual(T(db, ho).status, 'Not started', 'undo pulls the next approval back'); assert.strictEqual(raw.statusSince, '2027-02-20');
  run(db, 'updateStatus', { id: r, status: 'Done' }); run(db, 'updateStatus', { id: ho, status: 'Approved' });
  run(db, 'updateStatus', { id: bh, status: 'Sent back', delayReason: 'need 3rd quote' }); assert.strictEqual(T(db, r).status, 'In progress');
  run(db, 'updateStatus', { id: r, status: 'Done' }); assert.strictEqual(T(db, ho).status, 'Waiting'); assert.strictEqual(T(db, bh).status, 'Not started');
  run(db, 'updateStatus', { id: ho, status: 'Cancelled' }); assert.strictEqual(T(db, bh).status, 'Waiting', 'a cancelled step passes it on'); }
{ const db = db0(), g = goal(db), r = task(db, g, { title: 'Draft' });
  run(db, 'addApprovalChain', { goal: g, subject: 'Lease', requestId: r, steps: [{ label: 'Business Head', owner: 'BH', due: '2027-04-05' }] });
  run(db, 'removeTask', { id: r }); assert.strictEqual(db.tasks[0].status, 'Waiting', 'deleting the request lets the approver start');
  run(db, 'removeTask', { id: db.tasks[0].id }); assert.strictEqual(db.tasks.length, 0, 'a waiting approval can be deleted'); }
// undo of Blocked puts the blocker back with its clock
{ const db = db0(), g = goal(db), t = task(db, g);
  run(db, 'updateStatus', { id: t, status: 'Blocked', delayReason: 'no permit', blockerType: 'External party', clearBy: 'Uday', clearDate: '2027-03-05' });
  const b = Object.assign({}, T(db, t)); run(db, 'updateStatus', { id: t, status: 'In progress' }, Object.assign({}, ctx, { today: '2027-03-04' }));
  run(db, 'updateStatus', { id: t, status: 'Blocked', _undo: true, delayReason: b.delayReason, blockerType: b.blockerType, clearBy: b.clearBy, clearDate: b.clearDate, statusSince: b.statusSince }, Object.assign({}, ctx, { today: '2027-03-04' }));
  assert.strictEqual(T(db, t).clearBy, 'Uday'); assert.strictEqual(T(db, t).statusSince, '2027-03-01'); }
// people: one person whatever the capital letters
{ const db = db0(), g = goal(db); const t = task(db, g, { owner: 'ravi', ownerTeam: 'HR' });
  assert.strictEqual(db.people.filter(p => /ravi/i.test(p.person)).length, 1); assert.strictEqual(T(db, t).owner, 'Ravi');
  assert.throws(() => run(db, 'savePerson', { person: 'ASHA', team: 'HR' }), /already on the list/); }
// deleting a goal cleans up after itself
{ const db = db0(), g1 = goal(db, { title: 'G1' }), g2 = goal(db, { title: 'G2' }); const a = task(db, g1); const b = task(db, g2, { dependsOn: [a] });
  run(db, 'removeGoal', { id: g1 });
  assert.strictEqual(db.updates.filter(u => u.goal === g1).length, 0); assert.deepStrictEqual(T(db, b).dependsOn, []); assert.ok(db.updates.some(u => /Deleted the goal "G1"/.test(u.text))); }
// escalation never goes to the person who is blocked
{ const db = db0(), g = goal(db, { owner: 'BH' }), t = task(db, g, { owner: 'BH' }); run(db, 'updateStatus', { id: t, status: 'Blocked', delayReason: 'x' });
  assert.strictEqual(L.compute(db, '2027-03-05').tasks[0].escalatedTo, ''); }
// late empty milestone and past-target empty goal are not "On track"
{ const db = db0(), g = goal(db); run(db, 'addMilestone', { goal: g, title: 'M', due: '2027-02-01' }); assert.notStrictEqual(L.compute(db, ctx.today).goals[0].health, 'On track');
  const d2 = db0(); goal(d2, { target: '2027-01-01' }); assert.strictEqual(L.compute(d2, ctx.today).goals[0].health, 'Off track'); }
// someone else's edit is not overwritten
{ const db = db0(), g = goal(db), t = task(db, g);
  run(db, 'updateTask', { id: t, due: '2027-04-10', _was: { due: '2027-04-01' } }, Object.assign({}, ctx, { who: 'Meera' }));
  assert.throws(() => run(db, 'updateTask', { id: t, due: '2027-04-15', _was: { due: '2027-04-01' } }), /Meera changed this/);
  run(db, 'updateTask', { id: t, title: 'B', _was: { title: 'A' } }); assert.strictEqual(T(db, t).due, '2027-04-10'); }
// guessed IDs: the site can see which records an action made
{ const db = db0(), s = A.snapshot(db); goal(db, { milestones: [{ title: 'M1' }], tasks: [{ title: 'T1', owner: 'Ravi', due: '2027-04-01' }] });
  assert.deepStrictEqual(A.created(s, db), { goals: ['G-01'], milestones: ['M-001'], tasks: ['T-0001'], groups: [] }); }
// file links on goals, milestones and tasks
{ const db = db0(), g = goal(db, { link: 'https://docs.google.com/spreadsheets/d/abc/edit' });
  assert.strictEqual(db.goals[0].link, 'https://docs.google.com/spreadsheets/d/abc/edit');
  const m = run(db, 'addMilestone', { goal: g, title: 'M', due: '2027-04-01', link: 'company.sharepoint.com/x.xlsx' });
  assert.strictEqual(db.milestones[0].link, 'https://company.sharepoint.com/x.xlsx', 'https:// added when left off');
  const t = task(db, g, { link: 'https://1drv.ms/x/abc' }); assert.strictEqual(T(db, t).link, 'https://1drv.ms/x/abc');
  assert.throws(() => run(db, 'updateTask', { id: t, link: 'my file' }), /should be a web address/);
  assert.throws(() => run(db, 'updateGoal', { id: g, link: 'javascript:alert(1)' }), /should be a web address/);
  run(db, 'updateTask', { id: t, link: '' }); assert.strictEqual(T(db, t).link, '');
  run(db, 'updateMilestone', { id: m, link: 'https://docs.google.com/spreadsheets/d/m' }); assert.match(db.milestones[0].link, /\/d\/m$/);
  assert.strictEqual(L.compute(db, ctx.today).goals[0].link, 'https://docs.google.com/spreadsheets/d/abc/edit'); }
// the finish date can be set to the real day afterwards (site sends the same status with doneOn)
{ const db = db0(), g = goal(db), t = task(db, g, { due: '2027-02-20' });
  run(db, 'updateStatus', { id: t, status: 'Done' }, Object.assign({}, ctx, { today: '2027-02-25' }));
  assert.strictEqual(T(db, t).doneOn, '2027-02-25'); assert.strictEqual(L.compute(db, ctx.today).tasks[0].delayedBy, 5);
  run(db, 'updateStatus', { id: t, status: 'Done', doneOn: '2027-02-18', note: 'Finish date changed to 18 Feb 2027' });
  assert.strictEqual(T(db, t).doneOn, '2027-02-18'); assert.strictEqual(T(db, t).statusSince, '2027-02-25'); assert.strictEqual(L.compute(db, ctx.today).tasks[0].delayedBy, 0);
  assert.match(db.updates[db.updates.length - 1].text, /Finish date changed to 18 Feb 2027/);
  assert.throws(() => run(db, 'updateStatus', { id: t, status: 'Done', doneOn: '2027-03-05' }), /can't be in the future/); }
// steps: a checklist inside a task, one line each in the Sheet; ticking the first one starts the task
{ const db = db0(), g = goal(db), t = task(db, g, { steps: 'Get three quotes\n- Raise the PO\n\n[x 2027-02-20] Book the truck' });
  assert.strictEqual(T(db, t).steps, '[ ] Get three quotes\n[ ] Raise the PO\n[x 2027-02-20] Book the truck');
  assert.deepStrictEqual(L.parseSteps(T(db, t).steps).map(x => x.done), [false, false, true]);
  run(db, 'tickStep', { id: t, index: 0, done: true, title: 'Get three quotes' });
  assert.strictEqual(T(db, t).status, 'In progress', 'first tick starts the task');
  assert.match(T(db, t).steps, /^\[x 2027-03-01\] Get three quotes/);
  assert.match(db.updates[db.updates.length - 1].text, /Ticked the step "Get three quotes".*2 of 3 steps done/);
  assert.throws(() => run(db, 'tickStep', { id: t, index: 1, done: true, title: 'Something else' }), /steps of this task have changed/);
  assert.throws(() => run(db, 'tickStep', { id: t, index: 9, done: true }), /steps of this task have changed/);
  run(db, 'tickStep', { id: t, index: 0, done: false });
  assert.match(T(db, t).steps, /^\[ \] Get three quotes/);
  run(db, 'updateTask', { id: t, steps: [{ title: 'Only step', done: true, on: '2027-02-27' }] });
  assert.strictEqual(T(db, t).steps, '[x 2027-02-27] Only step');
  const c = L.compute(db, ctx.today).tasks[0]; assert.strictEqual(c.stepsDone, 1); assert.strictEqual(c.steps.length, 1);
  assert.throws(() => run(db, 'updateTask', { id: t, steps: Array.from({ length: 31 }, (_, i) => 'Step ' + i).join('\n') }), /up to 30 steps/); }
console.log('actions: all checks pass');
