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

// The operations calendar's starting template: seasons, step dates, machines and lead times. setup() writes it to the
// calendar tabs only when the Seasons tab is empty, so running setup again adds nothing. Everything in it can be
// changed on the Calendar page afterwards. The real numbers are kept out of the public code: they come in the copy
// of this file that is pasted into Apps Script. Left as null, setup adds the calendar tabs with no seasons in them.
var START_SEASONS = null;

// Columns of each tab. "auto" columns are worked out by the tracker and rewritten on every change and every morning.
var TABLES = {
  Goals: { cols: ['Goal ID', 'Goal', 'Done means', 'Start date', 'Target date', 'Goal owner', 'Area', 'Priority', 'State', 'Confidential', 'States', 'File link', 'Last updated',
                  'Health', 'Time used', 'Work done', 'Progress', 'Forecast finish', 'Days to spare', 'Holding things up'],
           keys: ['id', 'title', 'doneMeans', 'start', 'target', 'owner', 'area', 'priority', 'state', 'confidential', 'states', 'link', 'lastUpdated',
                  'health', 'timeUsed', 'workDone', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'],
           dates: ['start', 'target', 'lastUpdated', 'plannedFinish'], lists: ['states'], bools: ['confidential'], auto: ['health', 'timeUsed', 'workDone', 'progress', 'plannedFinish', 'daysToSpare', 'holdup'] },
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
  'Teams & People': { cols: ['Team', 'Person', 'Role', 'Works in states', 'State head of', 'Active'], keys: ['team', 'person', 'role', 'states', 'state', 'active'], dates: [], lists: ['states'] },
  // The operations calendar (the Calendar page). Status, forecasts and days late are worked out on the page, never stored.
  Seasons: { cols: ['Season ID', 'Season', 'Short name', 'Machines ready by', 'Last day', 'Machines a technician does a day', 'Days for approval', 'Days to order', 'Days for delivery', 'Spare days', 'Last updated'],
           keys: ['id', 'name', 'short', 'ready', 'end', 'rate', 'apprDays', 'orderDays', 'vendorDays', 'spareDays', 'updated'], dates: ['ready', 'end', 'updated'], cal: true },
  'Season states': { cols: ['Season ID', 'State', 'Machines', 'Technicians', 'Machines from Rajasthan'], keys: ['season', 'state', 'machines', 'tech', 'fromRJ'], dates: [], cal: true },
  'Season steps': { cols: ['Season ID', 'State', 'Step', 'First plan start', 'First plan finish', 'Plan start', 'Plan finish', 'Started on', 'Business Head approved on', 'Done on', 'Expected on'],
           keys: ['season', 'state', 'step', 'origFrom', 'origTo', 'from', 'to', 'started', 'bh', 'done', 'expected'], dates: ['origFrom', 'origTo', 'from', 'to', 'started', 'bh', 'done', 'expected'], cal: true },
  'OSM counts': { cols: ['Season ID', 'State', 'Count date', 'Machines done so far'], keys: ['season', 'state', 'on', 'machinesDone'], dates: ['on'], cal: true },
  'Plan changes': { cols: ['Change ID', 'Changed on', 'What changed', 'Now', 'Before', 'Reason', 'Changed by'], keys: ['id', 'on', 'what', 'now', 'was', 'why', 'by'], dates: ['on'], cal: true },
  'Calendar items': { cols: ['Item ID', 'Item', 'First day', 'Last day', 'For', 'Repeats', 'Person responsible'], keys: ['id', 'title', 'from', 'to', 'where', 'rep', 'person'], dates: ['from', 'to'], cal: true }
};
var NUMBERS = ['daysToSpare', 'delayedBy', 'rate', 'apprDays', 'orderDays', 'vendorDays', 'spareDays', 'machines', 'tech', 'fromRJ', 'machinesDone'];
var TAB_ORDER = ['Goals', 'Goal states', 'Milestones', 'Tasks', 'Updates', 'Teams & People', 'Seasons', 'Season states', 'Season steps', 'OSM counts', 'Plan changes', 'Calendar items'];
var DB_KEYS = [['goals', 'Goals'], ['goalStates', 'Goal states'], ['milestones', 'Milestones'], ['tasks', 'Tasks'], ['updates', 'Updates'], ['people', 'Teams & People'],
  ['seasons', 'Seasons'], ['seasonStates', 'Season states'], ['seasonSteps', 'Season steps'], ['osmCounts', 'OSM counts'], ['planChanges', 'Plan changes'], ['calItems', 'Calendar items']];

// ---------------------------------------------------------------- setup
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  TAB_ORDER.forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var cols = TABLES[name].cols;
    var head = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
    if (head.join('|') !== cols.join('|')) {
      // new or older layout: keep any rows (matched by column name) and rewrite them in the current layout
      var rows = sh.getLastRow() > 1 ? readTable_(ss, name).rows : [];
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
  startCalendar_();
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  // Codes left as 'change-me-...' are not stored, so blanking them after setup keeps the stored ones.
  var props = PropertiesService.getScriptProperties();
  props.setProperty('TZ', ss.getSpreadsheetTimeZone()); PROPS_ = null;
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
// The calendar's starting template goes in once, when its Seasons tab is still empty
function startCalendar_() {
  if (!START_SEASONS) return;
  var db = load_();
  if (db.calMissing || db.seasons.length) return;
  var D = SeasonCal.fromTemplate(START_SEASONS, today_());
  D.updated = today_();
  SeasonCal.toRows(D, db, SeasonCal.nextFree);
  save_(db);
}
function dailyRecalc() { recalc_(); }
// Someone typed in the Sheet itself (for example a setting): the website's saved copy is out of date, so drop it.
function onEdit() { try { bump_(); } catch (e) {} }

// ---------------------------------------------------------------- web API
// Speed: the website keeps the last data it got and sends its version tag ("v"). If nothing changed, the answer
// is a few bytes ("same"). Otherwise the ready-made answer comes from the script cache, so the Sheet is read
// only after a change. Every change bumps the version, so nobody is ever served an old copy.
// The view code opens the website without confidential goals. The edit passcode never goes in a web address:
// it is sent in the body of a POST ("load" gets everything, including confidential goals).
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (locked_('view')) return json_({ ok: false, error: 'locked' });
    if (p.code !== prop_('VIEW_CODE')) { badTry_('view'); return json_({ ok: false, error: 'wrong-view-code' }); }
    return answer_(false, p.v, p.fresh === '1');
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request' }); }
  if (locked_('edit')) return json_({ ok: false, error: 'locked' });
  if (body.passcode !== prop_('EDIT_PASSCODE')) { badTry_('edit'); return json_({ ok: false, error: 'wrong-passcode' }); }
  if (body.action === 'load') { try { return answer_(true, body.v, !!body.fresh); } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); } }
  if (body.action === 'checkPasscode') return json_({ ok: true, result: 'ok' });
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var db = load_(), snap = GoalActions.snapshot(db), before = JSON.stringify(db.settings.teams || []);
    var result = GoalActions.run(db, body.action, body.data || {}, { today: today_(), now: now_(), who: String(body.who || '').slice(0, 60) });
    fillAuto_(db); save_(db);
    saveSettings_(db.settings, JSON.stringify(db.settings.teams || []) !== before);
    var v = bump_(), full = stored_(db);
    var text = JSON.stringify(full);
    putPayload_(v, true, text);
    putPayload_(v, false, JSON.stringify(visible_(full, false)));
    return raw_('{"ok":true,"v":' + JSON.stringify(v) + ',"result":' + JSON.stringify(result === undefined ? null : result) + ',"created":' + JSON.stringify(GoalActions.created(snap, db)) + ',"data":' + text + '}');
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

