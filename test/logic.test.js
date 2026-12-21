const assert = require('node:assert');
const L = require('../site/logic.js');
const { SAMPLE_DATA, SAMPLE_TODAY } = require('../site/sample-data.js');
const r = L.compute(SAMPLE_DATA, SAMPLE_TODAY);
const g = Object.fromEntries(r.goals.map(x => [x.id, x]));
const t = Object.fromEntries(r.tasks.map(x => [x.id, x]));
const m = Object.fromEntries(r.milestones.map(x => [x.id, x]));

// goals: order, health, forecast, holdup
assert.deepStrictEqual(r.goals.map(x => x.id), ['G-01', 'G-08', 'G-02', 'G-03', 'G-04', 'G-07', 'G-06', 'G-09', 'G-05']);
assert.strictEqual(g['G-01'].health, 'Off track'); assert.strictEqual(g['G-01'].daysToSpare, -9); assert.strictEqual(g['G-01'].plannedFinish, '2027-04-10');
assert.strictEqual(g['G-01'].holdup, 'Data migration test'); assert.strictEqual(g['G-01'].holdupWhy, 'Re-planned +18 days');
assert.strictEqual(g['G-02'].health, 'At risk'); assert.strictEqual(g['G-02'].daysToSpare, 0); assert.strictEqual(g['G-02'].daysLeft, 88);
assert.strictEqual(g['G-02'].holdup, 'Factory licence', 'blocked beats late'); assert.strictEqual(g['G-02'].holdupWaiting, 1);
assert.strictEqual(g['G-02'].progress, '3 of 10 tasks done'); assert.strictEqual(g['G-02'].pct, 30);
assert.strictEqual(g['G-02'].nextTaskId, 'T-0004'); assert.strictEqual(g['G-02'].nextMilestoneId, 'M-004');
assert.strictEqual(g['G-03'].health, 'On track'); assert.strictEqual(g['G-03'].daysToSpare, 5);
assert.strictEqual(g['G-04'].health, 'On track'); assert.strictEqual(g['G-04'].daysToSpare, 11);
assert.strictEqual(g['G-05'].health, 'Achieved');
assert.deepStrictEqual(g['G-02'].criticalPath, ['T-0001', 'T-0002', 'T-0003', 'T-0004', 'T-0005', 'T-0006', 'T-0007', 'T-0010']);

// milestones
assert.strictEqual(m['M-001'].health, 'Done'); assert.strictEqual(m['M-002'].health, 'Late'); assert.strictEqual(m['M-002'].forecast, '2027-03-31');
assert.strictEqual(m['M-004'].health, 'At risk', 'an overdue approval inside puts the milestone at risk');
assert.strictEqual(m['M-004'].progress, '3 of 5 done');

// tasks
assert.strictEqual(t['T-0005'].pending, 'Due soon'); assert.deepStrictEqual(t['T-0005'].waitingOn, ['T-0004']);
assert.strictEqual(t['T-0004'].pending, 'Overdue'); assert.strictEqual(t['T-0004'].delayedBy, 4); assert.strictEqual(t['T-0004'].statusDays, 9);
assert.strictEqual(t['T-0004'].attention.badge, '4 days late'); assert.match(t['T-0004'].attention.why, /Waiting on Arjun M\. for 9 days/);
assert.strictEqual(t['T-0009'].attention.rank, 0); assert.strictEqual(t['T-0009'].lateText, 'Blocked for 6 days');
assert.strictEqual(t['T-0017'].attention.badge, 'Delayed');
assert.strictEqual(t['T-0013'].done, true, 'Approved counts as done');
assert.strictEqual(t['T-0004'].team, 'Business Head', 'team comes from the person');
assert.strictEqual(t['T-0004'].unblocks, 4);
assert.deepStrictEqual(r.tasks.filter(x => x.attention).map(x => x.id).sort(), ['T-0004', 'T-0005', 'T-0009', 'T-0017', 'T-0067', 'T-0068', 'T-0081', 'T-0092']);

