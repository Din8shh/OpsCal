/* Goal Tracker website. Reads the records from the Apps Script service (or the sample data), works everything out with
   GoalLogic, and saves changes with GoalActions: first on screen, straight away, then in the Google Sheet. */
var store = (function () {
  // localStorage can be missing or refused (private windows, embedded previews): fall back to memory.
  var mem = {};
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  return {
    get: function (k) { try { var l = ls(); if (l) return l.getItem(k); } catch (e) {} return k in mem ? mem[k] : null; },
    set: function (k, v) { mem[k] = String(v); try { var l = ls(); if (l) l.setItem(k, v); } catch (e) {} },
    del: function (k) { delete mem[k]; try { var l = ls(); if (l) l.removeItem(k); } catch (e) {} }
  };
})();

(function () {
  'use strict';
  var CFG = window.GOAL_TRACKER_CONFIG || {};
  var API = (CFG.API_URL || '').trim();
  var DEMO = !API;
  var LS = { view: 'gt.viewCode', pass: 'gt.passcode', who: 'gt.who' };
  var L = GoalLogic;
  var S = {
    base: null, data: null, today: '', passcode: store.get(LS.pass) || '', who: store.get(LS.who) || '',
    panel: '', lastRoute: '', saving: 0, loadedAt: null,
    tf: { quick: 'open', goal: '', team: '', person: '', q: '' }, gf: { area: '' },
    stateF: '', goalState: {}, presenting: sess('gt.showConf') !== '1' // confidential goals stay hidden unless someone asks to see them
  };
  function sess(k, v) { try { if (v === undefined) return window.sessionStorage.getItem(k); if (v === null) window.sessionStorage.removeItem(k); else window.sessionStorage.setItem(k, v); } catch (e) {} return null; }
  var M = {}; // lookups: tasks, goals, milestones by id
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var app = $('#app');

  // ================================================================ helpers
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function parts(d) { var p = String(d).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; }
  function fmt(d) { if (!d) return ''; var p = parts(d); return p.d + ' ' + MON[p.m - 1] + ' ' + p.y; }
  function fmtS(d) { if (!d) return ''; var p = parts(d); return p.d + ' ' + MON[p.m - 1] + (String(p.y) === S.today.slice(0, 4) ? '' : ' ' + p.y); }
  function weekday(d) { var p = parts(d); return DAYN[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()]; }
  function longDate(d) { var p = parts(d); return weekday(d) + ', ' + p.d + ' ' + MONTH[p.m - 1] + ' ' + p.y; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function word(n, lower) { var w = n <= 10 ? WORDS[n] : String(n); return lower && n <= 10 ? w.toLowerCase() : w; }
  function dueWords(n) { return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? 'in ' + plural(n, 'day') : plural(-n, 'day') + ' ago'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
  function by(f) { return function (a, b) { var x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; }; }
  function goalsActive() { return S.data.goals.filter(function (g) { return g.state === 'Active'; }); }
  function tasksOf(gid) { return S.data.tasks.filter(function (t) { return t.goal === gid; }); }
  function msOf(gid) { return S.data.milestones.filter(function (m) { return m.goal === gid; }).sort(by(function (m) { return m.due || '9'; })); }
  function activeIds() { var o = {}; goalsActive().forEach(function (g) { o[g.id] = 1; }); return o; }
  function attentionList() {
    var act = activeIds();
    return S.data.tasks.filter(function (t) { return t.attention && act[t.goal] && inState(t); })
      .sort(function (a, b) { return a.attention.rank - b.attention.rank || (a.currentDeadline < b.currentDeadline ? -1 : 1); });
  }
  // ---- states
  function allStates() { var st = S.data.settings || {}; return L.list(st.states).length ? L.list(st.states) : L.DEFAULT_STATES; }
  function inState(x) { return !S.stateF || (x.statesEff || []).indexOf(S.stateF) >= 0; }
  function goalInState(g) { return !S.stateF || (g.states || []).indexOf(S.stateF) >= 0; }
  // a goal seen through the state filter: that state's own date, progress and health
  function gv(g) { if (!S.stateF || !g.byState || !g.byState[S.stateF]) return g; var o = {}, k; for (k in g) o[k] = g[k]; var b = g.byState[S.stateF]; for (k in b) o[k] = b[k]; if (g.state !== 'Active') o.health = g.state; return o; }
  function stateTag(s) { return '<span class="stag" title="' + esc(s) + '">' + esc(L.stateCode(s)) + '</span>'; }
  function stateTags(x, g) { if (!g || (g.states || []).length < 2 || !(x.states || []).length) return ''; return x.states.map(stateTag).join(''); }
  function stateFilter() {
    var used = uniq([].concat.apply([], S.data.goals.map(function (g) { return g.states || []; })));
    if (!used.length) return '';
    var list = allStates().filter(function (x) { return used.indexOf(x) >= 0; });
    return '<select class="select" data-filter="stateF" aria-label="State"><option value="">All states</option>' + list.map(function (x) { return '<option' + (S.stateF === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>';
  }
  function stateHead(st) { return S.data.people.filter(function (p) { return p.state === st && p.active !== false; })[0]; }
  function lockTag(g) { return g.confidential ? '<span class="tag lock" title="Confidential: hidden from people who only have the view code, and while presenting">' + icon('lock', 12) + 'Confidential</span>' : ''; }
  function settings() {
    var st = S.data.settings || {};
    var teams = uniq((st.teams || []).concat(S.data.people.map(function (p) { return p.team; })));
    return { areas: st.areas && st.areas.length ? st.areas : ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'], teams: teams };
  }

  var STATUS_TONE = { 'Done': 'green', 'Approved': 'green', 'In progress': 'blue', 'Waiting': 'violet', 'Not started': 'grey', 'Delayed': 'amber', 'Blocked': 'red', 'Sent back': 'red', 'Cancelled': 'grey' };
  var HEALTH_TONE = { 'On track': 'green', 'At risk': 'amber', 'Off track': 'red', 'Achieved': 'green', 'On hold': 'grey', 'Dropped': 'grey', 'Done': 'green', 'Late': 'red' };
  var BAR_CLASS = { green: 's-done', blue: 's-prog', violet: 's-appr', grey: 's-todo', amber: 's-late', red: 's-block' };
  var DOT = { green: 'var(--green)', blue: 'var(--blue)', violet: 'var(--violet)', grey: 'var(--grey)', amber: 'var(--amber)', red: 'var(--red)' };
  function pill(text, tone, dot) { return '<span class="pill t-' + tone + '">' + (dot ? '<span class="d"></span>' : '') + esc(text) + '</span>'; }
  function statusPill(t, button) {
    var tone = STATUS_TONE[t.status] || 'grey';
    if (!button) return pill(t.status, tone, true);
    return '<button type="button" class="pill t-' + tone + '" data-act="statusMenu" data-id="' + esc(t.id) + '" aria-label="Status: ' + esc(t.status) + '. Change status"><span class="d"></span>' + esc(t.status) +
      '<svg class="chev" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.5 4l2.5 2.5L7.5 4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg></button>';
  }
  function healthPill(h) { return pill(h, HEALTH_TONE[h] || 'grey', true); }
  var AV = ['#4F46E5', '#0891B2', '#059669', '#D97706', '#DB2777', '#7C3AED', '#2563EB', '#DC2626', '#65A30D', '#0D9488'];
  function initials(n) { var p = String(n || '?').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function avatar(n, size) { var h = 0; String(n).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); var s = size ? 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px;' : ''; return '<span class="av" style="' + s + 'background:' + AV[h % AV.length] + '" aria-hidden="true">' + esc(initials(n)) + '</span>'; }
  function who(n) { return n ? '<span class="who">' + avatar(n) + '<span>' + esc(n) + '</span></span>' : '<span class="faint">No owner</span>'; }
  var ICON = {
    home: '<path d="M3 8l6-5 6 5v7H3z" stroke-linejoin="round"/>',
    goal: '<circle cx="9" cy="9" r="6.5"/><circle cx="9" cy="9" r="2.5"/>',
    tasks: '<path d="M7 5h8M7 9h8M7 13h8"/><path d="M3 5h.01M3 9h.01M3 13h.01" stroke-width="2.4"/>',
    cal: '<rect x="2.5" y="3.5" width="13" height="12" rx="2"/><path d="M2.5 7.5h13M6 2v3M12 2v3"/>',
    team: '<circle cx="7" cy="6.5" r="2.8"/><path d="M1.8 15c.8-2.8 2.8-4 5.2-4s4.4 1.2 5.2 4M12.2 3.8a2.6 2.6 0 010 5.2M13.8 11.2c1.2.6 2 1.8 2.4 3.8"/>',
    plus: '<path d="M9 4v10M4 9h10"/>', flag: '<path d="M4 16V3M4 3h9l-2 3 2 3H4"/>', alert: '<circle cx="9" cy="9" r="7"/><path d="M9 5.5v4M9 12.5h.01"/>',
    check: '<path d="M4 9.5l3 3 7-7"/>', edit: '<path d="M11.5 3.5l3 3L6 15H3v-3z"/>', x: '<path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/>', arrow: '<path d="M7 4l5 5-5 5"/>',
    approve: '<path d="M3 9.5l3 3 3-3M9 12.5l6-7"/>', ms: '<path d="M9 2.5l6.5 6.5L9 15.5 2.5 9z"/>', trash: '<path d="M3.5 5h11M7 5V3h4v2M5 5l.8 10h6.4L13 5"/>',
    left: '<path d="M11 4L6 9l5 5"/>', right: '<path d="M7 4l5 5-5 5"/>', refresh: '<path d="M15 8.5a6 6 0 10-1.8 4.3"/><path d="M15 3v5.5H9.5"/>', lock: '<rect x="3.5" y="8" width="11" height="8" rx="2"/><path d="M6 8V5.5a3 3 0 016 0V8"/>',
    file: '<path d="M10.5 2.5H5a1.5 1.5 0 00-1.5 1.5v10A1.5 1.5 0 005 15.5h8a1.5 1.5 0 001.5-1.5V6.5z"/><path d="M10.5 2.5v4h4M6.5 10h5M6.5 12.5h5"/>',
    note: '<path d="M3 3.5h12v8H8l-3.5 3v-3H3z" stroke-linejoin="round"/>', spark: '<path d="M9 2v4M9 12v4M2 9h4M12 9h4M4.5 4.5l2.5 2.5M11 11l2.5 2.5M13.5 4.5L11 7M7 11l-2.5 2.5"/>'
  };
  function icon(n, size, extra) { size = size || 18; return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"' + (extra || '') + '>' + ICON[n] + '</svg>'; }

  // ================================================================ data
  function recompute() {
    S.data = L.compute(S.base, S.today);
    if (S.presenting) {
      var hide = {}; S.data.goals.forEach(function (g) { if (g.confidential) hide[g.id] = 1; });
      var keep = function (x) { return !hide[x.goal]; };
      S.data.goals = S.data.goals.filter(function (g) { return !hide[g.id]; });
      S.data.milestones = S.data.milestones.filter(keep); S.data.tasks = S.data.tasks.filter(keep); S.data.updates = S.data.updates.filter(keep);
    }
    M = { t: {}, g: {}, m: {} };
    S.data.tasks.forEach(function (t) { M.t[t.id] = t; });
    S.data.goals.forEach(function (g) { M.g[g.id] = g; });
    S.data.milestones.forEach(function (m) { M.m[m.id] = m; });
  }
  function fromServer(d) {
    S.base = { goals: d.goals || [], goalStates: d.goalStates || [], milestones: d.milestones || [], tasks: d.tasks || [], people: d.people || [], updates: d.updates || [], settings: d.settings || {} };
    S.today = d.today; S.loadedAt = new Date();
  }
  function load() {
    if (DEMO) {
      S.base = clone(SAMPLE_DATA); S.today = SAMPLE_TODAY; S.loadedAt = new Date();
      recompute(); return Promise.resolve();
    }
    var code = store.get(LS.view);
    if (!code) return Promise.reject({ gate: true });
    // With the edit passcode (never put in the web address) the Sheet also sends confidential goals
    var req = S.passcode ? post('load', {}).then(function (j) { if (!j.ok && j.error === 'wrong-passcode') { S.passcode = ''; store.del(LS.pass); return getView(code); } return j; }) : getView(code);
    return req.then(function (j) {
      if (!j.ok) { if (j.error === 'wrong-view-code') { store.del(LS.view); throw { gate: true, wrong: true }; } throw new Error(errText(j.error)); }
      fromServer(j.data); replayPending(); recompute();
    });
  }
  function getView(code) { return fetch(API + '?code=' + encodeURIComponent(code)).then(function (r) { return r.json(); }); }
  function errText(e) { return e === 'locked' ? 'Too many wrong codes were tried in the last hour, so the tracker is locked for now. Try again in an hour.' : e; }
  function nowStamp() { var d = new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return S.today + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function post(action, data, passcode) {
    return fetch(API, { method: 'POST', body: JSON.stringify({ passcode: passcode || S.passcode, who: S.who, action: action, data: data }) })
      .then(function (r) { return r.json(); });
  }

  // Save a change: check who is saving, show it at once, then write it to the Sheet in order.
  // New records get a guessed ID at once. The Sheet gives out the real one (someone else may have taken the guess),
  // so every change still waiting to be sent, the open panel and the address are switched to the real IDs.
  var queue = Promise.resolve(), pending = [], idMap = {};
  function remap(x) {
    if (typeof x === 'string') return idMap[x] || x;
    if (Array.isArray(x)) return x.map(remap);
    if (x && typeof x === 'object') { var o = {}; for (var k in x) o[k] = remap(x[k]); return o; }
    return x;
  }
  function learnIds(mine, theirs) {
    if (!mine || !theirs) return;
    var fresh = {};
    ['goals', 'milestones', 'tasks', 'groups'].forEach(function (k) {
      (mine[k] || []).forEach(function (id, i) { var real = (theirs[k] || [])[i]; if (real && real !== id) fresh[id] = real; });
    });
    if (!Object.keys(fresh).length) return;
    for (var k in idMap) if (fresh[idMap[k]]) idMap[k] = fresh[idMap[k]];
    for (var f in fresh) idMap[f] = fresh[f];
    if (S.panel && fresh[S.panel]) S.panel = fresh[S.panel];
    var h = location.hash, h2 = h.replace(/[GMT]-\d+/g, function (id) { return fresh[id] || id; });
    if (h2 !== h) history.replaceState(null, '', h2);
  }
  // Changes not yet confirmed by the Sheet are shown on top of what it last sent
  function replayPending() {
    pending.forEach(function (p) { try { GoalActions.run(S.base, p.action, remap(p.data), p.ctx); } catch (e) {} });
  }
  function save(action, data) {
    return unlock().then(function () {
      var prev = S.base, next = clone(S.base), ctx = { today: S.today, now: nowStamp(), who: S.who || (DEMO ? 'You' : '') };
      var snap = GoalActions.snapshot(next);
      var result = GoalActions.run(next, action, data, ctx); // throws on bad input
      var mine = GoalActions.created(snap, next);
      S.base = next; recompute(); refresh();
      if (DEMO) return result;
      var item = { action: action, data: data, ctx: ctx };
      pending.push(item);
      S.saving++; footer();
      queue = queue.then(function () { return post(action, remap(data)); }).then(function (j) {
        pending.splice(pending.indexOf(item), 1);
        if (!j.ok) {
          if (j.error === 'wrong-passcode') { S.passcode = ''; store.del(LS.pass); throw new Error('The edit passcode has changed. Save again and enter the new one.'); }
          throw new Error(errText(j.error));
        }
        learnIds(mine, j.created);
        fromServer(j.data); replayPending(); recompute(); refresh();
      }).catch(function (e) {
        if (pending.indexOf(item) >= 0) pending.splice(pending.indexOf(item), 1);
        toast('Not saved. ' + (e && e.message ? e.message : 'Check your connection and try again.'), { error: true });
        return load().then(refresh, function () { S.base = prev; recompute(); refresh(); });
      }).then(function () { S.saving--; footer(); });
      return result;
    });
  }
  function unlock() {
    if (DEMO || S.passcode) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var d = $('#unlock'), f = $('#unlockForm');
      f.innerHTML = '<div class="dlg-h"><h2>Unlock editing</h2><p>Changes are saved to the shared Google Sheet, so editing needs the team passcode. You only enter it once on this device.</p></div>' +
        '<div class="dlg-b"><label class="f">Edit passcode<input type="password" name="pass" autocomplete="current-password" required></label>' +
        '<label class="f"><span class="fl">Your name <span class="hint">shown next to your updates</span></span><input type="text" name="who" list="dl-who" value="' + esc(S.who) + '" autocomplete="name">' + peopleList('dl-who') + '</label><div class="out"></div></div>' +
        '<div class="dlg-f"><div class="r"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary" type="submit">Unlock and save</button></div></div>';
      var done = false;
      $('[data-x]', f).onclick = function () { d.close(); };
      d.onclose = function () { if (!done) reject({ cancelled: true }); };
      f.onsubmit = function (e) {
        e.preventDefault();
        var pass = f.elements.pass.value.trim(), name = f.elements.who.value.trim(), out = $('.out', f), btn = $('[type=submit]', f);
        if (!pass) { out.innerHTML = '<div class="msg err">Enter the passcode.</div>'; return; }
        if (!name) { out.innerHTML = '<div class="msg err">Add your name so the team knows who made each change.</div>'; return; }
        btn.disabled = true; btn.textContent = 'Checking…';
        post('checkPasscode', {}, pass).then(function (j) {
          if (!j.ok) throw new Error(j.error === 'wrong-passcode' ? 'That passcode did not work. Check with the strategy team.' : errText(j.error));
          S.passcode = pass; S.who = name; store.set(LS.pass, pass); store.set(LS.who, name);
          done = true; d.close(); footer(); resolve();
          load().then(refresh, function () {}); // confidential goals come in now
        }).catch(function (err) { btn.disabled = false; btn.textContent = 'Unlock and save'; out.innerHTML = '<div class="msg err">' + esc(err.message || 'Could not reach the Sheet. Try again.') + '</div>'; });
      };
      d.showModal(); f.elements.pass.focus();
    });
  }
  function peopleList(id) {
    return '<datalist id="' + id + '">' + S.data.people.filter(function (p) { return p.active !== false; }).map(function (p) { return '<option value="' + esc(p.person) + '">' + esc(p.team) + '</option>'; }).join('') + '</datalist>';
  }

  // ================================================================ chrome: nav, footer, banner, toast
  function route() {
    var h = (location.hash || '#/').replace(/^#\/?/, ''), q = '';
    if (h.indexOf('?') >= 0) { q = h.slice(h.indexOf('?') + 1); h = h.slice(0, h.indexOf('?')); }
    var p = h.split('/').map(decodeURIComponent);
    var params = {}; q.split('&').forEach(function (kv) { if (kv) { var a = kv.split('='); params[a[0]] = decodeURIComponent(a[1] || ''); } });
    if (p[0] === 'goal' && p[1]) return { name: 'goal', id: p[1], tab: p[2] || 'plan', key: 'goal/' + p[1] + '/' + (p[2] || 'plan') };
    if (p[0] === 'goals') return { name: 'goals', tab: p[1] || 'active', key: 'goals/' + (p[1] || '') };
    if (p[0] === 'tasks') return { name: 'tasks', params: params, key: 'tasks' };
    if (p[0] === 'calendar') return { name: 'calendar', month: p[1] || '', key: 'calendar/' + (p[1] || '') };
    if (p[0] === 'teams') return { name: 'teams', key: 'teams' };
    if (p[0] === 'people') return { name: 'people', team: p[1] || '', key: 'people/' + (p[1] || '') };
    if (p[0] === 'team' && p[1]) return { name: 'team', team: p[1], key: 'team/' + p[1] };
    return { name: 'home', key: 'home' };
  }
  function nav() {
    var r = route(), n = attentionList().length;
    var on = { home: 'home', goals: 'goals', goal: 'goals', tasks: 'tasks', calendar: 'calendar', teams: 'teams', team: 'teams', people: 'teams' }[r.name];
    var items = [['home', '#/', 'Overview', 'home'], ['goals', '#/goals', 'Goals', 'goal'], ['tasks', '#/tasks', 'Tasks', 'tasks'], ['calendar', '#/calendar', 'Calendar', 'cal'], ['teams', '#/teams', 'Teams', 'team']];
    $('#nav').innerHTML = items.map(function (it) {
      return '<a href="' + it[1] + '" class="' + (on === it[0] ? 'on' : '') + '"' + (on === it[0] ? ' aria-current="page"' : '') + '>' + icon(it[3]) + it[2] +
        (it[0] === 'tasks' && n ? '<span class="count" title="' + plural(n, 'task') + ' need attention">' + n + '</span>' : '') + '</a>';
    }).join('');
  }
  function footer() {
    var f = $('#sideFoot'); if (!S.data) { f.innerHTML = ''; return; }
    var state = S.saving ? '<span class="save-state busy"><span class="dot"></span>Saving to the Sheet…</span>' : DEMO ? '<span class="save-state"><span class="dot" style="background:var(--amber)"></span>Sample data</span>' : '<span class="save-state"><span class="dot"></span>All changes saved</span>';
    var anyConf = (S.base.goals || []).some(function (g) { return L.yes(g.confidential); });
    var nConf = (S.base.goals || []).filter(function (g) { return L.yes(g.confidential); }).length;
    var sw = nConf ? '<button type="button" class="switch' + (!S.presenting ? ' on' : '') + '" role="switch" aria-checked="' + !S.presenting + '" data-act="present" title="Confidential goals are hidden unless you turn this on. It turns off again when you close the tab."><span class="knob"></span>' + (S.presenting ? 'Show ' + plural(nConf, 'confidential goal') : 'Showing confidential goals') + '</button>' : '';
    var ago = S.loadedAt ? Math.floor((new Date() - S.loadedAt) / 60000) : 0;
    var upd = DEMO ? '' : ' · updated ' + (ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : 'over an hour ago');
    f.innerHTML = sw + state + '<span>' + fyLabel(S.today) + ' · As of ' + esc(fmtS(S.today)) + upd + '</span>' +
      (DEMO ? '<button type="button" data-act="resetDemo">Reset the sample data</button>' : '<button type="button" data-act="reload">Refresh now</button>') +
      (!DEMO && S.passcode ? '<button type="button" data-act="lock">Lock editing on this device</button>' : '');
  }
  // Financial year April to March, from today's date
  function fyLabel(d) { var y = +String(d).slice(0, 4), m = +String(d).slice(5, 7), a = m >= 4 ? y : y - 1; return 'FY ' + a + '-' + String(a + 1).slice(2); }
  function banner() {
    $('#banner').innerHTML = DEMO ? '<div class="banner"><b>You are looking at sample data.</b> Try anything: changes stay in this tab and are not saved. Connect the Google Sheet to go live.</div>' : '';
  }
  var toastTimer;
  function toast(msg, opts) {
    opts = opts || {};
    var t = $('#toast');
    t.className = opts.error ? 'err' : '';
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (opts.undo ? '<button type="button" id="undoBtn">Undo</button>' : '');
    if (opts.undo) $('#undoBtn').onclick = function () { clearTimeout(toastTimer); t.classList.remove('on'); opts.undo(); };
    requestAnimationFrame(function () { t.classList.add('on'); });
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, opts.undo ? 6000 : opts.error ? 7000 : 3200);
  }

  // ================================================================ render
  function render() {
    if (!S.data) return;
    var r = route(), fresh = r.key !== S.lastRoute;
    // keep what someone is typing when the page redraws after a save
    var ae = document.activeElement, keep = ae && ae.id && app.contains(ae) ? { id: ae.id, v: ae.value, s: ae.selectionStart, e: ae.selectionEnd } : null;
    var html;
    try {
      html = r.name === 'goal' ? viewGoal(r) : r.name === 'goals' ? viewGoals(r) : r.name === 'tasks' ? viewTasks(r) :
        r.name === 'calendar' ? viewCalendar(r) : r.name === 'teams' ? viewTeams() : r.name === 'people' ? viewPeople(r.team) : r.name === 'team' ? viewTeam(r.team) : viewHome();
    } catch (e) { console.error(e); html = '<div class="card empty"><h3>Something went wrong on this page</h3><p>' + esc(e.message) + '</p><div class="actions"><a class="btn" href="#/">Go to Overview</a></div></div>'; }
    app.innerHTML = html;
    if (fresh) { app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); S.lastRoute = r.key; window.scrollTo(0, 0); }
    if (keep) { var el = document.getElementById(keep.id); if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch (x) {} } }
    nav(); footer();
    document.title = (r.name === 'goal' && M.g[r.id] ? M.g[r.id].title + ' · ' : '') + 'Goal Tracker';
  }
  function refresh() { render(); renderPanel(); }

  // ---------------------------------------------------------------- Overview
  function greeting() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function summary(goals, att) {
    if (!goals.length) return 'No goals yet. Create your first one to start planning the year.';
    var off = goals.filter(function (g) { return g.health === 'Off track'; }).length, risk = goals.filter(function (g) { return g.health === 'At risk'; }).length;
    var s = word(goals.length) + ' goal' + (goals.length === 1 ? '' : 's') + ' in flight';
    if (!off && !risk) s += goals.length === 1 ? ', on track.' : ', all on track.';
    else s += '. ' + [off ? word(off) + ' ' + (off === 1 ? 'is' : 'are') + ' off track' : '', risk ? word(risk, !!off) + ' ' + (risk === 1 ? 'is' : 'are') + ' at risk' : ''].filter(Boolean).join(' and ') + '.';
    s += att ? ' ' + word(att) + ' task' + (att === 1 ? ' needs' : 's need') + ' attention.' : ' Nothing needs attention right now.';
    return s;
  }
  function viewHome() {
    var goals = goalsActive().filter(goalInState).map(gv), att = attentionList();
    var name = S.who ? S.who.split(' ')[0] : '';
    var out = '<div class="page-head"><div><div class="eyebrow">' + esc(longDate(S.today)) + '</div><h1 class="title" style="margin-top:4px">' + greeting() + (name ? ', ' + esc(name) : '') + '</h1>' +
      '<p class="lede">' + esc(summary(goals, att.length)) + '</p></div>' +
      '<div class="actions">' + stateFilter() + '<button class="btn" type="button" data-act="newGoal">' + icon('plus', 16) + 'Create goal</button></div></div>';
    if (!goals.length) return out + (S.stateF && goalsActive().length ? '<div class="card section"><div class="empty"><h3>No active goals in ' + esc(S.stateF) + '</h3><p>Pick another state, or show all states.</p></div></div>' : welcome());
    var c = { on: 0, risk: 0, off: 0 }; goals.forEach(function (g) { if (g.health === 'On track') c.on++; else if (g.health === 'At risk') c.risk++; else if (g.health === 'Off track') c.off++; });
    var appr = S.data.tasks.filter(function (t) { return t.type === 'Approval' && t.status === 'Waiting' && activeIds()[t.goal] && inState(t); }).length;
    out += '<div class="stats stagger">' +
      stat('#/goals', 'On track', c.on, c.on === goals.length ? 'Every goal' : 'of ' + plural(goals.length, 'goal'), '') +
      stat('#/goals', 'At risk', c.risk, 'Late or blocked work inside', c.risk ? 'color:var(--amber)' : '') +
      stat('#/goals', 'Off track', c.off, 'Forecast past the target', c.off ? 'color:var(--red)' : '') +
      stat('#/tasks?f=approvals', 'Waiting on approval', appr, appr ? 'Sign-offs in progress' : 'Nothing waiting', appr ? 'color:var(--violet)' : '') + '</div>';
    out += '<div class="cols section"><section><div class="sec-head"><h2 class="sec">Goals</h2><a href="#/goals" class="muted">Nearest deadline first · See all</a></div><div class="stagger" style="display:flex;flex-direction:column;gap:12px">' +
      goals.map(goalCard).join('') + '</div></section>' +
      '<div style="display:flex;flex-direction:column;gap:20px"><section class="card pad"><div class="sec-head" style="margin-bottom:4px"><h2 class="sec">Needs attention</h2>' + (att.length ? '<a href="#/tasks?f=attention" class="muted">See all ' + att.length + '</a>' : '') + '</div>' +
      '<p class="muted" style="margin:0 0 6px;font-size:13px">Blocked, late or waiting on someone. Clear these first.</p>' +
      (att.length ? att.slice(0, 6).map(attRow).join('') : '<div class="empty-mini">' + icon('check', 18, ' style="color:var(--green)"') + 'All clear. Nothing is late, blocked or waiting.</div>') + '</section>' +
      comingUp() + latest(null, 5) + '</div></div>';
    return out;
  }
  function stat(href, k, v, s, style) { return '<a class="card stat lift" href="' + href + '"><span class="k">' + esc(k) + '</span><span class="v num" style="' + style + '">' + v + '</span><span class="s">' + esc(s) + '</span></a>'; }
  function welcome() {
    return '<div class="card section"><div class="empty"><div class="art">' + icon('goal', 28) + '</div><h3>Plan the year, one goal at a time</h3>' +
      '<p>Start with an outcome and a date. Then work backwards: the milestones that must land first, and the tasks behind each one.</p>' +
      '<div class="actions"><button class="btn primary" type="button" data-act="newGoal">' + icon('plus', 16) + 'Create your first goal</button></div>' +
      '<div class="steps3"><div class="card"><div class="n">1</div><b>Set the goal</b><p>What you want to achieve, by when, and who owns it.</p></div>' +
      '<div class="card"><div class="n">2</div><b>Add milestones</b><p>The checkpoints that have to land before the date.</p></div>' +
      '<div class="card"><div class="n">3</div><b>Assign tasks</b><p>One owner and one due date each. Approvals are tasks too.</p></div></div></div></div>';
  }
  function stateDots(g) {
    if (S.stateF || (g.states || []).length < 2 || g.state !== 'Active') return '';
    return '<div class="sdots">' + g.states.map(function (s) { var b = g.byState[s] || {}; return '<span class="sd" title="' + esc(s + ': ' + (b.health || '') + ', target ' + fmt(b.target)) + '"><i style="background:' + DOT[HEALTH_TONE[b.health] || 'grey'] + '"></i>' + esc(L.stateCode(s)) + '</span>'; }).join('') + '</div>';
  }
  function goalCard(g) {
    var line;
    var hold = g.holdupId && M.t[g.holdupId], next = g.nextTaskId && M.t[g.nextTaskId];
    if (g.state !== 'Active') line = '<div class="callout">' + (g.state === 'Achieved' ? icon('check', 15, ' style="color:var(--green)"') + 'Achieved' : esc(g.state)) + ' · target was ' + esc(fmt(g.target)) + '</div>';
    else if (hold) line = '<div class="callout red">' + icon('alert', 15) + '<span><b>Holding things up:</b> ' + esc(hold.title) + ', ' + esc(hold.lateText.toLowerCase()) + '</span></div>';
    else if (next) line = '<div class="callout">' + icon('arrow', 15, ' style="color:var(--accent)"') + '<span><b>Next:</b> ' + esc(next.title) + ', due ' + esc(dueWords(next.daysLeft)) + '</span></div>';
    else line = '<div class="callout muted">' + icon('plus', 15) + 'No tasks yet. Open the goal to plan it.</div>';
    var left = g.state !== 'Active' ? '' : g.daysLeft >= 0 ? plural(g.daysLeft, 'day') + ' left' : plural(-g.daysLeft, 'day') + ' past target';
    return '<a class="card goal-card lift" href="#/goal/' + encodeURIComponent(g.id) + '"><div class="top"><div style="min-width:0"><h3>' + esc(g.title) + (g.confidential ? ' ' + icon('lock', 14, ' class="lockic" aria-label="Confidential"') : '') + '</h3>' +
      '<div class="meta">' + (g.area ? '<span>' + esc(g.area) + '</span>' : '') + '<span>' + avatar(g.owner, 18) + esc(g.owner) + '</span><span>' + (S.stateF ? esc(S.stateF) + ' due ' : 'Due ') + esc(fmtS(g.target)) + (left ? ' · ' + left : '') + '</span></div></div>' + healthPill(g.health) + '</div>' + stateDots(g) +
      '<div class="prog"><div class="bar' + (g.health === 'Achieved' ? ' green' : '') + '"><i style="width:' + g.pct + '%"></i></div><span class="num">' + g.doneCount + ' of ' + g.total + ' tasks</span></div>' + line + '</a>';
  }
  function attRow(t) {
    var g = M.g[t.goal];
    return '<button type="button" class="att" data-panel="' + esc(t.id) + '">' + pill(t.attention.badge, t.attention.tone) +
      '<span style="min-width:0"><span class="t">' + esc(t.title) + '</span><span class="w">' + esc([t.attention.why, t.owner, g ? g.title : ''].filter(Boolean).join(' · ')) + '</span></span></button>';
  }
  function comingUp() {
    var act = activeIds(), end = L.addDays(S.today, 30), items = [];
    S.data.milestones.forEach(function (m) { if (act[m.goal] && inState(m) && !m.done && m.due >= S.today && m.due <= end) items.push({ d: m.due, kind: 'ms', title: m.title, sub: M.g[m.goal].title, href: '#/goal/' + m.goal }); });
    goalTargets().forEach(function (x) { if (x.d >= S.today && x.d <= end) items.push({ d: x.d, kind: 'goal', title: x.title, sub: x.state ? x.state + ' target date' : 'Goal target date', href: '#/goal/' + x.g.id }); });
    items.sort(by(function (x) { return x.d; }));
    return '<section class="card pad"><div class="sec-head" style="margin-bottom:6px"><h2 class="sec">Coming up</h2><a class="muted" href="#/calendar">Calendar</a></div>' +
      (items.length ? items.slice(0, 5).map(function (x) {
        var p = parts(x.d);
        return '<a class="att" href="' + x.href + '" style="align-items:center"><span style="width:44px;flex:none;text-align:center;border:1px solid var(--line);border-radius:10px;padding:4px 0;line-height:1.15"><span style="display:block;font-size:10.5px;font-weight:700;color:var(--red-ink);text-transform:uppercase">' + MON[p.m - 1] + '</span><span style="display:block;font-size:16px;font-weight:700;color:var(--ink)">' + p.d + '</span></span>' +
          '<span style="min-width:0"><span class="t">' + (x.kind === 'goal' ? icon('flag', 13) + ' ' : '') + esc(x.title) + '</span><span class="w">' + esc(x.sub) + ' · ' + esc(dueWords(L.diff(x.d, S.today))) + '</span></span></a>';
      }).join('') : '<div class="empty-mini">No milestones in the next 30 days.</div>') + '</section>';
  }
  // goal target dates, one per state when the states have their own dates
  function goalTargets() {
    var out = [];
    goalsActive().filter(goalInState).forEach(function (g) {
      var ss = (g.states || []).filter(function (s) { return !S.stateF || s === S.stateF; });
      var dates = uniq(ss.map(function (s) { return g.stateTargets[s]; }));
      if (ss.length && (dates.length > 1 || S.stateF)) ss.forEach(function (s) { out.push({ g: g, d: g.stateTargets[s], title: g.title + ' · ' + L.stateCode(s), state: s }); });
      else out.push({ g: g, d: g.target, title: g.title });
    });
    return out;
  }
  function whenText(at) {
    if (!at) return ''; var d = at.slice(0, 10), t = at.slice(11, 16), n = L.diff(S.today, d);
    return n === 0 ? 'Today' + (t ? ' at ' + t : '') : n === 1 ? 'Yesterday' + (t ? ' at ' + t : '') : n < 7 ? plural(n, 'day') + ' ago' : fmt(d);
  }
  function latest(goalId, limit, itemId) {
    var list = S.data.updates.filter(function (u) { return (!goalId || u.goal === goalId) && (!itemId || u.item === itemId); });
    var rows = list.slice(0, limit || 50).map(function (u) {
      var link = !goalId && M.g[u.goal] ? ' · <a href="#/goal/' + esc(u.goal) + '/activity">' + esc(M.g[u.goal].title) + '</a>' : '';
      var item = !itemId && u.item && M.t[u.item] ? ' · <a href="#" data-panel="' + esc(u.item) + '">' + esc(M.t[u.item].title) + '</a>' : '';
      return '<div class="feed-item">' + avatar(u.who || '?', 28) + '<div class="body"><div class="line"><b>' + esc(u.who || 'Someone') + '</b> ' + esc(u.text) + '</div><div class="when">' + esc(whenText(u.at)) + (goalId ? item : link) + '</div></div></div>';
    }).join('');
    if (goalId || itemId) return rows ? '<div class="feed">' + rows + '</div>' : '<div class="empty-mini">' + icon('note', 18) + 'No updates yet. Changes and notes will show here.</div>';
    return '<section class="card pad"><div class="sec-head" style="margin-bottom:4px"><h2 class="sec">Latest updates</h2></div>' + (rows ? '<div class="feed">' + rows + '</div>' : '<div class="empty-mini">No updates yet.</div>') + '</section>';
  }

  // ---------------------------------------------------------------- Goals
  function viewGoals(r) {
    var past = r.tab === 'past';
    var all = S.data.goals.filter(function (g) { return past ? g.state !== 'Active' : g.state === 'Active'; });
    var list = all.filter(function (g) { return (!S.gf.area || g.area === S.gf.area) && goalInState(g); }).map(gv);
    var nA = goalsActive().length, nP = S.data.goals.length - nA;
    var out = '<div class="page-head"><div><h1 class="title">Goals</h1><p class="lede">The outcomes the business has committed to this year, nearest deadline first.</p></div>' +
      '<div class="actions"><button class="btn primary" type="button" data-act="newGoal">' + icon('plus', 16) + 'Create goal</button></div></div>' +
      '<nav class="tabs"><a href="#/goals" class="' + (!past ? 'on' : '') + '">Active<span class="n">' + nA + '</span></a><a href="#/goals/past" class="' + (past ? 'on' : '') + '">Achieved, paused or dropped<span class="n">' + nP + '</span></a></nav>';
    if (all.length > 1) out += '<div class="toolbar"><select class="select" data-filter="gf.area" aria-label="Area"><option value="">All areas</option>' + settings().areas.map(function (a) { return '<option' + (S.gf.area === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select>' + stateFilter() + '</div>';
    if (!all.length) return out + '<div class="card section">' + (past ? '<div class="empty"><h3>Nothing here yet</h3><p>Goals you mark as achieved, on hold or dropped move here, with their full history.</p></div>' : '<div class="empty"><div class="art">' + icon('goal', 28) + '</div><h3>No active goals</h3><p>Create a goal with a target date, then plan backwards from it.</p><div class="actions"><button class="btn primary" type="button" data-act="newGoal">Create goal</button></div></div>') + '</div>';
    if (!list.length) return out + '<div class="card section"><div class="empty"><h3>No goals match</h3><p>Try another area or state, or show all.</p></div></div>';
    return out + '<div class="grid2 section stagger">' + list.map(goalCard).join('') + '</div>';
  }

  // ---------------------------------------------------------------- Goal page
  function viewGoal(r) {
    var g = M.g[r.id];
    if (!g) return '<div class="card empty"><h3>We could not find that goal</h3><p>It may have been deleted. Pick one from the list.</p><div class="actions"><a class="btn" href="#/goals">See all goals</a></div></div>';
    var full = g, st = (g.states || []).indexOf(S.goalState[g.id]) >= 0 ? S.goalState[g.id] : '';
    var gt = tasksOf(g.id), ms = msOf(g.id);
    if (st) {
      g = {}; for (var k in full) g[k] = full[k]; var b = full.byState[st]; for (k in b) g[k] = b[k]; if (full.state !== 'Active') g.health = full.state;
      gt = gt.filter(function (t) { return t.statesEff.indexOf(st) >= 0; }); ms = ms.filter(function (m) { return m.statesEff.indexOf(st) >= 0; });
    }
    var hold = g.holdupId && M.t[g.holdupId];
    var out = '<div class="crumbs"><a href="#/goals">Goals</a><span>/</span><span>' + esc(g.title) + '</span></div>' +
      '<div class="page-head" style="margin-top:10px;align-items:flex-start"><div style="min-width:0"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h1 class="title">' + esc(g.title) + '</h1>' + healthPill(full.health) + lockTag(g) + (g.priority === 'High' ? '<span class="tag accent">High priority</span>' : '') + '</div>' +
      '<p class="lede">' + (g.doneMeans ? 'Done when ' + esc(lowerFirst(g.doneMeans)) + '. ' : '') + '</p><div class="meta" style="margin-top:6px"><span>' + avatar(g.owner, 18) + 'Owned by ' + esc(g.owner) + '</span>' + (g.area ? '<span>' + esc(g.area) + '</span>' : '') + (g.link ? '<span>' + fileLink(g.link, { what: 'Goal file' }) + '</span>' : '') + '</div></div>' +
      '<div class="actions"><button class="btn" type="button" data-act="editGoal" data-id="' + esc(g.id) + '">' + icon('edit', 15) + 'Edit goal</button>' +
      '<button class="btn" type="button" data-act="addMs" data-goal="' + esc(g.id) + '">' + icon('ms', 15) + 'Add milestone</button>' +
      '<button class="btn primary" type="button" data-act="addTask" data-goal="' + esc(g.id) + '">' + icon('plus', 15) + 'Add task</button></div></div>';
    // state tabs: each state against its own date
    if ((full.states || []).length > 1) {
      out += '<div class="stabs" role="tablist" aria-label="States"><button type="button" role="tab" class="chip' + (!st ? ' on' : '') + '" data-act="goalState" data-goal="' + esc(full.id) + '" data-s="">All states</button>' +
        full.states.map(function (x) { var b = full.byState[x] || {}; return '<button type="button" role="tab" class="chip' + (st === x ? ' on' : '') + '" data-act="goalState" data-goal="' + esc(full.id) + '" data-s="' + esc(x) + '" title="' + esc(x + ': ' + (b.health || '') + ', target ' + fmt(b.target)) + '"><i class="hd" style="background:' + DOT[HEALTH_TONE[b.health] || 'grey'] + '"></i>' + esc(x) + ' <span class="n num">' + esc(fmtS(b.target)) + '</span></button>'; }).join('') + '</div>';
    } else if ((full.states || []).length === 1) out += '<div class="meta" style="margin-top:12px"><span>' + esc(full.states[0]) + '</span></div>';
    // the four answers
    var spare = g.daysToSpare, fcSub = !gt.length ? 'Add tasks to see a forecast' : spare > 0 ? plural(spare, 'day') + ' to spare' : spare === 0 ? 'Right on the target date' : plural(-spare, 'day') + ' after the target';
    out += '<div class="stats stagger">' +
      '<div class="card stat"><span class="k">' + (st ? esc(st) + ' target' : 'Target date') + '</span><span class="v sm">' + esc(fmt(g.target)) + '</span><span class="s">' + (g.daysLeft >= 0 ? plural(g.daysLeft, 'day') + ' to go' : plural(-g.daysLeft, 'day') + ' past') + (!st && uniq((full.states || []).map(function (x) { return full.stateTargets[x]; })).length > 1 ? ' · the last state\'s date' : '') + '</span></div>' +
      '<div class="card stat"><span class="k">Forecast finish</span><span class="v sm" style="' + (spare < 0 ? 'color:var(--red)' : spare === 0 ? 'color:var(--amber)' : '') + '">' + (g.plannedFinish ? esc(fmt(g.plannedFinish)) : '—') + '</span><span class="s">' + fcSub + '</span></div>' +
      '<div class="card stat"><span class="k">Progress</span><span class="v sm">' + g.doneCount + ' of ' + plural(g.total, 'task') + '</span><span class="s">' + g.milestonesDone + ' of ' + plural(g.milestonesTotal, 'milestone') + ' done</span></div>' +
      (hold ? '<button type="button" class="card stat alert lift" data-panel="' + esc(hold.id) + '" style="text-align:left"><span class="k" style="color:var(--red-ink);font-weight:600">' + icon('alert', 14) + 'Holding things up</span><span class="v sm">' + esc(hold.title) + '</span><span class="s">' + esc(hold.lateText) + (g.holdupWaiting ? ' · ' + plural(g.holdupWaiting, 'task') + ' waiting on it' : '') + '</span></button>'
        : '<div class="card stat good"><span class="k" style="color:var(--green-ink);font-weight:600">' + icon('check', 14) + 'Holding things up</span><span class="v sm">Nothing</span><span class="s">No task is late or blocked.</span></div>') + '</div>';
    var nUp = S.data.updates.filter(function (u) { return u.goal === g.id; }).length;
    var base = '#/goal/' + encodeURIComponent(g.id);
    out += '<nav class="tabs"><a href="' + base + '" class="' + (r.tab === 'plan' ? 'on' : '') + '">Plan</a><a href="' + base + '/timeline" class="' + (r.tab === 'timeline' ? 'on' : '') + '">Timeline</a><a href="' + base + '/activity" class="' + (r.tab === 'activity' ? 'on' : '') + '">Activity<span class="n">' + nUp + '</span></a></nav>';
    if (r.tab === 'timeline') return out + timeline(g, ms, gt);
    if (st && r.tab === 'plan') out += '<div class="plan-intro"><p>Showing what ' + esc(st) + ' needs: tasks done once for every state, plus ' + esc(st) + '\'s own. <button type="button" class="link" data-act="goalState" data-goal="' + esc(full.id) + '" data-s="">Show all states</button></p></div>';
    if (r.tab === 'activity') return out + '<div class="card pad section"><label class="f" for="goalNote">Post an update</label><textarea id="goalNote" class="search" style="width:100%;min-height:74px;padding:10px 12px;background:var(--surface);margin-top:6px;border-radius:10px" placeholder="What changed? Keep it to a line or two."></textarea>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn primary sm" type="button" data-act="goalNote" data-goal="' + esc(g.id) + '">Post update</button></div></div><div class="card pad section">' + latest(g.id, 200) + '</div>';
    return out + plan(g, ms, gt);
  }
  function lowerFirst(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1).replace(/\.$/, ''); }
  function plan(g, ms, gt) {
    if (!ms.length && !gt.length) {
      return '<div class="card section"><div class="empty"><div class="art">' + icon('ms', 26) + '</div><h3>Plan backwards from ' + esc(fmt(g.target)) + '</h3>' +
        '<p>Start with the last milestone: what has to be true just before the target date? Then add the ones that must land before it, and the tasks behind each.</p>' +
        '<div class="actions"><button class="btn primary" type="button" data-act="addMs" data-goal="' + esc(g.id) + '">' + icon('ms', 15) + 'Add the first milestone</button><button class="btn" type="button" data-act="addTask" data-goal="' + esc(g.id) + '">Add a task</button></div></div></div>';
    }
    var out = S.goalState[g.id] ? '' : '<div class="plan-intro"><p>Milestones run in date order up to the target. Use <b>Add before</b> on any milestone to plan backwards.</p></div>';
    ms.forEach(function (m) { out += msCard(g, m, gt.filter(function (t) { return t.milestone === m.id; })); });
    var loose = gt.filter(function (t) { return !t.milestone || !M.m[t.milestone]; });
    if (loose.length) out += msCard(g, null, loose);
    out += '<div style="margin-top:14px"><button class="btn" style="border-style:dashed" type="button" data-act="addMs" data-goal="' + esc(g.id) + '">' + icon('plus', 15) + 'Add milestone</button></div>';
    return out;
  }
  function msCard(g, m, tasks) {
    tasks = tasks.slice().sort(by(function (t) { return t.done ? (t.doneOn || t.currentDeadline) : t.currentDeadline; }));
    var head = m ? '<div class="ms-head"><div class="l"><span class="diamond ' + (m.done ? 'done' : m.late ? 'late' : m.atRisk ? 'risk' : '') + '"></span><h3>' + esc(m.title) + '</h3>' + stateTags(m, g) + '<span class="muted" style="font-size:13px">by ' + esc(fmtS(m.due)) + '</span>' + (m.link ? fileLink(m.link, { small: true, what: 'Milestone file' }) : '') +
      (m.health !== 'On track' ? healthPill(m.health === 'Late' ? 'Late' : m.health) : '') + (m.late && m.forecast > m.due ? '<span class="muted" style="font-size:12.5px">Forecast ' + esc(fmtS(m.forecast)) + '</span>' : '') + '</div>' +
      '<div class="r"><span class="num">' + esc(S.goalState[g.id] ? (tasks.length ? tasks.filter(function (t) { return t.done; }).length + ' of ' + tasks.length + ' done' : 'No tasks yet') : m.progress) + '</span><button type="button" class="link" data-act="addMsBefore" data-id="' + esc(m.id) + '">Add before</button><button type="button" class="btn ghost icon sm" data-act="editMs" data-id="' + esc(m.id) + '" aria-label="Edit milestone ' + esc(m.title) + '">' + icon('edit', 15) + '</button></div></div>'
      : '<div class="ms-head"><div class="l"><h3 style="color:var(--muted)">Not in a milestone</h3></div></div>';
    var rows = tasks.length ? tasks.map(function (t) { return taskRow(t, false); }).join('') : '<div class="trow" style="cursor:default"><span class="muted" style="font-size:13px">No tasks yet. Add what has to happen to reach this milestone.</span></div>';
    var mid = m ? esc(m.id) : '';
    return '<section class="card ms">' + head + '<div>' + rows + '</div><div class="addrow"><button type="button" class="link" data-act="addTask" data-goal="' + esc(g.id) + '" data-ms="' + mid + '">' + icon('plus', 14) + 'Add task</button>' +
      '<button type="button" class="link" data-act="addTask" data-goal="' + esc(g.id) + '" data-ms="' + mid + '" data-type="Approval">' + icon('approve', 14) + 'Add approval</button>' +
      '<button type="button" class="link" data-act="addChain" data-goal="' + esc(g.id) + '" data-ms="' + mid + '">' + icon('approve', 14) + 'Add approval chain</button></div></section>';
  }
  function taskSub(t) {
    if (t.cancelled) return '<div class="sub">Cancelled' + (t.delayReason ? ': ' + esc(t.delayReason) : '') + '</div>';
    if (t.done) return t.doneOn ? '<div class="sub">Done ' + esc(fmtS(t.doneOn)) + (t.delayedBy ? ', ' + plural(t.delayedBy, 'day') + ' late' : '') + '</div>' : '';
    if (t.status === 'Blocked') return '<div class="sub bad">' + esc(t.delayReason || t.status) + (t.escalatedTo ? ' · escalated to ' + esc(t.escalatedTo) : '') + '</div>';
    if (t.status === 'Sent back') return '<div class="sub bad">' + esc(t.delayReason || t.status) + '</div>';
    if (t.delayReason && /^Sent back by /.test(t.delayReason)) return '<div class="sub bad">' + esc(t.delayReason) + '</div>';
    if (t.overdueBy > 0) return '<div class="sub bad">' + esc(t.lateText) + (t.type === 'Approval' && t.status === 'Waiting' ? ' · waiting ' + plural(t.statusDays || 0, 'day') : '') + '</div>';
    if (t.status === 'Delayed') return '<div class="sub warn">' + esc(t.lateText) + (t.delayReason ? ': ' + esc(t.delayReason) : '') + '</div>';
    if (t.waitingOn.length) return '<div class="sub">Can\'t start until ' + esc(t.waitingOn.map(function (id) { return M.t[id] ? M.t[id].title : 'a confidential task'; }).join(', ')) + (t.waitingOn.length === 1 ? ' is done' : ' are done') + '</div>';
    if (t.type === 'Approval' && t.status === 'Waiting') return '<div class="sub">Waiting on ' + esc(t.owner) + ' for ' + plural(t.statusDays || 0, 'day') + '</div>';
    if (t.supportingTeams.length) return '<div class="sub">With ' + esc(t.supportingTeams.join(', ')) + '</div>';
    return '';
  }
  function taskRow(t, showGoal) {
    var g = M.g[t.goal];
    return '<div class="trow' + (S.panel === t.id ? ' sel' : '') + '" data-panel="' + esc(t.id) + '" role="button" tabindex="0" aria-label="Open ' + esc(t.title) + '">' +
      '<div class="ti"><b class="' + (t.done ? 'done' : '') + '">' + esc(t.title) + (t.type === 'Approval' ? ' <span class="tag violet">Approval</span>' : '') + stateTags(t, g) + (t.link ? ' ' + fileLink(t.link, { small: true, what: 'Task file' }) : '') + '</b>' + taskSub(t) + '</div>' +
      (showGoal ? '<div class="gl muted" style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(g ? g.title : '') + '</div>' : '') +
      '<div class="ow">' + who(t.owner) + '</div>' +
      '<div class="due num">' + esc(fmtS(t.currentDeadline)) + (t.revisedDue ? '<s title="First planned date">' + esc(fmtS(t.due)) + '</s>' : '') + '</div>' +
      '<div class="st">' + statusPill(t, true) + '</div></div>';
  }
  function timeline(g, ms, gt) {
    if (!gt.length && !ms.length) return '<div class="card section"><div class="empty"><h3>Nothing to draw yet</h3><p>Add milestones and tasks with dates, and the timeline builds itself.</p></div></div>';
    var dates = [S.today, g.target, g.plannedFinish].concat(gt.map(function (t) { return t.start || t.due; }), gt.map(function (t) { return t.currentDeadline; }), ms.map(function (m) { return m.due; })).filter(Boolean).sort();
    var lo = dates[0].slice(0, 8) + '01', hiD = dates[dates.length - 1], hp = parts(hiD);
    var hi = L.addDays((hp.m === 12 ? (hp.y + 1) + '-01' : hp.y + '-' + (hp.m < 9 ? '0' : '') + (hp.m + 1)) + '-01', 0);
    var span = Math.max(1, L.diff(hi, lo));
    function X(d) { return (Math.max(0, Math.min(span, L.diff(d, lo))) / span * 100).toFixed(2) + '%'; }
    var months = '', p = parts(lo), cur = lo;
    while (cur < hi) { months += '<span style="left:' + X(cur) + '">' + MON[p.m - 1] + (p.m === 1 || cur === lo ? ' ' + p.y : '') + '</span>'; p = { y: p.m === 12 ? p.y + 1 : p.y, m: p.m === 12 ? 1 : p.m + 1 }; cur = p.y + '-' + (p.m < 10 ? '0' : '') + p.m + '-01'; }
    var lines = '<div class="tl-line today" style="left:' + X(S.today) + '"><i>Today</i></div><div class="tl-line" style="left:' + X(g.target) + '"><i>Target</i></div>';
    function bar(t) {
      var a = t.start || L.addDays(t.due, -3), b = t.done ? (t.doneOn || t.currentDeadline) : t.currentDeadline; if (b < a) a = b;
      return '<div class="tl-row"><div class="lab"><button type="button" data-panel="' + esc(t.id) + '">' + esc(t.title) + '</button></div><div class="tl-track"><button type="button" class="tl-bar ' + BAR_CLASS[STATUS_TONE[t.status] || 'grey'] + '" data-panel="' + esc(t.id) + '" style="left:' + X(a) + ';width:calc(' + X(b) + ' - ' + X(a) + ')" title="' + esc(t.title + ' · ' + t.status + ' · due ' + fmt(t.currentDeadline)) + '" aria-label="' + esc(t.title) + '"></button></div></div>';
    }
    var rows = '';
    ms.forEach(function (m) {
      rows += '<div class="tl-row group"><div class="lab">' + esc(m.title) + '</div><div class="tl-track"><span class="tl-ms" style="left:' + X(m.due) + (m.late ? ';background:var(--red)' : m.done ? ';background:var(--green)' : '') + '" title="' + esc(m.title + ', by ' + fmt(m.due)) + '"></span></div></div>';
      gt.filter(function (t) { return t.milestone === m.id; }).sort(by(function (t) { return t.start || t.due; })).forEach(function (t) { rows += bar(t); });
    });
    var loose = gt.filter(function (t) { return !t.milestone || !M.m[t.milestone]; });
    if (loose.length) { rows += '<div class="tl-row group"><div class="lab">Not in a milestone</div><div class="tl-track"></div></div>'; loose.forEach(function (t) { rows += bar(t); }); }
    var legend = [['green', 'Done'], ['blue', 'In progress'], ['violet', 'Waiting on approval'], ['amber', 'Delayed'], ['red', 'Blocked'], ['grey', 'Not started']].map(function (x) { return '<span><i class="' + BAR_CLASS[x[0]] + '" style="background:' + { green: '#86EFAC', blue: '#93C5FD', violet: '#C4B5FD', amber: '#FCD34D', red: '#FCA5A5', grey: '#D4D4D8' }[x[0]] + '"></i>' + x[1] + '</span>'; }).join('');
    return '<div class="card section tl"><div class="tl-in"><div class="tl-head"><div style="padding:8px 14px">Milestone and task</div><div class="tl-months">' + months + '</div></div><div style="position:relative">' + rows +
      '<div style="position:absolute;top:0;bottom:0;left:220px;right:0;pointer-events:none">' + lines + '</div></div></div></div><div class="legend">' + legend + '<span>' + '<i style="background:var(--accent);width:10px;height:10px;border-radius:2px;transform:rotate(45deg)"></i>Milestone</span></div>';
  }

  // ---------------------------------------------------------------- Tasks
  var QUICK = [
    ['open', 'All open', function (t) { return !t.done; }],
    ['attention', 'Needs attention', function (t) { return !!t.attention; }],
    ['overdue', 'Overdue', function (t) { return t.overdueBy > 0; }],
    ['blocked', 'Blocked', function (t) { return t.status === 'Blocked' || t.status === 'Sent back'; }],
    ['approvals', 'Approvals', function (t) { return t.type === 'Approval' && !t.done; }],
    ['week', 'Due this week', function (t) { return !t.done && t.daysLeft !== null && t.daysLeft >= 0 && t.daysLeft <= 7; }],
    ['done', 'Done', function (t) { return t.done; }]
  ];
  function viewTasks(r) {
    if (r.params && r.params.f) { S.tf.quick = r.params.f; history.replaceState(null, '', '#/tasks'); }
    var act = activeIds(), f = S.tf;
    var pool = S.data.tasks.filter(function (t) { return act[t.goal] && inState(t); });
    var narrowed = pool.filter(function (t) {
      return (!f.goal || t.goal === f.goal) && (!f.team || t.team === f.team || t.supportingTeams.indexOf(f.team) >= 0) && (!f.person || t.owner === f.person) &&
        (!f.q || (t.title + ' ' + t.owner + ' ' + (M.g[t.goal] || {}).title).toLowerCase().indexOf(f.q.toLowerCase()) >= 0);
    });
    var q = QUICK.filter(function (x) { return x[0] === f.quick; })[0] || QUICK[0];
    var list = narrowed.filter(q[2]).sort(function (a, b) {
      if (q[0] === 'attention') return a.attention.rank - b.attention.rank || (a.currentDeadline < b.currentDeadline ? -1 : 1);
      if (q[0] === 'done') return a.doneOn < b.doneOn ? 1 : -1;
      return a.currentDeadline < b.currentDeadline ? -1 : a.currentDeadline > b.currentDeadline ? 1 : 0;
    });
    var teams = uniq(pool.map(function (t) { return t.team; })).sort(), people = uniq(pool.map(function (t) { return t.owner; })).sort();
    var out = '<div class="page-head"><div><h1 class="title">Tasks</h1><p class="lede">Every task across every active goal. Filter to what needs a nudge.</p></div>' +
      '<div class="actions"><button class="btn primary" type="button" data-act="addTask">' + icon('plus', 16) + 'Add task</button></div></div>' +
      '<div class="chips" style="margin-top:20px">' + QUICK.map(function (x) { var n = narrowed.filter(x[2]).length; return '<button type="button" class="chip' + (x[0] === q[0] ? ' on' : '') + '" data-act="quick" data-q="' + x[0] + '">' + x[1] + ' <span class="n num">' + n + '</span></button>'; }).join('') + '</div>' +
      '<div class="toolbar"><input type="search" id="taskSearch" class="search" placeholder="Search tasks" value="' + esc(f.q) + '" data-filter="tf.q" aria-label="Search tasks">' +
      sel('tf.goal', 'All goals', goalsActive().map(function (g) { return [g.id, g.title]; }), f.goal) + sel('tf.team', 'All teams', teams.map(function (x) { return [x, x]; }), f.team) + sel('tf.person', 'Everyone', people.map(function (x) { return [x, x]; }), f.person) + stateFilter() +
      (f.goal || f.team || f.person || f.q ? '<button type="button" class="link" data-act="clearFilters">Clear filters</button>' : '') + '</div>';
    if (!pool.length) return out + '<div class="card section"><div class="empty"><div class="art">' + icon('tasks', 26) + '</div><h3>No tasks yet</h3><p>Tasks live under goals. Create a goal, then add the work that gets it done.</p><div class="actions"><button class="btn primary" type="button" data-act="' + (goalsActive().length ? 'addTask' : 'newGoal') + '">' + (goalsActive().length ? 'Add a task' : 'Create a goal') + '</button></div></div></div>';
    if (!list.length) return out + '<div class="card section"><div class="empty"><div class="art" style="background:var(--green-bg);color:var(--green)">' + icon('check', 26) + '</div><h3>' + (q[0] === 'done' ? 'Nothing finished yet' : 'Nothing here') + '</h3><p>' + (q[0] === 'open' ? 'No open tasks match these filters.' : 'No tasks match "' + esc(q[1]) + '" with these filters. Good news, usually.') + '</p></div></div>';
    return out + '<div class="card section tasks-table" style="overflow:hidden"><div class="thead"><span>Task</span><span>Goal</span><span>Owner</span><span>Due</span><span>Status</span></div>' + list.map(function (t) { return taskRow(t, true); }).join('') + '</div>' +
      '<p class="muted" style="font-size:12.5px;margin-top:10px">' + plural(list.length, 'task') + '</p>';
  }
  function sel(key, blank, opts, v) { return '<select class="select" data-filter="' + key + '" aria-label="' + esc(blank) + '"><option value="">' + esc(blank) + '</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; }

  // ---------------------------------------------------------------- Calendar
  function viewCalendar(r) {
    var ym = /^\d{4}-\d{2}$/.test(r.month) ? r.month : S.today.slice(0, 7);
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
    var prev = m === 1 ? (y - 1) + '-12' : y + '-' + (m < 11 ? '0' : '') + (m - 1), next = m === 12 ? (y + 1) + '-01' : y + '-' + (m < 9 ? '0' : '') + (m + 1);
    var first = ym + '-01', dow = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, start = L.addDays(first, -dow);
    var act = activeIds(), items = {};
    function add(d, it) { (items[d] = items[d] || []).push(it); }
    goalTargets().forEach(function (x) { add(x.d, { kind: 'goal', title: x.title, href: '#/goal/' + x.g.id }); });
    S.data.milestones.forEach(function (mm) { if (act[mm.goal] && inState(mm)) add(mm.due, { kind: 'ms', title: mm.title, href: '#/goal/' + mm.goal, sub: M.g[mm.goal].title }); });
    S.data.tasks.forEach(function (t) { if (act[t.goal] && inState(t)) add(t.done ? (t.doneOn || t.currentDeadline) : t.currentDeadline, { kind: 'task', t: t }); });
    function itemHtml(it) {
      if (it.kind === 'goal') return '<a class="cal-item goal" href="' + it.href + '" title="Target: ' + esc(it.title) + '">' + icon('flag', 12) + '<span>' + esc(it.title) + '</span></a>';
      if (it.kind === 'ms') return '<a class="cal-item ms" href="' + it.href + '" title="' + esc(it.title + ' · ' + it.sub) + '"><span class="diamond" style="width:8px;height:8px"></span><span>' + esc(it.title) + '</span></a>';
      var t = it.t; return '<button type="button" class="cal-item" data-panel="' + esc(t.id) + '" title="' + esc(t.title + ' · ' + t.status) + '"' + (t.done ? ' style="opacity:.6"' : '') + '><span class="d" style="background:' + DOT[STATUS_TONE[t.status] || 'grey'] + '"></span><span>' + esc(t.title) + '</span></button>';
    }
    var order = { goal: 0, ms: 1, task: 2 };
    var cells = '', d = start;
    for (var i = 0; i < 42; i++) {
      var list = (items[d] || []).slice().sort(function (a, b) { return order[a.kind] - order[b.kind]; });
      cells += '<div class="cal-day' + (d.slice(0, 7) !== ym ? ' out' : '') + (d === S.today ? ' today' : '') + '"><span class="dn">' + parts(d).d + '</span>' + list.slice(0, 3).map(itemHtml).join('') + (list.length > 3 ? '<span class="cal-more">+' + (list.length - 3) + ' more</span>' : '') + '</div>';
      d = L.addDays(d, 1);
      if (i === 34 && d.slice(0, 7) !== ym) break;
    }
    var mobile = Object.keys(items).filter(function (k) { return k.slice(0, 7) === ym; }).sort().map(function (k) {
      return '<div style="padding:12px 16px;border-top:1px solid var(--line-2)"><div class="lbl" style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:6px">' + esc(weekday(k) + ', ' + fmtS(k)) + '</div><div style="display:flex;flex-direction:column;gap:4px">' + items[k].map(itemHtml).join('') + '</div></div>';
    }).join('');
    return '<div class="page-head"><div><h1 class="title">' + MONTH[m - 1] + ' ' + y + '</h1><p class="lede">Goal dates, milestones and task due dates across every active goal.</p></div>' +
      '<div class="actions">' + stateFilter() + '<a class="btn icon" href="#/calendar/' + prev + '" aria-label="Previous month">' + icon('left', 16) + '</a><a class="btn" href="#/calendar">Today</a><a class="btn icon" href="#/calendar/' + next + '" aria-label="Next month">' + icon('right', 16) + '</a></div></div>' +
      '<div class="legend" style="margin-top:14px"><span><i style="background:var(--ink)"></i>Goal target</span><span><i style="background:var(--accent-soft);border:1px solid #C7D2FE"></i>Milestone</span><span><i style="background:var(--grey-bg)"></i>Task due</span></div>' +
      '<div class="card section cal"><div class="cal-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return '<div class="cal-dow">' + x + '</div>'; }).join('') + cells + '</div>' +
      '<div class="cal-list">' + (mobile || '<div class="empty-mini" style="padding:22px 16px">Nothing due this month.</div>') + '</div></div>';
  }

  // ---------------------------------------------------------------- Teams
  function teamNames() {
    var act = activeIds();
    return uniq(settings().teams.concat(S.data.tasks.filter(function (t) { return act[t.goal]; }).map(function (t) { return t.team; }))).filter(function (tm) {
      return S.data.people.some(function (p) { return p.team === tm; }) || S.data.tasks.some(function (t) { return t.team === tm; });
    }).sort();
  }
  function viewTeams() {
    var act = activeIds(), names = teamNames();
    var cards = names.map(function (tm) {
      var own = S.data.tasks.filter(function (t) { return act[t.goal] && t.team === tm; });
      var open = own.filter(function (t) { return !t.done; }), att = own.filter(function (t) { return t.attention && t.attention.rank < 4; }).length;
      var ppl = S.data.people.filter(function (p) { return p.team === tm && p.active !== false; });
      return '<a class="card team-card lift" href="#/team/' + encodeURIComponent(tm) + '"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="font-size:15.5px">' + esc(tm) + '</h3><div class="faces">' + ppl.slice(0, 4).map(function (p) { return avatar(p.person, 26); }).join('') + '</div></div>' +
        '<div class="nums"><span><b class="num">' + open.length + '</b>open</span><span class="' + (att ? 'bad' : '') + '"><b class="num">' + att + '</b>late or blocked</span><span><b class="num">' + (own.length - open.length) + '</b>done</span></div></a>';
    }).join('');
    return '<div class="page-head"><div><h1 class="title">Teams</h1><p class="lede">What each team owns across every active goal, and where it is stuck.</p></div></div>' + teamTabs('work') +
      (names.length ? '<div class="grid2 section stagger" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' + cards + '</div>' : '<div class="card section"><div class="empty"><h3>No teams yet</h3><p>Teams appear as soon as tasks have owners.</p></div></div>');
  }
  function teamTabs(on) { return '<nav class="tabs"><a href="#/teams" class="' + (on === 'work' ? 'on' : '') + '">Work by team</a><a href="#/people" class="' + (on === 'people' ? 'on' : '') + '">People<span class="n">' + S.data.people.filter(function (p) { return p.active !== false; }).length + '</span></a></nav>'; }
  // The team directory: feed in everyone ahead of time so they can be picked from lists
  function viewPeople(sel) {
    var teams = teamOrder(), HEADS = 'State heads';
    sel = sel === HEADS || teams.indexOf(sel) >= 0 ? sel : teams[0];
    var tabs = '<div class="chips" style="margin-top:20px">' + teams.concat([HEADS]).map(function (tm) {
      var n = tm === HEADS ? S.data.people.filter(function (p) { return p.state && p.active !== false; }).length : S.data.people.filter(function (p) { return p.team === tm && p.active !== false; }).length;
      return '<a class="chip' + (tm === sel ? ' on' : '') + '" href="#/people/' + encodeURIComponent(tm) + '">' + esc(tm) + ' <span class="n num">' + n + '</span></a>'; }).join('') + '</div>';
    var body;
    if (sel === HEADS) {
      body = '<section class="card pad section"><p class="muted" style="margin:0 0 6px;font-size:13px">When a task is repeated in each state, the state head is suggested as the owner. You can still pick anyone.</p><div class="heads">' +
        allStates().filter(function (x) { return x !== 'Head office'; }).map(function (x) { var h = stateHead(x); return '<button type="button" class="att" data-act="setHead" data-s="' + esc(x) + '" style="align-items:center"><span class="stag" style="margin:0;min-width:30px;justify-content:center">' + esc(L.stateCode(x)) + '</span><span style="min-width:0;flex:1"><span class="t">' + esc(x) + '</span><span class="w">' + (h ? esc(h.person + (h.team ? ' · ' + h.team : '')) : 'No head saved') + '</span></span>' + icon('edit', 14, ' style="color:var(--muted)"') + '</button>'; }).join('') + '</div></section>';
    } else {
      var ppl = S.data.people.filter(function (p) { return p.team === sel; }).sort(function (a, b) { return (a.active === false) - (b.active === false) || (a.person < b.person ? -1 : 1); });
      body = '<div class="card section" style="overflow:hidden">' + (ppl.length ? ppl.map(function (p) {
        return '<button type="button" class="prow' + (p.active === false ? ' off' : '') + '" data-act="editPerson" data-p="' + esc(p.person) + '">' + avatar(p.person, 32) + '<span class="pn"><b>' + esc(p.person) + '</b><span class="muted">' + esc(p.role || '') + '</span></span>' +
          '<span class="ps">' + (p.state ? '<span class="tag accent">Head of ' + esc(p.state) + '</span>' : '') + L.list(p.states).filter(function (x) { return x !== p.state; }).map(stateTag).join('') + (p.active === false ? '<span class="tag">Inactive</span>' : '') + '</span>' + icon('edit', 14, ' style="color:var(--muted)"') + '</button>';
      }).join('') : '<div class="empty-mini" style="padding:22px 18px">No one in ' + esc(sel) + ' yet. Add the team so they show up when you pick owners.</div>') + '</div>';
    }
    return '<div class="page-head"><div><h1 class="title">Teams</h1><p class="lede">Add everyone ahead of time, so picking an owner is one click.</p></div>' +
      (sel === HEADS ? '' : '<div class="actions"><button class="btn primary" type="button" data-act="addPerson" data-team="' + esc(sel) + '">' + icon('plus', 16) + 'Add to ' + esc(sel) + '</button></div>') + '</div>' + teamTabs('people') + tabs + body;
  }
  function personForm(p, team) {
    delete form.dataset.ok3;
    openDialog({ title: p ? 'Edit ' + p.person : 'Add a person', intro: p ? '' : 'They will show up in every owner and approver list.',
      body: '<div class="row2">' + F('Name', inText('pname', p ? p.person : '', 'e.g. Manoj Tiwari')) + F('Team', inSelect('pteam', teamOrder(), p ? p.team : team, 'Pick a team')) + '</div>' +
        F('Role', inText('prole', p ? p.role : '', 'e.g. Maintenance Engineer'), 'optional') +
        F('Works in', statePicker('pstates', allStates(), p ? L.list(p.states) : []), 'optional, puts them at the top of the list for these states') +
        F('State head of', inSelect('phead', allStates().filter(function (x) { return x !== 'Head office'; }), p ? p.state || '' : '', 'Not a state head')) +
        (p ? '<label class="check"><input type="checkbox" name="pactive"' + (p.active !== false ? ' checked' : '') + '><span><b>Active</b><small>Untick when someone leaves. Their past work stays on record.</small></span></label>' : ''),
      ok: p ? 'Save' : 'Add person',
      onSubmit: function () {
        var d = { original: p ? p.person : '', person: v('pname'), team: v('pteam'), role: v('prole'), states: checked('pstates'), headOf: v('phead') };
        if (p) d.active = !!v('pactive');
        if (p && p.active !== false && !d.active && !form.dataset.ok3) {
          var owns = S.data.tasks.filter(function (t) { return t.owner === p.person && !t.done; }).length, goals = S.data.goals.filter(function (g) { return g.owner === p.person && g.state === 'Active'; }).length;
          if (owns || goals) { form.dataset.ok3 = '1'; throw new Error(p.person + ' still owns ' + [owns ? plural(owns, 'open task') : '', goals ? plural(goals, 'active goal') : ''].filter(Boolean).join(' and ') + '. Give them to someone else first, or save again to mark ' + p.person + ' inactive anyway.'); }
        }
        return save('savePerson', d).then(function (n) { if (!p && d.team !== team) location.hash = '#/people/' + encodeURIComponent(d.team); return p ? 'Saved' : n + ' added to ' + d.team; });
      } });
  }
  function viewTeam(tm) {
    var act = activeIds();
    var own = S.data.tasks.filter(function (t) { return act[t.goal] && t.team === tm && !t.done; }).sort(by(function (t) { return t.currentDeadline; }));
    var sup = S.data.tasks.filter(function (t) { return act[t.goal] && t.team !== tm && t.supportingTeams.indexOf(tm) >= 0 && !t.done; }).sort(by(function (t) { return t.currentDeadline; }));
    var ppl = S.data.people.filter(function (p) { return p.team === tm; });
    function table(list, empty) { return list.length ? '<div class="card tasks-table" style="overflow:hidden"><div class="thead"><span>Task</span><span>Goal</span><span>Owner</span><span>Due</span><span>Status</span></div>' + list.map(function (t) { return taskRow(t, true); }).join('') + '</div>' : '<div class="card"><div class="empty-mini" style="padding:22px 18px">' + empty + '</div></div>'; }
    return '<div class="crumbs"><a href="#/teams">Teams</a><span>/</span><span>' + esc(tm) + '</span></div>' +
      '<div class="page-head" style="margin-top:10px"><div><h1 class="title">' + esc(tm) + '</h1><div class="meta" style="margin-top:8px">' + (ppl.map(function (p) { return '<span>' + avatar(p.person, 20) + esc(p.person) + (p.role ? ' · ' + esc(p.role) : '') + '</span>'; }).join('') || '<span>No people saved yet</span>') + '</div></div></div>' +
      '<div class="section"><div class="sec-head"><h2 class="sec">Owned by ' + esc(tm) + '</h2><span class="muted">' + plural(own.length, 'open task') + '</span></div>' + table(own, icon('check', 18, ' style="color:var(--green)"') + 'Nothing open. Well done.') + '</div>' +
      '<div class="section"><div class="sec-head"><h2 class="sec">Supporting other teams</h2><span class="muted">' + plural(sup.length, 'open task') + '</span></div>' + table(sup, 'Not supporting any open tasks right now.') + '</div>';
  }

  // ================================================================ side panel
  function openPanel(id) { S.panel = id; renderPanel(); $$('.trow').forEach(function (r) { r.classList.toggle('sel', r.dataset.panel === id); }); }
  function closePanel() { S.panel = ''; S.panelForm = ''; renderPanel(); $$('.trow.sel').forEach(function (r) { r.classList.remove('sel'); }); }
  function renderPanel() {
    var p = $('#panel'), sc = $('#scrim'), t = S.panel && M.t[S.panel];
    if (!t) { p.classList.remove('on'); sc.classList.remove('on'); p.setAttribute('aria-hidden', 'true'); return; }
    var g = M.g[t.goal], m = t.milestone && M.m[t.milestone];
    var keepNote = $('#panelNote') ? $('#panelNote').value : '';
    var statuses = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES;
    var seg = statuses.map(function (s) {
      var tone = STATUS_TONE[s], on = s === t.status;
      return '<button type="button" class="' + (on ? 'on t-' + tone : '') + '" data-act="setStatus" data-id="' + esc(t.id) + '" data-status="' + esc(s) + '" aria-pressed="' + on + '"><span class="d" style="background:' + DOT[tone] + '"></span>' + esc(s) + '</button>';
    }).join('');
    var copies = t.group ? S.data.tasks.filter(function (x) { return x.group === t.group && x.id !== t.id; }) : [];
    var hiddenDeps = t.dependsOn.filter(function (id) { return !M.t[id]; }).length;
    var deps = t.dependsOn.map(function (id) { return M.t[id]; }).filter(Boolean), nexts = t.dependents.map(function (id) { return M.t[id]; }).filter(Boolean);
    function linkList(list) { return '<div class="links">' + list.map(function (x) { return '<button type="button" data-panel="' + esc(x.id) + '"><span>' + esc(x.title) + '</span>' + statusPill(x) + '</button>'; }).join('') + '</div>'; }
    var reason = '';
    if (t.status === 'Blocked') {
      var bl = [['Kind', t.blockerType], ['Who has to clear it', t.clearBy], ['Expected to clear', t.clearDate ? fmt(t.clearDate) + (t.clearOverdueBy ? ', ' + plural(t.clearOverdueBy, 'day') + ' ago' : '') : ''], ['Blocked for', plural(t.statusDays || 0, 'day')]]
        .filter(function (x) { return x[1]; }).map(function (x) { return '<div><span>' + esc(x[0]) + '</span>' + esc(x[1]) + '</div>'; }).join('');
      reason = '<div class="reason t-red"><b>What is in the way</b>' + esc(t.delayReason || 'Not given') + '<div class="bfacts">' + bl + '</div>' +
        (t.escalatedTo ? '<div class="esc">' + icon('alert', 14) + 'Escalated to ' + esc(t.escalatedTo) + (t.escalationLevel === 2 ? ' (Business Head)' : ' (goal owner)') + '</div>' : '') +
        '<button type="button" class="btn sm" data-act="unblock" data-id="' + esc(t.id) + '" style="margin-top:10px">' + icon('check', 14) + 'Unblock</button></div>';
    } else if (!t.done && t.delayReason && /^Sent back by /.test(t.delayReason)) reason = '<div class="reason t-red"><b>Sent back for changes</b>' + esc(t.delayReason.replace(/^Sent back by /, '')) + '<div class="muted" style="margin-top:6px;font-size:12.5px">Mark it done when it is fixed, and it goes back to the approver.</div></div>';
    else if (!t.done && t.delayReason && (t.status === 'Sent back' || t.status === 'Delayed'))
      reason = '<div class="reason t-' + (t.status === 'Delayed' ? 'amber' : 'red') + '"><b>' + (t.status === 'Blocked' ? 'What is in the way' : t.status === 'Sent back' ? 'Why it was sent back' : 'Why it moved') + '</b>' + esc(t.delayReason) + '</div>';
    var canDelete = t.status === 'Not started';
    p.innerHTML = '<div class="panel-head"><div class="crumbs" style="min-width:0"><a href="#/goal/' + esc(t.goal) + '" data-close>' + esc(g ? g.title : '') + '</a>' + (m ? '<span>/</span><span>' + esc(m.title) + '</span>' : '') + '</div>' +
      '<button type="button" class="btn ghost icon" data-act="closePanel" aria-label="Close">' + icon('x', 18) + '</button></div>' +
      '<div class="panel-body"><div><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' + (t.type === 'Approval' ? '<span class="tag violet">Approval</span>' : '<span class="tag">Task</span>') + (t.critical && !t.done ? '<span class="tag accent" title="If this slips, the goal date slips">On the critical path</span>' : '') + '</div>' +
      '<h2 id="panelTitle">' + esc(t.title) + '</h2>' + (g && g.confidential ? '<div style="margin-top:6px">' + lockTag(g) + '</div>' : '') + (t.lateText ? '<p style="margin:6px 0 0;font-weight:600;color:' + (t.done ? 'var(--muted)' : t.status === 'Blocked' || t.status === 'Sent back' || t.overdueBy ? 'var(--red-ink)' : 'var(--amber-ink)') + '">' + esc(t.lateText) + '</p>' : '') + '</div>' +
      '<div><div class="lbl">Status</div><div class="seg">' + seg + '</div><div id="panelStatusForm"></div></div>' + reason +
      '<div class="facts"><div><div class="k">' + (t.type === 'Approval' ? 'Approver' : 'Owner') + '</div><div class="v">' + who(t.owner) + '</div></div><div><div class="k">Team</div><div class="v">' + esc(t.team || '—') + '</div></div>' +
      '<div><div class="k">Due</div><div class="v num">' + esc(fmt(t.currentDeadline)) + (t.revisedDue ? '<s title="First planned date">' + esc(fmtS(t.due)) + '</s>' : '') + '</div></div><div><div class="k">' + (t.done ? 'Done on' : 'Starts') + '</div><div class="v num">' + esc(t.done ? fmt(t.doneOn) : t.start ? fmt(t.start) : '—') + '</div></div>' +
      ((g && g.states.length) ? '<div><div class="k">States</div><div class="v">' + esc(t.states.length ? t.states.join(', ') : g.states.length > 1 ? 'All ' + g.states.length + ' of the goal\'s states' : g.states[0]) + '</div></div>' : '') +
      '<div><div class="k">Supporting teams</div><div class="v">' + esc(t.supportingTeams.join(', ') || '—') + '</div></div><div><div class="k">In status since</div><div class="v">' + (t.statusSince ? esc(fmtS(t.statusSince)) + (t.statusDays ? ' · ' + plural(t.statusDays, 'day') : '') : '—') + '</div></div></div>' +
      (t.link || (m && m.link) || (g && g.link) ? '<div><div class="lbl">Files</div><div class="files">' + (t.link ? fileLink(t.link, { label: 'This ' + (t.type === 'Approval' ? 'approval' : 'task') + '\'s ' + linkKind(t.link).replace('Link', 'file'), what: 'Task file' }) : '') +
        (m && m.link ? fileLink(m.link, { label: 'Milestone: ' + m.title, what: 'Milestone file' }) : '') + (g && g.link ? fileLink(g.link, { label: 'Goal: ' + g.title, what: 'Goal file' }) : '') + '</div></div>' : '') +
      (t.remarks ? '<div><div class="lbl">Notes</div><div style="font-size:14px;white-space:pre-line">' + esc(t.remarks) + '</div></div>' : '') +
      (copies.length ? '<div><div class="lbl">Same task in other states</div><div class="links">' + copies.map(function (x) { return '<button type="button" data-panel="' + esc(x.id) + '"><span>' + esc(x.states.join(', ')) + ' · ' + esc(x.owner) + '</span>' + statusPill(x) + '</button>'; }).join('') + '</div></div>' : '') +
      (deps.length || hiddenDeps ? '<div><div class="lbl">Can\'t start until these are done</div>' + linkList(deps) + (hiddenDeps ? '<div class="muted" style="font-size:13px;margin-top:6px">' + icon('lock', 13) + ' ' + (hiddenDeps === 1 ? 'A confidential task' : hiddenDeps + ' confidential tasks') + (t.waitingOn.some(function (id) { return !M.t[id]; }) ? ', not done yet' : '') + '</div>' : '') + '</div>' : '') +
      (nexts.length ? '<div><div class="lbl">Unblocks ' + plural(t.unblocks, 'task') + '</div>' + linkList(nexts) + '</div>' : '') +
      '<div><div class="lbl">Updates</div><textarea id="panelNote" class="search" style="width:100%;min-height:64px;padding:9px 11px;background:var(--surface);border-radius:10px" placeholder="Add an update for the team">' + esc(keepNote) + '</textarea>' +
      '<div style="display:flex;justify-content:flex-end;margin:8px 0 6px"><button type="button" class="btn sm" data-act="panelNote" data-id="' + esc(t.id) + '">Post update</button></div>' + latest(t.goal, 30, t.id) + '</div></div>' +
      '<div class="panel-foot">' + (canDelete ? '<button type="button" class="btn ghost danger sm" data-act="deleteTask" data-id="' + esc(t.id) + '">' + icon('trash', 15) + 'Delete</button>' : '<span></span>') +
      '<div style="display:flex;gap:8px"><button type="button" class="btn sm" data-act="addBefore" data-id="' + esc(t.id) + '">Add a step before</button><button type="button" class="btn primary sm" data-act="editTask" data-id="' + esc(t.id) + '">' + icon('edit', 14) + 'Edit details</button></div></div>';
    var wasOpen = p.classList.contains('on');
    p.classList.add('on'); sc.classList.add('on'); p.setAttribute('aria-hidden', 'false');
    if (!wasOpen) setTimeout(function () { var h = $('#panelTitle'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }, 60);
  }

  // ================================================================ dialogs and forms
  var dlg = $('#dlg'), form = $('#dlgForm');
  function openDialog(o) {
    form.innerHTML = (o.stepper || '') + '<div class="dlg-h"><h2>' + esc(o.title) + '</h2>' + (o.intro ? '<p>' + o.intro + '</p>' : '') + '</div>' +
      '<div class="dlg-b">' + o.body + '<div class="out"></div></div>' +
      '<div class="dlg-f">' + (o.left || '') + '<div class="r"><button type="button" class="btn" data-cancel>' + esc(o.cancel || 'Cancel') + '</button><button type="submit" class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-ok>' + esc(o.ok || 'Save') + '</button></div></div>';
    $('[data-cancel]', form).onclick = function () { dlg.close(); };
    form.onsubmit = function (e) {
      e.preventDefault();
      showErr('');
      var res;
      try { res = o.onSubmit(); } catch (err) { showErr(err.message || String(err)); return; }
      Promise.resolve(res).then(function (msg) { if (msg === false) return; dlg.close(); if (msg) toast(typeof msg === 'string' ? msg : msg.text, msg.undo ? msg : null); })
        .catch(function (err) { if (err && err.cancelled) return; showErr(err && err.message || String(err)); });
    };
    form.oninput = form.onchange = o.onInput || null;
    if (!dlg.open) dlg.showModal();
    if (o.onOpen) o.onOpen();
    if (o.onInput) o.onInput();
    var first = form.querySelector('.dlg-b input:not([type=hidden]):not([type=radio]):not([type=checkbox]),.dlg-b textarea'); if (first) first.focus();
  }
  function showErr(msg) { var o = $('.out', form); if (o) o.innerHTML = msg ? '<div class="msg err" role="alert">' + esc(msg) + '</div>' : ''; }
  function v(name, root) { var el = (root || form).elements ? (root || form).elements[name] : (root || form).querySelector('[name="' + name + '"]'); if (!el) return undefined; if (el.length !== undefined && el.tagName !== 'SELECT') { var c = Array.prototype.filter.call(el, function (x) { return x.checked; })[0]; return c ? c.value : ''; } return el.type === 'checkbox' ? el.checked : String(el.value || '').trim(); }
  function checked(name) { return $$('input[name="' + name + '"]:checked', form).map(function (c) { return c.value; }); }
  function F(label, input, hint) { return '<label class="f"><span class="fl">' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + '</span>' + input + '</label>'; }
  function inText(name, value, ph, extra) { return '<input type="text" name="' + name + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"' + (extra || '') + '>'; }
  function inDate(name, value) { return '<input type="date" name="' + name + '" value="' + esc(value || '') + '">'; }
  function inSelect(name, opts, value, blank) { return '<select name="' + name + '">' + (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + opts.map(function (o) { var val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(val) + '"' + (val === value ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>'; }
  function knownPerson(n) { var k = String(n || '').trim().toLowerCase(); return !k || S.data.people.some(function (p) { return p.person.toLowerCase() === k; }); }
  function ownerBlock(label, value, ph, nameAttr, teamAttr) {
    nameAttr = nameAttr || 'owner'; teamAttr = teamAttr || 'ownerTeam';
    return '<div class="owner-block" style="display:flex;flex-direction:column;gap:8px">' + F(label, pick(nameAttr, value, { label: label })) +
      '<label class="f new-team" style="display:none"><span class="fl">Their team <span class="hint">new here, so we will save them</span></span>' + inSelect(teamAttr, settings().teams, '', 'Pick a team') + '</label></div>';
  }
  // Pick a person from the team directory, grouped by team (people in the state first), or type someone new
  function pick(name, value, o) {
    o = o || {};
    var ppl = S.data.people.filter(function (p) { return p.active !== false; });
    var known = ppl.some(function (p) { return p.person === value; }), isNew = !!value && !known;
    var opt = function (p) { return '<option value="' + esc(p.person) + '"' + (p.person === value ? ' selected' : '') + '>' + esc(p.person + (p.role ? ' · ' + p.role : '')) + '</option>'; };
    var groups = '';
    if (o.state) { var inSt = ppl.filter(function (p) { return p.state === o.state || L.list(p.states).indexOf(o.state) >= 0; }).sort(function (a, b) { return (a.state === o.state ? 0 : 1) - (b.state === o.state ? 0 : 1); }); if (inSt.length) groups += '<optgroup label="Work in ' + esc(o.state) + '">' + inSt.map(opt).join('') + '</optgroup>'; }
    teamOrder().forEach(function (tm) { var l = ppl.filter(function (p) { return p.team === tm; }); if (l.length) groups += '<optgroup label="' + esc(tm) + '">' + l.map(opt).join('') + '</optgroup>'; });
    return '<select class="pp" data-pp aria-label="' + esc(o.label || 'Person') + '"><option value="">' + esc(o.blank || 'Pick a person') + '</option>' + groups + '<option value="__new"' + (isNew ? ' selected' : '') + '>+ Someone new…</option></select>' +
      '<input type="text" name="' + name + '" value="' + esc(value || '') + '" placeholder="Their name" autocomplete="off" data-owner' + (isNew ? '' : ' style="display:none"') + '>';
  }
  function teamOrder() {
    var pref = ['Head office', 'Business Head', 'Finance', 'HR', 'Maintenance', 'Operations', 'Compliance', 'Tech', 'Marketing', 'Strategy'];
    var all = uniq(settings().teams.concat(S.data.people.map(function (p) { return p.team; })));
    return pref.filter(function (x) { return all.indexOf(x) >= 0; }).concat(all.filter(function (x) { return pref.indexOf(x) < 0; }));
  }
  function watchOwners() { $$('[data-owner]', form).forEach(function (inp) { var box = inp.closest('.owner-block, .cell'); var t = box && box.querySelector('.new-team'); if (t) t.style.display = knownPerson(inp.value.trim()) ? 'none' : ''; }); }
  function statePicker(name, opts, selected) {
    return '<div class="pickchips" data-picker="' + name + '">' + opts.map(function (x) { return '<label><input type="checkbox" name="' + name + '" value="' + esc(x) + '"' + (selected.indexOf(x) >= 0 ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div>';
  }
  // Goal states and their own target dates
  function goalStatesBlock(g) {
    return F('States', statePicker('states', allStates(), g ? g.states : []), 'every state this goal covers') + '<div id="stTargets"></div>' +
      '<label class="check"><input type="checkbox" name="confidential"' + (g && g.confidential ? ' checked' : '') + '><span><b>Keep this goal confidential</b><small>Only people with the edit passcode see it. Even then it stays hidden until someone turns on "Show confidential goals", so it never appears by accident on a call.</small></span></label>';
  }
  var stKey = null;
  function syncStateTargets(g) {
    var box = $('#stTargets', form); if (!box) return;
    var ss = checked('states'), key = ss.join('|'); if (key === stKey) return; stKey = key;
    var cur = {}; $$('[data-st]', box).forEach(function (el) { cur[el.dataset.st] = el.value; });
    if (ss.length < 2) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="f"><span class="fl">A different date for a state? <span class="hint">leave blank to use the target date above</span></span><div class="st-dates">' + ss.map(function (x) {
      var val = cur[x] !== undefined ? cur[x] : g && g.stateTargets && g.stateTargets[x] && g.stateTargets[x] !== g.target ? g.stateTargets[x] : '';
      return '<label><span>' + esc(x) + '</span><input type="date" data-st="' + esc(x) + '" value="' + esc(val) + '"></label>'; }).join('') + '</div></div>';
  }
  function readStateTargets() { var o = {}, t = v('target'); checked('states').forEach(function (x) { var el = $('[data-st="' + x + '"]', form); o[x] = (el && el.value) || t; }); return o; }
  function warn(msgs) { var o = $('.warns', form); if (o) o.innerHTML = msgs.length ? '<div class="msg warn">' + msgs.map(esc).join('<br>') + '</div>' : ''; }

  // ---- New goal: three short steps
  function newGoal() {
    var step = 1;
    var stepper = function () { return '<div class="stepper" id="gStepper">' + ['Goal', 'Milestones', 'First tasks'].map(function (s, i) { return (i ? '<i></i>' : '') + '<span class="' + (i + 1 === step ? 'on' : i + 1 < step ? 'done' : '') + '">' + (i + 1 < step ? '✓ ' : (i + 1) + ' ') + s + '</span>'; }).join('') + '</div>'; };
    var s = settings();
    var body = peopleList('dl-people') +
      '<div data-step="1" style="display:flex;flex-direction:column;gap:14px">' + F('What do you want to achieve?', inText('title', '', 'e.g. Start Madhya Pradesh operations')) +
      F('How will you know it is done?', inText('doneMeans', '', 'e.g. First shift running at the MP site'), 'one line everyone can agree on') + linkField('', 'goal') +
      '<div class="row2">' + F('Target date', inDate('target', '')) + F('Priority', inSelect('priority', L.PRIORITIES, 'Medium')) + '</div>' +
      '<div class="row2">' + ownerBlock('Goal owner', '', 'Who is accountable?') + F('Area', inSelect('area', s.areas, '', 'Pick an area')) + '</div>' + goalStatesBlock(null) + '</div>' +
      '<div data-step="2" style="display:none;flex-direction:column;gap:10px"><div class="msg info" id="msHelp"></div><div class="reprow ms2 rephead"><span>Milestone</span><span>Date</span><span></span></div><div id="msRows" style="display:flex;flex-direction:column;gap:8px"></div>' +
      '<button type="button" class="link" style="align-self:flex-start" data-act="wizAddMs">' + '+ Add another milestone</button></div>' +
      '<div data-step="3" style="display:none;flex-direction:column;gap:10px"><p class="muted" style="margin:0">Add the first few tasks now, or skip and add them from the goal page.</p><div class="msg info" id="tkHelp" style="display:none"></div><div class="reprow tk4 rephead"><span>Task</span><span>Owner</span><span>Due</span><span>Milestone</span><span></span></div><div id="tkRows" style="display:flex;flex-direction:column;gap:8px"></div>' +
      '<button type="button" class="link" style="align-self:flex-start" data-act="wizAddTk">+ Add another task</button></div><div class="warns"></div>';
    function msRow(t, d) { return '<div class="reprow ms2"><div class="cell">' + inText('msTitle', t, 'e.g. Equipment ordered') + '</div><div class="cell">' + inDate('msDue', d) + '</div><button type="button" class="btn ghost icon sm" data-act="wizRemove" aria-label="Remove">' + icon('x', 15) + '</button></div>'; }
    function msOptions() { return $$('#msRows .reprow', form).map(function (r, i) { var t = r.querySelector('[name=msTitle]').value.trim(); return t ? [String(i), t] : null; }).filter(Boolean); }
    function tkRow() { return '<div class="reprow tk4"><div class="cell">' + inText('tkTitle', '', 'e.g. Get vendor quotes') + '</div><div class="cell">' + '' + pick('tkOwner', '', { blank: checked('states').length > 1 ? 'Each state\'s head' : 'Owner', label: 'Owner' }) + '<label class="f new-team" style="display:none;margin-top:6px">' + inSelect('tkTeam', settings().teams, '', 'Their team') + '</label></div><div class="cell">' + inDate('tkDue', '') + '</div><div class="cell">' + inSelect('tkMs', msOptions(), '', 'None') + '</div><button type="button" class="btn ghost icon sm" data-act="wizRemove" aria-label="Remove">' + icon('x', 15) + '</button></div>'; }
    wiz = { addMs: function () { var target = v('target'); $('#msRows', form).insertAdjacentHTML('beforeend', msRow('', '')); }, addTk: function () { $('#tkRows', form).insertAdjacentHTML('beforeend', tkRow()); } };
    function go(n) {
      step = n;
      $$('[data-step]', form).forEach(function (el) { el.style.display = +el.dataset.step === step ? 'flex' : 'none'; });
      $('#gStepper', form).outerHTML = stepper();
      $('[data-ok]', form).textContent = step === 3 ? 'Create goal' : step === 2 ? 'Next: first tasks' : 'Next: milestones';
      $('[data-cancel]', form).textContent = step === 1 ? 'Cancel' : 'Back';
      $('[data-cancel]', form).onclick = function () { if (step === 1) dlg.close(); else go(step - 1); };
      $('.skip', form).style.display = step === 1 ? 'none' : '';
      $('.skip', form).textContent = step === 2 ? 'Skip milestones' : 'Skip and create';
      if (step === 2) {
        $('#msHelp', form).innerHTML = 'Work backwards from <b>' + esc(fmt(v('target'))) + '</b>. Start with the last checkpoint before the goal is done, then add the ones before it.';
        if (!$('#msRows .reprow', form)) $('#msRows', form).innerHTML = msRow('', v('target')) + msRow('', '');
      }
      if (step === 3) {
        var opts = msOptions(), ss = checked('states');
        var help = $('#tkHelp', form); help.style.display = ss.length > 1 ? '' : 'none';
        if (ss.length > 1) help.innerHTML = '<b>Leave Owner blank</b> and the task is repeated in all ' + ss.length + ' states, each copy owned by that state\'s head (' + esc(ss.map(function (x) { var h = stateHead(x); return L.stateCode(x) + ': ' + (h ? h.person : 'no head yet'); }).join(', ')) + '). <b>Type an owner</b> and it is one task done once for all states.';
        $$('[name=tkOwner]', form).forEach(function (el) { el.placeholder = ss.length > 1 ? 'State heads' : 'Owner'; });
        $$('[name=tkMs]', form).forEach(function (sel) { var cur = sel.value; sel.innerHTML = '<option value="">None</option>' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); });
        if (!$('#tkRows .reprow', form)) $('#tkRows', form).innerHTML = tkRow() + tkRow();
      }
      var f = $('[data-step="' + step + '"] input', form); if (f) f.focus();
    }
    function payload(skipMs) {
      var ms = skipMs ? [] : $$('#msRows .reprow', form).map(function (r) { return { title: r.querySelector('[name=msTitle]').value.trim(), due: r.querySelector('[name=msDue]').value }; });
      var tasks = step < 3 ? [] : $$('#tkRows .reprow', form).map(function (r) { return { title: r.querySelector('[name=tkTitle]').value.trim(), owner: r.querySelector('[name=tkOwner]').value.trim(), ownerTeam: r.querySelector('[name=tkTeam]').value, due: r.querySelector('[name=tkDue]').value, milestoneIndex: r.querySelector('[name=tkMs]').value }; })
        .filter(function (t) { return t.title; });
      var gss = checked('states');
      tasks.forEach(function (t) {
        if (t.milestoneIndex === '') delete t.milestoneIndex;
        if (!t.due) throw new Error('Add a due date for "' + t.title + '".');
        if (!t.owner && gss.length > 1) {
          var none = gss.filter(function (x) { return !stateHead(x); });
          if (none.length) throw new Error('No state head is saved yet for ' + none.join(', ') + '. Type an owner for "' + t.title + '", or add it from the goal page after saving the state heads on the Teams page.');
          t.repeat = true; t.perState = gss.map(function (x) { return { state: x, owner: stateHead(x).person, due: t.due }; });
        } else if (!t.owner) throw new Error('Add an owner for "' + t.title + '".');
      });
      ms.forEach(function (m) { if (m.title && !m.due) throw new Error('Add a date for the milestone "' + m.title + '".'); });
      return { title: v('title'), doneMeans: v('doneMeans'), link: v('link'), target: v('target'), owner: v('owner'), ownerTeam: v('ownerTeam'), area: v('area'), priority: v('priority'), milestones: ms, tasks: tasks,
        states: checked('states'), stateTargets: readStateTargets(), confidential: !!v('confidential') };
    }
    function create(skipMs) {
      var pl = payload(skipMs);
      if (pl.confidential && S.presenting) { S.presenting = false; sess('gt.showConf', '1'); } // you are working on it, so show it until the tab closes
      return save('addGoal', pl).then(function (id) { location.hash = '#/goal/' + id; return 'Goal created. Keep planning from here.'; });
    }
    stKey = null;
    openDialog({ title: 'Create a goal', intro: 'Start with the outcome and the date. You will plan backwards from there.', stepper: stepper(), body: body, ok: 'Next: milestones',
      left: '<button type="button" class="btn ghost skip" style="display:none">Skip</button>',
      onOpen: function () {
        $('.skip', form).onclick = function () { showErr(''); Promise.resolve().then(function () { return create(step === 2); }).then(function (msg) { dlg.close(); toast(msg); }).catch(function (e) { if (!e || !e.cancelled) showErr(e.message); }); };
      },
      onInput: function () {
        watchOwners(); syncStateTargets(null);
        var w = [], t = v('target');
        if (step === 1 && t && t < S.today) w.push('The target date is in the past.');
        if (step === 2) $$('[name=msDue]', form).forEach(function (el) { if (el.value && t && el.value > t) w.push('A milestone is dated after the target date (' + fmt(t) + ').'); });
        if (step === 1) checked('states').forEach(function (x) { var el = $('[data-st="' + x + '"]', form); if (el && el.value && t && el.value > t) w.push(x + '\'s date is after the target date. The goal\'s overall date will be the latest state date.'); });
        warn(uniq(w));
      },
      onSubmit: function () {
        if (step === 1) {
          if (!v('title')) throw new Error('Give the goal a name, for example "Start Madhya Pradesh operations".');
          if (!v('target')) throw new Error('Pick a target date. Everything else is planned back from it.');
          if (!v('owner')) throw new Error('Every goal needs an owner.');
          if (!knownPerson(v('owner')) && !v('ownerTeam')) throw new Error(v('owner') + ' is new here. Pick their team so we can save them for next time.');
          go(2); return false;
        }
        if (step === 2) { payload(false); go(3); return false; }
        return create(false);
      }
    });
  }
  var wiz = null;

  function editGoal(id) {
    var g = M.g[id], s = settings();
    stKey = null; delete form.dataset.ok2;
    openDialog({ title: 'Edit goal', body: peopleList('dl-people') + F('Goal', inText('title', g.title)) + F('Done when', inText('doneMeans', g.doneMeans)) + linkField(g.link, 'goal') +
      '<div class="row2">' + F('Target date', inDate('target', g.target)) + F('Priority', inSelect('priority', L.PRIORITIES, g.priority)) + '</div>' +
      '<div class="row2">' + ownerBlock('Goal owner', g.owner) + F('Area', inSelect('area', s.areas, g.area, 'No area')) + '</div>' +
      goalStatesBlock(g) +
      F('Status', inSelect('state', [['Active', 'Active'], ['Achieved', 'Achieved'], ['On hold', 'On hold'], ['Dropped', 'Dropped']], g.state), 'achieved, paused and dropped goals move to their own tab') + '<div class="warns"></div>',
      left: '<button type="button" class="btn ghost danger sm" data-act="deleteGoal" data-id="' + esc(g.id) + '">' + icon('trash', 15) + 'Delete goal</button>',
      onInput: function () { watchOwners(); syncStateTargets(g); },
      onSubmit: function () {
        var gone = g.states.filter(function (x) { return checked('states').indexOf(x) < 0; });
        if (gone.length && !form.dataset.ok2) { form.dataset.ok2 = '1'; throw new Error('Taking ' + gone.join(', ') + ' off this goal also takes it off the goal\'s milestones and tasks. Tasks only for ' + gone.join(', ') + ' that have not started are deleted, and started ones are marked Cancelled. Save again to confirm.'); }
        var ch = changes(g, { title: v('title'), doneMeans: v('doneMeans'), link: v('link'), target: v('target'), priority: v('priority'), owner: v('owner'), area: v('area'), state: v('state'),
          states: checked('states'), confidential: !!v('confidential') }, { 'owner>ownerTeam': v('ownerTeam') });
        var tg = readStateTargets(), was = {}; (g.states || []).forEach(function (x) { was[x] = (S.base.goalStates || []).filter(function (r) { return r.goal === g.id && r.state === x; }).map(function (r) { return r.target; })[0] || ''; });
        if (Object.keys(tg).some(function (x) { return tg[x] !== was[x]; })) ch.stateTargets = tg;
        if (ch.stateTargets && ch.states === undefined) ch.states = checked('states');
        if (ch.stateTargets && ch.target !== undefined && g.states.length) delete ch.target;
        return save('updateGoal', ch)
          .then(function () { if (v('state') !== 'Active' && g.state === 'Active') { location.hash = '#/goals'; return 'Goal marked ' + v('state').toLowerCase() + '.'; } return 'Goal saved'; });
      } });
  }
  // which of the goal's states a milestone or task is for (only when the goal has more than one)
  function itemStates(g, sel) {
    if (!g || (g.states || []).length < 2) return '';
    return F('States', statePicker('states', g.states, sel || g.states), 'untick the states this does not apply to');
  }
  function msForm(o) {
    var g = M.g[o.goal], m = o.id ? M.m[o.id] : null;
    var goalPick = !o.goal ? F('Goal', inSelect('goal', goalsActive().map(function (x) { return [x.id, x.title]; }), '', 'Pick a goal')) : '';
    openDialog({ title: m ? 'Edit milestone' : 'Add a milestone', intro: o.before ? 'This checkpoint has to land before <b>' + esc(o.before.title) + '</b> (' + esc(fmt(o.before.due)) + ').' : m ? '' : 'A checkpoint on the way to ' + (g ? '<b>' + esc(g.title) + '</b>' : 'a goal') + '.',
      body: goalPick + F('Milestone', inText('title', m ? m.title : '', 'e.g. Equipment ordered')) + F('Date', inDate('due', m ? m.due : o.due || ''), 'when it has to be reached') + linkField(m ? m.link : '', 'milestone') + '<div id="stBox">' + itemStates(g, m ? m.statesEff : null) + '</div><div class="warns"></div>',
      ok: m ? 'Save' : 'Add milestone',
      left: m ? '<button type="button" class="btn ghost danger sm" data-act="deleteMs" data-id="' + esc(m.id) + '">' + icon('trash', 15) + 'Delete</button>' : '',
      onInput: function () { var gg = M.g[o.goal || v('goal')], d = v('due'), w = [];
        if (!o.goal && gg && $('#stBox', form).dataset.g !== gg.id) { $('#stBox', form).dataset.g = gg.id; $('#stBox', form).innerHTML = itemStates(gg, null); } if (gg && d && d > gg.target) w.push('This is after the goal\'s target date, ' + fmt(gg.target) + '.'); if (o.before && d && d > o.before.due) w.push('This is after "' + o.before.title + '".'); warn(w); },
      onSubmit: function () {
        var sts = $('[data-picker=states]', form) ? checked('states') : undefined;
        if (sts && !sts.length) throw new Error('Pick at least one state.');
        if (m) {
          if (sts && m.states.length === 0 && sts.length === (g.states || []).length) sts = [];
          return save('updateMilestone', changes(m, { title: v('title'), due: v('due'), link: v('link'), states: sts })).then(function () { return 'Milestone saved'; });
        }
        var gid = o.goal || v('goal'); if (!gid) throw new Error('Pick the goal this milestone belongs to.');
        return save('addMilestone', { goal: gid, title: v('title'), due: v('due'), link: v('link'), states: sts || [] }).then(function () { if (!o.goal) location.hash = '#/goal/' + gid; return 'Milestone added'; });
      } });
  }
  function taskForm(o) {
    var t = o.id ? M.t[o.id] : null;
    var type = t ? t.type : o.type || 'Task';
    var gid = t ? t.goal : o.goal || '';
    var s = settings();
    function depOptions(g) {
      var ex = {}; if (t) { var st = [t.id]; while (st.length) { var x = M.t[st.pop()]; if (!x || ex[x.id]) continue; ex[x.id] = 1; st = st.concat(x.dependents); } }
      return tasksOf(g).filter(function (x) { return !ex[x.id] && (!o.before || x.id !== o.before.id) && !(t && t.group && x.group === t.group); }).sort(by(function (x) { return x.currentDeadline; }));
    }
    function depsHtml(g) {
      var list = depOptions(g), sel = t ? t.dependsOn : [];
      return list.length ? '<div class="checks">' + list.map(function (x) { return '<label><input type="checkbox" name="dependsOn" value="' + esc(x.id) + '"' + (sel.indexOf(x.id) >= 0 ? ' checked' : '') + '> <span>' + esc(x.title) + ' <span class="muted">· ' + esc(fmtS(x.currentDeadline)) + '</span></span></label>'; }).join('') + '</div>' : '<span class="muted" style="font-weight:400">No other tasks in this goal yet.</span>';
    }
    function taskStates(g) {
      var gg = M.g[g]; if (!gg || (gg.states || []).length < 2) return '';
      if (t && t.group) {
        var sib = S.data.tasks.filter(function (x) { return x.group === t.group; });
        return '<div class="msg info">One of a set repeated for each state: ' + esc(sib.map(function (x) { return x.states.join(', '); }).join(', ')) + '. This copy is for <b>' + esc(t.states.join(', ')) + '</b>.</div>' +
          '<label class="check"><input type="checkbox" name="renameGroup" checked><span><b>Use the same name in every state</b><small>If you rename it, the other states\' copies are renamed too.</small></span></label>';
      }
      return itemStates(gg, t ? t.statesEff : (M.m[o.milestone] ? M.m[o.milestone].statesEff : null)) + (t ? '' : '<div id="repBox"></div>');
    }
    var repKey = null;
    function syncRepeat() {
      var box = $('#repBox', form); if (!box) return;
      var ss = checked('states'), how = v('how') || 'repeat', key = ss.join('|') + '/' + how; if (key === repKey) return; repKey = key;
      var cur = {}; $$('#psRows .reprow', form).forEach(function (r) { cur[r.dataset.state] = { o: r.querySelector('[name=psOwner]').value, tm: r.querySelector('[name=psTeam]').value, d: r.querySelector('[name=psDue]').value }; });
      if (ss.length < 2) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="f"><span class="fl">For ' + word(ss.length, true) + ' states, is this</span><div class="howseg">' +
        '<label><input type="radio" name="how" value="once"' + (how === 'once' ? ' checked' : '') + '><span><b>Done once for all of them</b><small>One task, one owner. When it is done, it counts for every state.</small></span></label>' +
        '<label><input type="radio" name="how" value="repeat"' + (how === 'repeat' ? ' checked' : '') + '><span><b>Repeated in each state</b><small>A linked copy per state, each with its own owner, date and status.</small></span></label></div></div>' +
        (how === 'repeat' ? '<div class="reprow ps3 rephead"><span>State</span><span>Owner</span><span>Due</span></div><div id="psRows" style="display:flex;flex-direction:column;gap:8px">' + ss.map(function (x) {
          var c = cur[x] || {};
          var hd = stateHead(x), ov = c.o !== undefined ? c.o : hd ? hd.person : '';
          return '<div class="reprow ps3" data-state="' + esc(x) + '"><span class="psl">' + esc(x) + (hd ? '<small>Head: ' + esc(hd.person) + '</small>' : '') + '</span><div class="cell">' + pick('psOwner', ov, { state: x, label: x + ' owner' }) + '<label class="f new-team" style="display:none;margin-top:6px">' + inSelect('psTeam', settings().teams, c.tm || '', 'Their team') + '</label></div><div class="cell"><input type="date" name="psDue" value="' + esc(c.d || '') + '"></div></div>';
        }).join('') + '</div><p class="muted" style="margin:0;font-size:12.5px">Each state\'s head is suggested. Pick anyone from the list for any state, or add someone new. A blank date uses the due date above. Set state heads on the Teams page.</p>' : '');
      var ob = $('.owner-block', form); if (ob) ob.style.visibility = how === 'repeat' && ss.length > 1 ? 'hidden' : '';
      watchOwners();
    }
    function msSelect(g, val) { return inSelect('milestone', msOf(g).map(function (m) { return [m.id, m.title + ' · ' + fmtS(m.due)]; }), val, 'Not in a milestone'); }
    var body = peopleList('dl-people') +
      (t ? '' : '<div class="typeseg" role="radiogroup" aria-label="Type"><label><input type="radio" name="type" value="Task"' + (type === 'Task' ? ' checked' : '') + '>Task</label><label><input type="radio" name="type" value="Approval"' + (type === 'Approval' ? ' checked' : '') + '>Approval</label></div>') +
      '<div class="typeHint msg info" style="display:none">An approval is a sign-off someone has to give. The owner is the approver, and the tracker flags it when it waits too long.</div>' +
      '<label class="f"><span class="lblTitle">' + (type === 'Approval' ? 'What needs approving?' : 'Task') + '</span>' + inText('title', t ? t.title : '', type === 'Approval' ? 'e.g. Business Head approval for parts budget' : 'e.g. Place parts order') + '</label>' +
      (o.goal || t ? '' : F('Goal', inSelect('goal', goalsActive().map(function (x) { return [x.id, x.title]; }), gid, 'Pick a goal'))) +
      '<div class="row2"><div id="msBox">' + F('Milestone', msSelect(gid, t ? t.milestone : o.milestone || '')) + '</div>' + ownerBlock(type === 'Approval' ? 'Approver' : 'Owner', t ? t.owner : '', type === 'Approval' ? 'Who signs off?' : 'Who does the work?') + '</div>' +
      '<div class="row2">' + F('Start date', inDate('start', t ? t.start : ''), 'optional') + F(t && t.revisedDue ? 'Planned due date' : 'Due date', inDate('due', t ? t.due : o.due || ''), t && t.revisedDue ? 'now expected ' + fmtS(t.revisedDue) : '') + '</div>' +
      '<div id="stBox">' + taskStates(gid) + '</div>' +
      '<div class="f"><span class="fl">Can\'t start until <span class="hint">tasks that must be done first</span></span><div id="depBox">' + depsHtml(gid) + '</div></div>' +
      '<div class="f"><span class="fl">Supporting teams <span class="hint">optional</span></span><div class="pickchips">' + s.teams.map(function (tm) { return '<label><input type="checkbox" name="supportingTeams" value="' + esc(tm) + '"' + (t && t.supportingTeams.indexOf(tm) >= 0 ? ' checked' : '') + '><span>' + esc(tm) + '</span></label>'; }).join('') + '</div></div>' +
      linkField(t ? t.link : '', type === 'Approval' ? 'approval' : 'task') +
      F('Notes', '<textarea name="remarks" placeholder="Anything the owner should know">' + esc(t ? t.remarks : '') + '</textarea>', 'optional') + '<div class="warns"></div>';
    var lastGoal = gid;
    repKey = null;
    openDialog({ title: t ? 'Edit ' + (type === 'Approval' ? 'approval' : 'task') : o.before ? 'Add a step before' : type === 'Approval' ? 'Add an approval' : 'Add a task',
      intro: o.before ? '<b>' + esc(o.before.title) + '</b> will wait for this step. Its due date is set just before that one starts.' : t ? (t.revisedDue ? 'To move the date, change the status to Delayed. The first planned date is kept so delays stay visible.' : '') : 'One piece of work, one owner, one due date.',
      body: body, ok: t ? 'Save changes' : o.before ? 'Add step' : type === 'Approval' ? 'Add approval' : 'Add task',
      onInput: function (e) {
        watchOwners();
        var ty = v('type') || type, g = o.goal || (t && t.goal) || v('goal');
        $('.lblTitle', form).textContent = ty === 'Approval' ? 'What needs approving?' : 'Task';
        $('.typeHint', form).style.display = ty === 'Approval' && !t ? '' : 'none';
        var ob = $('.owner-block .fl', form); if (ob && ob.firstChild) ob.firstChild.textContent = ty === 'Approval' ? 'Approver' : 'Owner';
        if (!t) $('[data-ok]', form).textContent = o.before ? 'Add step' : ty === 'Approval' ? 'Add approval' : 'Add task';
        if (g !== lastGoal) { lastGoal = g; $('#msBox', form).innerHTML = F('Milestone', msSelect(g, '')); $('#depBox', form).innerHTML = depsHtml(g); $('#stBox', form).innerHTML = taskStates(g); repKey = null; }
        syncRepeat();
        var w = [], due = v('due'), gg = M.g[g], mm = M.m[v('milestone')];
        if (due && due < S.today && !t) w.push('This due date is already in the past.');
        if (due && mm && due > mm.due) w.push('This is due after its milestone, ' + mm.title + ' (' + fmt(mm.due) + ').');
        else if (due && gg && due > gg.target) w.push('This is due after the goal\'s target date, ' + fmt(gg.target) + '.');
        warn(w);
      },
      onSubmit: function () {
        var d = { title: v('title'), owner: v('owner'), ownerTeam: v('ownerTeam'), milestone: v('milestone') || '', start: v('start'), due: v('due'), dependsOn: checked('dependsOn'), supportingTeams: checked('supportingTeams'), remarks: v('remarks'), link: v('link') };
        if ($('[data-picker=states]', form)) { d.states = checked('states'); if (!d.states.length) throw new Error('Pick at least one state.'); }
        if (v('how') === 'repeat' && d.states && d.states.length > 1) {
          d.repeat = true;
          d.perState = $$('#psRows .reprow', form).map(function (r) {
            var ow = r.querySelector('[name=psOwner]').value.trim(), du = r.querySelector('[name=psDue]').value;
            if (!ow) throw new Error('Add an owner for ' + r.dataset.state + '.');
            if (!(du || d.due)) throw new Error('Add a due date for ' + r.dataset.state + ', or one above for every state.');
            return { state: r.dataset.state, owner: ow, ownerTeam: r.querySelector('[name=psTeam]').value, due: du || d.due };
          });
        }
        if (t && t.group) d.renameGroup = !!v('renameGroup');
        if (t) {
          d.dependsOn = d.dependsOn.concat(t.dependsOn.filter(function (id) { return !M.t[id]; })); // keep links to tasks this person can't see
          if (d.states && t.states.length === 0 && d.states.length === (M.g[t.goal].states || []).length) d.states = [];
          var ch = changes(t, { title: d.title, owner: d.owner, milestone: d.milestone, start: d.start, due: d.due, dependsOn: d.dependsOn, supportingTeams: d.supportingTeams, remarks: d.remarks, link: d.link, states: d.states }, { 'owner>ownerTeam': d.ownerTeam });
          if (t.group) ch.renameGroup = d.renameGroup;
          if (!Object.keys(ch).some(function (k) { return ['id', '_was', 'renameGroup'].indexOf(k) < 0; })) return 'Nothing changed';
          return save('updateTask', ch).then(function () { return 'Changes saved'; });
        }
        d.goal = o.goal || v('goal'); d.type = v('type') || type;
        if (!d.goal) throw new Error('Pick the goal this belongs to.');
        if (o.before) d.beforeTaskId = o.before.id;
        return save('addTask', d).then(function (id) { if (!o.goal) location.hash = '#/goal/' + d.goal; setTimeout(function () { flash(id); }, 80); return d.repeat ? 'Added for ' + plural(d.perState.length, 'state') : (d.type === 'Approval' ? 'Approval' : 'Task') + ' added'; });
      } });
  }
  // File links: say what kind of file it is, and open it in a new tab
  function linkKind(u) {
    u = String(u || '').toLowerCase();
    if (/docs\.google\.com\/spreadsheets/.test(u)) return 'Google Sheet';
    if (/docs\.google\.com\/document/.test(u)) return 'Google Doc';
    if (/docs\.google\.com\/presentation/.test(u)) return 'Google Slides';
    if (/\.xlsx?(\?|#|$)|\/:x:\/|excel|sharepoint\.com\/.*x(ls|lsx)/.test(u)) return 'Excel file';
    if (/sharepoint\.com|onedrive|1drv\.ms/.test(u)) return 'OneDrive file';
    if (/drive\.google\.com/.test(u)) return 'Drive file';
    return 'Link';
  }
  function fileLink(u, o) {
    if (!u || !/^https?:\/\//i.test(u)) return '';
    o = o || {}; var k = linkKind(u);
    var label = o.small ? '' : (o.label || (k === 'Link' ? 'Open file' : 'Open ' + k));
    return '<a class="filelink' + (o.small ? ' sm' : '') + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="' + esc((o.what ? o.what + ': ' : '') + k + ' (opens in a new tab)') + '"' + (o.small ? ' aria-label="' + esc((o.what || 'File') + ', ' + k) + '"' : '') + '>' + icon('file', o.small ? 14 : 15) + (label ? '<span>' + esc(label) + '</span>' : '') + '</a>';
  }
  function linkField(val, what) { return F('File link', inText('link', val || '', 'Paste a Google Sheet or Excel link', ' inputmode="url" autocomplete="off"'), 'optional, the ' + what + '\'s working file'); }
  // Send only what this person changed, with what they saw before, so two people editing at once don't undo each other
  function changes(rec, d, extra) {
    var out = { id: rec.id }, was = {}, txt = function (x) { return Array.isArray(x) ? x.join(', ') : x === undefined || x === null ? '' : String(x); };
    for (var k in d) {
      if (d[k] === undefined) continue;
      if (rec[k] !== undefined && txt(rec[k]) === txt(d[k])) continue;
      out[k] = d[k]; if (rec[k] !== undefined) was[k] = rec[k];
    }
    for (var e in (extra || {})) if (out[e.split('>')[0]] !== undefined) out[e.split('>')[1]] = extra[e];
    out._was = was;
    return out;
  }
  function flash(id) { var el = $('.trow[data-panel="' + id + '"]'); if (el) { el.classList.add('flash'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }

  // ---- Status changes: one tap, with a short form only where a reason or a date is needed
  var NEEDS_DETAIL = { 'Delayed': 1, 'Blocked': 1, 'Sent back': 1 };
  function setStatus(id, status) {
    var t = M.t[id]; if (!t || t.status === status) return;
    if (NEEDS_DETAIL[status]) return statusForm(t, status);
    var raw = S.base.tasks.filter(function (x) { return x.id === t.id; })[0] || t;
    var before = { id: t.id, status: t.status, _undo: true };
    ['revisedDue', 'delayReason', 'doneOn', 'blockerType', 'clearBy', 'clearDate', 'statusSince'].forEach(function (k) { before[k] = raw[k] || ''; });
    var waits = (status === 'Done' || status === 'Approved') ? t.waitingOn.map(function (id) { return M.t[id] ? '"' + M.t[id].title + '"' : 'a confidential task'; }) : [];
    save('updateStatus', { id: t.id, status: status }).then(function () {
      toast('"' + t.title + '" is now ' + status.toLowerCase() + '.' + (waits.length ? ' Note: it was still waiting on ' + waits.join(', ') + '.' : ''), { undo: function () { save('updateStatus', before).then(function () { toast('Undone'); }, fail); } });
    }, fail);
  }
  function esc2(n) { return Number(n) || 0; }
  function fail(e) { if (e && e.cancelled) return; toast(e && e.message || String(e), { error: true }); }
  function statusForm(t, status) {
    var copy = {
      'Delayed': { title: 'Mark as delayed', intro: 'Pick the new date and say why. The first planned date (' + esc(fmt(t.due)) + ') is kept, so the delay stays visible.', reason: 'Why is it late?', ph: 'e.g. Vendor moved the delivery by two weeks', ok: 'Mark as delayed' },
      'Blocked': { title: 'Mark as blocked', intro: 'Say what is in the way, so someone can help clear it. It shows at the top of Needs attention.', reason: 'What is in the way?', ph: 'e.g. Waiting for the state inspector\'s visit', ok: 'Mark as blocked' },
      'Sent back': { title: 'Send back', intro: 'Say why it was sent back and what needs to change before it can be approved.', reason: 'Why was it sent back?', ph: 'e.g. Needs a third vendor quote', ok: 'Send back' }
    }[status];
    openDialog({ title: copy.title, intro: '<b>' + esc(t.title) + '</b>. ' + copy.intro,
      body: peopleList('dl-people') + (status === 'Delayed' ? F('New date', inDate('revisedDue', t.revisedDue || ''), 'when it will be done now') : '') + F(copy.reason, inText('delayReason', t.status === status ? t.delayReason : '', copy.ph)) +
        (status === 'Blocked' ? '<div class="f"><span class="fl">What kind of blocker?</span><div class="pickchips one">' + L.BLOCKER_TYPES.map(function (x, i) { return '<label><input type="radio" name="blockerType" value="' + esc(x) + '"' + ((t.blockerType || L.BLOCKER_TYPES[0]) === x ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div></div>' +
          '<div class="row2">' + F('Who has to clear it?', '<input type="text" name="clearBy" list="dl-people" autocomplete="off" value="' + esc(t.clearBy || '') + '" placeholder="A person, team or outside party">') + F('Expected to clear by', inDate('clearDate', t.clearDate || '')) + '</div>' +
          '<div class="msg info">If it is still blocked after ' + plural(esc2((S.data.settings.escalateDays || [1])[0]), 'day') + ', the goal owner is flagged. After ' + plural(esc2((S.data.settings.escalateDays || [1, 3])[1] || 3), 'day') + ', the Business Head is.</div>' +
          F('New date', inDate('revisedDue', t.revisedDue || ''), 'optional, if the due date moves') : '') +
        (status === 'Sent back' && chainRequest(t) ? '<div class="msg info"><b>' + esc(chainRequest(t).title) + '</b> reopens for ' + esc(chainRequest(t).owner) + ' with your reason. When they mark it done again, this comes back to ' + esc(t.owner) + ' for approval.</div>' : ''),
      ok: copy.ok,
      onSubmit: function () {
        var d = { id: t.id, status: status, delayReason: v('delayReason') }; if (v('revisedDue') !== undefined) d.revisedDue = v('revisedDue');
        if (status === 'Blocked') { d.blockerType = v('blockerType'); d.clearBy = v('clearBy'); d.clearDate = v('clearDate'); }
        return save('updateStatus', d).then(function () { return 'Saved. The team can see why.'; });
      } });
  }
  // ---- Approval chain: Head office, then Business Head, then Finance. Untick any step that is not needed.
  function chainForm(o) {
    var gid = o.goal || '', steps = L.list((S.data.settings || {}).approvalChain); if (!steps.length) steps = ['Head office', 'Business Head', 'Finance'];
    function firstOf(team) { var p = S.data.people.filter(function (x) { return x.team === team && x.active !== false; })[0]; return p ? p.person : ''; }
    function reqOptions(g) { return tasksOf(g).filter(function (x) { return x.type !== 'Approval'; }).sort(by(function (x) { return x.currentDeadline; })).map(function (x) { return [x.id, x.title + (x.done ? ' (done)' : ' · due ' + fmtS(x.currentDeadline))]; }); }
    function goalBits(g) {
      return '<div class="row2">' + F('Milestone', inSelect('milestone', msOf(g).map(function (m) { return [m.id, m.title + ' · ' + fmtS(m.due)]; }), o.milestone || '', 'Not in a milestone')) +
        F('Starts when this is done', inSelect('requestId', reqOptions(g), '', 'Nothing, send it now'), 'optional') + '</div>' + itemStates(M.g[g], M.m[o.milestone] ? M.m[o.milestone].statesEff : null);
    }
    var body = peopleList('dl-people') + F('What needs approving?', inText('subject', '', 'e.g. Warehouse lease')) +
      (o.goal ? '' : F('Goal', inSelect('goal', goalsActive().map(function (x) { return [x.id, x.title]; }), '', 'Pick a goal'))) +
      '<div id="chainGoal">' + (gid ? goalBits(gid) : '') + '</div>' +
      '<div class="f"><span class="fl">Who approves, in this order <span class="hint">untick any step that is not needed</span></span><div class="chain">' + steps.map(function (lab, i) {
        return '<div class="chain-step" data-label="' + esc(lab) + '"><label class="inc"><input type="checkbox" name="inc" checked><span class="n">' + (i + 1) + '</span><b>' + esc(lab) + '</b></label>' +
          '<div class="cell">' + pick('cOwner', firstOf(lab), { blank: 'Approver', label: lab + ' approver' }) + '<label class="f new-team" style="display:none;margin-top:6px">' + inSelect('cTeam', settings().teams, settings().teams.indexOf(lab) >= 0 ? lab : '', 'Their team') + '</label></div>' +
          '<div class="cell"><input type="date" name="cDue" aria-label="' + esc(lab) + ' approval due"></div></div>';
      }).join('') + '</div></div><div class="warns"></div>';
    var lastGoal = gid;
    openDialog({ title: 'Add an approval chain', intro: 'Each sign-off waits for the one before it. If one is sent back, the request reopens with the reason, and comes back to the same approver once it is fixed.',
      body: body, ok: 'Add approval chain',
      onInput: function () {
        watchOwners();
        $$('.chain-step', form).forEach(function (r) { r.classList.toggle('off', !r.querySelector('[name=inc]').checked); });
        var g = o.goal || v('goal');
        if (g !== lastGoal) { lastGoal = g; $('#chainGoal', form).innerHTML = g ? goalBits(g) : ''; }
        var w = [], prev = '';
        $$('.chain-step:not(.off)', form).forEach(function (r) { var d = r.querySelector('[name=cDue]').value; if (d && prev && d < prev) w.push(r.dataset.label + ' is due before the step before it.'); if (d) prev = d; });
        warn(w);
      },
      onSubmit: function () {
        var g = o.goal || v('goal'); if (!g) throw new Error('Pick the goal this belongs to.');
        var sts = $('[data-picker=states]', form) ? checked('states') : [];
        if ($('[data-picker=states]', form) && !sts.length) throw new Error('Pick at least one state.');
        var d = { goal: g, subject: v('subject'), milestone: v('milestone') || '', requestId: v('requestId') || '', states: sts,
          steps: $$('.chain-step', form).map(function (r) { return { label: r.dataset.label, include: r.querySelector('[name=inc]').checked, owner: r.querySelector('[name=cOwner]').value.trim(), ownerTeam: r.querySelector('[name=cTeam]').value, due: r.querySelector('[name=cDue]').value }; }) };
        return save('addApprovalChain', d).then(function (id) { if (!o.goal) location.hash = '#/goal/' + g; setTimeout(function () { flash(id); }, 80); return 'Approval chain added'; });
      } });
  }
  // the request an approval chain waits on
  function chainRequest(t) {
    var seen = {}, stack = t.dependsOn.slice();
    while (stack.length) { var x = M.t[stack.shift()]; if (!x || seen[x.id]) continue; seen[x.id] = 1; if (x.type !== 'Approval') return x; stack = stack.concat(x.dependsOn); }
    return null;
  }
  function unblockForm(t) {
    openDialog({ title: 'Unblock', intro: '<b>' + esc(t.title) + '</b> goes back to In progress.', body: F('What changed?', inText('note', '', 'e.g. Inspector visited, licence on its way'), 'optional'), ok: 'Unblock',
      onSubmit: function () { return save('updateStatus', { id: t.id, status: 'In progress', note: v('note') }).then(function () { return 'Unblocked'; }); } });
  }
  function statusMenu(btn) {
    var t = M.t[btn.dataset.id]; if (!t) return;
    var list = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES;
    openMenu(btn, '<div class="menu compact" role="menu">' + list.map(function (s) {
      return '<button type="button" role="menuitem" data-act="setStatus" data-id="' + esc(t.id) + '" data-status="' + esc(s) + '"><span class="pill t-' + STATUS_TONE[s] + '" style="pointer-events:none"><span class="d"></span>' + esc(s) + '</span>' + (s === t.status ? '<span style="margin-left:auto;color:var(--accent)">' + icon('check', 15) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
  }
  function newMenu(btn) {
    var hasGoals = goalsActive().length > 0;
    var row = function (act, ic, b, sm, dis) { return '<button type="button" role="menuitem" data-act="' + act + '"' + (dis ? ' disabled style="opacity:.5;cursor:not-allowed"' : '') + '><span class="ico">' + icon(ic, 16) + '</span><span><b>' + b + '</b><small>' + sm + '</small></span></button>'; };
    openMenu(btn, '<div class="menu" role="menu">' + row('newGoal', 'goal', 'Goal', 'An outcome the business commits to, with a date.') +
      row('newMs', 'ms', 'Milestone', hasGoals ? 'A checkpoint on the way to a goal.' : 'Create a goal first.', !hasGoals) +
      row('newTask', 'tasks', 'Task', hasGoals ? 'One piece of work, one owner, one due date.' : 'Create a goal first.', !hasGoals) +
      row('newApproval', 'approve', 'Approval', hasGoals ? 'A sign-off someone has to give before work moves on.' : 'Create a goal first.', !hasGoals) +
      row('newChain', 'approve', 'Approval chain', hasGoals ? 'Head office, Business Head and Finance sign-offs, in order.' : 'Create a goal first.', !hasGoals) + '</div>', true);
  }
  var menuEl = null, menuBtn = null;
  function openMenu(btn, html, below) {
    closeMenu();
    var wrap = document.createElement('div'); wrap.innerHTML = html; menuEl = wrap.firstChild; menuBtn = btn;
    document.body.appendChild(menuEl);
    var r = btn.getBoundingClientRect(), w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    var left = Math.min(r.left, window.innerWidth - w - 12), top = r.bottom + 6;
    if (top + h > window.innerHeight - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
    menuEl.style.left = (left + window.scrollX) + 'px'; menuEl.style.top = (top + window.scrollY) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    var f = menuEl.querySelector('button:not([disabled])'); if (f) f.focus();
  }
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'false'); menuBtn = null; } }

  // ================================================================ events
  function currentGoal() { var r = route(); return r.name === 'goal' && M.g[r.id] && M.g[r.id].state === 'Active' ? r.id : ''; }
  var ACT = {
    newGoal: function () { newGoal(); },
    newMs: function () { msForm({ goal: currentGoal() }); },
    newTask: function () { taskForm({ goal: currentGoal() }); },
    newApproval: function () { taskForm({ goal: currentGoal(), type: 'Approval' }); },
    newChain: function () { chainForm({ goal: currentGoal() }); },
    addChain: function (b) { chainForm({ goal: b.dataset.goal, milestone: b.dataset.ms || '' }); },
    unblock: function (b) { unblockForm(M.t[b.dataset.id]); },
    addPerson: function (b) { personForm(null, b.dataset.team); },
    editPerson: function (b) { personForm(S.data.people.filter(function (p) { return p.person === b.dataset.p; })[0]); },
    setHead: function (b) {
      var st = b.dataset.s, h = stateHead(st);
      openDialog({ title: st + ' state head', intro: 'Filled in as the owner when a task is repeated in each state. You can still change it on any task.',
        body: peopleList('dl-people') + ownerBlock('State head', h ? h.person : '', 'Type a name') + '<div class="warns"></div>', ok: 'Save',
        onInput: function () { watchOwners(); },
        onSubmit: function () { return save('setStateHead', { state: st, person: v('owner'), team: v('ownerTeam') }).then(function () { return v('owner') ? v('owner') + ' is the ' + st + ' state head' : 'State head removed'; }); } });
    },
    goalState: function (b) { S.goalState[b.dataset.goal] = b.dataset.s; render(); },
    present: function () {
      S.presenting = !S.presenting; sess('gt.showConf', S.presenting ? null : '1');
      recompute(); if (S.panel && !M.t[S.panel]) closePanel();
      if (S.presenting && route().name === 'goal' && !M.g[route().id]) location.hash = '#/';
      refresh(); toast(S.presenting ? 'Confidential goals are hidden again.' : 'Showing confidential goals until you close this tab. Turn it off before sharing your screen.');
    },
    addTask: function (b) { taskForm({ goal: b.dataset.goal || currentGoal(), milestone: b.dataset.ms || '', type: b.dataset.type || 'Task' }); },
    addMs: function (b) { msForm({ goal: b.dataset.goal }); },
    addMsBefore: function (b) { var m = M.m[b.dataset.id]; msForm({ goal: m.goal, before: m, due: L.addDays(m.due, -14) }); },
    editMs: function (b) { var m = M.m[b.dataset.id]; msForm({ goal: m.goal, id: m.id }); },
    editGoal: function (b) { editGoal(b.dataset.id); },
    editTask: function (b) { taskForm({ id: b.dataset.id }); },
    addBefore: function (b) { var t = M.t[b.dataset.id]; taskForm({ goal: t.goal, milestone: t.milestone, before: t, due: L.addDays(t.start || t.due, -1) }); },
    statusMenu: function (b) { statusMenu(b); },
    setStatus: function (b) { closeMenu(); setStatus(b.dataset.id, b.dataset.status); },
    closePanel: function () { closePanel(); },
    deleteTask: function (b) {
      var t = M.t[b.dataset.id];
      openDialog({ title: 'Delete this task?', intro: '<b>' + esc(t.title) + '</b> will be removed. Any task waiting on it stops waiting. This cannot be undone.', body: '', ok: 'Delete task', danger: true,
        onSubmit: function () { return save('removeTask', { id: t.id }).then(function () { closePanel(); return 'Task deleted'; }); } });
    },
    deleteMs: function (b) {
      var m = M.m[b.dataset.id];
      openDialog({ title: 'Delete this milestone?', intro: '<b>' + esc(m.title) + '</b> will be removed. Its tasks are kept and move to "Not in a milestone".', body: '', ok: 'Delete milestone', danger: true,
        onSubmit: function () { return save('removeMilestone', { id: m.id }).then(function () { return 'Milestone deleted'; }); } });
    },
    deleteGoal: function (b) {
      var g = M.g[b.dataset.id];
      openDialog({ title: 'Delete this goal?', intro: '<b>' + esc(g.title) + '</b> and all its milestones and tasks will be removed. If work has started, mark it as Dropped instead so the record is kept.', body: '', ok: 'Delete goal', danger: true,
        onSubmit: function () { return save('removeGoal', { id: g.id }).then(function () { location.hash = '#/goals'; return 'Goal deleted'; }); } });
    },
    goalNote: function (b) { var el = $('#goalNote'), txt = el.value.trim(); if (!txt) return el.focus(); save('addNote', { goal: b.dataset.goal, text: txt }).then(function () { $('#goalNote').value = ''; toast('Update posted'); }, fail); },
    panelNote: function (b) { var el = $('#panelNote'), txt = el.value.trim(); if (!txt) return el.focus(); el.value = ''; save('addNote', { item: b.dataset.id, text: txt }).then(function () { toast('Update posted'); }, function (e) { el.value = txt; fail(e); }); },
    quick: function (b) { S.tf.quick = b.dataset.q; render(); },
    clearFilters: function () { S.tf.goal = S.tf.team = S.tf.person = S.tf.q = ''; render(); },
    wizAddMs: function () { wiz && wiz.addMs(); },
    wizAddTk: function () { wiz && wiz.addTk(); },
    wizRemove: function (b) { var r = b.closest('.reprow'); if (r) r.remove(); },
    resetDemo: function () { S.base = clone(SAMPLE_DATA); recompute(); closePanel(); refresh(); toast('Sample data reset'); },
    reload: function () { load().then(function () { refresh(); toast('Up to date'); }, fail); },
    lock: function () { S.passcode = ''; store.del(LS.pass); footer(); toast('Editing locked on this device'); load().then(refresh, function () {}); }
  };
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (menuEl && !menuEl.contains(t) && !(menuBtn && menuBtn.contains(t))) closeMenu();
    var a = t.closest && t.closest('[data-act]');
    if (a && ACT[a.dataset.act]) { if (a.disabled) return; e.preventDefault(); e.stopPropagation(); ACT[a.dataset.act](a); return; }
    if (t.closest && t.closest('a.filelink')) return; // a file link opens the file, not the panel
    var p = t.closest && t.closest('[data-panel]');
    if (p) { e.preventDefault(); openPanel(p.dataset.panel); return; }
    if (t.closest && t.closest('[data-close]')) closePanel();
  });
  // person picker: copy the choice into its name box, or open the box for someone new (runs before the form's own handlers)
  document.addEventListener('change', function (e) {
    var sl = e.target; if (!sl.matches || !sl.matches('[data-pp]')) return;
    var inp = sl.nextElementSibling;
    if (sl.value === '__new') { inp.style.display = ''; inp.value = ''; setTimeout(function () { inp.focus(); }, 0); }
    else { inp.style.display = 'none'; inp.value = sl.value; }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (menuEl) { var b = menuBtn; closeMenu(); if (b) b.focus(); } else if (S.panel && !dlg.open && !$('#unlock').open) closePanel(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('trow')) { e.preventDefault(); openPanel(e.target.dataset.panel); }
  });
  $('#newBtn').onclick = function (e) { e.stopPropagation(); if (menuEl && menuBtn === this) closeMenu(); else newMenu(this); };
  $('#scrim').onclick = closePanel;
  function onFilter(e) {
    var k = e.target.dataset && e.target.dataset.filter; if (!k) return;
    var p = k.split('.'); if (p.length === 1) S[k] = e.target.value; else S[p[0]][p[1]] = e.target.value; render();
  }
  document.addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.filter && e.target.tagName === 'SELECT') onFilter(e); });
  document.addEventListener('input', function (e) { if (e.target.dataset && e.target.dataset.filter && e.target.tagName === 'INPUT') onFilter(e); });
  window.addEventListener('hashchange', function () { closeMenu(); if (S.panel && !M.t[S.panel]) closePanel(); render(); });

  // ================================================================ start
  function gate(wrong) {
    $('#nav').innerHTML = ''; footer();
    app.innerHTML = '<form class="card gate enter" id="gateForm"><div class="brand-mark" style="width:40px;height:40px;border-radius:12px">' + '<svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 11l3.5-3.5 2.5 2.5 5-5.5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
      '<h1 class="title" style="font-size:22px">Welcome to Goal Tracker</h1><p class="muted" style="margin:0">Enter the view code your team shared with you. You only need to do this once on this device.</p>' +
      (wrong ? '<div class="msg err">That code did not work. Check it and try again.</div>' : '') +
      '<label class="f">View code<input type="password" name="code" autocomplete="current-password" required></label><button class="btn primary" type="submit" style="justify-content:center">Open the tracker</button></form>';
    var f = $('#gateForm'); f.elements.code.focus();
    f.onsubmit = function (e) { e.preventDefault(); var c = f.elements.code.value.trim(); if (!c) return; store.set(LS.view, c); start(); };
  }
  function skeleton() {
    app.innerHTML = '<div class="skel" style="height:16px;width:180px"></div><div class="skel" style="height:34px;width:340px;margin-top:12px"></div><div class="skel" style="height:18px;width:520px;max-width:100%;margin-top:12px"></div>' +
      '<div class="stats">' + '<div class="skel" style="height:96px"></div>'.repeat(4) + '</div><div class="cols section"><div class="skel" style="height:360px"></div><div class="skel" style="height:360px"></div></div>';
  }
  function start() {
    banner(); skeleton();
    load().then(function () { S.lastRoute = ''; refresh(); }).catch(function (e) {
      if (e && e.gate) return gate(e.wrong);
      app.innerHTML = '<div class="card empty"><h3>We could not load the tracker</h3><p>' + esc(e && e.message || 'Check your internet connection, then try again.') + '</p><div class="actions"><button class="btn primary" type="button" onclick="location.reload()">Try again</button></div></div>';
    });
  }
  // refresh quietly when someone comes back to the tab after a while, and every 15 minutes while it is open,
  // so a page left open overnight never shows yesterday's picture
  function quietReload(maxAge) {
    if (DEMO || document.hidden || !S.loadedAt || S.saving || pending.length || dlg.open || $('#unlock').open) return;
    if (new Date() - S.loadedAt > maxAge) load().then(refresh, function () {});
  }
  document.addEventListener('visibilitychange', function () { quietReload(5 * 60 * 1000); });
  setInterval(function () { if (!DEMO && S.data) footer(); quietReload(15 * 60 * 1000); }, 60 * 1000);
  start();
})();