// One answer for both ways in. "same" when the caller already has this version; "fresh" skips the cache
// (the Refresh button) and, if the Sheet was changed by hand, gives everyone the new version.
function answer_(full, have, fresh) {
  var v = version_();
  if (have && have === v && !fresh) return json_({ ok: true, same: true, v: v });
  var text = fresh ? null : getPayload_(v, full);
  if (!text) {
    var data = stored_();
    var t = JSON.stringify(visible_(data, full));
    if (fresh) {
      var was = getPayload_(v, full);
      if (was !== null && was !== t) { v = bump_(); }
    }
    putPayload_(v, full, t); text = t;
    if (have && have === v) return json_({ ok: true, same: true, v: v });
  }
  return raw_('{"ok":true,"v":' + JSON.stringify(v) + ',"data":' + text + '}');
}

// The version tag: a counter kept in Script Properties, plus today's date (the picture changes at midnight)
function version_() { return (prop_('DATA_V') || '1') + '.' + today_(); }
function bump_() {
  var n = Math.max(Number(prop_('DATA_V') || 0) + 1, Date.now());
  PropertiesService.getScriptProperties().setProperty('DATA_V', String(n)); PROPS_.DATA_V = String(n);
  return n + '.' + today_();
}
// Script Properties, read once per request (codes, version, time zone)
var PROPS_ = null;
function prop_(k) { if (!PROPS_) PROPS_ = PropertiesService.getScriptProperties().getProperties() || {}; return PROPS_[k] || null; }

