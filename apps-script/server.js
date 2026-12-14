/* ============================================================================
   Goal Tracker: Google Apps Script service.
   1. Change the two codes below.
   2. Run "setup" once (Run button at the top).
   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
   The codes are copied into Script Properties by setup and are never stored in the Sheet.
   ========================================================================== */
var VIEW_CODE = 'change-me-view';      // everyone types this once per device to open the website
var EDIT_PASSCODE = 'change-me-edit';  // only the strategy team: unlocks Edit mode

var STATUSES = ['Not started', 'In progress', 'Done', 'Delayed', 'Blocked'];
var STATES = ['Active', 'Achieved', 'On hold', 'Dropped'];
var DEFAULT_CATEGORIES = ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'];
var DEFAULT_TEAMS = ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy'];

var TABLES = {
  Goals: { cols: ['Goal ID', 'Goal', 'Done means', 'Target date', 'Goal owner', 'State',
                  'Health', 'Progress', 'Days left', 'Planned finish', 'Days to spare', 'Biggest holdup', 'Last updated'],
           keys: ['id', 'title', 'doneMeans', 'target', 'owner', 'state',
                  'health', 'progress', 'daysLeft', 'plannedFinish', 'daysToSpare', 'holdup', 'lastUpdated'],
           dates: ['target', 'plannedFinish', 'lastUpdated'] },
  Tasks: { cols: ['Task ID', 'Goal', 'Task', 'Milestone', 'Category', 'Owning team', 'Owner', 'Supporting teams', 'Depends on',
                  'Start date', 'End date', 'Due date', 'Revised due date', 'Status', 'Delay reason', 'Remarks', 'Done on',
                  'Delayed by (days)', 'Waiting on', 'Pending', 'Critical path', 'Last updated'],
           keys: ['id', 'goal', 'title', 'milestone', 'category', 'team', 'owner', 'supportingTeams', 'dependsOn',
                  'start', 'end', 'due', 'revisedDue', 'status', 'delayReason', 'remarks', 'doneOn',
                  'delayedBy', 'waitingOn', 'pending', 'critical', 'lastUpdated'],
           dates: ['start', 'end', 'due', 'revisedDue', 'doneOn', 'lastUpdated'],
           lists: ['supportingTeams', 'dependsOn'] },
  'Teams & People': { cols: ['Team', 'Person', 'Role', 'Active'], keys: ['team', 'person', 'role', 'active'], dates: [] }
};
var AUTO = { Goals: ['health', 'progress', 'daysLeft', 'plannedFinish', 'daysToSpare', 'holdup'],
             Tasks: ['delayedBy', 'waitingOn', 'pending', 'critical'] };

// ---------------------------------------------------------------- setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var cols = TABLES[name].cols;
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  var st = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (st.getLastRow() === 0) {
    st.getRange(1, 1, 5, 2).setValues([
      ['Setting', 'Value'],
      ['Due soon window (days)', 7],
      ['Categories', DEFAULT_CATEGORIES.join(', ')],
      ['Teams', DEFAULT_TEAMS.join(', ')],
      ['Statuses', STATUSES.join(', ')]
    ]);
    st.getRange(1, 1, 1, 2).setFontWeight('bold');
    st.setFrozenRows(1);
  }
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  // Codes left as 'change-me-...' are not stored, so blanking them after setup keeps the stored ones.
  var props = PropertiesService.getScriptProperties();
  if (VIEW_CODE.indexOf('change-me') !== 0) props.setProperty('VIEW_CODE', VIEW_CODE);
  if (EDIT_PASSCODE.indexOf('change-me') !== 0) props.setProperty('EDIT_PASSCODE', EDIT_PASSCODE);
  if (!props.getProperty('VIEW_CODE') || !props.getProperty('EDIT_PASSCODE'))
    throw new Error('Change VIEW_CODE and EDIT_PASSCODE at the top of this file, then run setup again.');
  if (props.getProperty('VIEW_CODE') === props.getProperty('EDIT_PASSCODE'))
    throw new Error('The view code and the edit passcode must be different.');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyRecalc') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyRecalc').timeBased().everyDays(1).atHour(6).create();
  recalc_();
  return 'Setup done';
}
function dailyRecalc() { recalc_(); }

