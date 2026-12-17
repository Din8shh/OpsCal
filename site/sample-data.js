/* Sample data, shown when the site is not yet connected to the Google Sheet. "Today" is Thursday 17-Dec-2026.
   All goals and people are made up, to show several goals running across many states at once. */
var SAMPLE_TODAY = '2026-12-17';
var SAMPLE_DATA = (function () {
  function T(id, goal, milestone, title, owner, dependsOn, start, due, status, extra) {
    var t = { id: id, goal: goal, milestone: milestone, type: 'Task', title: title, team: '', owner: owner, supportingTeams: [], dependsOn: dependsOn,
      start: start, due: due, revisedDue: '', status: status, statusSince: start || '2026-12-15', delayReason: '', remarks: '', doneOn: '', lastUpdated: start || '2026-12-15' };
    for (var k in (extra || {})) t[k] = extra[k];
    if (t.doneOn) t.statusSince = t.doneOn;
    return t;
  }
  var AP = { type: 'Approval' };
  function x(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (var j in (b || {})) o[j] = b[j]; return o; }
  function M(id, goal, title, due, states) { return { id: id, goal: goal, title: title, due: due, states: states || [], lastUpdated: '2026-12-15' }; }
  function U(id, at, who, goal, item, text) { return { id: id, at: at, who: who, goal: goal, item: item, text: text }; }
  var HO = 'Head office';
  function addDays(d, k) { var p = d.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + k)).toISOString().slice(0, 10); }
  var tasks = [], n = 100;
  function id() { n++; return 'T-0' + n; }
  // the same piece of work in each state: one linked copy per state, owned there
  function repeat(group, goal, milestone, title, rows, dependsOn, extra) {
    return rows.map(function (r) {
      var t = T(id(), goal, typeof milestone === 'function' ? milestone(r[0]) : milestone, title, r[1], (typeof dependsOn === 'function' ? dependsOn(r[0]) : dependsOn) || [], r[2], r[3], r[4] || 'Not started', x({ states: [r[0]], group: group }, x(extra, r[5])));
      tasks.push(t); return t;
    });
  }
  function add(t) { tasks.push(t); return t; }

  // ---- G-01 Consolidate idle machines: one approval chain in Andhra Pradesh holds its move
  [
    T('T-0001', 'G-01', 'M-001', 'Move idle machines to the shared yard', 'Ravi K.', ['T-0006', 'T-0007'], '', '2026-12-31', 'Not started', { states: ['Andhra Pradesh'], group: 'R-001', supportingTeams: [HO] }),
    T('T-0002', 'G-01', 'M-001', 'Move idle machines to the shared yard', 'Jignesh P.', [], '', '2027-01-07', 'Not started', { states: ['Gujarat'], group: 'R-001', supportingTeams: [HO] }),
    T('T-0003', 'G-01', 'M-001', 'Move idle machines to the shared yard', 'Ravi K.', [], '', '2026-12-31', 'Not started', { states: ['Karnataka'], group: 'R-001', supportingTeams: [HO] }),
    T('T-0004', 'G-01', 'M-001', 'Move idle machines to the shared yard', 'Sachin D.', [], '', '2027-01-07', 'Not started', { states: ['Maharashtra'], group: 'R-001', supportingTeams: [HO] }),
    T('T-0005', 'G-01', 'M-001', 'Move idle machines to the shared yard', 'Ravi K.', [], '', '2026-12-31', 'Not started', { states: ['Telangana'], group: 'R-001', supportingTeams: [HO] }),
    T('T-0006', 'G-01', 'M-001', 'Business Head approval: Machine move cost', 'Arjun M.', [], '', '2026-12-16', 'Waiting', x(AP, { states: ['Andhra Pradesh'], statusSince: '2026-12-15' })),
    T('T-0007', 'G-01', 'M-001', 'Finance approval: Machine move cost', 'Priya S.', ['T-0006'], '', '2026-12-18', 'Not started', x(AP, { states: ['Andhra Pradesh'] })),
    T('T-0008', 'G-01', '', 'Find the new yard', 'Meera J.', [], '', '2026-12-20', 'Not started', { states: ['Maharashtra'] })
  ].forEach(add);

  // ---- G-02 Budget plan for FY 2027-28: every state sends its budget, Head office puts it together
  add(T('T-0101', 'G-02', 'M-010', 'Share budget template and assumptions', 'Priya S.', [], '2026-11-25', '2026-12-05', 'Done', { states: [HO], doneOn: '2026-12-04' }));
  n = 101;
  var sub = repeat('R-010', 'G-02', 'M-010', 'Submit the state budget', [
    ['Andhra Pradesh', 'Ravi K.', '2026-12-07', '2026-12-24', 'In progress'],
    ['Gujarat', 'Jignesh P.', '2026-12-07', '2026-12-18', 'Done', { doneOn: '2026-12-14' }],
    ['Haryana', 'Manoj T.', '2026-12-07', '2026-12-20', 'In progress'],
    ['Karnataka', 'Ravi K.', '2026-12-07', '2026-12-24', 'In progress'],
    ['Madhya Pradesh', 'Vikram S.', '2026-12-07', '2026-12-21', 'In progress'],
    ['Maharashtra', 'Sachin D.', '2026-12-07', '2026-12-22', 'In progress'],
    ['Punjab', 'Harpreet K.', '2026-12-07', '2026-12-15', 'In progress'],
    ['Rajasthan', 'Farhan A.', '2026-12-07', '2026-12-18', 'Done', { doneOn: '2026-12-16' }],
    ['Telangana', 'Ravi K.', '2026-12-07', '2026-12-24', 'In progress'],
    ['Uttar Pradesh', 'Alok S.', '2026-12-07', '2026-12-15', 'Blocked', { statusSince: '2026-12-13', delayReason: 'Plant-wise cost data not received from Finance', blockerType: 'Internal team', clearBy: 'Priya S.', clearDate: '2026-12-16' }]
  ], ['T-0101']);
  var rev = repeat('R-011', 'G-02', 'M-010', 'Review the state budget with Finance', sub.map(function (t) { return [t.states[0], 'Priya S.', '2026-12-26', '2027-01-08']; }), function (s) { return [sub.filter(function (t) { return t.states[0] === s; })[0].id]; });
  add(T('T-0131', 'G-02', 'M-011', 'Put together the company budget', 'Priya S.', rev.map(function (t) { return t.id; }), '2027-01-11', '2027-01-25', 'Not started', { states: [HO] }));
  add(T('T-0132', 'G-02', 'M-011', 'Business Head approval: FY 2027-28 budget', 'Arjun M.', ['T-0131'], '2027-01-26', '2027-02-05', 'Not started', x(AP, { states: [HO] })));
  add(T('T-0133', 'G-02', 'M-011', 'Board pack sent', 'Priya S.', ['T-0132'], '2027-02-06', '2027-02-15', 'Not started', { states: [HO] }));

  // ---- G-03 Attendance app, in three waves. Head office sets it up once; every state waits on that.
  n = 200;
  add(T('T-0201', 'G-03', 'M-020', 'Choose the app vendor', 'Kiran D.', [], '2026-11-20', '2026-12-04', 'Done', { states: [HO], doneOn: '2026-12-04' }));
  add(T('T-0202', 'G-03', 'M-020', 'Business Head approval: App licences', 'Arjun M.', ['T-0201'], '2026-12-05', '2026-12-14', 'Waiting', x(AP, { states: [HO], statusSince: '2026-12-09' })));
  add(T('T-0203', 'G-03', 'M-020', 'Set up the app and shift rules', 'Kiran D.', ['T-0202'], '2026-12-15', '2027-01-25', 'Not started', { states: [HO] }));
  add(T('T-0204', 'G-03', 'M-020', 'Test with Head office staff', 'Anita M.', ['T-0203'], '2027-01-26', '2027-01-31', 'Not started', { states: [HO] }));
  n = 210;
  var wave = { 'Haryana': 1, 'Punjab': 1, 'Uttar Pradesh': 1, 'Rajasthan': 2, 'Gujarat': 2, 'Madhya Pradesh': 2, 'Maharashtra': 3 };
  var wms = function (s) { return ['', 'M-021', 'M-022', 'M-023'][wave[s]]; };
  var heads = { 'Haryana': 'Manoj T.', 'Punjab': 'Harpreet K.', 'Uttar Pradesh': 'Alok S.', 'Rajasthan': 'Farhan A.', 'Gujarat': 'Jignesh P.', 'Madhya Pradesh': 'Vikram S.', 'Maharashtra': 'Sachin D.' };
  var W = { 1: ['2027-01-15', '2027-01-31', '2027-02-01', '2027-02-25'], 2: ['2027-02-20', '2027-03-10', '2027-03-15', '2027-04-10'], 3: ['2027-04-05', '2027-04-25', '2027-05-01', '2027-05-28'] };
  var states3 = Object.keys(wave);
  repeat('R-020', 'G-03', wms, 'Install entry devices at the gate', states3.map(function (s) { return [s, 'Deepak R.', W[wave[s]][0], W[wave[s]][1]]; }), ['T-0202']);
  repeat('R-021', 'G-03', wms, 'Train supervisors and go live', states3.map(function (s) { return [s, heads[s], W[wave[s]][2], W[wave[s]][3]]; }), function (s) { return ['T-0204', tasks.filter(function (t) { return t.group === 'R-020' && t.states[0] === s; })[0].id]; });

  // ---- G-04 Start Madhya Pradesh operations
  [
    T('T-0301', 'G-04', 'M-030', 'Shortlist sites', 'Vikram S.', [], '2026-12-01', '2026-12-12', 'Done', { states: ['Madhya Pradesh'], doneOn: '2026-12-10' }),
    T('T-0302', 'G-04', 'M-030', 'Legal check of the lease', 'Meera J.', ['T-0301'], '2026-12-11', '2027-01-10', 'In progress', { states: [HO] }),
    T('T-0303', 'G-04', 'M-030', 'Business Head approval: Site lease', 'Arjun M.', ['T-0302'], '2027-01-11', '2027-01-20', 'Not started', x(AP, { states: [HO] })),
    T('T-0304', 'G-04', 'M-030', 'Sign the lease', 'Vikram S.', ['T-0303'], '2027-01-21', '2027-01-31', 'Not started', { states: ['Madhya Pradesh'] }),
    T('T-0305', 'G-04', 'M-031', 'Identify machines needed', 'Imran S.', ['T-0304'], '2027-02-01', '2027-02-28', 'Not started', { states: ['Madhya Pradesh'] }),
    T('T-0306', 'G-04', 'M-031', 'Place the equipment order', 'Imran S.', ['T-0305'], '2027-03-01', '2027-03-20', 'Not started', { states: ['Madhya Pradesh'] }),
    T('T-0307', 'G-04', 'M-032', 'Hire and train the site team', 'Anita M.', ['T-0304'], '2027-03-01', '2027-05-31', 'Not started', { states: ['Madhya Pradesh'] }),
    T('T-0308', 'G-04', 'M-032', 'Factory licence', 'Meera J.', ['T-0304'], '2027-02-01', '2027-04-30', 'Not started', { states: ['Madhya Pradesh'] }),
    T('T-0309', 'G-04', 'M-032', 'First shift goes live', 'Vikram S.', ['T-0306', 'T-0307', 'T-0308'], '2027-06-01', '2027-06-15', 'Not started', { states: ['Madhya Pradesh'] })
  ].forEach(add);

  // ---- G-05 Monsoon readiness: the south first, the north last
  add(T('T-0401', 'G-05', 'M-040', 'Agree the pre-monsoon checklist', 'Imran S.', [], '2026-12-10', '2026-12-24', 'In progress', {}));
  add(T('T-0402', 'G-05', 'M-041', 'Finance approval: Repairs budget', 'Priya S.', ['T-0401'], '2027-02-01', '2027-02-28', 'Not started', x(AP, {})));
  var mons = [['Karnataka', 'Ravi K.', '2027-05-31'], ['Maharashtra', 'Sachin D.', '2027-06-05'], ['Gujarat', 'Jignesh P.', '2027-06-10'], ['Madhya Pradesh', 'Vikram S.', '2027-06-15'], ['Rajasthan', 'Farhan A.', '2027-06-20']];
  n = 410;
  repeat('R-030', 'G-05', 'M-040', 'Roof and drainage survey', mons.map(function (r) { return [r[0], r[1], '2027-01-04', '2027-01-30']; }), ['T-0401']);
  repeat('R-031', 'G-05', 'M-041', 'Roof and drain repairs', mons.map(function (r) { return [r[0], 'Deepak R.', '2027-03-01', addDays(r[2], -21)]; }), function (s) { return ['T-0402', tasks.filter(function (t) { return t.group === 'R-030' && t.states[0] === s; })[0].id]; });
  repeat('R-032', 'G-05', 'M-042', 'Final readiness check', mons.map(function (r) { return [r[0], r[1], addDays(r[2], -14), r[2]]; }), function (s) { return [tasks.filter(function (t) { return t.group === 'R-031' && t.states[0] === s; })[0].id]; });

  // ---- G-06 ISO 9001 (Head office only)
  [
    T('T-0501', 'G-06', 'M-050', 'Appoint the ISO consultant', 'Meera J.', [], '2026-12-01', '2026-12-10', 'Done', { doneOn: '2026-12-09' }),
    T('T-0502', 'G-06', 'M-050', 'Gap assessment', 'Meera J.', ['T-0501'], '2026-12-11', '2027-01-15', 'In progress', {}),
    T('T-0503', 'G-06', 'M-050', 'Write the quality manual', 'Meera J.', ['T-0502'], '2027-01-16', '2027-03-15', 'Not started', { supportingTeams: ['Operations', 'Maintenance'] }),
    T('T-0504', 'G-06', 'M-051', 'Internal audit', 'Meera J.', ['T-0503'], '2027-03-16', '2027-04-30', 'Not started', {}),
    T('T-0505', 'G-06', 'M-051', 'Management review sign-off', 'Arjun M.', ['T-0504'], '2027-05-01', '2027-05-20', 'Not started', AP),
    T('T-0506', 'G-06', 'M-052', 'Certification audit', 'Meera J.', ['T-0505'], '2027-06-15', '2027-07-20', 'Not started', {})
  ].forEach(add);

  // ---- steps inside some tasks: a checklist, one line each, ticked as the work moves
  var STEPS = {
    'T-0101': '[x 2026-11-27] Draft the template\n[x 2026-12-02] Agree the assumptions with Finance\n[x 2026-12-04] Send it to every state',
    'T-0203': '[ ] Create the company account\n[ ] Load the employee list\n[ ] Set shift rules for each plant\n[ ] Connect to payroll',
    'T-0302': '[x 2026-12-12] Get the lease draft\n[x 2026-12-15] Legal review\n[ ] Landlord replies to our comments\n[ ] Final draft agreed',
    'T-0401': '[x 2026-12-11] Collect last year\'s issues\n[x 2026-12-15] Draft the checklist\n[ ] Plant heads add their items\n[ ] Sign-off by the Maintenance head',
    'T-0502': '[x 2026-12-12] List the documents we have\n[x 2026-12-15] Walk through each process\n[ ] Write the gap report\n[ ] Agree the action plan'
  };
  var budget = ['Collect plant-wise costs', 'Draft the state budget', 'Review with the state head', 'Upload to the budget folder'], bdays = ['2026-12-09', '2026-12-11', '2026-12-13', '2026-12-14'];
  var bdone = { 'T-0102': 2, 'T-0103': 4, 'T-0104': 3, 'T-0105': 1, 'T-0106': 2, 'T-0107': 2, 'T-0108': 1, 'T-0109': 4, 'T-0110': 1, 'T-0111': 0 };
  Object.keys(bdone).forEach(function (id) { STEPS[id] = budget.map(function (s, i) { return i < bdone[id] ? '[x ' + bdays[i] + '] ' + s : '[ ] ' + s; }).join('\n'); });
  tasks.forEach(function (t) { t.steps = STEPS[t.id] || ''; });

  var states10 = ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan', 'Telangana', 'Uttar Pradesh'];
  return {
    settings: { dueSoonDays: 7, approvalWaitDays: 3, escalateDays: [1, 3],
      states: states10.concat([HO]),
      approvalChain: [HO, 'Business Head', 'Finance'],
      areas: ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'],
      teams: ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy', HO] },
    people: [
      { team: 'Operations', person: 'Ravi K.', role: 'Regional head, AP, KA, TS', active: true, states: ['Andhra Pradesh', 'Karnataka', 'Telangana'] },
      { team: 'Operations', person: 'Jignesh P.', role: 'State head', active: true, state: 'Gujarat', states: ['Gujarat'] },
      { team: 'Operations', person: 'Sachin D.', role: 'State head', active: true, state: 'Maharashtra', states: ['Maharashtra'] },
      { team: 'Strategy', person: 'Dinesh Y.', role: 'Strategy', active: true },
      { team: 'Business Head', person: 'Arjun M.', role: 'Business Head', active: true },
      { team: 'Finance', person: 'Priya S.', role: 'Finance Manager', active: true },
      { team: 'Compliance', person: 'Meera J.', role: 'Compliance', active: true },
      { team: 'Maintenance', person: 'Deepak R.', role: 'Manager', active: true },
      { team: 'Maintenance', person: 'Imran S.', role: 'Head', active: true },
            { team: 'Operations', person: 'Manoj T.', role: 'State head', active: true, state: 'Haryana', states: ['Haryana'] },
      { team: 'Operations', person: 'Harpreet K.', role: 'State head', active: true, state: 'Punjab', states: ['Punjab'] },
      { team: 'Operations', person: 'Alok S.', role: 'State head', active: true, state: 'Uttar Pradesh', states: ['Uttar Pradesh'] },
      { team: 'Operations', person: 'Farhan A.', role: 'State head', active: true, state: 'Rajasthan', states: ['Rajasthan'] },
      { team: 'Operations', person: 'Vikram S.', role: 'State head', active: true, state: 'Madhya Pradesh', states: ['Madhya Pradesh'] },
      { team: 'Tech', person: 'Kiran D.', role: 'IT Lead', active: true },
      { team: 'HR', person: 'Anita M.', role: 'HR Manager', active: true }
    ],
    goals: [
      { id: 'G-01', title: 'Consolidate idle machines', doneMeans: 'Idle machines moved to shared yards and the yard teams merged', start: '2026-12-15', target: '2027-01-15', owner: 'Dinesh Y.', area: 'Operations', priority: 'High', state: 'Active', confidential: true, states: ['Andhra Pradesh', 'Gujarat', 'Karnataka', 'Maharashtra', 'Telangana'] },
      { id: 'G-02', title: 'Budget plan for FY 2027-28', doneMeans: 'Budget approved and sent to the board', start: '2026-11-25', target: '2027-02-15', owner: 'Priya S.', area: 'Finance', priority: 'High', state: 'Active', states: states10.concat([HO]) },
      { id: 'G-03', title: 'Attendance app in seven states', doneMeans: 'Every plant marks attendance on the app', start: '2026-11-20', target: '2027-05-31', owner: 'Kiran D.', area: 'Tech', priority: 'Medium', state: 'Active', states: ['Haryana', 'Punjab', 'Uttar Pradesh', 'Rajasthan', 'Gujarat', 'Madhya Pradesh', 'Maharashtra', HO] },
      { id: 'G-04', title: 'Start Madhya Pradesh operations', doneMeans: 'First shift running at the MP site', start: '2026-12-01', target: '2027-06-15', owner: 'Vikram S.', area: 'Operations', priority: 'High', state: 'Active', states: ['Madhya Pradesh', HO] },
      { id: 'G-05', title: 'Monsoon readiness for all plants', doneMeans: 'Every plant passes the pre-monsoon check', start: '2026-12-10', target: '2027-06-20', owner: 'Imran S.', area: 'Maintenance', priority: 'Medium', state: 'Active', states: ['Karnataka', 'Maharashtra', 'Gujarat', 'Madhya Pradesh', 'Rajasthan'] },
      { id: 'G-06', title: 'ISO 9001 certification', doneMeans: 'Certificate issued by the audit body', start: '2026-12-01', target: '2027-07-31', owner: 'Meera J.', area: 'Compliance', priority: 'Medium', state: 'Active', states: [HO] }
    ],
    goalStates: [
      { goal: 'G-01', state: 'Andhra Pradesh', target: '2026-12-31' },
      { goal: 'G-01', state: 'Gujarat', target: '2027-01-15' },
      { goal: 'G-01', state: 'Karnataka', target: '2027-01-15' },
      { goal: 'G-01', state: 'Maharashtra', target: '2027-01-15' },
      { goal: 'G-01', state: 'Telangana', target: '2027-01-15' }
    ].concat(states10.map(function (s) { return { goal: 'G-02', state: s, target: '2027-01-10' }; }), [{ goal: 'G-02', state: HO, target: '2027-02-15' }],
      states3.map(function (s) { return { goal: 'G-03', state: s, target: ['', '2027-02-28', '2027-04-15', '2027-05-31'][wave[s]] }; }), [{ goal: 'G-03', state: HO, target: '2027-01-31' }],
      [{ goal: 'G-04', state: 'Madhya Pradesh', target: '2027-06-15' }, { goal: 'G-04', state: HO, target: '2027-01-31' }],
      mons.map(function (r) { return { goal: 'G-05', state: r[0], target: r[2] }; }),
      [{ goal: 'G-06', state: HO, target: '2027-07-31' }]),
    milestones: [
      M('M-001', 'G-01', 'Machines moved to the yards', '2027-01-08'),
      M('M-003', 'G-01', 'Yard teams merged', '2027-01-15'),
      M('M-010', 'G-02', 'State budgets in', '2027-01-10', states10),
      M('M-011', 'G-02', 'Company budget approved', '2027-02-15', [HO]),
      M('M-020', 'G-03', 'App ready at Head office', '2027-01-31', [HO]),
      M('M-021', 'G-03', 'Wave 1 live: Haryana, Punjab, UP', '2027-02-28', ['Haryana', 'Punjab', 'Uttar Pradesh']),
      M('M-022', 'G-03', 'Wave 2 live: Rajasthan, Gujarat, MP', '2027-04-15', ['Rajasthan', 'Gujarat', 'Madhya Pradesh']),
      M('M-023', 'G-03', 'Wave 3 live: Maharashtra', '2027-05-31', ['Maharashtra']),
      M('M-030', 'G-04', 'Site lease signed', '2027-01-31'),
      M('M-031', 'G-04', 'Equipment ordered', '2027-03-20', ['Madhya Pradesh']),
      M('M-032', 'G-04', 'First shift running', '2027-06-15', ['Madhya Pradesh']),
      M('M-040', 'G-05', 'Surveys done', '2027-01-30'),
      M('M-041', 'G-05', 'Repairs done', '2027-05-30'),
      M('M-042', 'G-05', 'Ready for the monsoon', '2027-06-20'),
      M('M-050', 'G-06', 'Quality documents ready', '2027-03-15'),
      M('M-051', 'G-06', 'Internal audit closed', '2027-05-20'),
      M('M-052', 'G-06', 'Certified', '2027-07-20')
    ],
    tasks: tasks,
    updates: [
      U('U-00070', '2026-12-15 11:54', 'Dinesh Y.', 'G-01', 'T-0006', 'Set "Business Head approval: Machine move cost" to Waiting'),
      U('U-00066', '2026-12-15 11:48', 'Dinesh Y.', 'G-01', 'T-0005', 'Changed the planned due date of "Move idle machines to the shared yard" to 31 Dec 2026'),
      U('U-00067', '2026-12-15 11:49', 'Dinesh Y.', 'G-01', '', 'Removed the milestone "Consolidation of machines in select parking spaces". Its tasks were kept.'),
      U('U-10001', '2026-12-13 10:40', 'Alok S.', 'G-02', 'T-0111', 'Set "Submit the state budget" to Blocked. Plant-wise cost data not received from Finance'),
      U('U-10002', '2026-12-14 17:05', 'Jignesh P.', 'G-02', 'T-0103', 'Set "Submit the state budget" to Done'),
      U('U-10003', '2026-12-16 12:30', 'Farhan A.', 'G-02', 'T-0109', 'Set "Submit the state budget" to Done'),
      U('U-10004', '2026-12-16 18:10', 'Kiran D.', 'G-03', 'T-0202', 'Licence quote revised. Waiting on Arjun to sign off before the vendor holds the price.'),
      U('U-10005', '2026-12-17 09:15', 'Meera J.', 'G-04', 'T-0302', 'Lease draft back from legal with two comments. Landlord replying this week.')
    ]
  };
})();
if (typeof module !== 'undefined') module.exports = { SAMPLE_DATA: SAMPLE_DATA, SAMPLE_TODAY: SAMPLE_TODAY };
