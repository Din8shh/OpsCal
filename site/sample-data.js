/* Sample data from the spec, shown when the site is not yet connected to the Google Sheet. "Today" is 19-Mar-2027. */
var SAMPLE_TODAY = '2027-03-19';
var SAMPLE_DATA = (function () {
  function T(id, goal, title, category, team, owner, dependsOn, start, end, due, status, extra) {
    var t = { id: id, goal: goal, title: title, milestone: false, category: category, team: team, owner: owner,
      supportingTeams: [], dependsOn: dependsOn, start: start, end: end, due: due, revisedDue: '', status: status,
      delayReason: '', remarks: '', doneOn: '' };
    for (var k in (extra || {})) t[k] = extra[k];
    return t;
  }
  var M = { milestone: true };
  function x(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (var j in (b || {})) o[j] = b[j]; return o; }
  return {
    settings: { dueSoonDays: 7 },
    people: [
      { team: 'Maintenance', person: 'Ravi K.', role: 'Maintenance Lead', active: true },
      { team: 'Operations', person: 'Sunil P.', role: 'Operations Manager', active: true },
      { team: 'HR', person: 'Anita M.', role: 'HR Manager', active: true },
      { team: 'Finance', person: 'Priya S.', role: 'Finance Manager', active: true },
      { team: 'Compliance', person: 'Meera J.', role: 'Compliance Officer', active: true },
      { team: 'Tech', person: 'Kiran D.', role: 'IT Lead', active: true },
      { team: 'Marketing', person: 'Neha R.', role: 'Marketing Lead', active: true },
      { team: 'Business Head', person: 'Arjun M.', role: 'Business Head', active: true }
    ],
    goals: [
      { id: 'G-01', title: 'Move payroll to the new HR system', doneMeans: 'April payroll runs fully on the new system', target: '2027-04-01', owner: 'Kiran D.', state: 'Active' },
      { id: 'G-02', title: 'Start Madhya Pradesh operations', doneMeans: 'First shift running at the MP site', target: '2027-06-15', owner: 'Sunil P.', state: 'Active' },
      { id: 'G-03', title: 'Monsoon readiness for all lines', doneMeans: 'All lines pass the pre-monsoon check', target: '2027-06-30', owner: 'Ravi K.', state: 'Active' },
      { id: 'G-04', title: 'ISO 9001 certification', doneMeans: 'Certificate issued by the audit body', target: '2027-07-31', owner: 'Meera J.', state: 'Active' }
    ],
    tasks: [
      // G-02 Madhya Pradesh: the spec's worked example
      T('T-0001', 'G-02', 'Identify machines needed', 'Operations', 'Operations', 'Sunil P.', [], '2027-01-15', '2027-01-30', '2027-01-31', 'Done', { doneOn: '2027-01-30' }),
      T('T-0002', 'G-02', 'Identify parts required', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0001'], '2027-02-01', '2027-02-14', '2027-02-15', 'Done', { doneOn: '2027-02-15' }),
      T('T-0003', 'G-02', 'Get vendor quotes', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0002'], '2027-02-16', '2027-02-27', '2027-02-28', 'Done', { doneOn: '2027-02-27' }),
      T('T-0004', 'G-02', 'Business Head approval', 'Finance', 'Business Head', 'Arjun M.', ['T-0003'], '2027-03-01', '2027-03-10', '2027-03-15', 'In progress', x(M, { supportingTeams: ['Maintenance'] })),
      T('T-0005', 'G-02', 'Place parts order', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0004'], '2027-03-16', '2027-03-19', '2027-03-20', 'Not started'),
      T('T-0006', 'G-02', 'Parts delivered', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0005'], '2027-03-21', '2027-05-14', '2027-05-15', 'Not started', { supportingTeams: ['Operations'] }),
      T('T-0007', 'G-02', 'Install and test machines', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0006'], '2027-05-16', '2027-06-04', '2027-06-05', 'Not started', M),
      T('T-0008', 'G-02', 'Hire and train site team', 'HR', 'HR', 'Anita M.', [], '2027-03-01', '2027-05-30', '2027-05-31', 'In progress'),
      T('T-0009', 'G-02', 'Site licences', 'Compliance', 'Compliance', 'Meera J.', [], '2027-02-15', '2027-04-28', '2027-04-30', 'In progress'),
      T('T-0010', 'G-02', 'Go-live: first shift', 'Operations', 'Operations', 'Sunil P.', ['T-0007', 'T-0008', 'T-0009'], '2027-06-06', '2027-06-14', '2027-06-15', 'Not started', M),
      // G-01 Payroll
      T('T-0011', 'G-01', 'Choose HR system vendor', 'Tech', 'Tech', 'Kiran D.', [], '2027-01-04', '2027-01-14', '2027-01-15', 'Done', { doneOn: '2027-01-14' }),
      T('T-0012', 'G-01', 'Finance approval for licences', 'Finance', 'Finance', 'Priya S.', ['T-0011'], '2027-01-16', '2027-01-28', '2027-01-29', 'Done', { doneOn: '2027-01-29' }),
      T('T-0013', 'G-01', 'Business Head approval', 'Finance', 'Business Head', 'Arjun M.', ['T-0012'], '2027-01-30', '2027-02-04', '2027-02-05', 'Done', x(M, { doneOn: '2027-02-05' })),
      T('T-0014', 'G-01', 'Set up system and pay rules', 'Tech', 'Tech', 'Kiran D.', ['T-0013'], '2027-02-06', '2027-02-25', '2027-02-26', 'Done', { doneOn: '2027-02-26' }),
      T('T-0015', 'G-01', 'Export employee master data', 'HR', 'HR', 'Anita M.', [], '2027-02-08', '2027-02-18', '2027-02-19', 'Done', { doneOn: '2027-02-18' }),
      T('T-0016', 'G-01', 'Train HR team on new system', 'HR', 'HR', 'Anita M.', ['T-0014'], '2027-02-27', '2027-03-04', '2027-03-05', 'Done', { doneOn: '2027-03-05' }),
      T('T-0017', 'G-01', 'Data migration test', 'Tech', 'Tech', 'Kiran D.', ['T-0014', 'T-0015'], '2027-02-27', '2027-03-12', '2027-03-13', 'Delayed',
        x(M, { revisedDue: '2027-03-31', delayReason: 'Leave balances do not match for 40 employees', supportingTeams: ['HR'] })),
      T('T-0018', 'G-01', 'Parallel payroll run and go-live', 'HR', 'HR', 'Anita M.', ['T-0017', 'T-0016'], '2027-03-20', '2027-03-31', '2027-04-01', 'Not started',
        x(M, { revisedDue: '2027-04-10', remarks: 'Moved because the migration test slipped' })),
      // G-03 Monsoon readiness
      T('T-0021', 'G-03', 'Agree pre-monsoon checklist', 'Maintenance', 'Maintenance', 'Ravi K.', [], '2027-03-01', '2027-03-10', '2027-03-12', 'Done', { doneOn: '2027-03-11' }),
      T('T-0022', 'G-03', 'Roof and drainage survey', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0021'], '2027-03-15', '2027-04-14', '2027-04-15', 'In progress', M),
      T('T-0023', 'G-03', 'Budget approval for repairs', 'Finance', 'Finance', 'Priya S.', ['T-0022'], '2027-04-16', '2027-05-10', '2027-05-11', 'Not started'),
      T('T-0024', 'G-03', 'Roof and drain repairs', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0023'], '2027-05-12', '2027-05-30', '2027-05-31', 'Not started'),
      T('T-0025', 'G-03', 'Backup power and pump check', 'Operations', 'Operations', 'Sunil P.', ['T-0021'], '2027-05-20', '2027-06-14', '2027-06-15', 'Not started'),
      T('T-0026', 'G-03', 'Final monsoon readiness check', 'Maintenance', 'Maintenance', 'Ravi K.', ['T-0024', 'T-0025'], '2027-06-16', '2027-06-24', '2027-06-25', 'Not started', M),
      // G-04 ISO 9001
      T('T-0031', 'G-04', 'Appoint ISO consultant', 'Compliance', 'Compliance', 'Meera J.', [], '2027-02-15', '2027-02-28', '2027-03-01', 'Done', { doneOn: '2027-02-26' }),
      T('T-0032', 'G-04', 'Gap assessment', 'Compliance', 'Compliance', 'Meera J.', ['T-0031'], '2027-03-02', '2027-03-14', '2027-03-15', 'Done', { doneOn: '2027-03-15' }),
      T('T-0033', 'G-04', 'Write quality manual and procedures', 'Compliance', 'Compliance', 'Meera J.', ['T-0032'], '2027-03-16', '2027-04-04', '2027-04-05', 'In progress', { supportingTeams: ['Operations', 'Maintenance'] }),
      T('T-0034', 'G-04', 'Internal audit', 'Compliance', 'Compliance', 'Meera J.', ['T-0033'], '2027-04-06', '2027-04-29', '2027-04-30', 'Not started', M),
      T('T-0035', 'G-04', 'Fix audit findings', 'Operations', 'Operations', 'Sunil P.', ['T-0034'], '2027-05-01', '2027-05-20', '2027-05-21', 'Not started'),
      T('T-0036', 'G-04', 'Management review', 'Compliance', 'Business Head', 'Arjun M.', ['T-0035'], '2027-05-22', '2027-06-08', '2027-06-09', 'Not started'),
      T('T-0037', 'G-04', 'Book certification body', 'Finance', 'Finance', 'Priya S.', ['T-0032'], '2027-05-01', '2027-05-14', '2027-05-15', 'Not started'),
      T('T-0038', 'G-04', 'Stage 1 audit', 'Compliance', 'Compliance', 'Meera J.', ['T-0036', 'T-0037'], '2027-07-01', '2027-07-13', '2027-07-14', 'Not started'),
      T('T-0039', 'G-04', 'Stage 2 audit and certificate', 'Compliance', 'Compliance', 'Meera J.', ['T-0038'], '2027-07-15', '2027-07-19', '2027-07-20', 'Not started', M)
    ]
  };
})();
if (typeof module !== 'undefined') module.exports = { SAMPLE_DATA: SAMPLE_DATA, SAMPLE_TODAY: SAMPLE_TODAY };
