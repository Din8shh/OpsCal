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
console.log('logic: all checks pass');