// Script cache: values are cut into pieces (each key holds at most 100 KB) and kept for 6 hours
var PIECE = 30000, CACHE_SECS = 21600;
function payloadKey_(v, full) { return 'gt-' + (full ? 'f' : 'v') + '-' + v; }
function putPayload_(v, full, text) {
  try {
    var c = CacheService.getScriptCache(), key = payloadKey_(v, full), o = {}, n = Math.ceil(text.length / PIECE) || 1;
    for (var i = 0; i < n; i++) o[key + '-' + i] = text.slice(i * PIECE, (i + 1) * PIECE);
    o[key] = String(n);
    c.putAll(o, CACHE_SECS);
  } catch (e) {} // too big for the cache: it is simply read from the Sheet next time
}
function getPayload_(v, full) {
  try {
    var c = CacheService.getScriptCache(), key = payloadKey_(v, full), n = Number(c.get(key) || 0);
    if (!n) return null;
    var keys = []; for (var i = 0; i < n; i++) keys.push(key + '-' + i);
    var got = c.getAll(keys), out = '';
    for (var j = 0; j < n; j++) { if (got[keys[j]] === undefined || got[keys[j]] === null) return null; out += got[keys[j]]; }
    return out;
  } catch (e) { return null; }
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
  return { goals: norm_('Goals', db.goals), goalStates: norm_('Goal states', db.goalStates), milestones: norm_('Milestones', db.milestones), tasks: norm_('Tasks', db.tasks),
    people: norm_('Teams & People', db.people), updates: norm_('Updates', db.updates.slice(-1500)), settings: db.settings,
    seasons: norm_('Seasons', db.seasons), seasonStates: norm_('Season states', db.seasonStates), seasonSteps: norm_('Season steps', db.seasonSteps),
    osmCounts: norm_('OSM counts', db.osmCounts), planChanges: norm_('Plan changes', db.planChanges), calItems: norm_('Calendar items', db.calItems), today: today_() };
}
// Records exactly as a fresh read of the Sheet gives them (same fields, same order, no worked-out columns),
// so the copy sent after a change and the copy read later are the same text.
function norm_(name, rows) {
  var def = TABLES[name];
  return (rows || []).map(function (r) {
    var o = {};
    def.keys.forEach(function (k) {
      if ((def.auto || []).indexOf(k) >= 0) return;
      var v = r[k];
      if ((def.lists || []).indexOf(k) >= 0) v = GoalLogic.list(v);
      else if (k === 'active') v = v !== false;
      else if ((def.bools || []).indexOf(k) >= 0) v = GoalLogic.yes(v);
      else v = (v === null || v === undefined) ? '' : String(v).trim();
      o[k] = v;
    });
    return o;
  });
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
// Every tab is read once; what was read is kept, so saving writes back only the rows that changed
function load_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var db = { _raw: {} };
  DB_KEYS.forEach(function (p) {
    // A calendar tab that is not there yet (setup not run since this code was pasted) reads as empty
    if (TABLES[p[1]].cal && !ss.getSheetByName(p[1])) { db[p[0]] = []; db.calMissing = true; return; }
    var t = readTable_(ss, p[1]); db[p[0]] = t.rows; db._raw[p[1]] = t.raw;
  });
  db.settings = settings_();
  return db;
}
function save_(db, full) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  DB_KEYS.forEach(function (p) {
    if (TABLES[p[1]].cal && !ss.getSheetByName(p[1])) return;
    writeTable_(ss, p[1], db[p[0]] || [], full ? null : db._raw && db._raw[p[1]]);
  });
}
function fillAuto_(db) {
  var c = GoalLogic.compute(db, today_());
  var by = function (rows) { var m = {}; rows.forEach(function (r) { m[r.id] = r; }); return m; };
  var g = by(c.goals), m = by(c.milestones), t = by(c.tasks);
  db.goals.forEach(function (x) {
    var y = g[x.id]; TABLES.Goals.auto.forEach(function (k) { x[k] = y[k]; });
    if (y.holdup) x.holdup = y.holdup + ' (' + y.holdupWhy + ')';
    x.timeUsed = y.state === 'Active' ? GoalLogic.timeUsed(y, today_()) + '%' : '';
    x.workDone = y.total ? y.pct + '%' : '';
  });
  db.milestones.forEach(function (x) { var y = m[x.id]; TABLES.Milestones.auto.forEach(function (k) { x[k] = y[k]; }); });
  db.tasks.forEach(function (x) { var y = t[x.id]; x.team = y.team; x.delayedBy = y.delayedBy || ''; x.attentionText = y.attention ? y.attention.badge : ''; x.escalatedTo = y.escalatedTo || ''; });
  (db.goalStates || []).forEach(function (x) { var y = g[x.goal] && g[x.goal].byState[x.state]; x.health = y ? y.health : ''; x.plannedFinish = y ? y.plannedFinish : ''; });
}
function recalc_() { var db = load_(); fillAuto_(db); save_(db); bump_(); }

