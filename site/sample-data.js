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
      { id: 'G-07', title: 'Roll out GPS trackers in every depot', doneMeans: 'Every depot vehicle shows live on the control room map', target: '2027-08-31', owner: 'Kiran D.', area: 'Tech', priority: 'Medium', state: 'Active', start: '2027-01-10',
        states: ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan'] },
      { id: 'G-08', title: 'File the quarterly statutory returns', doneMeans: 'All Q4 returns filed and acknowledged', target: '2027-04-15', owner: 'Priya S.', area: 'Finance', priority: 'High', state: 'Active', start: '2027-03-01', states: ['Head office'] },
      { id: 'G-09', title: 'Open the Pune warehouse', doneMeans: 'First dispatch leaves the Pune warehouse', target: '2027-11-30', owner: 'Sunil P.', area: 'Operations', priority: 'High', state: 'Active', start: '2027-02-01', states: ['Maharashtra', 'Head office'] },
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
      { goal: 'G-06', state: 'Telangana', target: '2027-09-30' },
      { goal: 'G-07', state: 'Andhra Pradesh', target: '2027-08-31' }, { goal: 'G-07', state: 'Gujarat', target: '2027-08-31' },
      { goal: 'G-07', state: 'Haryana', target: '2027-08-31' }, { goal: 'G-07', state: 'Karnataka', target: '2027-08-31' },
      { goal: 'G-07', state: 'Madhya Pradesh', target: '2027-08-31' }, { goal: 'G-07', state: 'Maharashtra', target: '2027-08-31' },
      { goal: 'G-07', state: 'Punjab', target: '2027-08-31' }, { goal: 'G-07', state: 'Rajasthan', target: '2027-08-31' },
      { goal: 'G-08', state: 'Head office', target: '2027-04-15' },
      { goal: 'G-09', state: 'Maharashtra', target: '2027-11-30' }, { goal: 'G-09', state: 'Head office', target: '2027-11-30' }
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
      M('M-015', 'G-06', 'Deal signed', '2027-09-30'),
      M('M-016', 'G-07', 'Vendor picked', '2027-02-15'),
      M('M-017', 'G-07', 'Pilot depots fitted', '2027-04-15'),
      M('M-018', 'G-07', 'All depots fitted', '2027-07-15'),
      M('M-019', 'G-07', 'Live in the control room', '2027-08-31'),
      M('M-020', 'G-08', 'Returns filed', '2027-04-10'),
      M('M-021', 'G-08', 'Acknowledgements on file', '2027-04-15'),
      M('M-022', 'G-09', 'Site shortlisted', '2027-02-20'),
      M('M-023', 'G-09', 'Lease approved', '2027-03-31'),
      M('M-024', 'G-09', 'Lease signed', '2027-04-30'),
      M('M-025', 'G-09', 'Fit-out done', '2027-07-31'),
      M('M-026', 'G-09', 'Team hired', '2027-09-15'),
      M('M-027', 'G-09', 'Systems live', '2027-10-31'),
      M('M-028', 'G-09', 'First dispatch', '2027-11-30')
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
      T('T-0056', 'G-06', 'M-015', 'Sign the purchase agreement', 'Arjun M.', ['T-0055'], '2027-07-01', '2027-09-15', 'Not started'),
      // G-07 GPS trackers: one shared step, then a copy per state, so states sit on different steps
      T('T-0061', 'G-07', 'M-016', 'Pick the GPS vendor', 'Kiran D.', [], '2027-01-10', '2027-02-10', 'Done', { doneOn: '2027-02-09' }),
      T('T-0062', 'G-07', 'M-016', 'Finance approval for trackers', 'Priya S.', ['T-0061'], '2027-02-10', '2027-02-15', 'Approved', x(AP, { doneOn: '2027-02-15' })),
      T('T-0063', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Sunil P.', ['T-0062'], '2027-02-16', '2027-04-15', 'Done', { states: ['Andhra Pradesh'], group: 'R-002', doneOn: '2027-03-10' }),
      T('T-0064', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Jignesh P.', ['T-0062'], '2027-02-16', '2027-04-15', 'Done', { states: ['Gujarat'], group: 'R-002', doneOn: '2027-03-05' }),
      T('T-0065', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Manoj T.', ['T-0062'], '2027-02-16', '2027-04-15', 'In progress', { states: ['Haryana'], group: 'R-002' }),
      T('T-0066', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Sunil P.', ['T-0062'], '2027-02-16', '2027-03-01', 'Done', { states: ['Karnataka'], group: 'R-002', doneOn: '2027-03-01' }),
      T('T-0067', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Vikram S.', ['T-0062'], '2027-02-16', '2027-04-15', 'Blocked', { states: ['Madhya Pradesh'], group: 'R-002', statusSince: '2027-03-12',
        delayReason: 'Depot power points are not ready', blockerType: 'Another team', clearBy: 'Maintenance', clearDate: '2027-03-24' }),
      T('T-0068', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Sunil P.', ['T-0062'], '2027-02-16', '2027-03-15', 'In progress', { states: ['Maharashtra'], group: 'R-002' }),
      T('T-0069', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Harpreet K.', ['T-0062'], '2027-02-16', '2027-04-15', 'Done', { states: ['Punjab'], group: 'R-002', doneOn: '2027-03-08' }),
      T('T-0070', 'G-07', 'M-017', 'Fit trackers at the pilot depots', 'Farhan A.', ['T-0062'], '2027-02-16', '2027-04-10', 'In progress', { states: ['Rajasthan'], group: 'R-002' }),
      T('T-0071', 'G-07', 'M-018', 'Fit trackers at every depot', 'Sunil P.', ['T-0063'], '2027-03-11', '2027-07-15', 'In progress', { states: ['Andhra Pradesh'], group: 'R-003' }),
      T('T-0072', 'G-07', 'M-018', 'Fit trackers at every depot', 'Jignesh P.', ['T-0064'], '2027-03-06', '2027-07-15', 'In progress', { states: ['Gujarat'], group: 'R-003' }),
      T('T-0073', 'G-07', 'M-018', 'Fit trackers at every depot', 'Sunil P.', ['T-0066'], '2027-03-02', '2027-03-15', 'Done', { states: ['Karnataka'], group: 'R-003', doneOn: '2027-03-15' }),
      T('T-0074', 'G-07', 'M-018', 'Fit trackers at every depot', 'Harpreet K.', ['T-0069'], '2027-03-09', '2027-07-15', 'In progress', { states: ['Punjab'], group: 'R-003' }),
      T('T-0075', 'G-07', 'M-018', 'Fit trackers at every depot', 'Manoj T.', ['T-0065'], '2027-04-16', '2027-07-15', 'Not started', { states: ['Haryana', 'Madhya Pradesh', 'Maharashtra', 'Rajasthan'] }),
      T('T-0076', 'G-07', 'M-019', 'Switch the state to live tracking', 'Sunil P.', ['T-0073'], '2027-03-16', '2027-03-18', 'Done', { states: ['Karnataka'], group: 'R-004', doneOn: '2027-03-18' }),
      T('T-0077', 'G-07', 'M-019', 'Switch every other state to live tracking', 'Kiran D.', ['T-0071', 'T-0072', 'T-0074', 'T-0075'], '2027-07-16', '2027-08-31', 'Not started',
        { states: ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan'] }),
      // G-08 quarterly returns: a short two-step goal
      T('T-0081', 'G-08', 'M-020', 'Collect sales data from every state', 'Priya S.', [], '2027-03-01', '2027-03-25', 'In progress'),
      T('T-0082', 'G-08', 'M-020', 'File GST and TDS returns', 'Amit G.', ['T-0081'], '2027-03-26', '2027-04-10', 'Not started'),
      T('T-0083', 'G-08', 'M-021', 'Save the acknowledgements', 'Priya S.', ['T-0082'], '2027-04-11', '2027-04-15', 'Not started'),
      // G-09 Pune warehouse: seven steps; Head office's approval has waited 7 days
      T('T-0091', 'G-09', 'M-022', 'Shortlist three sites', 'Sunil P.', [], '2027-02-01', '2027-02-20', 'Done', { states: ['Maharashtra'], doneOn: '2027-02-18' }),
      T('T-0092', 'G-09', 'M-023', 'Head office approval: Pune lease', 'Rohit V.', ['T-0091'], '2027-02-21', '2027-03-31', 'Waiting', x(AP, { states: ['Head office'], statusSince: '2027-03-12' })),
      T('T-0093', 'G-09', 'M-023', 'Business Head approval: Pune lease', 'Arjun M.', ['T-0092'], '2027-03-21', '2027-03-31', 'Not started', x(AP, { states: ['Head office'] })),
      T('T-0094', 'G-09', 'M-024', 'Sign the lease', 'Sunil P.', ['T-0093'], '2027-04-01', '2027-04-30', 'Not started', { states: ['Maharashtra'] }),
      T('T-0095', 'G-09', 'M-025', 'Racking and fit-out', 'Ravi K.', ['T-0094'], '2027-05-01', '2027-07-31', 'Not started', { states: ['Maharashtra'] }),
      T('T-0096', 'G-09', 'M-026', 'Hire the warehouse team', 'Anita M.', ['T-0094'], '2027-06-01', '2027-09-15', 'Not started', { states: ['Maharashtra'] }),
      T('T-0097', 'G-09', 'M-027', 'Set up the warehouse system', 'Kiran D.', ['T-0094'], '2027-08-01', '2027-10-31', 'Not started', { states: ['Head office'] }),
      T('T-0098', 'G-09', 'M-028', 'First dispatch from Pune', 'Sunil P.', ['T-0095', 'T-0096', 'T-0097'], '2027-11-01', '2027-11-30', 'Not started', { states: ['Maharashtra'] })
    ],
    updates: [
      U('U-00001', '2027-03-10 11:20', 'Ravi K.', 'G-02', 'T-0004', 'Set "Business Head approval for parts budget" to Waiting. Quotes from three vendors attached in the shared drive.'),
      U('U-00002', '2027-03-12 16:05', 'Kiran D.', 'G-01', 'T-0017', 'Set "Data migration test" to Delayed, new date 31 Mar 2027. Reason: Leave balances do not match for 40 employees'),
      U('U-00003', '2027-03-13 10:40', 'Meera J.', 'G-02', 'T-0009', "Set \"Factory licence\" to Blocked. Waiting for the state inspector's site visit"),
      U('U-00004', '2027-03-15 18:10', 'Meera J.', 'G-04', 'T-0032', 'Set "Gap assessment" to Done'),
      U('U-00005', '2027-03-17 09:30', 'Dinesh Y.', 'G-02', 'T-0009', 'Asked the Collector\'s office for an inspection date. Follow up on Monday.'),
      U('U-00006', '2027-03-18 15:45', 'Anita M.', 'G-02', 'T-0008', '12 of 30 operators hired. Training starts 5 April.'),
      U('U-00007', '2027-03-18 17:20', 'Arjun M.', 'G-06', 'T-0052', 'Seller shared three years of accounts. Valuation team starts Monday.'),
      U('U-00008', '2027-03-16 12:05', 'Manoj T.', 'G-07', 'T-0065', 'Half the pilot vehicles in Haryana are fitted. The rest by 10 April.'),
      U('U-00009', '2027-03-18 11:30', 'Rohit V.', 'G-09', 'T-0092', 'Lease papers are with legal for review.')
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
// The operations calendar (the Calendar page): made-up seasons, dates, machine counts and lead times, not real ones
(function (d) {
  function rows(keys, list) { return list.map(function (r) { var o = {}; keys.forEach(function (k, i) { o[k] = r[i] === undefined ? '' : r[i]; }); return o; }); }
  d.seasons = rows(["id", "name", "short", "ready", "end", "rate", "apprDays", "orderDays", "vendorDays", "spareDays", "updated"], [
    ["kharif","Kharif 2027","Kharif","2027-05-31","2027-08-28",undefined,6,3,18,5,"2027-03-18"],
    ["rabi","Rabi 2027","Rabi","2027-10-13","2027-12-29",undefined,6,3,18,5,"2027-03-18"]
  ]);
  d.seasonStates = rows(["season", "state", "machines", "tech", "fromRJ"], [
    ["kharif","Madhya Pradesh",360],
    ["kharif","Haryana",130],
    ["kharif","Punjab",90],
    ["kharif","Rajasthan",120],
    ["rabi","Punjab",90],
    ["rabi","Haryana",130],
    ["rabi","Rajasthan",120]
  ]);
  d.seasonSteps = rows(["season", "state", "step", "origFrom", "origTo", "from", "to", "started", "bh", "done", "expected"], [
    ["kharif","Madhya Pradesh","Parts estimate","2027-02-04","2027-02-25","2027-02-04","2027-02-25",undefined,undefined,"2027-02-24"],
    ["kharif","Madhya Pradesh","Approval","2027-02-26","2027-03-04","2027-02-26","2027-03-04",undefined,"2027-03-08"],
    ["kharif","Madhya Pradesh","Order parts","2027-03-05","2027-03-08","2027-03-05","2027-03-08"],
    ["kharif","Madhya Pradesh","Parts arrive","2027-03-09","2027-03-26","2027-03-09","2027-03-26"],
    ["kharif","Madhya Pradesh","OSM","2027-04-12","2027-05-24","2027-04-12","2027-05-24"],
    ["kharif","Haryana","Parts estimate","2027-02-04","2027-02-25","2027-02-04","2027-02-25",undefined,undefined,"2027-02-24"],
    ["kharif","Haryana","Approval","2027-02-26","2027-03-04","2027-02-26","2027-03-04",undefined,"2027-03-01","2027-03-03"],
    ["kharif","Haryana","Order parts","2027-03-05","2027-03-08","2027-03-05","2027-03-08",undefined,undefined,"2027-03-06"],
    ["kharif","Haryana","Parts arrive","2027-03-09","2027-03-26","2027-03-09","2027-03-26"],
    ["kharif","Haryana","OSM","2027-04-12","2027-05-24","2027-04-12","2027-05-24"],
    ["kharif","Punjab","Parts estimate","2027-02-04","2027-02-25","2027-02-04","2027-02-25",undefined,undefined,"2027-02-23"],
    ["kharif","Punjab","Approval","2027-02-26","2027-03-04","2027-02-26","2027-03-04",undefined,"2027-02-28","2027-03-02"],
    ["kharif","Punjab","Order parts","2027-03-05","2027-03-08","2027-03-05","2027-03-08",undefined,undefined,"2027-03-05"],
    ["kharif","Punjab","Parts arrive","2027-03-09","2027-03-26","2027-03-09","2027-03-26",undefined,undefined,"2027-03-18"],
    ["kharif","Punjab","OSM","2027-04-12","2027-05-24","2027-04-12","2027-05-24"],
    ["kharif","Rajasthan","Parts estimate","2027-02-04","2027-02-25","2027-02-04","2027-02-25",undefined,undefined,"2027-02-25"],
    ["kharif","Rajasthan","Approval","2027-02-26","2027-03-04","2027-02-26","2027-03-04",undefined,"2027-03-02","2027-03-10"],
    ["kharif","Rajasthan","Order parts","2027-03-05","2027-03-08","2027-03-05","2027-03-08",undefined,undefined,"2027-03-12"],
    ["kharif","Rajasthan","Parts arrive","2027-03-09","2027-03-26","2027-03-09","2027-03-26",undefined,undefined,undefined,"2027-04-14"],
    ["kharif","Rajasthan","OSM","2027-04-12","2027-05-24","2027-04-12","2027-05-24"],
    ["rabi","Punjab","Parts estimate","2027-07-29","2027-08-07","2027-07-29","2027-08-07"],
    ["rabi","Punjab","Approval","2027-08-08","2027-08-14","2027-08-08","2027-08-14"],
    ["rabi","Punjab","Order parts","2027-08-15","2027-08-18","2027-08-15","2027-08-18"],
    ["rabi","Punjab","Parts arrive","2027-08-19","2027-09-05","2027-08-19","2027-09-05"],
    ["rabi","Punjab","OSM","2027-09-15","2027-10-07","2027-09-15","2027-10-07"],
    ["rabi","Haryana","Parts estimate","2027-07-29","2027-08-07","2027-07-29","2027-08-07"],
    ["rabi","Haryana","Approval","2027-08-08","2027-08-14","2027-08-08","2027-08-14"],
    ["rabi","Haryana","Order parts","2027-08-15","2027-08-18","2027-08-15","2027-08-18"],
    ["rabi","Haryana","Parts arrive","2027-08-19","2027-09-05","2027-08-19","2027-09-05"],
    ["rabi","Haryana","OSM","2027-09-15","2027-10-07","2027-09-15","2027-10-07"],
    ["rabi","Rajasthan","Move to Punjab and Haryana","2027-08-30","2027-09-11","2027-08-30","2027-09-11"],
    ["kharif","Madhya Pradesh","Leave parking"],
    ["rabi","Rajasthan","Go home"]
  ]);
  d.osmCounts = rows(["season", "state", "on", "machinesDone"], [
  ]);
  d.planChanges = rows(["id", "on", "what", "now", "was", "why", "by"], [
  ]);
  d.calItems = rows(["id", "title", "from", "to", "where", "rep", "person"], [
    ["I-001","Fleet review call","2027-03-26",undefined,"All 4 states","Every month","Strategy team"],
    ["I-002","Safety refresher for technicians","2027-04-06","2027-04-07","Head office","Does not repeat","Training team"]
  ]);
})(SAMPLE_DATA);
if (typeof module !== 'undefined') module.exports = { SAMPLE_DATA: SAMPLE_DATA, SAMPLE_TODAY: SAMPLE_TODAY };
