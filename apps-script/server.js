/* ============================================================================
   Goal Tracker: Google Apps Script service.
   1. Change the two codes below.
   2. Run "setup" once (Run button at the top).
   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
   The codes are copied into Script Properties by setup and are never stored in the Sheet.
   ========================================================================== */
var VIEW_CODE = 'change-me-view';      // everyone types this once per device to open the website
var EDIT_PASSCODE = 'change-me-edit';  // only the strategy team: asked the first time someone saves a change

var DEFAULT_AREAS = ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'];
var DEFAULT_TEAMS = ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy', 'Head office'];
var DEFAULT_STATES = ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan', 'Telangana', 'Uttar Pradesh', 'Head office'];
var DEFAULT_CHAIN = ['Head office', 'Business Head', 'Finance'];

// Columns of each tab. "auto" columns are worked out by the tracker and rewritten on every change and every morning.
var TABLES = {
  Goals: { cols: ['Goal ID', 'Goal', 'Done means', 'Target date', 'Goal owner', 'Area', 'Priority', 'State', 'Confidential', 'States', 'File link', 'Last updated',
                  'Health', 'Progress', 'Forecast finish', 'Days to spare', 'Holding things up'],
           keys: ['id', 'title', 'doneMeans', 'target', 'owner', 'area', 'priority', 'state', 'confidential', 'states', 'link', 'lastUpdated',
                  'health', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'],
           dates: ['target', 'lastUpdated', 'plannedFinish'], lists: ['states'], bools: ['confidential'], auto: ['health', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'] },
  'Goal states': { cols: ['Goal ID', 'State', 'Target date', 'Health', 'Forecast finish'], keys: ['goal', 'state', 'target', 'health', 'plannedFinish'],
           dates: ['target', 'plannedFinish'], auto: ['health', 'plannedFinish'] },
  Milestones: { cols: ['Milestone ID', 'Goal ID', 'Milestone', 'Due date', 'States', 'File link', 'Last updated', 'Progress', 'Forecast', 'Health'],
           keys: ['id', 'goal', 'title', 'due', 'states', 'link', 'lastUpdated', 'progress', 'forecast', 'health'],
           dates: ['due', 'lastUpdated', 'forecast'], lists: ['states'], auto: ['progress', 'forecast', 'health'] },
  Tasks: { cols: ['Task ID', 'Goal ID', 'Milestone ID', 'Type', 'Task', 'States', 'Repeat group', 'Owner', 'Team', 'Supporting teams', "Can't start until",
                  'Start date', 'Due date', 'Revised due date', 'Status', 'Status since', 'Reason', 'Blocker type', 'Must be cleared by', 'Expected to clear',
                  'Remarks', 'File link', 'Done on', 'Last updated', 'Delayed by (days)', 'Needs attention', 'Escalated to'],
           keys: ['id', 'goal', 'milestone', 'type', 'title', 'states', 'group', 'owner', 'team', 'supportingTeams', 'dependsOn',
                  'start', 'due', 'revisedDue', 'status', 'statusSince', 'delayReason', 'blockerType', 'clearBy', 'clearDate',
                  'remarks', 'link', 'doneOn', 'lastUpdated', 'delayedBy', 'attentionText', 'escalatedTo'],
           dates: ['start', 'due', 'revisedDue', 'statusSince', 'clearDate', 'doneOn', 'lastUpdated'], lists: ['states', 'supportingTeams', 'dependsOn'],
           auto: ['delayedBy', 'attentionText', 'escalatedTo'] },
  Updates: { cols: ['Update ID', 'When', 'Who', 'Goal ID', 'Item ID', 'Update'], keys: ['id', 'at', 'who', 'goal', 'item', 'text'], dates: [] },
  'Teams & People': { cols: ['Team', 'Person', 'Role', 'Works in states', 'State head of', 'Active'], keys: ['team', 'person', 'role', 'states', 'state', 'active'], dates: [], lists: ['states'] }
};
var NUMBERS = ['daysToSpare', 'delayedBy'];
var TAB_ORDER = ['Goals', 'Goal states', 'Milestones', 'Tasks', 'Updates', 'Teams & People'];
var DB_KEYS = [['goals', 'Goals'], ['goalStates', 'Goal states'], ['milestones', 'Milestones'], ['tasks', 'Tasks'], ['updates', 'Updates'], ['people', 'Teams & People']];

// ---------------------------------------------------------------- setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  TAB_ORDER.forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var cols = TABLES[name].cols;
    var head = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    if (head.join('|') !== cols.join('|')) {
      // new or older layout: keep any rows (matched by column name) and rewrite them in the current layout
      var rows = sh.getLastRow() > 1 ? readTable_(ss, name) : [];
      sh.clearContents();
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
      sh.setFrozenRows(1);
      if (rows.length) writeTable_(ss, name, rows);
    }
  });
  var st = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (st.getLastRow() === 0) { st.getRange(1, 1, 1, 2).setValues([['Setting', 'Value']]).setFontWeight('bold'); st.setFrozenRows(1); }
  var have = st.getDataRange().getValues().map(function (r) { return String(r[0]); });
  [['Due soon window (days)', 7],
   ['Flag approvals waiting longer than (days)', 3],
   ['Escalate blockers after (days)', '1, 3'],
   ['Areas', DEFAULT_AREAS.join(', ')],
   ['Teams', DEFAULT_TEAMS.join(', ')],
   ['States', DEFAULT_STATES.join(', ')],
   ['Approval chain', DEFAULT_CHAIN.join(', ')]
  ].forEach(function (row) { if (have.indexOf(row[0]) < 0) st.appendRow(row); });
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
// The view code opens the website without confidential goals. The edit passcode never goes in a web address:
// it is sent in the body of a POST ("load" gets everything, including confidential goals).
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (locked_('view')) return json_({ ok: false, error: 'locked' });
    if (p.code !== PropertiesService.getScriptProperties().getProperty('VIEW_CODE')) { badTry_('view'); return json_({ ok: false, error: 'wrong-view-code' }); }
    return json_({ ok: true, data: visible_(stored_(), false) });
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  if (locked_('edit')) return json_({ ok: false, error: 'locked' });
  if (body.passcode !== PropertiesService.getScriptProperties().getProperty('EDIT_PASSCODE')) { badTry_('edit'); return json_({ ok: false, error: 'wrong-passcode' }); }
  if (body.action === 'load') { try { return json_({ ok: true, data: stored_() }); } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); } }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var db = load_(), snap = GoalActions.snapshot(db);
    var result = GoalActions.run(db, body.action, body.data || {}, { today: today_(), now: now_(), who: String(body.who || '').slice(0, 60) });
    if (body.action !== 'checkPasscode') { fillAuto_(db); save_(db); saveLastIds_(db.settings.lastIds); }
    return json_({ ok: true, result: result || null, created: GoalActions.created(snap, db), data: stored_(db) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

// Wrong codes: after too many wrong tries in a clock hour, that code is refused (even the right one) until the hour is over.
// The count is shared by everyone (Apps Script can't tell people apart), so the limits are high enough that a few typos never lock the team out.
var MAX_TRIES = { edit: 30, view: 100 };
function tryKey_(kind) { return 'bad-' + kind + '-' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH'); }
function locked_(kind) { return Number(CacheService.getScriptCache().get(tryKey_(kind)) || 0) >= MAX_TRIES[kind]; }
function badTry_(kind) { var c = CacheService.getScriptCache(), k = tryKey_(kind); c.put(k, String(Number(c.get(k) || 0) + 1), 3700); }

// ---------------------------------------------------------------- data access
// The website gets the stored records and works everything else out itself, with the same rules.
function stored_(db) {
  db = db || load_();
  return { goals: db.goals, goalStates: db.goalStates, milestones: db.milestones, tasks: db.tasks, people: db.people, updates: db.updates.slice(-1500), settings: db.settings, today: today_() };
}
// Leave out confidential goals and everything under them
function visible_(data, full) {
  if (full) return data;
  var hide = {}; data.goals.forEach(function (g) { if (GoalLogic.yes(g.confidential)) hide[g.id] = 1; });
  var keep = function (r) { return !hide[r.goal]; };
  var out = {}; for (var k in data) out[k] = data[k];
  out.goals = data.goals.filter(function (g) { return !hide[g.id]; });
  out.goalStates = (data.goalStates || []).filter(keep);
  out.milestones = data.milestones.filter(keep);
  // A visible task that waits on a hidden one shows "a confidential task" (no ID or title) until it is done
  var hiddenOpen = {}; data.tasks.forEach(function (t) { if (hide[t.goal] && !GoalLogic.isClosed(t)) hiddenOpen[t.id] = 1; });
  out.tasks = data.tasks.filter(keep).map(function (t) {
    var deps = GoalLogic.list(t.dependsOn);
    if (!deps.some(function (id) { return /^T-/.test(id) && !data.tasks.some(function (x) { return x.id === id && !hide[x.goal]; }); })) return t;
    var c = {}; for (var k in t) c[k] = t[k];
    var seen = false;
    c.dependsOn = deps.filter(function (id) {
      if (data.tasks.some(function (x) { return x.id === id && !hide[x.goal]; })) return true;
      if (hiddenOpen[id] && !seen) { seen = true; return true; }
      return false;
    }).map(function (id) { return hiddenOpen[id] ? 'hidden' : id; });
    return c;
  });
  out.updates = data.updates.filter(keep);
  return out;
}
function load_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var db = {};
  DB_KEYS.forEach(function (p) { db[p[0]] = readTable_(ss, p[1]); });
  db.settings = settings_();
  return db;
}
function save_(db) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  DB_KEYS.forEach(function (p) { writeTable_(ss, p[1], db[p[0]] || []); });
}
function fillAuto_(db) {
  var c = GoalLogic.compute(db, today_());
  var by = function (rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; };
  var g = by(c.goals), m = by(c.milestones), t = by(c.tasks);
  db.goals.forEach(function (x) { var y = g[x.id]; TABLES.Goals.auto.forEach(function (k) { x[k] = y[k]; }); if (y.holdup) x.holdup = y.holdup + ' (' + y.holdupWhy + ')'; });
  db.milestones.forEach(function (x) { var y = m[x.id]; TABLES.Milestones.auto.forEach(function (k) { x[k] = y[k]; }); });
  db.tasks.forEach(function (x) { var y = t[x.id]; x.team = y.team; x.delayedBy = y.delayedBy || ''; x.attentionText = y.attention ? y.attention.badge : ''; x.escalatedTo = y.escalatedTo || ''; });
  (db.goalStates || []).forEach(function (x) { var y = g[x.goal] && g[x.goal].byState[x.state]; x.health = y ? y.health : ''; x.plannedFinish = y ? y.plannedFinish : ''; });
}
function recalc_() { var db = load_(); fillAuto_(db); save_(db); }

function readTable_(ss, name) {
  var def = TABLES[name], sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run setup first.');
  var vals = sh.getDataRange().getValues(); if (vals.length < 2) return [];
  var head = vals[0].map(String), tz = ss.getSpreadsheetTimeZone();
  return vals.slice(1).filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
    var o = {};
    def.keys.forEach(function (k, i) {
      if ((def.auto || []).indexOf(k) >= 0) return;
      var j = head.indexOf(def.cols[i]); var v = j < 0 ? '' : r[j];
      if (def.dates.indexOf(k) >= 0) v = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '').slice(0, 10);
      else if (k === 'at') v = v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm') : String(v || '');
      else if ((def.lists || []).indexOf(k) >= 0) v = String(v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      else if (k === 'active') v = !(v === false || String(v).toLowerCase() === 'no');
      else if ((def.bools || []).indexOf(k) >= 0) v = GoalLogic.yes(v);
      else v = (v === null || v === undefined) ? '' : String(v).trim().replace(/^'(?=[=+\-@])/, '');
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
      if ((def.lists || []).indexOf(k) >= 0) return Array.isArray(v) ? v.join(', ') : (v || '');
      if (k === 'active') return v === false ? 'No' : 'Yes';
      if ((def.bools || []).indexOf(k) >= 0) return GoalLogic.yes(v) ? 'Yes' : '';
      if (v === undefined || v === null) return '';
      // Text people typed stays text: "=..." or "+91..." is not run as a formula
      if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
      return v;
    });
  });
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, def.cols.length).clearContent();
  if (out.length) {
    // Typed text such as "1/4" or "007" must not turn into a date or a number
    sh.getRange(2, 1, out.length, def.cols.length).setNumberFormat('@');
    def.dates.forEach(function (k) { sh.getRange(2, def.keys.indexOf(k) + 1, out.length, 1).setNumberFormat('dd-mmm-yyyy'); });
    def.keys.forEach(function (k, i) { if (NUMBERS.indexOf(k) >= 0) sh.getRange(2, i + 1, out.length, 1).setNumberFormat('0'); });
    sh.getRange(2, 1, out.length, def.cols.length).setValues(out);
  }
}
function settings_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings');
  var s = { dueSoonDays: 7, approvalWaitDays: 3, escalateDays: [1, 3], areas: DEFAULT_AREAS.slice(), teams: DEFAULT_TEAMS.slice(), states: DEFAULT_STATES.slice(), approvalChain: DEFAULT_CHAIN.slice(), lastIds: {} };
  if (!sh) return s;
  var split = function (v) { return String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var k = String(r[0]);
    if (k.indexOf('Due soon') === 0 && Number(r[1])) s.dueSoonDays = Number(r[1]);
    if (k.indexOf('Flag approvals') === 0 && Number(r[1])) s.approvalWaitDays = Number(r[1]);
    if ((k === 'Areas' || k === 'Categories') && r[1]) s.areas = split(r[1]);
    if (k === 'Teams' && r[1]) s.teams = split(r[1]);
    if (k === 'States' && r[1]) s.states = split(r[1]);
    if (k === 'Approval chain' && r[1]) s.approvalChain = split(r[1]);
    if (k.indexOf('Last IDs') === 0 && r[1]) split(String(r[1])).forEach(function (x) { var m = x.match(/^([A-Z]-)\s*(\d+)$/); if (m) s.lastIds[m[1]] = Number(m[2]); });
    if (k.indexOf('Escalate blockers') === 0 && r[1]) { var e = split(r[1]).map(Number).filter(function (n) { return n > 0; }); if (e.length) s.escalateDays = e; }
  });
  return s;
}

// The highest ID number ever given out, so a deleted record's ID is never given to a new one
function saveLastIds_(ids) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings'); if (!sh || !ids) return;
  var text = Object.keys(ids).sort().map(function (k) { return k + ids[k]; }).join(', ');
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).indexOf('Last IDs') === 0) { if (String(rows[i][1]) !== text) sh.getRange(i + 1, 2).setValue(text); return; }
  sh.appendRow(['Last IDs (do not edit)', text]);
}

// ---------------------------------------------------------------- helpers
function tz_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