function readTable_(ss, name) {
  var def = TABLES[name], sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run setup first.');
  var vals = sh.getDataRange().getValues();
  var head = (vals[0] || []).map(String), tz = ss.getSpreadsheetTimeZone();
  // ok: the tab is in the current layout (any extra columns someone added on the right are left alone)
  var raw = { ok: head.slice(0, def.cols.length).join('|') === def.cols.join('|'), rows: vals.slice(1) };
  if (vals.length < 2) return { rows: [], raw: raw };
  var rows = vals.slice(1).filter(function (r) { return String(r[0]).trim() !== ''; }).map(function (r) {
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
  return { rows: rows, raw: raw };
}
// Compare what is in a cell with what would be written, as text
function cellText_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  if (v === null || v === undefined) return '';
  return String(v).replace(/^'(?=[=+\-@])/, '');
}
// Write a tab. With what was read (raw), only the rows from the first change to the last change are written,
// so marking one task done writes one row (plus one row on Updates) instead of the whole Sheet.
function writeTable_(ss, name, rows, raw) {
  var def = TABLES[name], sh = ss.getSheetByName(name), tz = ss.getSpreadsheetTimeZone(), w = def.cols.length;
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
  var oldN = raw ? raw.rows.length : Math.max(0, sh.getLastRow() - 1);
  var from = 0, to = Math.max(out.length, oldN) - 1;
  if (raw && raw.ok) {
    var same = function (i) {
      var a = out[i], b = raw.rows[i];
      if (!a || !b) return !a && (!b || b.every(function (x) { return cellText_(x, tz) === ''; }));
      for (var j = 0; j < w; j++) if (cellText_(a[j], tz) !== cellText_(b[j], tz)) return false;
      return true;
    };
    while (from <= to && same(from)) from++;
    while (to >= from && same(to)) to--;
    if (from > to) return 0; // nothing changed on this tab
  } else {
    // first write, or the tab is in an older layout: rewrite the header and every row
    if (oldN) sh.getRange(2, 1, oldN, w).clearContent();
    sh.getRange(1, 1, 1, w).setValues([def.cols]).setFontWeight('bold');
    oldN = 0;
  }
  var lastOut = Math.min(to, out.length - 1);
  if (oldN > out.length && to >= out.length) sh.getRange(out.length + 2, 1, oldN - out.length, w).clearContent();
  if (lastOut >= from) {
    var block = out.slice(from, lastOut + 1);
    // Typed text such as "1/4" or "007" must not turn into a date or a number
    var fmtRow = def.keys.map(function (k) { return def.dates.indexOf(k) >= 0 ? 'dd-mmm-yyyy' : NUMBERS.indexOf(k) >= 0 ? '0' : '@'; });
    var rg = sh.getRange(from + 2, 1, block.length, w);
    rg.setNumberFormats(block.map(function () { return fmtRow; }));
    rg.setValues(block);
  }
  return Math.max(0, lastOut - from + 1);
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

// Settings written back after a change: the highest ID number ever given out (so a deleted record's ID is never
// given to a new one), and the list of teams when a team was added from the website.
function saveSettings_(st, teamsChanged) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Settings'); if (!sh || !st) return;
  var rows = sh.getDataRange().getValues();
  var put = function (label, starts, text) {
    for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).indexOf(starts) === 0) { if (String(rows[i][1]) !== text) sh.getRange(i + 1, 2).setValue(text); return; }
    sh.appendRow([label, text]); rows.push([label, text]);
  };
  if (st.lastIds) put('Last IDs (do not edit)', 'Last IDs', Object.keys(st.lastIds).sort().map(function (k) { return k + st.lastIds[k]; }).join(', '));
  if (teamsChanged) put('Teams', 'Teams', (st.teams || []).join(', '));
}

// ---------------------------------------------------------------- helpers
// The Sheet's time zone, remembered so a cached answer does not have to open the Sheet
function tz_() {
  var tz = prop_('TZ');
  if (!tz) { tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); try { PropertiesService.getScriptProperties().setProperty('TZ', tz); PROPS_.TZ = tz; } catch (e) {} }
  return tz;
}
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
function json_(o) { return raw_(JSON.stringify(o)); }
function raw_(text) { return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON); }