// ---------------------------------------------------------------- web API
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var props = PropertiesService.getScriptProperties();
    if (p.code !== props.getProperty('VIEW_CODE') && p.code !== props.getProperty('EDIT_PASSCODE')) return json_({ ok: false, error: 'wrong-view-code' });
    return json_({ ok: true, data: computed_() });
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  if (body.passcode !== PropertiesService.getScriptProperties().getProperty('EDIT_PASSCODE')) return json_({ ok: false, error: 'wrong-passcode' });
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var result = ACTIONS[body.action] ? ACTIONS[body.action](body.data || {}) : fail_('Unknown action');
    recalc_();
    return json_({ ok: true, result: result || null, data: computed_() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

var ACTIONS = {
  checkPasscode: function () { return 'ok'; },
  addGoal: function (d) {
    var db = load_();
    req_(d, ['title', 'target', 'owner']); date_(d.target, 'Target date');
    ensurePerson_(db, d.owner, d.ownerTeam);
    var id = nextId_(db.goals, 'G-', 2);
    db.goals.push({ id: id, title: d.title, doneMeans: d.doneMeans || '', target: d.target, owner: d.owner, state: 'Active', lastUpdated: today_() });
    var ownerTeam = teamOf_(db, d.owner);
    task_(db, { goal: id, title: d.finalMilestone || 'Goal achieved', milestone: true, category: d.category || DEFAULT_CATEGORIES[1],
      team: ownerTeam || 'Strategy', owner: d.owner, start: d.target, end: d.target, due: d.target });
    save_(db); return id;
  },
  updateGoal: function (d) {
    var db = load_(); var g = find_(db.goals, d.id);
    ['title', 'doneMeans', 'target', 'owner', 'state'].forEach(function (k) { if (d[k] !== undefined) g[k] = d[k]; });
    req_(g, ['title', 'target', 'owner']); date_(g.target, 'Target date');
    if (STATES.indexOf(g.state) < 0) fail_('State must be one of: ' + STATES.join(', '));
    ensurePerson_(db, g.owner, d.ownerTeam);
    g.lastUpdated = today_(); save_(db); return g.id;
  },
  removeGoal: function (d) {
    var db = load_(); var g = find_(db.goals, d.id);
    var started = db.tasks.filter(function (t) { return t.goal === g.id && t.status !== 'Not started'; });
    if (started.length) fail_('This goal has work that has started or is done. Set its state to Dropped instead, so the record is kept.');
    db.tasks = db.tasks.filter(function (t) { return t.goal !== g.id; });
    db.goals = db.goals.filter(function (x) { return x.id !== g.id; });
    save_(db); return g.id;
  },
  addTask: function (d) {
    var db = load_(); find_(db.goals, d.goal);
    var t = task_(db, d);
    if (d.beforeTaskId) { // "Add step before": the next step now depends on the new task
      var next = find_(db.tasks, d.beforeTaskId);
      if (next.dependsOn.indexOf(t.id) < 0) next.dependsOn.push(t.id);
      next.lastUpdated = today_();
    }
    save_(db); return t.id;
  },
  updateTask: function (d) {
    var db = load_(); var t = find_(db.tasks, d.id);
    ['title', 'milestone', 'category', 'team', 'owner', 'supportingTeams', 'dependsOn', 'start', 'end', 'due', 'revisedDue', 'remarks'].forEach(function (k) {
      if (d[k] !== undefined) t[k] = d[k];
    });
    checkTask_(db, t); ensurePerson_(db, t.owner, d.ownerTeam || t.team);
    t.lastUpdated = today_(); save_(db); return t.id;
  },
  updateStatus: function (d) {
    var db = load_(); var t = find_(db.tasks, d.id);
    if (STATUSES.indexOf(d.status) < 0) fail_('Status must be one of: ' + STATUSES.join(', '));
    if (d.status === 'Delayed' && (!d.revisedDue || !d.delayReason)) fail_('Delayed needs a revised due date and a delay reason.');
    if (d.status === 'Blocked' && !d.delayReason) fail_('Blocked needs a delay reason.');
    t.status = d.status;
    if (d.revisedDue !== undefined) { if (d.revisedDue) date_(d.revisedDue, 'Revised due date'); t.revisedDue = d.revisedDue; }
    if (d.delayReason !== undefined) t.delayReason = d.delayReason;
    if (d.remarks !== undefined) t.remarks = d.remarks;
    if (d.status === 'Done') { t.doneOn = d.doneOn || today_(); date_(t.doneOn, 'Done on'); } else t.doneOn = '';
    t.lastUpdated = today_(); save_(db); return t.id;
  },
  removeTask: function (d) {
    var db = load_(); var t = find_(db.tasks, d.id);
    if (t.status !== 'Not started') fail_('Only Not started tasks can be removed. Done or started work is kept.');
    db.tasks = db.tasks.filter(function (x) { return x.id !== t.id; });
    db.tasks.forEach(function (x) { x.dependsOn = x.dependsOn.filter(function (id) { return id !== t.id; }); });
    save_(db); return t.id;
  },
  addPerson: function (d) { var db = load_(); req_(d, ['person', 'team']); ensurePerson_(db, d.person, d.team, d.role); save_(db); return d.person; },
  updateSettings: function (d) {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings');
    var vals = sh.getDataRange().getValues();
    for (var i = 1; i < vals.length; i++) if (String(vals[i][0]).indexOf('Due soon') === 0 && d.dueSoonDays) sh.getRange(i + 1, 2).setValue(Number(d.dueSoonDays));
    return 'ok';
  }
};

function task_(db, d) {
  var t = { id: nextId_(db.tasks, 'T-', 4), goal: d.goal, title: d.title, milestone: !!d.milestone, category: d.category, team: d.team,
    owner: d.owner || '', supportingTeams: d.supportingTeams || [], dependsOn: d.dependsOn || [], start: d.start || '', end: d.end || '',
    due: d.due, revisedDue: '', status: 'Not started', delayReason: '', remarks: d.remarks || '', doneOn: '', lastUpdated: today_() };
  checkTask_(db, t); ensurePerson_(db, t.owner, d.ownerTeam || t.team);
  db.tasks.push(t); return t;
}
function checkTask_(db, t) {
  req_(t, ['title', 'category', 'team', 'due']);
  ['start', 'end', 'due', 'revisedDue'].forEach(function (k) { if (t[k]) date_(t[k], k); });
  if (t.start && t.end && t.start > t.end) fail_('Start date is after end date.');
  var cats = settings_().categories; if (cats.indexOf(t.category) < 0) fail_('Category must be one of: ' + cats.join(', '));
  t.dependsOn = (t.dependsOn || []).filter(function (id) { return id && id !== t.id; });
  t.dependsOn.forEach(function (id) { find_(db.tasks, id); });
}

// ---------------------------------------------------------------- data access
function load_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return { goals: readTable_(ss, 'Goals'), tasks: readTable_(ss, 'Tasks'), people: readTable_(ss, 'Teams & People') };
}
function save_(db) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  writeTable_(ss, 'Goals', db.goals); writeTable_(ss, 'Tasks', db.tasks); writeTable_(ss, 'Teams & People', db.people);
}
function readTable_(ss, name) {
  var def = TABLES[name], sh = ss.getSheetByName(name);
  if (!sh) fail_('Missing tab "' + name + '". Run setup first.');
  var vals = sh.getDataRange().getValues(); if (vals.length < 2) return [];
  var head = vals[0].map(String), tz = ss.getSpreadsheetTimeZone();
  return vals.slice(1).filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
    var o = {};
    def.keys.forEach(function (k, i) {
      var j = head.indexOf(def.cols[i]); var v = j < 0 ? '' : r[j];
      if (def.dates.indexOf(k) >= 0) v = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '').slice(0, 10);
      else if ((def.lists || []).indexOf(k) >= 0) v = String(v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      else if (k === 'milestone' || k === 'critical') v = v === true || String(v).toLowerCase() === 'yes';
      else if (k === 'active') v = !(v === false || String(v).toLowerCase() === 'no');
      else v = (v === null || v === undefined) ? '' : (typeof v === 'number' ? v : String(v).trim());
      o[k] = v;
    });
    return o;
  });
}
function writeTable_(ss, name, rows) {
  var def = TABLES[name], sh = ss.getSheetByName(name), tz = ss.getSpreadsheetTimeZone();
  var out = rows.map(function (o) {
    return def.keys.map(function (k) {
      var v = o[k];
      if (def.dates.indexOf(k) >= 0) return v ? Utilities.parseDate(String(v), tz, 'yyyy-MM-dd') : '';
      if ((def.lists || []).indexOf(k) >= 0 || k === 'waitingOn') return Array.isArray(v) ? v.join(', ') : (v || '');
      if (k === 'milestone' || k === 'critical') return v ? 'Yes' : '';
      if (k === 'active') return v === false ? 'No' : 'Yes';
      return v === undefined || v === null ? '' : v;
    });
  });
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, def.cols.length).clearContent();
  if (out.length) {
    sh.getRange(2, 1, out.length, def.cols.length).setValues(out);
    def.dates.forEach(function (k) { sh.getRange(2, def.keys.indexOf(k) + 1, out.length, 1).setNumberFormat('dd-mmm-yyyy'); });
  }
}
function settings_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings');
  var s = { dueSoonDays: 7, categories: DEFAULT_CATEGORIES.slice(), teams: DEFAULT_TEAMS.slice() };
  if (!sh) return s;
  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var k = String(r[0]);
    if (k.indexOf('Due soon') === 0 && Number(r[1])) s.dueSoonDays = Number(r[1]);
    if (k === 'Categories' && r[1]) s.categories = String(r[1]).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (k === 'Teams' && r[1]) s.teams = String(r[1]).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  });
  return s;
}
function computed_() {
  var db = load_(); db.settings = settings_();
  return GoalLogic.compute(db, today_());
}
function recalc_() {
  var db = load_(); db.settings = settings_();
  var c = GoalLogic.compute(db, today_());
  var gById = {}, tById = {};
  c.goals.forEach(function (g) { gById[g.id] = g; }); c.tasks.forEach(function (t) { tById[t.id] = t; });
  db.goals.forEach(function (g) { AUTO.Goals.forEach(function (k) { g[k] = gById[g.id][k]; }); });
  db.tasks.forEach(function (t) { AUTO.Tasks.forEach(function (k) { t[k] = tById[t.id][k]; }); });
  save_(db);
}

// ---------------------------------------------------------------- helpers
function ensurePerson_(db, name, team, role) {
  if (!name) return;
  var p = db.people.filter(function (x) { return x.person === name; })[0];
  if (p) return;
  if (!team) fail_('"' + name + '" is new. Pick their team so they can be saved.');
  db.people.push({ team: team, person: name, role: role || '', active: true });
}
function teamOf_(db, name) { var p = db.people.filter(function (x) { return x.person === name; })[0]; return p ? p.team : ''; }
function nextId_(rows, prefix, width) {
  var n = 0; rows.forEach(function (r) { var m = String(r.id).match(/(\d+)$/); if (m) n = Math.max(n, Number(m[1])); });
  var s = String(n + 1); while (s.length < width) s = '0' + s; return prefix + s;
}
function find_(rows, id) { var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) fail_('Not found: ' + id); return r; }
function req_(o, keys) { keys.forEach(function (k) { if (o[k] === undefined || o[k] === null || String(o[k]).trim() === '') fail_('Missing: ' + k); }); }
function date_(s, label) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) fail_(label + ' must be a date'); }
function fail_(msg) { throw new Error(msg); }
function today_() { return Utilities.formatDate(new Date(), SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
