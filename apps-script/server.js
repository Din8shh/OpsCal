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
var DEFAULT_TEAMS = ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy'];

// Columns of each tab. "auto" columns are worked out by the tracker and rewritten on every change and every morning.
var TABLES = {
  Goals: { cols: ['Goal ID', 'Goal', 'Done means', 'Target date', 'Goal owner', 'Area', 'Priority', 'State', 'Last updated',
                  'Health', 'Progress', 'Forecast finish', 'Days to spare', 'Holding things up'],
           keys: ['id', 'title', 'doneMeans', 'target', 'owner', 'area', 'priority', 'state', 'lastUpdated',
                  'health', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'],
           dates: ['target', 'lastUpdated', 'plannedFinish'], auto: ['health', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'] },
  Milestones: { cols: ['Milestone ID', 'Goal ID', 'Milestone', 'Due date', 'Last updated', 'Progress', 'Forecast', 'Health'],
           keys: ['id', 'goal', 'title', 'due', 'lastUpdated', 'progress', 'forecast', 'health'],
           dates: ['due', 'lastUpdated', 'forecast'], auto: ['progress', 'forecast', 'health'] },
  Tasks: { cols: ['Task ID', 'Goal ID', 'Milestone ID', 'Type', 'Task', 'Owner', 'Team', 'Supporting teams', "Can't start until",
                  'Start date', 'Due date', 'Revised due date', 'Status', 'Status since', 'Reason', 'Remarks', 'Done on', 'Last updated',
                  'Delayed by (days)', 'Needs attention'],
           keys: ['id', 'goal', 'milestone', 'type', 'title', 'owner', 'team', 'supportingTeams', 'dependsOn',
                  'start', 'due', 'revisedDue', 'status', 'statusSince', 'delayReason', 'remarks', 'doneOn', 'lastUpdated',
                  'delayedBy', 'attentionText'],
           dates: ['start', 'due', 'revisedDue', 'statusSince', 'doneOn', 'lastUpdated'], lists: ['supportingTeams', 'dependsOn'],
           auto: ['delayedBy', 'attentionText'] },
  Updates: { cols: ['Update ID', 'When', 'Who', 'Goal ID', 'Item ID', 'Update'], keys: ['id', 'at', 'who', 'goal', 'item', 'text'], dates: [] },
  'Teams & People': { cols: ['Team', 'Person', 'Role', 'Active'], keys: ['team', 'person', 'role', 'active'], dates: [] }
};
var TAB_ORDER = ['Goals', 'Milestones', 'Tasks', 'Updates', 'Teams & People'];

// ---------------------------------------------------------------- setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  TAB_ORDER.forEach(function (name) {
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
      ['Flag approvals waiting longer than (days)', 3],
      ['Areas', DEFAULT_AREAS.join(', ')],
      ['Teams', DEFAULT_TEAMS.join(', ')]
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
    return json_({ ok: true, data: stored_() });
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  if (body.passcode !== PropertiesService.getScriptProperties().getProperty('EDIT_PASSCODE')) return json_({ ok: false, error: 'wrong-passcode' });
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var db = load_();
    var result = GoalActions.run(db, body.action, body.data || {}, { today: today_(), now: now_(), who: String(body.who || '').slice(0, 60) });
    if (body.action !== 'checkPasscode') { fillAuto_(db); save_(db); }
    return json_({ ok: true, result: result || null, data: stored_(db) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

// ---------------------------------------------------------------- data access
// The website gets the stored records and works everything else out itself, with the same rules.
function stored_(db) {
  db = db || load_();
  return { goals: db.goals, milestones: db.milestones, tasks: db.tasks, people: db.people, updates: db.updates.slice(-1500), settings: db.settings, today: today_() };
}
function load_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var db = {};
  [['goals', 'Goals'], ['milestones', 'Milestones'], ['tasks', 'Tasks'], ['updates', 'Updates'], ['people', 'Teams & People']].forEach(function (p) { db[p[0]] = readTable_(ss, p[1]); });
  db.settings = settings_();
  return db;
}
function save_(db) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  writeTable_(ss, 'Goals', db.goals); writeTable_(ss, 'Milestones', db.milestones); writeTable_(ss, 'Tasks', db.tasks);
  writeTable_(ss, 'Updates', db.updates); writeTable_(ss, 'Teams & People', db.people);
}
function fillAuto_(db) {
  var c = GoalLogic.compute(db, today_());
  var by = function (rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; };
  var g = by(c.goals), m = by(c.milestones), t = by(c.tasks);
  db.goals.forEach(function (x) { var y = g[x.id]; TABLES.Goals.auto.forEach(function (k) { x[k] = y[k]; }); if (y.holdup) x.holdup = y.holdup + ' (' + y.holdupWhy + ')'; });
  db.milestones.forEach(function (x) { var y = m[x.id]; TABLES.Milestones.auto.forEach(function (k) { x[k] = y[k]; }); });
  db.tasks.forEach(function (x) { var y = t[x.id]; x.team = y.team; x.delayedBy = y.delayedBy || ''; x.attentionText = y.attention ? y.attention.badge : ''; });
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
      else v = (v === null || v === undefined) ? '' : String(v).trim();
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
  var s = { dueSoonDays: 7, approvalWaitDays: 3, areas: DEFAULT_AREAS.slice(), teams: DEFAULT_TEAMS.slice() };
  if (!sh) return s;
  var split = function (v) { return String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var k = String(r[0]);
    if (k.indexOf('Due soon') === 0 && Number(r[1])) s.dueSoonDays = Number(r[1]);
    if (k.indexOf('Flag approvals') === 0 && Number(r[1])) s.approvalWaitDays = Number(r[1]);
    if ((k === 'Areas' || k === 'Categories') && r[1]) s.areas = split(r[1]);
    if (k === 'Teams' && r[1]) s.teams = split(r[1]);
  });
  return s;
}

// ---------------------------------------------------------------- helpers
function tz_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