// approval waiting too long, not yet overdue
const r2 = L.compute({ goals: [{ id: 'G-01', title: 'x', target: '2027-12-31', owner: 'A', state: 'Active' }], tasks: [{ id: 'T-0001', goal: 'G-01', type: 'Approval', title: 'Sign', owner: 'A', due: '2027-12-01', status: 'Waiting', statusSince: '2027-03-10' }], people: [] }, '2027-03-19');
assert.strictEqual(r2.tasks[0].attention.badge, 'Waiting 9 days');
assert.strictEqual(r2.goals[0].health, 'At risk', 'an approval waiting more than 3 days puts the goal at risk (design v10)');
const r3 = L.compute({ goals: [{ id: 'G-01', title: 'x', target: '2027-12-31', owner: 'A', state: 'Active' }], tasks: [{ id: 'T-0001', goal: 'G-01', type: 'Approval', title: 'Sign', owner: 'A', due: '2027-12-01', status: 'Waiting', statusSince: '2027-03-17' }], people: [] }, '2027-03-19');
assert.strictEqual(r3.goals[0].health, 'On track', 'waiting 2 days is fine');

// states: each state against its own date
assert.strictEqual(g['G-03'].target, '2027-06-30', 'latest state date');
assert.deepStrictEqual(Object.keys(g['G-03'].byState), ['Madhya Pradesh', 'Rajasthan', 'Gujarat']);
assert.strictEqual(g['G-03'].byState.Rajasthan.target, '2027-06-28');
assert.strictEqual(g['G-03'].byState.Rajasthan.total, 7, 'shared tasks plus its own copy');
assert.strictEqual(g['G-03'].byState.Gujarat.doneCount, 2);
assert.deepStrictEqual(t['T-0029'].statesEff, ['Gujarat']); assert.deepStrictEqual(t['T-0022'].statesEff, ['Madhya Pradesh', 'Rajasthan', 'Gujarat']);
// a state that runs out of time pulls the whole goal down
const late = L.compute({ ...SAMPLE_DATA, goalStates: SAMPLE_DATA.goalStates.map(x => x.goal === 'G-03' && x.state === 'Rajasthan' ? { ...x, target: '2027-06-20' } : x) }, SAMPLE_TODAY);
const g3 = late.goals.find(x => x.id === 'G-03');
assert.strictEqual(g3.byState.Rajasthan.health, 'Off track'); assert.strictEqual(g3.byState.Gujarat.health, 'On track'); assert.strictEqual(g3.health, 'Off track');
// confidential
assert.strictEqual(g['G-06'].confidential, true); assert.strictEqual(g['G-01'].confidential, false);
// blocker past its clear date, escalated to the Business Head after 3 days
assert.strictEqual(t['T-0009'].clearOverdueBy, 2); assert.strictEqual(t['T-0009'].escalatedTo, 'Arjun M.'); assert.strictEqual(t['T-0009'].escalationLevel, 2);
assert.match(t['T-0009'].attention.why, /Should have cleared 2 days ago, escalated to Arjun M\./);
// a state's health comes from its own work (design v10): a late step only counts where the state still has work in it
{
  const T = (id, ms, st, status, due, x) => Object.assign({ id, goal: 'G-01', milestone: ms, type: 'Task', title: id, owner: 'A', due, status, states: [st] }, x || {});
  const d = {
    goals: [{ id: 'G-01', title: 'x', target: '2027-12-31', owner: 'A', state: 'Active', states: ['A', 'B', 'C', 'D', 'E'] }],
    goalStates: [{ goal: 'G-01', state: 'D', target: '2027-06-30' }, { goal: 'G-01', state: 'E', target: '2027-06-30' }],
    milestones: [{ id: 'M-1', goal: 'G-01', title: 'One', due: '2027-05-01' }, { id: 'M-2', goal: 'G-01', title: 'Two', due: '2027-12-01' }],
    tasks: [
      T('T-1', 'M-1', 'A', 'Done', '2027-04-01', { doneOn: '2027-04-01' }),
      T('T-2', 'M-1', 'B', 'Delayed', '2027-05-01', { revisedDue: '2027-05-20' }),
      T('T-3', 'M-2', 'A', 'Not started', '2027-12-01'), T('T-4', 'M-2', 'B', 'Not started', '2027-12-01'), T('T-5', 'M-2', 'C', 'Not started', '2027-12-01'),
      T('T-6', 'M-1', 'D', 'Done', '2027-04-10', { doneOn: '2027-04-10' }), T('T-7', 'M-2', 'D', 'Done', '2027-04-15', { doneOn: '2027-04-15' }),
      T('T-8', 'M-2', 'E', 'Not started', '2027-06-15')
    ], people: [] };
  const s = L.compute(d, '2027-04-20'), gg = s.goals[0], bs = gg.byState;
  assert.strictEqual(s.milestones.find(m => m.id === 'M-1').late, true, 'step 1 runs past its date because of B');
  assert.strictEqual(bs.B.health, 'At risk', 'the late step counts for the state still working in it');
  assert.strictEqual(bs.A.health, 'On track', 'a state that finished the late step is not held back by it');
  assert.strictEqual(bs.C.health, 'On track', 'a step not needed in a state is ignored there');
  assert.strictEqual(bs.D.health, 'On track', 'a state with all its work done is finished');
  assert.strictEqual(bs.E.health, 'On track', 'a state with its own target is forecast from its own work');
  assert.strictEqual(bs.E.plannedFinish, '2027-06-15'); assert.strictEqual(bs.E.daysToSpare, 15);
  assert.strictEqual(gg.health, 'At risk', 'the goal is as bad as its worst state');
  // finished, even when the state's target has passed
  const s2 = L.compute(d, '2027-07-05');
  assert.strictEqual(s2.goals[0].byState.D.health, 'On track');
  assert.strictEqual(s2.goals[0].byState.E.health, 'Off track', 'open work past its own target');
}
// a task for a place that is not one of the goal's states (a hand edit of the Sheet) gets its own lane and counts
{
  const T = (id, ms, st, status, due, x) => Object.assign({ id, goal: 'G-01', milestone: ms, type: 'Task', title: id, owner: 'A', due, status, states: [st] }, x || {});
  const d = {
    goals: [{ id: 'G-01', title: 'x', target: '2027-08-31', owner: 'A', state: 'Active', states: ['Gujarat', 'Rajasthan'] }],
    milestones: [{ id: 'M-1', goal: 'G-01', title: 'One', due: '2027-03-10' }, { id: 'M-2', goal: 'G-01', title: 'Two', due: '2027-08-31' }],
    tasks: [
      T('T-1', 'M-1', 'Head office', 'In progress', '2027-03-10'),
      T('T-2', 'M-1', 'Gujarat', 'Done', '2027-03-01', { doneOn: '2027-03-01' }), T('T-3', 'M-1', 'Rajasthan', 'Done', '2027-03-01', { doneOn: '2027-03-01' }),
      T('T-4', 'M-2', 'Gujarat', 'Not started', '2027-08-15'), T('T-5', 'M-2', 'Rajasthan', 'Not started', '2027-08-15'),
      T('T-6', 'M-2', 'Punjab', 'Cancelled', '2027-08-15')
    ], people: [] };
  const gg = L.compute(d, '2027-03-19').goals[0];
  assert.deepStrictEqual(gg.states, ['Gujarat', 'Rajasthan'], "the goal's own states are unchanged");
  assert.deepStrictEqual(gg.otherStates, ['Head office'], 'the other place gets a lane; cancelled work does not');
  assert.strictEqual(gg.byState['Head office'].health, 'At risk', 'its late work counts there');
  assert.strictEqual(gg.byState.Gujarat.health, 'On track');
  assert.strictEqual(gg.health, 'At risk', 'and the goal shows it');
}
console.log('logic: all checks pass');
