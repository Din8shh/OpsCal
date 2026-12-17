/* Sample data, shown when the site is not yet connected to the Google Sheet. "Today" is Friday 19-Mar-2027. */
var SAMPLE_TODAY = '2027-03-19';
var SAMPLE_DATA = (function () {
  function T(id, goal, milestone, title, owner, dependsOn, start, due, status, extra) {
    var t = { id: id, goal: goal, milestone: milestone, type: 'Task', title: title, team: '', owner: owner, supportingTeams: [], dependsOn: dependsOn,
      start: start, due: due, revisedDue: '', status: status, statusSince: start, delayReason: '', remarks: '', doneOn: '', lastUpdated: start };
    for (var k in (extra || {})) t[k] = extra[k];
    if (t.doneOn) t.statusSince = t.doneOn;
    return t;
  }
  var AP = { type: 'Approval' };
  function x(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (var j in (b || {})) o[j] = b[j]; return o; }
  function M(id, goal, title, due) { return { id: id, goal: goal, title: title, due: due, lastUpdated: '2027-01-04' }; }
  function U(id, at, who, goal, item, text) { return { id: id, at: at, who: who, goal: goal, item: item, text: text }; }
  return {
    settings: { dueSoonDays: 7, approvalWaitDays: 3, escalateDays: [1, 3],
      states: ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan', 'Telangana', 'Uttar Pradesh', 'Head office'],
      approvalChain: ['Head office', 'Business Head', 'Finance'],
      areas: ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'],
      teams: ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy', 'Head office'] },
    people: [
      { team: 'Maintenance', person: 'Ravi K.', role: 'Maintenance Lead', active: true },
      { team: 'Operations', person: 'Sunil P.', role: 'Operations Manager', active: true },
      { team: 'HR', person: 'Anita M.', role: 'HR Manager', active: true },
      { team: 'Finance', person: 'Priya S.', role: 'Finance Manager', active: true },
      { team: 'Compliance', person: 'Meera J.', role: 'Compliance Officer', active: true },
      { team: 'Tech', person: 'Kiran D.', role: 'IT Lead', active: true },
      { team: 'Marketing', person: 'Neha R.', role: 'Marketing Lead', active: true },
      { team: 'Business Head', person: 'Arjun M.', role: 'Business Head', active: true },
      { team: 'Strategy', person: 'Dinesh Y.', role: 'Strategy', active: true },
      { team: 'Head office', person: 'Rohit V.', role: 'Head office controller', active: true },
      { team: 'Head office', person: 'Kavita N.', role: 'Legal and admin', active: true },
      { team: 'Finance', person: 'Amit G.', role: 'Accounts', active: true, states: ['Haryana', 'Punjab'] },
      { team: 'HR', person: 'Sana K.', role: 'HR Executive', active: true, states: ['Madhya Pradesh', 'Rajasthan', 'Gujarat'] },
      { team: 'Maintenance', person: 'Deepak R.', role: 'Maintenance Engineer', active: true, states: ['Haryana', 'Punjab'] },
      { team: 'Maintenance', person: 'Imran S.', role: 'Maintenance Engineer', active: true, states: ['Madhya Pradesh', 'Rajasthan'] },
      { team: 'Operations', person: 'Farhan A.', role: 'State head', active: true, state: 'Rajasthan', states: ['Rajasthan'] },
      { team: 'Operations', person: 'Jignesh P.', role: 'State head', active: true, state: 'Gujarat', states: ['Gujarat'] },
      { team: 'Operations', person: 'Vikram S.', role: 'State head', active: true, state: 'Madhya Pradesh', states: ['Madhya Pradesh'] },
      { team: 'Operations', person: 'Harpreet K.', role: 'State head', active: true, state: 'Punjab', states: ['Punjab'] },
      { team: 'Operations', person: 'Manoj T.', role: 'State head', active: true, state: 'Haryana', states: ['Haryana'] },
      { team: 'Operations', person: 'Srinivas R.', role: 'State head', active: true, state: 'Telangana', states: ['Telangana'] }
    ],
    goals: [
      { id: 'G-01', title: 'Move payroll to the new HR system', doneMeans: 'April payroll runs fully on the new system', target: '2027-04-01', owner: 'Kiran D.', area: 'Tech', priority: 'High', state: 'Active', states: ['Head office'] },
      { id: 'G-02', title: 'Start Madhya Pradesh operations', doneMeans: 'First shift running at the MP site', target: '2027-06-15', owner: 'Sunil P.', area: 'Operations', priority: 'High', state: 'Active', states: ['Madhya Pradesh'] },
      { id: 'G-03', title: 'Monsoon readiness for all lines', doneMeans: 'All lines pass the pre-monsoon check', target: '2027-06-30', owner: 'Ravi K.', area: 'Maintenance', priority: 'Medium', state: 'Active', states: ['Madhya Pradesh', 'Rajasthan', 'Gujarat'] },
      { id: 'G-04', title: 'ISO 9001 certification', doneMeans: 'Certificate issued by the audit body', target: '2027-07-31', owner: 'Meera J.', area: 'Compliance', priority: 'Medium', state: 'Active', states: ['Head office'] },
      { id: 'G-06', title: 'Acquire a running plant in Telangana', doneMeans: 'Purchase agreement signed and plant handed over', target: '2027-09-30', owner: 'Arjun M.', area: 'Operations', priority: 'High', state: 'Active', confidential: true, states: ['Telangana'] },
      { id: 'G-05', title: 'Renew the factory fire licence', doneMeans: 'Renewed licence on file', target: '2027-02-28', owner: 'Meera J.', area: 'Compliance', priority: 'High', state: 'Achieved', states: ['Head office'] }
    ],
    goalStates: [
      { goal: 'G-01', state: 'Head office', target: '2027-04-01' },
      { goal: 'G-02', state: 'Madhya Pradesh', target: '2027-06-15' },
      { goal: 'G-03', state: 'Madhya Pradesh', target: '2027-06-30' },
      { goal: 'G-03', state: 'Rajasthan', target: '2027-06-28' },
      { goal: 'G-03', state: 'Gujarat', target: '2027-06-30' },
      { goal: 'G-04', state: 'Head office', target: '2027-07-31' },
      { goal: 'G-05', state: 'Head office', target: '2027-02-28' },
      { goal: 'G-06', state: 'Telangana', target: '2027-09-30' }
    ],
    milestones: [
      M('M-001', 'G-01', 'Vendor chosen and approved', '2027-02-05'),
      M('M-002', 'G-01', 'System ready', '2027-03-13'),
      M('M-003', 'G-01', 'Live on the new system', '2027-04-01'),
      M('M-004', 'G-02', 'Equipment ordered', '2027-03-20'),
      M('M-005', 'G-02', 'Site and team ready', '2027-06-05'),
      M('M-006', 'G-02', 'First shift running', '2027-06-15'),
      M('M-007', 'G-03', 'Survey done', '2027-04-15'),
      M('M-008', 'G-03', 'Repairs done', '2027-05-31'),
      M('M-009', 'G-03', 'Ready for the monsoon', '2027-06-25'),
      M('M-010', 'G-04', 'Quality documents ready', '2027-04-05'),
      M('M-011', 'G-04', 'Internal audit closed', '2027-06-09'),
      M('M-012', 'G-04', 'Certified', '2027-07-20'),
      M('M-013', 'G-05', 'Licence renewed', '2027-02-28'),
      M('M-014', 'G-06', 'Due diligence done', '2027-06-30'),
      M('M-015', 'G-06', 'Deal signed', '2027-09-30')
    ],
    tasks: [
      // G-01 Payroll
      T('T-0011', 'G-01', 'M-001', 'Choose HR system vendor', 'Kiran D.', [], '2027-01-04', '2027-01-15', 'Done', { doneOn: '2027-01-14' }),
      T('T-0012', 'G-01', 'M-001', 'Finance approval for licences', 'Priya S.', ['T-0011'], '2027-01-16', '2027-01-29', 'Approved', x(AP, { doneOn: '2027-01-29' })),
      T('T-0013', 'G-01', 'M-001', 'Business Head approval', 'Arjun M.', ['T-0012'], '2027-01-30', '2027-02-05', 'Approved', x(AP, { doneOn: '2027-02-05' })),
      T('T-0014', 'G-01', 'M-002', 'Set up system and pay rules', 'Kiran D.', ['T-0013'], '2027-02-06', '2027-02-26', 'Done', { doneOn: '2027-02-26' }),
      T('T-0015', 'G-01', 'M-002', 'Export employee master data', 'Anita M.', [], '2027-02-08', '2027-02-19', 'Done', { doneOn: '2027-02-18' }),
      T('T-0016', 'G-01', 'M-002', 'Train HR team on the new system', 'Anita M.', ['T-0014'], '2027-02-27', '2027-03-05', 'Done', { doneOn: '2027-03-05' }),
      T('T-0017', 'G-01', 'M-002', 'Data migration test', 'Kiran D.', ['T-0014', 'T-0015'], '2027-02-27', '2027-03-13', 'Delayed',
        { revisedDue: '2027-03-31', statusSince: '2027-03-12', delayReason: 'Leave balances do not match for 40 employees', supportingTeams: ['HR'] }),
      T('T-0018', 'G-01', 'M-003', 'Parallel payroll run and go-live', 'Anita M.', ['T-0017', 'T-0016'], '2027-03-20', '2027-04-01', 'Not started',
        { revisedDue: '2027-04-10', remarks: 'Moved because the migration test slipped' }),
      // G-02 Madhya Pradesh
      T('T-0001', 'G-02', 'M-004', 'Identify machines needed', 'Sunil P.', [], '2027-01-15', '2027-01-31', 'Done', { doneOn: '2027-01-30' }),
      T('T-0002', 'G-02', 'M-004', 'Identify parts required', 'Ravi K.', ['T-0001'], '2027-02-01', '2027-02-15', 'Done', { doneOn: '2027-02-15' }),
      T('T-0003', 'G-02', 'M-004', 'Get vendor quotes', 'Ravi K.', ['T-0002'], '2027-02-16', '2027-02-28', 'Done', { doneOn: '2027-02-27' }),
      T('T-0004', 'G-02', 'M-004', 'Business Head approval for parts budget', 'Arjun M.', ['T-0003'], '2027-03-01', '2027-03-15', 'Waiting', x(AP, { statusSince: '2027-03-10', supportingTeams: ['Finance'] })),
      T('T-0005', 'G-02', 'M-004', 'Place parts order', 'Ravi K.', ['T-0004'], '2027-03-16', '2027-03-20', 'Not started'),
      T('T-0006', 'G-02', 'M-005', 'Parts delivered', 'Ravi K.', ['T-0005'], '2027-03-21', '2027-05-15', 'Not started', { supportingTeams: ['Operations'] }),
      T('T-0007', 'G-02', 'M-005', 'Install and test machines', 'Ravi K.', ['T-0006'], '2027-05-16', '2027-06-05', 'Not started'),
      T('T-0008', 'G-02', 'M-005', 'Hire and train site team', 'Anita M.', [], '2027-03-01', '2027-05-31', 'In progress'),
      T('T-0009', 'G-02', 'M-005', 'Factory licence', 'Meera J.', [], '2027-02-15', '2027-04-30', 'Blocked', { statusSince: '2027-03-13', delayReason: "Waiting for the state inspector's site visit",
        blockerType: 'External party', clearBy: 'State factory inspector', clearDate: '2027-03-17' }),
      T('T-0010', 'G-02', 'M-006', 'First shift goes live', 'Sunil P.', ['T-0007', 'T-0008', 'T-0009'], '2027-06-06', '2027-06-15', 'Not started'),
      // G-03 Monsoon readiness
      T('T-0021', 'G-03', 'M-007', 'Agree pre-monsoon checklist', 'Ravi K.', [], '2027-03-01', '2027-03-12', 'Done', { doneOn: '2027-03-11' }),
      T('T-0022', 'G-03', 'M-007', 'Roof and drainage survey', 'Ravi K.', ['T-0021'], '2027-03-15', '2027-04-15', 'In progress'),
      T('T-0023', 'G-03', 'M-008', 'Budget approval for repairs', 'Priya S.', ['T-0022'], '2027-04-16', '2027-05-11', 'Not started', AP),
      T('T-0024', 'G-03', 'M-008', 'Roof and drain repairs', 'Ravi K.', ['T-0023'], '2027-05-12', '2027-05-31', 'Not started'),
      T('T-0025', 'G-03', 'M-009', 'Backup power and pump check', 'Sunil P.', ['T-0021'], '2027-05-20', '2027-06-15', 'Not started'),
      T('T-0026', 'G-03', 'M-009', 'Final monsoon readiness check', 'Ravi K.', ['T-0024', 'T-0025'], '2027-06-16', '2027-06-25', 'Not started'),
      // repeated in each state: one linked copy per plant
      T('T-0027', 'G-03', 'M-008', 'Clear the plant storm drains', 'Vikram S.', ['T-0022'], '2027-04-20', '2027-05-20', 'Not started', { states: ['Madhya Pradesh'], group: 'R-001' }),
      T('T-0028', 'G-03', 'M-008', 'Clear the plant storm drains', 'Farhan A.', ['T-0022'], '2027-04-20', '2027-05-10', 'Not started', { states: ['Rajasthan'], group: 'R-001' }),
      T('T-0029', 'G-03', 'M-008', 'Clear the plant storm drains', 'Jignesh P.', [], '2027-03-01', '2027-03-15', 'Done', { states: ['Gujarat'], group: 'R-001', doneOn: '2027-03-12' }),
      // G-04 ISO 9001
      T('T-0031', 'G-04', 'M-010', 'Appoint ISO consultant', 'Meera J.', [], '2027-02-15', '2027-03-01', 'Done', { doneOn: '2027-02-26' }),
      T('T-0032', 'G-04', 'M-010', 'Gap assessment', 'Meera J.', ['T-0031'], '2027-03-02', '2027-03-15', 'Done', { doneOn: '2027-03-15' }),
      T('T-0033', 'G-04', 'M-010', 'Write quality manual and procedures', 'Meera J.', ['T-0032'], '2027-03-16', '2027-04-05', 'In progress', { supportingTeams: ['Operations', 'Maintenance'] }),
      T('T-0034', 'G-04', 'M-011', 'Internal audit', 'Meera J.', ['T-0033'], '2027-04-06', '2027-04-30', 'Not started'),
      T('T-0035', 'G-04', 'M-011', 'Fix audit findings', 'Sunil P.', ['T-0034'], '2027-05-01', '2027-05-21', 'Not started'),
      T('T-0036', 'G-04', 'M-011', 'Management review sign-off', 'Arjun M.', ['T-0035'], '2027-05-22', '2027-06-09', 'Not started', AP),
      T('T-0037', 'G-04', 'M-012', 'Book the certification body', 'Priya S.', ['T-0032'], '2027-05-01', '2027-05-15', 'Not started'),
      T('T-0038', 'G-04', 'M-012', 'Stage 1 audit', 'Meera J.', ['T-0036', 'T-0037'], '2027-07-01', '2027-07-14', 'Not started'),
      T('T-0039', 'G-04', 'M-012', 'Stage 2 audit and certificate', 'Meera J.', ['T-0038'], '2027-07-15', '2027-07-20', 'Not started'),
      // G-05 (achieved)
      T('T-0041', 'G-05', 'M-013', 'Fire safety inspection', 'Ravi K.', [], '2027-01-10', '2027-02-10', 'Done', { doneOn: '2027-02-08' }),
      T('T-0042', 'G-05', 'M-013', 'Submit renewal and pay fee', 'Meera J.', ['T-0041'], '2027-02-11', '2027-02-28', 'Done', { doneOn: '2027-02-24' }),
      // G-06 (confidential): an approval chain waiting on the valuation
      T('T-0051', 'G-06', 'M-014', 'Shortlist plants for sale', 'Sunil P.', [], '2027-02-15', '2027-03-05', 'Done', { doneOn: '2027-03-04' }),
      T('T-0052', 'G-06', 'M-014', 'Valuation and due diligence', 'Priya S.', ['T-0051'], '2027-03-06', '2027-05-31', 'In progress'),
      T('T-0053', 'G-06', 'M-014', 'Head office approval: Plant acquisition', 'Rohit V.', ['T-0052'], '2027-06-01', '2027-06-10', 'Not started', AP),
      T('T-0054', 'G-06', 'M-014', 'Business Head approval: Plant acquisition', 'Arjun M.', ['T-0053'], '2027-06-11', '2027-06-20', 'Not started', AP),
      T('T-0055', 'G-06', 'M-014', 'Finance approval: Plant acquisition', 'Priya S.', ['T-0054'], '2027-06-21', '2027-06-30', 'Not started', AP),
      T('T-0056', 'G-06', 'M-015', 'Sign the purchase agreement', 'Arjun M.', ['T-0055'], '2027-07-01', '2027-09-15', 'Not started')
    ],
    updates: [
      U('U-00001', '2027-03-10 11:20', 'Ravi K.', 'G-02', 'T-0004', 'Set "Business Head approval for parts budget" to Waiting. Quotes from three vendors attached in the shared drive.'),
      U('U-00002', '2027-03-12 16:05', 'Kiran D.', 'G-01', 'T-0017', 'Set "Data migration test" to Delayed, new date 31 Mar 2027. Reason: Leave balances do not match for 40 employees'),
      U('U-00003', '2027-03-13 10:40', 'Meera J.', 'G-02', 'T-0009', "Set \"Factory licence\" to Blocked. Waiting for the state inspector's site visit"),
      U('U-00004', '2027-03-15 18:10', 'Meera J.', 'G-04', 'T-0032', 'Set "Gap assessment" to Done'),
      U('U-00005', '2027-03-17 09:30', 'Dinesh Y.', 'G-02', 'T-0009', 'Asked the Collector\'s office for an inspection date. Follow up on Monday.'),
      U('U-00006', '2027-03-18 15:45', 'Anita M.', 'G-02', 'T-0008', '12 of 30 operators hired. Training starts 5 April.'),
      U('U-00007', '2027-03-18 17:20', 'Arjun M.', 'G-06', 'T-0052', 'Seller shared three years of accounts. Valuation team starts Monday.')
    ]
  };
})();
// Sample file links (made-up addresses) on one goal, one milestone and two tasks
(function (d) {
  var set = function (rows, id, url) { rows.forEach(function (r) { if (r.id === id) r.link = url; }); };
  set(d.goals, 'G-02', 'https://docs.google.com/spreadsheets/d/sample-mp-operations-plan/edit');
  set(d.milestones, 'M-004', 'https://company.sharepoint.com/:x:/s/ops/sample-equipment-orders.xlsx');
  set(d.tasks, 'T-0008', 'https://docs.google.com/spreadsheets/d/sample-mp-hiring-tracker/edit');
  set(d.tasks, 'T-0009', 'https://drive.google.com/file/d/sample-inspection-letter/view');
})(SAMPLE_DATA);
if (typeof module !== 'undefined') module.exports = { SAMPLE_DATA: SAMPLE_DATA, SAMPLE_TODAY: SAMPLE_TODAY };
