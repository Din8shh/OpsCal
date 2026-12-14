/* Goal Tracker website. Reads computed data from the Apps Script service (or the sample data) and draws three screens. */
var store = (function () {
  // localStorage can be missing or refused (private windows, embedded previews): fall back to memory.
  var mem = {};
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  return {
    getItem: function (k) { try { var l = ls(); if (l) return l.getItem(k); } catch (e) {} return k in mem ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); try { var l = ls(); if (l) l.setItem(k, v); } catch (e) {} },
    removeItem: function (k) { delete mem[k]; try { var l = ls(); if (l) l.removeItem(k); } catch (e) {} }
  };
})();
(function () {
  'use strict';
  var CFG = window.GOAL_TRACKER_CONFIG || {};
  var API = (CFG.API_URL || '').trim();
  var DEMO = !API;
  var LS = { view: 'gt.viewCode', pass: 'gt.passcode', edit: 'gt.editOn' };
  var S = { data: null, raw: null, editing: false, passcode: '' };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var app = $('#app');

  // ------------------------------------------------------------ helpers
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function parts(d) { var p = String(d).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; }
  function fmt(d) { if (!d) return ''; var p = parts(d); return (p.d < 10 ? '0' : '') + p.d + '-' + MON[p.m - 1] + '-' + p.y; }
  function fmtS(d) { if (!d) return ''; var p = parts(d); return (p.d < 10 ? '0' : '') + p.d + '-' + MON[p.m - 1]; }
  function dayName(d) { var p = parts(d); return DAYN[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()]; }
  function addDays(d, n) { var p = parts(d); var x = new Date(Date.UTC(p.y, p.m - 1, p.d + n)); return x.toISOString().slice(0, 10); }
  var diff = GoalLogic.diff;
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function hcls(h) { return 'h-' + String(h).replace(/\s/g, ''); }
  var HC = { 'Late': 'var(--red)', 'At risk': 'var(--amber)', 'On track': 'var(--green)', 'Achieved': 'var(--grey)' };
  var HT = { 'Late': 'var(--red-t)', 'At risk': 'var(--amber-t)', 'On track': 'var(--green-t)', 'Achieved': 'var(--grey-t)' };
  var SC = { 'Not started': 'var(--grey)', 'In progress': 'var(--blue)', 'Done': 'var(--green)', 'Delayed': 'var(--amber)', 'Blocked': 'var(--red)' };
  var ST = { 'Not started': 'var(--grey-t)', 'In progress': 'var(--blue-t)', 'Done': 'var(--green-t)', 'Delayed': 'var(--amber-t)', 'Blocked': 'var(--red-t)' };
  function status(s) { return '<span class="st" style="color:' + ST[s] + '"><span class="dot" style="background:' + SC[s] + '"></span>' + esc(s) + '</span>'; }
  function healthChip(h) { return '<span class="chip ' + hcls(h) + '"><span class="dot" style="background:' + HC[h] + '"></span>' + esc(h) + '</span>'; }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function tasksOf(gid) { return S.data.tasks.filter(function (t) { return t.goal === gid; }); }
  function taskById(id) { return S.data.tasks.filter(function (t) { return t.id === id; })[0]; }
  function goalById(id) { return S.data.goals.filter(function (g) { return g.id === id; })[0]; }
  function spareText(g) {
    if (g.daysToSpare === null) return '';
    if (g.daysToSpare < 0) return plural(-g.daysToSpare, 'day') + ' late';
    return plural(g.daysToSpare, 'day') + ' to spare';
  }
  function activeGoals() { return S.data.goals.filter(function (g) { return g.state === 'Active'; }); }
  function settings() {
    var s = S.data.settings || {};
    return { categories: s.categories || ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'],
             teams: unique((s.teams || ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing', 'Business Head', 'Strategy'])
               .concat(S.data.people.map(function (p) { return p.team; }))) };
  }
  function unique(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }

  // ------------------------------------------------------------ data
  function load() {
    if (DEMO) {
      if (!S.raw) S.raw = JSON.parse(JSON.stringify(SAMPLE_DATA));
      S.data = GoalLogic.compute(S.raw, SAMPLE_TODAY);
      return Promise.resolve();
    }
    var code = store.getItem(LS.view);
    if (!code) return Promise.reject({ gate: true });
    return fetch(API + '?code=' + encodeURIComponent(code)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { if (j.error === 'wrong-view-code') { store.removeItem(LS.view); throw { gate: true, wrong: true }; } throw new Error(j.error); }
      S.data = j.data;
    });
  }
  function call(action, data) {
    if (DEMO) {
      try { var res = DemoActions[action](data); S.data = GoalLogic.compute(S.raw, SAMPLE_TODAY); return Promise.resolve(res); }
      catch (e) { return Promise.reject(e); }
    }
    return fetch(API, { method: 'POST', body: JSON.stringify({ passcode: S.passcode, action: action, data: data }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) {
          if (j.error === 'wrong-passcode') { setEditing(false); store.removeItem(LS.pass); throw new Error('The edit passcode is wrong or has changed. Turn on Edit mode again.'); }
          throw new Error(j.error);
        }
        S.data = j.data; return j.result;
      });
  }

  // Local copy of the service's rules, so the sample site can be tried out. Nothing is saved.
  var DemoActions = (function () {
    function nextId(rows, pre, w) { var n = 0; rows.forEach(function (r) { var m = String(r.id).match(/(\d+)$/); if (m) n = Math.max(n, +m[1]); }); var s = String(n + 1); while (s.length < w) s = '0' + s; return pre + s; }
    function need(o, keys) { keys.forEach(function (k) { if (o[k] === undefined || String(o[k]).trim() === '') throw new Error('Missing: ' + k); }); }
    function person(name, team) {
      if (!name) return;
      if (S.raw.people.some(function (p) { return p.person === name; })) return;
      if (!team) throw new Error('"' + name + '" is new. Pick their team so they can be saved.');
      S.raw.people.push({ team: team, person: name, role: '', active: true });
    }
    function find(rows, id) { var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) throw new Error('Not found: ' + id); return r; }
    function newTask(d) {
      need(d, ['title', 'category', 'team', 'due']); person(d.owner, d.ownerTeam || d.team);
      var t = { id: nextId(S.raw.tasks, 'T-', 4), goal: d.goal, title: d.title, milestone: !!d.milestone, category: d.category, team: d.team, owner: d.owner || '',
        supportingTeams: d.supportingTeams || [], dependsOn: d.dependsOn || [], start: d.start || '', end: d.end || '', due: d.due, revisedDue: '',
        status: 'Not started', delayReason: '', remarks: d.remarks || '', doneOn: '' };
      S.raw.tasks.push(t); return t;
    }
    return {
      checkPasscode: function () { return 'ok'; },
      addGoal: function (d) {
        need(d, ['title', 'target', 'owner']); person(d.owner, d.ownerTeam);
        var id = nextId(S.raw.goals, 'G-', 2);
        S.raw.goals.push({ id: id, title: d.title, doneMeans: d.doneMeans || '', target: d.target, owner: d.owner, state: 'Active' });
        var team = (S.raw.people.filter(function (p) { return p.person === d.owner; })[0] || {}).team || 'Strategy';
        newTask({ goal: id, title: d.finalMilestone || 'Goal achieved', milestone: true, category: 'Operations', team: team, owner: d.owner, start: d.target, end: d.target, due: d.target });
        return id;
      },
      updateGoal: function (d) { var g = find(S.raw.goals, d.id); ['title', 'doneMeans', 'target', 'owner', 'state'].forEach(function (k) { if (d[k] !== undefined) g[k] = d[k]; }); person(g.owner, d.ownerTeam); return g.id; },
      removeGoal: function (d) {
        if (S.raw.tasks.some(function (t) { return t.goal === d.id && t.status !== 'Not started'; })) throw new Error('This goal has work that has started or is done. Set its state to Dropped instead, so the record is kept.');
        S.raw.tasks = S.raw.tasks.filter(function (t) { return t.goal !== d.id; }); S.raw.goals = S.raw.goals.filter(function (g) { return g.id !== d.id; }); return d.id;
      },
      addTask: function (d) { var t = newTask(d); if (d.beforeTaskId) { var n = find(S.raw.tasks, d.beforeTaskId); if (n.dependsOn.indexOf(t.id) < 0) n.dependsOn.push(t.id); } return t.id; },
      updateTask: function (d) {
        var t = find(S.raw.tasks, d.id);
        ['title', 'milestone', 'category', 'team', 'owner', 'supportingTeams', 'dependsOn', 'start', 'end', 'due', 'remarks'].forEach(function (k) { if (d[k] !== undefined) t[k] = d[k]; });
        need(t, ['title', 'category', 'team', 'due']); person(t.owner, d.ownerTeam || t.team); return t.id;
      },
      updateStatus: function (d) {
        var t = find(S.raw.tasks, d.id);
        if (d.status === 'Delayed' && (!d.revisedDue || !d.delayReason)) throw new Error('Delayed needs a revised due date and a delay reason.');
        if (d.status === 'Blocked' && !d.delayReason) throw new Error('Blocked needs a delay reason.');
        t.status = d.status; if (d.revisedDue !== undefined) t.revisedDue = d.revisedDue; if (d.delayReason !== undefined) t.delayReason = d.delayReason;
        if (d.remarks !== undefined) t.remarks = d.remarks; t.doneOn = d.status === 'Done' ? (d.doneOn || SAMPLE_TODAY) : ''; return t.id;
      },
      removeTask: function (d) {
        var t = find(S.raw.tasks, d.id); if (t.status !== 'Not started') throw new Error('Only Not started tasks can be removed. Done or started work is kept.');
        S.raw.tasks = S.raw.tasks.filter(function (x) { return x.id !== t.id; });
        S.raw.tasks.forEach(function (x) { x.dependsOn = x.dependsOn.filter(function (i) { return i !== t.id; }); }); return t.id;
      }
    };
  })();

  // ------------------------------------------------------------ chrome
  function chrome() {
    $('#asof').textContent = S.data ? 'Data as of ' + dayName(S.data.today).slice(0, 3) + ' ' + fmt(S.data.today) : '';
    var et = $('#editToggle');
    et.textContent = S.editing ? 'Leave edit mode' : 'Edit mode';
    et.classList.toggle('on', S.editing);
    $('#banner').innerHTML = DEMO ? '<div class="note"><div class="wrap">This is sample data, as of 19-Mar-2027. Changes you make here are not saved. Connect the Google Sheet to go live.</div></div>' : '';
    var r = route();
    document.querySelectorAll('[data-nav]').forEach(function (a) { a.classList.toggle('on', (r.name === 'team' ? 'team' : 'goals') === a.dataset.nav); });
  }
  function route() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    if (h[0] === 'goal' && h[1]) return { name: 'goal', id: decodeURIComponent(h[1]) };
    if (h[0] === 'team') return { name: 'team', team: h[1] ? decodeURIComponent(h[1]) : '' };
    if (h[0] === 'past') return { name: 'past' };
    return { name: 'home' };
  }
  function render() {
    chrome();
    if (!S.data) return;
    var r = route(), html;
    if (r.name === 'goal') html = viewGoal(r.id);
    else if (r.name === 'team') html = viewTeam(r.team);
    else if (r.name === 'past') html = viewPast();
    else html = viewHome();
    app.innerHTML = html;
    if (r.name === 'goal') drawRoute(r.id);
    if (r.name === 'home') drawBoard();
  }
  function setEditing(on) { S.editing = on; if (on) store.setItem(LS.edit, '1'); else store.removeItem(LS.edit); render(); }

  // ------------------------------------------------------------ HOME
  function rankedBlockers() {
    var rank = { 'Late': 0, 'At risk': 1, 'On track': 2 };
    return activeGoals().filter(function (g) { return g.holdupId; }).sort(function (a, b) {
      return (rank[a.health] - rank[b.health]) || ((a.daysToSpare || 0) - (b.daysToSpare || 0));
    });
  }
  function headline(goals) {
    if (!goals.length) return 'No active goals yet.';
    var bits = [];
    goals.forEach(function (g) {
      if (g.health === 'Late') bits.push(g.daysToSpare < 0 ? g.title + ' will miss its date by ' + plural(-g.daysToSpare, 'day') + '.' : g.title + ' is past its target date with work still open.');
      else if (g.health === 'At risk') bits.push(g.title + (g.daysToSpare === 0 ? ' has no room left.' : ' is at risk, with ' + spareText(g) + '.'));
    });
    if (!bits.length) return 'All ' + plural(goals.length, 'active goal') + ' are on track.';
    var n = rankedBlockers().length;
    if (n) bits.push(n === 1 ? 'One blocker decides it.' : (n === 2 ? 'Two blockers decide both.' : n + ' blockers decide them.'));
    return bits.join(' ');
  }
  function viewHome() {
    var goals = activeGoals();
    var c = { 'Late': 0, 'At risk': 0, 'On track': 0 };
    goals.forEach(function (g) { if (c[g.health] !== undefined) c[g.health]++; });
    var out = '<div class="lbl">' + dayName(S.data.today) + ' ' + fmt(S.data.today) + ' · ' + plural(goals.length, 'active goal') + '</div>';
    out += '<h1 class="hero">' + esc(headline(goals)) + '</h1>';
    out += '<div class="chips">' + ['Late', 'At risk', 'On track'].filter(function (h) { return c[h]; }).map(function (h) { return '<span class="chip ' + hcls(h) + '">' + c[h] + ' ' + h + '</span>'; }).join('') +
      (S.editing ? '<button class="btn primary" data-act="addGoal" type="button">Add goal</button>' : '') + '</div>';
    if (!goals.length) return out + '<div class="card empty section">No active goals. ' + (S.editing ? 'Use Add goal to start one.' : 'The strategy team adds them in Edit mode.') + '</div>' + pastLink();
    out += '<section class="card board section"><div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:12px">' +
      '<div><h2 class="sec">Where each goal stands</h2><p class="sub">Each line runs from the goal\'s first task to its target date. Nearest deadline first.</p></div>' +
      '<div class="legend"><span><span class="dot" style="width:12px;height:12px;background:var(--green)"></span>Done</span>' +
      '<span><span class="dot" style="width:12px;height:12px;border:2px solid var(--grey)"></span>To do</span>' +
      '<span><span class="dot" style="width:14px;height:14px;border:4px solid var(--red)"></span>Blocker</span>' +
      '<span><span style="width:16px;height:4px;background:var(--red)"></span>Time lost</span>' +
      '<span><span style="width:3px;height:14px;background:var(--ink)"></span>Target</span>' +
      '<span><span class="hatch" style="width:16px;height:10px"></span>Past target</span></div></div>' +
      '<div class="scroll"><div id="board" class="lanes"></div></div></section>';
    var bl = rankedBlockers();
    out += '<section class="section" style="margin-top:36px"><h2 class="sec">Critical blockers, in the order to clear them</h2>' +
      '<p class="sub">A blocker is the most overdue unfinished task standing between a goal and its date.</p>';
    if (!bl.length) out += '<div class="card empty" style="margin-top:16px">No blockers. Every goal\'s open work is on time.</div>';
    else out += '<div class="blockers">' + bl.map(blockerCard).join('') + '</div>';
    var clear = goals.filter(function (g) { return !g.holdupId; });
    if (clear.length && bl.length) out += '<p class="muted" style="margin-top:16px;font-size:15px">No blockers on ' + clear.map(function (g) {
      return esc(g.title) + (g.nextMilestone ? ' (next: ' + esc(g.nextMilestone.title) + ', ' + fmt(g.nextMilestone.due) + ')' : '');
    }).join(' or ') + '.</p>';
    return out + '</section>' + pastLink();
  }
  function pastLink() {
    var n = S.data.goals.filter(function (g) { return g.state !== 'Active'; }).length;
    return n ? '<p style="margin-top:28px;font-size:15px"><a href="#/past">' + plural(n, 'goal') + ' achieved, on hold or dropped</a></p>' : '';
  }
  function blockerCard(g, i) {
    var t = taskById(g.holdupId);
    var last = tasksOf(g.id).filter(function (x) { return x.status !== 'Done'; }).sort(function (a, b) { return a.currentDeadline < b.currentDeadline ? 1 : -1; })[0];
    var effect;
    if (g.daysToSpare !== null && g.daysToSpare < 0) effect = esc(last ? last.title : 'The goal') + ' now lands on ' + fmt(g.plannedFinish) + ', ' + plural(-g.daysToSpare, 'day') + ' after the ' + fmt(g.target) + ' target.';
    else {
      effect = g.holdupWaiting ? plural(g.holdupWaiting, 'task') + (g.holdupWaiting === 1 ? ' waits' : ' wait') + ' on it' + (last && last.id !== t.id ? ', ending with ' + esc(last.title) : '') + '. ' : '';
      effect += 'The plan has ' + plural(Math.max(g.daysToSpare || 0, 0), 'day') + ' to spare' + ((g.daysToSpare || 0) <= 0 ? ', so any further delay moves the finish.' : '.');
    }
    var ask;
    var nextDep = t.dependents.map(taskById).filter(Boolean).sort(function (a, b) { return a.currentDeadline < b.currentDeadline ? -1 : 1; })[0];
    if (t.status === 'Blocked') ask = 'Clear what is stopping it' + (t.delayReason ? ': ' + esc(t.delayReason) : '') + '.';
    else if (t.overdueBy > 0) ask = 'Get it done' + (nextDep ? ' before ' + fmt(nextDep.currentDeadline) + ', when ' + esc(nextDep.title) + ' is due.' : ' this week, or agree a new date.');
    else if (g.daysToSpare < 0) ask = 'Agree a recovery plan with ' + esc(t.owner || t.team) + ' this week, or move the target.';
    else ask = 'Hold ' + esc(t.owner || t.team) + ' to the revised date, ' + fmt(t.currentDeadline) + '.';
    return '<article class="card blocker"><div style="display:flex;align-items:center;gap:12px"><span class="num">' + (i + 1) + '</span><a class="lbl" href="#/goal/' + encodeURIComponent(g.id) + '" style="text-decoration:none">' + esc(g.title) + '</a></div>' +
      '<div><div style="font-family:var(--head);font-size:24px;font-weight:700;line-height:1.2">' + esc(t.title) + '</div>' +
      '<div style="margin-top:4px"><strong style="color:var(--red-t)">' + esc(t.lateText) + '</strong> · ' + esc(t.team) + (t.owner ? ' (' + esc(t.owner) + ')' : '') + '</div>' +
      (t.delayReason ? '<div class="muted small" style="margin-top:2px">Reason: ' + esc(t.delayReason) + '</div>' : '') + '</div>' +
      '<div class="kv"><span class="lbl" style="padding-top:2px">Effect</span><span>' + effect + '</span><span class="lbl" style="padding-top:2px">Ask</span><span style="font-weight:600">' + ask + '</span></div></article>';
  }
  function drawBoard() {
    var el = $('#board'); if (!el) return;
    var goals = activeGoals(), today = S.data.today;
    var lo = today, hi = today;
    goals.forEach(function (g) { var gt = tasksOf(g.id); gt.forEach(function (t) { var s = t.start || t.due; if (s && s < lo) lo = s; }); [g.target, g.plannedFinish].forEach(function (d) { if (d && d > hi) hi = d; }); });
    lo = addDays(lo.slice(0, 8) + '01', 0); hi = addDays(hi, 12);
    var span = Math.max(diff(hi, lo), 30);
    function P(d) { return (diff(d, lo) / span * 100).toFixed(2) + '%'; }
    var ticks = '', grid = '';
    var p = parts(lo), m = p.m, y = p.y;
    for (var i = 0; i < 40; i++) {
      var d = y + '-' + (m < 10 ? '0' : '') + m + '-01'; if (d > hi) break;
      if (d >= lo) { ticks += '<div class="abs small" style="left:' + P(d) + ';top:0;font-weight:600;color:var(--muted);padding-left:6px;border-left:1px solid var(--line);height:18px;font-size:12px">' + MON[m - 1] + (m === 1 ? ' ' + y : '') + '</div>'; grid += '<div class="abs" style="left:' + P(d) + ';top:0;bottom:0;border-left:1px solid #F0F2F5"></div>'; }
      m++; if (m > 12) { m = 1; y++; }
    }
    var lanes = goals.map(function (g) {
      var gt = tasksOf(g.id), hold = g.holdupId ? taskById(g.holdupId) : null;
      var start = gt.map(function (t) { return t.start || t.due; }).filter(Boolean).sort()[0] || today;
      var doneX = gt.filter(function (t) { return t.status === 'Done'; }).map(function (t) { return t.doneOn || t.due; }).sort().pop();
      var e = '';
      var bar = function (a, b, color, h) { if (!a || !b || b <= a) return ''; h = h || 4; return '<div class="abs" style="left:' + P(a) + ';width:calc(' + P(b) + ' - ' + P(a) + ');top:50%;height:' + h + 'px;margin-top:-' + (h / 2) + 'px;background:' + color + ';border-radius:2px"></div>'; };
      e += bar(start, g.target > g.plannedFinish ? g.target : g.target, 'var(--line)');
      if (g.plannedFinish > g.target) e += bar(g.target, g.plannedFinish, 'var(--line)');
      e += bar(start, doneX, 'var(--green)');
      if (hold && hold.due < today) e += bar(doneX && doneX > hold.due ? doneX : (doneX || hold.due), today, 'var(--red)');
      if (g.plannedFinish > g.target) e += '<div class="abs hatch" style="left:' + P(g.target) + ';width:calc(' + P(g.plannedFinish) + ' - ' + P(g.target) + ');top:50%;height:10px;margin-top:-5px;border-radius:2px"></div>';
      e += '<div class="abs" style="left:' + P(start) + ';top:50%;width:2px;height:12px;margin-top:-6px;background:var(--muted)"></div>';
      gt.forEach(function (t) {
        var x = t.status === 'Done' ? (t.doneOn || t.due) : t.currentDeadline; if (!x) return;
        var s = t.id === g.holdupId ? 'width:20px;height:20px;background:#fff;border:5px solid var(--red);z-index:2'
          : t.status === 'Done' ? 'width:12px;height:12px;background:var(--green);border:2px solid #fff' : 'width:12px;height:12px;background:#fff;border:2px solid var(--grey)';
        e += '<a class="abs" href="#/goal/' + encodeURIComponent(g.id) + '" title="' + esc(t.title + ' · ' + t.status + ' · ' + fmt(x)) + '" style="left:' + P(x) + ';top:50%;transform:translate(-50%,-50%);border-radius:50%;' + s + '"></a>';
      });
      e += '<div class="abs" style="left:' + P(g.target) + ';top:10px;bottom:22px;width:3px;margin-left:-1px;background:var(--ink);border-radius:2px"></div>';
      e += '<div class="abs" style="left:' + P(g.target) + ';bottom:-2px;transform:translateX(-50%);font-size:12px;font-weight:600;white-space:nowrap">' + fmtS(g.target) + '</div>';
      if (g.plannedFinish > g.target) e += '<div class="abs" style="left:' + P(g.plannedFinish) + ';top:-2px;transform:translateX(-30%);font-size:12px;font-weight:700;color:var(--red-t);white-space:nowrap">Plan ' + fmtS(g.plannedFinish) + '</div>';
      return '<div class="lane"><div><a class="lane-name" href="#/goal/' + encodeURIComponent(g.id) + '">' + esc(g.title) + '</a><div class="muted" style="font-size:14px">' + esc(g.ownerLabel) + '</div></div>' +
        '<div class="track">' + e + '</div>' +
        '<div><div style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:' + HC[g.health] + '"></span><span style="font-weight:700;color:' + HT[g.health] + '">' + esc(g.health) + '</span></div>' +
        '<div class="verdict">' + spareText(g) + '</div><div class="muted small">' + g.done + ' of ' + g.total + ' done · ' + (g.daysLeft >= 0 ? plural(g.daysLeft, 'day') + ' left' : plural(-g.daysLeft, 'day') + ' past target') + '</div></div></div>';
    }).join('');
    el.innerHTML = '<div class="lane" style="border:none;padding:0"><div></div><div class="track" style="height:22px">' + ticks + '</div><div class="lbl" style="padding-top:2px">Will we make it?</div></div>' +
      '<div style="position:relative"><div class="abs" style="top:0;bottom:0;left:314px;right:214px;pointer-events:none">' + grid +
      '<div class="abs" style="left:' + P(today) + ';top:-8px;bottom:0;border-left:2px dashed var(--ink)"></div></div>' + lanes + '</div>' +
      '<div class="lane" style="border:none;padding:0"><div></div><div class="track" style="height:30px"><div class="abs" style="left:' + P(today) + ';top:6px;transform:translateX(-50%);background:var(--ink);color:#fff;font-size:12px;font-weight:700;border-radius:6px;padding:2px 8px;white-space:nowrap">Today ' + fmtS(today) + '</div></div><div></div></div>';
  }

  // ------------------------------------------------------------ GOAL PAGE
  function viewGoal(id) {
    var g = goalById(id);
    if (!g) return '<div class="card empty">Goal not found. <a href="#/">Back to goals</a></div>';
    var gt = tasksOf(id), hold = g.holdupId ? taskById(g.holdupId) : null;
    var out = '<nav class="muted" style="font-size:14px"><a href="#/" class="muted">Goals</a> / ' + esc(g.id) + '</nav>';
    out += '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:8px"><div><h1 class="page">' + esc(g.title) + '</h1>' +
      '<p style="margin:8px 0 0;font-size:17px;color:#2B3341">' + (g.doneMeans ? 'Done means: ' + esc(g.doneMeans) + ' · ' : '') + 'Owner ' + esc(g.ownerLabel) + ' · Target ' + fmt(g.target) + (g.state !== 'Active' ? ' · ' + esc(g.state) : '') + '</p></div>' +
      '<div class="toolbar">' + healthChip(g.health) + (S.editing ? '<button class="btn" type="button" data-act="editGoal" data-id="' + esc(g.id) + '">Edit goal</button><button class="btn primary" type="button" data-act="addTask" data-goal="' + esc(g.id) + '">Add task</button>' : '') + '</div></div>';
    // three answers
    var big1, sub1, col1;
    if (g.health === 'Achieved') { big1 = 'Achieved'; sub1 = 'All work is done.'; col1 = 'var(--green-t)'; }
    else if (g.daysToSpare < 0) { big1 = 'Not on this plan'; sub1 = 'Planned finish ' + fmt(g.plannedFinish) + ', ' + plural(-g.daysToSpare, 'day') + ' after the target. ' + daysLeftText(g) + '.'; col1 = 'var(--red-t)'; }
    else if (g.daysToSpare === 0) { big1 = 'Only just'; sub1 = 'Planned finish ' + fmt(g.plannedFinish) + ', the target day itself. 0 days to spare, ' + daysLeftText(g).toLowerCase() + '.'; col1 = 'var(--amber-t)'; }
    else { big1 = g.health === 'At risk' ? 'Yes, if the holdup clears' : 'Yes'; sub1 = 'Planned finish ' + fmt(g.plannedFinish) + ', ' + spareText(g) + '. ' + daysLeftText(g) + '.'; col1 = HT[g.health]; }
    var inprog = gt.filter(function (t) { return !t.critical && t.status === 'In progress'; }).map(function (t) { return t.title.toLowerCase(); });
    var where = g.stepIndex > g.stepCount ? 'All steps done' : 'Step ' + g.stepIndex + ' of ' + g.stepCount;
    var whereSub = 'On the critical path. ' + g.progress + (inprog.length ? '; ' + inprog.slice(0, 2).join(' and ') + (inprog.length > 2 ? ' and more' : '') + ' in progress' : '') + '.';
    out += '<div class="answers">' + answer('Will we make it?', big1, sub1, col1, '#fff') + answer('Where are we?', where, whereSub, 'var(--ink)', '#fff') +
      (hold ? answer('Critical blocker', esc(hold.title), esc(hold.lateText) + '. ' + esc(String(hold.owner || hold.team).replace(/\.$/, '')) + '. ' + (g.holdupWaiting ? plural(g.holdupWaiting, 'task') + (g.holdupWaiting === 1 ? ' waits' : ' wait') + ' on it.' : 'Nothing else waits on it.'), 'var(--red-t)', 'var(--red-bg)')
        : answer('Critical blocker', 'None', 'No open task is late or blocked.' + (g.nextMilestone ? ' Next milestone: ' + esc(g.nextMilestone.title) + ', ' + fmt(g.nextMilestone.due) + '.' : ''), 'var(--green-t)', '#fff')) + '</div>';
    // route map
    out += '<section class="card route section"><h2 class="sec">The route to ' + fmt(g.target) + '</h2><p class="sub">Planned backwards from the target. The thick line is the critical path: if any step on it slips, the finish slips. Thin lines run alongside and must finish first.</p>' +
      '<div class="scroll"><div id="map" class="map"></div></div></section>';
    // next on critical path
    var nxt = g.criticalPath.map(taskById).filter(function (t) { return t && t.status !== 'Done'; }).slice(0, 3);
    if (nxt.length) {
      out += '<section class="section" style="margin-top:32px"><h2 class="sec" style="font-size:22px">Next on the critical path</h2><div class="next">' + nxt.map(function (t, i) {
        var head = i === 0 ? (t.id === g.holdupId ? 'Now · blocker' : 'Now') : i === 1 ? 'Then' : 'After that';
        if (t.pending === 'Due soon' && i) head += ' · ' + dueWords(t);
        var col = i === 0 && t.id === g.holdupId ? 'var(--red-t)' : i === 1 ? 'var(--blue-t)' : 'var(--muted)';
        var body = t.waitingOn.length ? 'Waiting on ' + esc(t.waitingOn.join(', ')) + '.' : (t.lateText ? esc(t.lateText) + '.' : 'Not waiting on anything.');
        if (t.delayReason) body += ' Reason: ' + esc(t.delayReason) + '.';
        return '<div class="card"><div class="lbl" style="color:' + col + '">' + head + '</div><div style="font-family:var(--head);font-size:19px;font-weight:700;margin-top:4px">' + esc(t.title) + '</div>' +
          '<div class="muted" style="font-size:14px">' + esc(t.ownerLabel) + ' · due ' + fmt(t.currentDeadline) + '</div><div style="margin-top:8px;font-size:15px">' + body + '</div>' + rowActs(t) + '</div>';
      }).join('') + '</div></section>';
    }
    out += taskTable(gt, 'All ' + plural(gt.length, 'task') + ', by category', true);
    return out;
  }
  function daysLeftText(g) { return g.daysLeft >= 0 ? plural(g.daysLeft, 'day') + ' left' : plural(-g.daysLeft, 'day') + ' past the target'; }
  function dueWords(t) { return t.daysLeft === 0 ? 'due today' : t.daysLeft === 1 ? 'due tomorrow' : 'due in ' + plural(t.daysLeft, 'day'); }
  function answer(q, big, sub, col, bg) {
    return '<div class="card answer" style="background:' + bg + '"><div class="lbl">' + q + '</div><div class="big" style="color:' + col + '">' + big + '</div><div style="margin-top:6px;font-size:15px;color:#2B3341">' + sub + '</div></div>';
  }
  function deadlineCell(t) {
    var note = t.status === 'Done' ? 'Done on ' + fmt(t.doneOn) + (t.delayedBy ? ', ' + plural(t.delayedBy, 'day') + ' late' : '')
      : t.lateText ? t.lateText : t.pending === 'Due soon' ? dueWords(t).charAt(0).toUpperCase() + dueWords(t).slice(1) : plural(t.daysLeft, 'day') + ' left';
    var col = t.overdueBy > 0 || t.status === 'Blocked' ? 'var(--red-t)' : t.delayedBy > 0 ? 'var(--amber-t)' : t.pending === 'Due soon' ? 'var(--blue-t)' : 'var(--muted)';
    var strong = col !== 'var(--muted)';
    return '<div style="white-space:nowrap">' + fmt(t.currentDeadline) + '</div>' + (t.revisedDue ? '<div class="muted small">was ' + fmt(t.due) + '</div>' : '') +
      '<div class="small" style="color:' + col + ';font-weight:' + (strong ? 700 : 400) + '">' + esc(note) + '</div>';
  }
  function rowActs(t) {
    if (!S.editing) return '';
    return '<div class="rowacts"><button class="btn small" type="button" data-act="status" data-id="' + esc(t.id) + '">Update status</button>' +
      '<button class="btn small" type="button" data-act="stepBefore" data-id="' + esc(t.id) + '">Add step before</button>' +
      '<button class="btn small" type="button" data-act="editTask" data-id="' + esc(t.id) + '">Edit</button>' +
      (t.status === 'Not started' ? '<button class="btn small danger" type="button" data-act="removeTask" data-id="' + esc(t.id) + '">Remove</button>' : '') + '</div>';
  }
  function taskTable(list, title, byCategory, showGoal) {
    var rows = '';
    var sorted = list.slice().sort(function (a, b) { return (byCategory ? a.category.localeCompare(b.category) : 0) || (a.currentDeadline < b.currentDeadline ? -1 : 1); });
    var lastCat = null;
    sorted.forEach(function (t) {
      if (byCategory && t.category !== lastCat) { rows += '<tr class="cat"><td colspan="5">' + esc(t.category) + '</td></tr>'; lastCat = t.category; }
      var meta = [t.id]; if (t.milestone) meta.push('milestone'); if (t.critical) meta.push('critical path');
      if (showGoal) { var g = goalById(t.goal); if (g) meta.push(g.title); }
      var wait = t.waitingOn.length ? 'Waiting on ' + esc(t.waitingOn.join(', ')) : '';
      var reason = t.delayReason ? '<div class="small muted">Reason: ' + esc(t.delayReason) + '</div>' : '';
      var remarks = t.remarks ? '<div class="small muted">' + esc(t.remarks) + '</div>' : '';
      rows += '<tr><td style="width:32%"><div style="font-weight:600">' + esc(t.title) + '</div><div class="small muted">' + esc(meta.join(' · ')) + '</div>' + rowActs(t) + '</td>' +
        '<td style="width:20%">' + esc(t.team) + (t.owner ? ' (' + esc(t.owner) + ')' : '') + (t.supportingTeams.length ? '<div class="small muted">With ' + esc(t.supportingTeams.join(', ')) + '</div>' : '') + '</td>' +
        '<td style="width:14%">' + status(t.status) + '</td><td style="width:16%">' + deadlineCell(t) + '</td><td style="width:18%;font-size:14px">' + (wait || '<span class="muted">Not waiting</span>') + reason + remarks + '</td></tr>';
    });
    var done = list.filter(function (t) { return t.status === 'Done'; }).length, ip = list.filter(function (t) { return t.status === 'In progress'; }).length;
    return '<section class="card section" style="margin-top:32px;overflow:hidden"><div style="padding:18px 20px 6px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
      '<h2 class="sec" style="font-size:22px">' + title + '</h2><span class="muted" style="font-size:14px">' + done + ' done · ' + ip + ' in progress · ' + (list.length - done - ip) + ' other</span></div>' +
      '<div class="scroll"><table class="t" style="min-width:880px"><thead><tr><th scope="col">Task</th><th scope="col">Owner</th><th scope="col">Status</th><th scope="col">Deadline</th><th scope="col">Waiting on</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="muted">No tasks yet.</td></tr>') + '</tbody></table></div></section>';
  }

  function drawRoute(id) {
    var el = $('#map'); if (!el) return;
    var g = goalById(id), gt = tasksOf(id), today = S.data.today;
    if (!gt.length) { el.innerHTML = '<p class="muted">No tasks yet. ' + (S.editing ? 'Use Add task, or Add step before on the final milestone.' : '') + '</p>'; el.style.minWidth = '0'; return; }
    var W = Math.max(el.clientWidth, 900);
    var crit = g.criticalPath.map(taskById).filter(Boolean);
    var side = gt.filter(function (t) { return !t.critical; }).sort(function (a, b) { return (a.start || a.due) < (b.start || b.due) ? -1 : 1; });
    function at(t) { return t.status === 'Done' ? (t.doneOn || t.due) : t.currentDeadline; }
    var lo = today, hi = g.target;
    gt.forEach(function (t) { var s = t.start || t.due; if (s < lo) lo = s; if (at(t) > hi) hi = at(t); if (t.currentDeadline > hi) hi = t.currentDeadline; });
    if (g.plannedFinish > hi) hi = g.plannedFinish;
    lo = addDays(lo, -4); hi = addDays(hi, 6);
    var span = Math.max(diff(hi, lo), 20);
    function X(d) { return diff(d, lo) / span * W; }
    // label placement
    var LW = 170, slots = {};
    var hold = g.holdupId ? taskById(g.holdupId) : null;
    var holdOnCrit = hold && hold.critical;
    var callTop = 112; // a row reserved for the blocker and destination notes
    var levelsAbove = 0, levelsBelow = 0, labels = [];
    crit.forEach(function (t, i) {
      if (holdOnCrit && t.id === hold.id) return;
      if (i === crit.length - 1) return; // destination has its own note
      var x = X(at(t)), order = ['a0', 'b0', 'a1', 'b1', 'a2', 'b2', 'a3', 'b3'];
      for (var k = 0; k < order.length; k++) {
        var s = order[k], used = slots[s] || [];
        if (used.every(function (u) { return x - LW / 2 > u + LW / 2 + 8 || x + LW / 2 < u - LW / 2 - 8; })) {
          used.push(x); slots[s] = used; labels.push({ t: t, x: x, slot: s });
          var lv = +s.slice(1) + 1; if (s[0] === 'a') levelsAbove = Math.max(levelsAbove, lv); else levelsBelow = Math.max(levelsBelow, lv); break;
        }
      }
    });
    var mainY = callTop + Math.max(levelsAbove, 1) * 52 + 22;
    var belowEnd = mainY + 22 + Math.max(levelsBelow, 1) * 58;
    var laneY0 = belowEnd + 44;
    var axisY = laneY0 + side.length * 50 + 4;
    var H = axisY + 52;
    var h = '';
    // month grid + labels
    var p = parts(lo), m = p.m, y = p.y;
    for (var i = 0; i < 40; i++) {
      var d = y + '-' + (m < 10 ? '0' : '') + m + '-01'; if (d > hi) break;
      if (d >= lo) h += '<div class="abs" style="left:' + X(d) + 'px;top:0;height:' + axisY + 'px;border-left:1px solid #F0F2F5"></div><div class="abs" style="left:' + X(d) + 'px;top:' + (axisY + 4) + 'px;padding-left:6px;font-size:12px;font-weight:600;color:var(--muted)">' + MON[m - 1] + (m === 1 ? ' ' + y : '') + '</div>';
      m++; if (m > 12) { m = 1; y++; }
    }
    var tx = X(today);
    h += '<div class="abs" style="left:' + tx + 'px;top:' + (callTop - 6) + 'px;height:' + (axisY - callTop + 6) + 'px;border-left:2px dashed var(--ink)"></div>';
    function line(a, b, yy, color, th, dash) {
      if (b <= a) return '';
      return dash ? '<div class="abs" style="left:' + a + 'px;width:' + (b - a) + 'px;top:' + yy + 'px;border-top:2px dotted ' + color + '"></div>'
        : '<div class="abs" style="left:' + a + 'px;width:' + (b - a) + 'px;top:' + (yy - th / 2) + 'px;height:' + th + 'px;background:' + color + ';border-radius:' + th / 2 + 'px"></div>';
    }
    var first = crit[0], startX = X(first.start || first.due), endT = crit[crit.length - 1], targetX = X(g.target);
    var lastDone = crit.filter(function (t) { return t.status === 'Done'; }).map(at).sort().pop();
    h += line(startX, Math.max(targetX, X(at(endT))), mainY, 'var(--line)', 6);
    if (lastDone) h += line(startX, X(lastDone), mainY, 'var(--green)', 6);
    var lateCrit = crit.filter(function (t) { return t.status !== 'Done' && (t.overdueBy > 0 || t.delayedBy > 0); })[0];
    if (lateCrit) h += line(lastDone ? X(lastDone) : startX, tx, mainY, 'var(--red)', 6);
    if (g.plannedFinish > g.target) h += '<div class="abs hatch" style="left:' + targetX + 'px;width:' + (X(g.plannedFinish) - targetX) + 'px;top:' + (mainY - 6) + 'px;height:12px;border-radius:3px"></div>';
    // side lanes
    side.forEach(function (t, i) {
      var yy = laneY0 + i * 50, a = X(t.start || t.due), b = X(at(t));
      var col = SC[t.status];
      if (t.status === 'Done') h += line(a, b, yy, 'var(--green)', 4);
      else { h += line(a, Math.min(tx, b), yy, t.status === 'Not started' ? 'var(--line)' : col, 4); h += line(Math.max(a, tx), b, yy, 'var(--line)', 4); if (b < tx && t.status !== 'Done') h += line(b, tx, yy, 'var(--red)', 4); }
      h += '<div class="abs" style="left:' + b + 'px;top:' + yy + 'px;width:12px;height:12px;transform:translate(-50%,-50%);border-radius:50%;background:' + (t.status === 'Done' ? 'var(--green)' : '#fff') + ';border:2px solid ' + (t.status === 'Not started' ? 'var(--grey)' : col) + '"></div>';
      var dep = t.dependents.map(taskById).filter(Boolean).sort(function (q, r) { return (q.critical ? 0 : 1) - (r.critical ? 0 : 1); })[0];
      if (dep) {
        var dx = X(dep.critical ? at(dep) : (dep.start || dep.due));
        if (dx > b + 8) h += line(b + 8, dx, yy, 'var(--grey)', 2, true);
        if (dep.critical) h += '<div class="abs" style="left:' + dx + 'px;top:' + mainY + 'px;height:' + (yy - mainY) + 'px;border-left:2px dotted var(--grey)"></div>';
      }
      var lab = '<strong>' + esc(t.title) + '</strong> <span class="muted">· ' + esc(t.ownerLabel) + ' · due ' + fmt(t.currentDeadline) + ' · </span><span style="color:' + ST[t.status] + ';font-weight:600">' + esc(t.lateText || t.status) + '</span>';
      var lx = Math.min(a, W - 520);
      h += '<div class="abs" style="left:' + Math.max(lx, 0) + 'px;top:' + (yy - 30) + 'px;font-size:13px;white-space:nowrap;background:#fff;padding:2px 4px">' + lab + '</div>';
    });
    // stations
    crit.forEach(function (t, i) {
      var x = X(at(t)), isEnd = i === crit.length - 1;
      if (isEnd) return;
      if (holdOnCrit && t.id === hold.id) return;
      var st = t.milestone ? 'width:20px;height:20px;background:#fff;border:4px solid ' + (t.status === 'Done' ? 'var(--green)' : 'var(--ink)') + ';border-radius:5px;transform:translate(-50%,-50%) rotate(45deg)'
        : t.status === 'Done' ? 'width:16px;height:16px;background:var(--green);border:3px solid #fff;box-shadow:0 0 0 1px var(--green);border-radius:50%;transform:translate(-50%,-50%)'
        : 'width:16px;height:16px;background:#fff;border:3px solid ' + (t.status === 'Not started' ? 'var(--grey)' : SC[t.status]) + ';border-radius:50%;transform:translate(-50%,-50%)';
      h += '<div class="abs" title="' + esc(t.title) + '" style="left:' + x + 'px;top:' + mainY + 'px;' + st + '"></div>';
    });
    labels.forEach(function (L) {
      var t = L.t, lv = +L.slot.slice(1), above = L.slot[0] === 'a';
      var sub = t.status === 'Done' ? 'Done ' + fmtS(t.doneOn || t.due) : (t.milestone ? 'Milestone · ' : '') + 'Due ' + fmtS(t.currentDeadline) + (t.pending === 'Due soon' ? ' · ' + dueWords(t).replace('due ', '') : '') + (t.lateText ? ' · ' + t.lateText.toLowerCase() : '');
      var top = above ? mainY - 22 - (lv + 1) * 52 + 4 : mainY + 18 + lv * 58;
      if (above && lv > 0) h += '<div class="abs" style="left:' + L.x + 'px;top:' + (top + 40) + 'px;height:' + (mainY - top - 52) + 'px;border-left:1px solid var(--line)"></div>';
      if (!above && lv > 0) h += '<div class="abs" style="left:' + L.x + 'px;top:' + (mainY + 12) + 'px;height:' + (top - mainY - 10) + 'px;border-left:1px solid var(--line)"></div>';
      var left = Math.min(Math.max(L.x - LW / 2, 0), W - LW);
      h += '<div class="slabel" style="left:' + left + 'px;top:' + top + 'px"><b>' + esc(t.title) + '</b><div class="muted">' + esc(sub) + '</div></div>';
    });
    // destination note, in the top row
    var ex = X(at(endT)), destW = 290, dl = Math.min(Math.max(Math.max(ex, targetX) - destW + 14, 0), W - destW);
    h += '<div class="abs" style="left:' + targetX + 'px;top:' + (callTop - 6) + 'px;height:' + (mainY - callTop + 6) + 'px;width:3px;margin-left:-1px;background:var(--ink)"></div>';
    h += '<div class="abs" style="left:' + ex + 'px;top:' + mainY + 'px;width:34px;height:34px;transform:translate(-50%,-50%);border-radius:50%;background:' + (endT.status === 'Done' ? 'var(--green)' : 'var(--ink)') + ';border:6px solid #fff;box-shadow:0 0 0 2px var(--ink);z-index:1"></div>';
    var destLine = g.daysToSpare < 0 ? '<div style="color:var(--red-t);font-weight:600">Plan lands ' + fmt(g.plannedFinish) + ': ' + plural(-g.daysToSpare, 'day') + ' late</div>'
      : '<div style="color:' + (g.daysToSpare === 0 ? 'var(--amber-t)' : 'var(--green-t)') + ';font-weight:600">' + (g.daysToSpare === 0 ? 'Plan lands on the day: 0 to spare' : 'Plan lands ' + fmt(g.plannedFinish) + ': ' + spareText(g)) + '</div>';
    h += '<div class="abs" style="left:' + dl + 'px;top:2px;width:' + destW + 'px;text-align:right;font-size:13px;line-height:1.35;padding:2px 4px">' +
      '<div class="lbl" style="font-size:11px">Destination · target ' + fmt(g.target) + '</div><div style="font-family:var(--head);font-weight:700;font-size:16px;line-height:1.25">' + esc(endT.title) + '</div>' + destLine + '</div>';
    // blocker callout, kept clear of the destination note
    if (hold) {
      var hx = X(at(hold)), hy = hold.critical ? mainY : laneY0 + side.indexOf(hold) * 50;
      h += '<div class="abs" style="left:' + hx + 'px;top:' + hy + 'px;width:30px;height:30px;transform:translate(-50%,-50%);border-radius:50%;background:#fff;border:7px solid var(--red);z-index:2"></div>';
      var cl = Math.min(Math.max(hx - 120, 0), W - 240);
      if (cl + 240 > dl - 12 && cl < dl + destW) cl = Math.max(dl - 252, 0);
      var boxBottom = 78;
      h += '<div class="abs" style="left:' + hx + 'px;top:' + (cl + 240 < hx ? 72 : boxBottom) + 'px;height:' + (hy - (cl + 240 < hx ? 72 : boxBottom)) + 'px;border-left:2px solid var(--red)"></div>';
      if (cl + 240 < hx) h += '<div class="abs" style="left:' + (cl + 240) + 'px;top:72px;width:' + (hx - cl - 240) + 'px;border-top:2px solid var(--red)"></div>';
      h += '<div class="callout" style="left:' + cl + 'px;top:6px"><div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.9">' + (hold.critical ? 'You are here · Blocker' : 'Blocker') + '</div><div style="font-weight:700;font-size:15px">' + esc(hold.title) + '</div><div>' + esc(hold.lateText) + ' · ' + esc(hold.owner || hold.team) + '</div></div>';
    }
    h += '<div class="abs" style="left:' + Math.min(Math.max(tx, 56), W - 56) + 'px;top:' + (axisY + 26) + 'px;transform:translateX(-50%);background:var(--ink);color:#fff;font-size:12px;font-weight:700;border-radius:6px;padding:2px 8px;white-space:nowrap">Today ' + fmtS(today) + '</div>';
    el.style.height = H + 'px'; el.style.width = W + 'px';
    el.innerHTML = h;
  }

  // ------------------------------------------------------------ BY TEAM
  function viewTeam(team) {
    var teams = unique(S.data.tasks.map(function (t) { return t.team; }).concat(S.data.tasks.reduce(function (a, t) { return a.concat(t.supportingTeams); }, []))).sort();
    var out = '<h1 class="page">By team</h1><p class="sub" style="font-size:17px">What a team owes, across all active goals: everything overdue, due soon, delayed or blocked.</p>';
    out += '<div class="toolbar" style="margin-top:18px"><label class="f" style="flex-direction:row;align-items:center;gap:10px">Team <select id="teamPick"><option value="">Choose a team</option>' +
      teams.map(function (t) { return '<option' + (t === team ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label></div>';
    if (!team) {
      var counts = teams.map(function (tm) { return { tm: tm, n: needs(tm, false).length }; }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; });
      return out + '<div class="card section" style="padding:8px 20px">' + (counts.length ? counts.map(function (x) {
        return '<a href="#/team/' + encodeURIComponent(x.tm) + '" style="display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--soft);text-decoration:none"><span style="font-weight:600">' + esc(x.tm) + '</span><span class="muted">' + plural(x.n, 'task') + ' need attention</span></a>';
      }).join('') : '<p class="muted">No team has anything pending.</p>') + '</div>';
    }
    var own = needs(team, false), sup = needs(team, true);
    out += groupByGoal(own, 'Owned by ' + team, 'Nothing pending that ' + team + ' owns.');
    if (sup.length) out += groupByGoal(sup, team + ' is supporting', '');
    return out;
  }
  function needs(team, supporting) {
    var active = {}; activeGoals().forEach(function (g) { active[g.id] = 1; });
    return S.data.tasks.filter(function (t) {
      if (!active[t.goal] || t.status === 'Done') return false;
      var mine = supporting ? t.supportingTeams.indexOf(team) >= 0 && t.team !== team : t.team === team;
      return mine && (t.pending || t.delayedBy > 0 || t.status === 'Blocked' || t.status === 'Delayed');
    });
  }
  function groupByGoal(list, title, emptyText) {
    if (!list.length) return emptyText ? '<div class="card empty section">' + esc(emptyText) + '</div>' : '';
    var out = '<h2 class="sec" style="margin-top:32px">' + esc(title) + '</h2>';
    activeGoals().forEach(function (g) {
      var ts = list.filter(function (t) { return t.goal === g.id; });
      if (!ts.length) return;
      out += taskTable(ts, '<a href="#/goal/' + encodeURIComponent(g.id) + '" style="text-decoration:none">' + esc(g.title) + '</a> <span class="chip ' + hcls(g.health) + '" style="font-size:13px;padding:2px 10px;vertical-align:4px">' + esc(g.health) + '</span>', false);
    });
    return out;
  }
  function viewPast() {
    var past = S.data.goals.filter(function (g) { return g.state !== 'Active'; });
    return '<nav class="muted" style="font-size:14px"><a href="#/" class="muted">Goals</a> / Past and paused</nav><h1 class="page" style="margin-top:8px">Achieved, on hold or dropped</h1>' +
      '<div class="card section" style="padding:8px 20px">' + (past.length ? past.map(function (g) {
        return '<a href="#/goal/' + encodeURIComponent(g.id) + '" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:14px 0;border-bottom:1px solid var(--soft);text-decoration:none"><span style="font-weight:600">' + esc(g.title) + '</span><span class="muted">' + esc(g.state) + ' · target ' + fmt(g.target) + ' · ' + esc(g.progress) + '</span></a>';
      }).join('') : '<p class="muted">None yet.</p>') + '</div>';
  }

  // ------------------------------------------------------------ FORMS
  var dlg = $('#dlg'), form = $('#dlgForm');
  function openForm(title, fieldsHtml, onSubmit, opts) {
    opts = opts || {};
    form.innerHTML = '<div class="dlg-h"><h2 class="sec" style="font-size:22px">' + esc(title) + '</h2>' + (opts.intro ? '<p class="sub">' + opts.intro + '</p>' : '') + '</div>' +
      '<div class="dlg-b">' + fieldsHtml + '<div id="fWarn"></div><div id="fErr"></div></div>' +
      '<div class="dlg-f"><button type="button" class="btn" value="cancel" id="fCancel">Cancel</button><button type="submit" class="btn ' + (opts.danger ? 'danger' : 'primary') + '" id="fOk">' + esc(opts.ok || 'Save') + '</button></div>';
    $('#fCancel', form).onclick = function () { dlg.close(); };
    form.onsubmit = function (e) {
      e.preventDefault();
      var btn = $('#fOk', form); btn.disabled = true; btn.textContent = 'Saving…'; $('#fErr', form).innerHTML = '';
      Promise.resolve().then(onSubmit).then(function (msg) { dlg.close(); render(); toast(msg || 'Saved'); })
        .catch(function (err) { btn.disabled = false; btn.textContent = opts.ok || 'Save'; $('#fErr', form).innerHTML = '<div class="err">' + esc(err && err.message || err) + '</div>'; });
    };
    if (opts.onInput) { form.oninput = opts.onInput; form.onchange = opts.onInput; opts.onInput(); }
    dlg.showModal();
    var f = form.querySelector('input,select,textarea'); if (f) f.focus();
  }
  function val(name) { var el = form.elements[name]; if (!el) return undefined; return el.type === 'checkbox' ? el.checked : String(el.value || '').trim(); }
  function checked(name) { return Array.prototype.slice.call(form.querySelectorAll('input[name="' + name + '"]:checked')).map(function (c) { return c.value; }); }
  function fText(name, label, value, hint, req) { return '<label class="f">' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + '<input type="text" name="' + name + '" value="' + esc(value || '') + '"' + (req ? ' required' : '') + '></label>'; }
  function fDate(name, label, value, hint) { return '<label class="f">' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + '<input type="date" name="' + name + '" value="' + esc(value || '') + '"></label>'; }
  function fArea(name, label, value) { return '<label class="f">' + label + '<textarea name="' + name + '">' + esc(value || '') + '</textarea></label>'; }
  function fSelect(name, label, opts, value, blank) { return '<label class="f">' + label + '<select name="' + name + '">' + (blank ? '<option value="">' + blank + '</option>' : '') + opts.map(function (o) { return '<option' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>'; }
  function fOwner(value, teamValue) {
    var ppl = S.data.people.filter(function (p) { return p.active !== false; });
    return '<div class="row2"><label class="f">Owner <span class="hint">type to search, or a new name</span><input type="text" name="owner" list="peopleList" autocomplete="off" value="' + esc(value || '') + '">' +
      '<datalist id="peopleList">' + ppl.map(function (p) { return '<option value="' + esc(p.person) + '">' + esc(p.person + ' (' + p.team + ')') + '</option>'; }).join('') + '</datalist></label>' +
      '<div id="newPerson"></div></div>';
  }
  function ownerWatch() {
    var name = val('owner'), box = $('#newPerson', form); if (!box) return;
    var known = !name || S.data.people.some(function (p) { return p.person === name; });
    if (known) { box.innerHTML = ''; return; }
    if (!box.innerHTML) box.innerHTML = fSelect('ownerTeam', 'Team of new person <span class="hint">saved for next time</span>', settings().teams, val('team') || '', 'Choose team');
  }
  function fChecks(name, label, items, selected, hint) {
    return '<div class="f">' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + (items.length > 6 ? '<input type="text" placeholder="Search…" data-filter="' + name + '" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-weight:400">' : '') +
      '<div class="checks" data-list="' + name + '">' + (items.length ? items.map(function (it) {
        return '<label data-text="' + esc(it.text.toLowerCase()) + '"><input type="checkbox" name="' + name + '" value="' + esc(it.value) + '"' + (selected.indexOf(it.value) >= 0 ? ' checked' : '') + '> <span>' + esc(it.text) + '</span></label>';
      }).join('') : '<span class="muted">None yet</span>') + '</div></div>';
  }
  form.addEventListener('input', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-filter'); if (!f) return;
    var q = e.target.value.toLowerCase();
    form.querySelectorAll('[data-list="' + f + '"] label').forEach(function (l) { l.style.display = l.getAttribute('data-text').indexOf(q) >= 0 ? '' : 'none'; });
  });
  function downstream(id) { var seen = {}, st = [id]; while (st.length) { var x = taskById(st.pop()); if (!x || seen[x.id]) continue; seen[x.id] = 1; st = st.concat(x.dependents); } return seen; }
  function taskFields(t, goalId, excludeFrom) {
    var s = settings(), g = goalById(goalId), ex = t && t.id ? downstream(t.id) : excludeFrom ? downstream(excludeFrom) : {};
    var others = tasksOf(goalId).filter(function (x) { return !ex[x.id]; }).map(function (x) { return { value: x.id, text: x.title + ' · due ' + fmt(x.currentDeadline) }; });
    return fText('title', 'Task', t && t.title, '', true) +
      '<div class="row2">' + fSelect('category', 'Category', s.categories, t && t.category, 'Choose') + fSelect('team', 'Owning team', s.teams, t && t.team, 'Choose') + '</div>' +
      fOwner(t && t.owner) +
      '<div class="row2">' + fDate('start', 'Start', t && t.start) + fDate('end', 'End', t && t.end) + fDate('due', 'Due date', t && t.due, t && t.revisedDue ? '(revised: ' + fmt(t.revisedDue) + ')' : '') + '</div>' +
      fChecks('dependsOn', 'Depends on', others, (t && t.dependsOn) || [], 'must be done first') +
      '<div class="f">Supporting teams<div class="inline-checks">' + s.teams.map(function (tm) { return '<label><input type="checkbox" name="supportingTeams" value="' + esc(tm) + '"' + (t && t.supportingTeams.indexOf(tm) >= 0 ? ' checked' : '') + '> ' + esc(tm) + '</label>'; }).join('') + '</div></div>' +
      '<label class="f" style="flex-direction:row;align-items:center;gap:8px;font-weight:500"><input type="checkbox" name="milestone"' + (t && t.milestone ? ' checked' : '') + '> Milestone (a key checkpoint)</label>' +
      fArea('remarks', 'Remarks', t && t.remarks);
  }
  function taskWarn(goalId) {
    return function () {
      ownerWatch();
      var g = goalById(goalId), due = val('due'), w = [];
      if (due && due < S.data.today) w.push('This due date is already in the past.');
      if (due && g && g.target && due > g.target) w.push('This is due after the goal\'s target date, ' + fmt(g.target) + '.');
      var st = val('start'), en = val('end');
      if (st && en && st > en) w.push('Start is after end.');
      $('#fWarn', form).innerHTML = w.length ? '<div class="warn">' + w.join('<br>') + '</div>' : '';
    };
  }
  function taskPayload() {
    return { title: val('title'), category: val('category'), team: val('team'), owner: val('owner'), ownerTeam: val('ownerTeam'), start: val('start'), end: val('end'), due: val('due'),
      dependsOn: checked('dependsOn'), supportingTeams: checked('supportingTeams'), milestone: val('milestone'), remarks: val('remarks') };
  }
  var ACT = {
    addGoal: function () {
      openForm('Add goal', fText('title', 'Goal', '', 'an outcome, e.g. Start Madhya Pradesh operations', true) + fText('doneMeans', 'Done means', '', 'one line everyone agrees on') +
        '<div class="row2">' + fDate('target', 'Target date') + fText('finalMilestone', 'Final milestone', 'Goal achieved', 'e.g. Go-live') + '</div>' + fOwner(''),
        function () { return call('addGoal', { title: val('title'), doneMeans: val('doneMeans'), target: val('target'), owner: val('owner'), ownerTeam: val('ownerTeam'), finalMilestone: val('finalMilestone') })
          .then(function (id) { location.hash = '#/goal/' + id; return 'Goal added. Now plan backwards with Add step before.'; }); },
        { intro: 'The goal is created with its final milestone due on the target date, ready to plan backwards from.', onInput: function () { ownerWatch(); var t = val('target'); $('#fWarn', form).innerHTML = t && t < S.data.today ? '<div class="warn">The target date is in the past.</div>' : ''; }, ok: 'Add goal' });
    },
    editGoal: function (el) {
      var g = goalById(el.dataset.id);
      openForm('Edit goal', fText('title', 'Goal', g.title, '', true) + fText('doneMeans', 'Done means', g.doneMeans) +
        '<div class="row2">' + fDate('target', 'Target date', g.target) + fSelect('state', 'State', ['Active', 'Achieved', 'On hold', 'Dropped'], g.state) + '</div>' + fOwner(g.owner) +
        (g.state === 'Active' && g.total ? '' : '') + '<div style="display:flex;justify-content:flex-start"><button type="button" class="btn small danger" id="rmGoal">Remove goal</button></div>',
        function () { return call('updateGoal', { id: g.id, title: val('title'), doneMeans: val('doneMeans'), target: val('target'), state: val('state'), owner: val('owner'), ownerTeam: val('ownerTeam') }).then(function () { return 'Goal updated'; }); },
        { intro: 'Set the state to Achieved or Dropped to take it off the Goals page. It stays in the record.', onInput: ownerWatch });
      $('#rmGoal', form).onclick = function () {
        var b = this;
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Click again to remove'; $('#fWarn', form).innerHTML = '<div class="warn">This removes the goal and its not-started tasks. A goal with started or done work cannot be removed: set it to Dropped instead.</div>'; return; }
        call('removeGoal', { id: g.id }).then(function () { dlg.close(); location.hash = '#/'; render(); toast('Goal removed'); })
          .catch(function (e) { $('#fErr', form).innerHTML = '<div class="err">' + esc(e.message || e) + '</div>'; });
      };
    },
    addTask: function (el) {
      var gid = el.dataset.goal;
      openForm('Add task', taskFields(null, gid), function () { var d = taskPayload(); d.goal = gid; return call('addTask', d).then(function () { return 'Task added'; }); },
        { intro: 'For work that runs alongside, such as hiring or licences.', onInput: taskWarn(gid), ok: 'Add task' });
    },
    stepBefore: function (el) {
      var next = taskById(el.dataset.id), due = addDays(next.start || next.due, -1);
      openForm('Add step before', taskFields({ title: '', category: '', team: '', owner: '', start: '', end: due, due: due, revisedDue: '', dependsOn: [], supportingTeams: [], milestone: false, remarks: '' }, next.goal, next.id),
        function () { var d = taskPayload(); d.goal = next.goal; d.beforeTaskId = next.id; return call('addTask', d).then(function () { return 'Step added before ' + next.title; }); },
        { intro: '"' + esc(next.title) + '" will depend on this new step. Its due date is set just before that step starts.', onInput: taskWarn(next.goal), ok: 'Add step' });
    },
    editTask: function (el) {
      var t = taskById(el.dataset.id);
      openForm('Edit task', taskFields(t, t.goal), function () { var d = taskPayload(); d.id = t.id; return call('updateTask', d).then(function () { return 'Task updated'; }); },
        { intro: 'To move a deadline, use Update status and set a revised date. The original due date is kept so delays stay visible.', onInput: taskWarn(t.goal) });
    },
    status: function (el) {
      var t = taskById(el.dataset.id);
      openForm('Update status', '<p style="margin:0;font-weight:600">' + esc(t.title) + '</p><p class="muted" style="margin:0;font-size:14px">Due ' + fmt(t.due) + (t.revisedDue ? ' · revised ' + fmt(t.revisedDue) : '') + '</p>' +
        '<div class="f">Status<div class="inline-checks">' + ['Not started', 'In progress', 'Done', 'Delayed', 'Blocked'].map(function (s) {
          return '<label><input type="radio" name="status" value="' + s + '"' + (s === t.status ? ' checked' : '') + '> ' + status(s) + '</label>'; }).join('') + '</div></div>' +
        '<div id="stExtra"></div>' + fArea('remarks', 'Remarks', t.remarks),
        function () {
          var s = form.querySelector('input[name=status]:checked').value;
          return call('updateStatus', { id: t.id, status: s, revisedDue: val('revisedDue') !== undefined ? val('revisedDue') : t.revisedDue, delayReason: val('delayReason') !== undefined ? val('delayReason') : t.delayReason, doneOn: val('doneOn'), remarks: val('remarks') })
            .then(function () { return 'Status saved'; });
        },
        { onInput: function () {
          var s = (form.querySelector('input[name=status]:checked') || {}).value, box = $('#stExtra', form);
          if (box.dataset.s === s) return; box.dataset.s = s;
          box.innerHTML = s === 'Delayed' ? '<div class="row2">' + fDate('revisedDue', 'Revised due date <span class="hint">required</span>', t.revisedDue) + '</div>' + fText('delayReason', 'Delay reason', t.delayReason, 'required')
            : s === 'Blocked' ? fText('delayReason', 'What is blocking it?', t.delayReason, 'required') + fDate('revisedDue', 'Revised due date', t.revisedDue, 'optional')
            : s === 'Done' ? fDate('doneOn', 'Done on', t.doneOn || S.data.today) : '';
        } });
    },
    removeTask: function (el) {
      var t = taskById(el.dataset.id);
      openForm('Remove task', '<p style="margin:0">Remove <strong>' + esc(t.title) + '</strong>? Any task that depends on it loses that link.</p>',
        function () { return call('removeTask', { id: t.id }).then(function () { return 'Task removed'; }); }, { ok: 'Remove', danger: true });
    }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-act]');
    if (b && ACT[b.dataset.act]) { e.preventDefault(); ACT[b.dataset.act](b); }
  });
  document.addEventListener('change', function (e) { if (e.target.id === 'teamPick') location.hash = '#/team/' + encodeURIComponent(e.target.value); });

  $('#editToggle').onclick = function () {
    if (S.editing) return setEditing(false);
    if (DEMO) { S.passcode = 'demo'; return setEditing(true); }
    var saved = store.getItem(LS.pass);
    if (saved) { S.passcode = saved; return setEditing(true); }
    openForm('Edit mode', '<label class="f">Edit passcode <span class="hint">asked once on this device</span><input type="password" name="pass" autocomplete="current-password"></label>',
      function () { S.passcode = val('pass'); return call('checkPasscode', {}).then(function () { store.setItem(LS.pass, S.passcode); S.editing = true; store.setItem(LS.edit, '1'); return 'Edit mode on'; }); },
      { intro: 'Only the strategy team has the passcode. Everyone else can still view everything.', ok: 'Unlock' });
  };
  $('#refresh').onclick = function () { start(true); };
  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var r = route(); if (r.name === 'goal') drawRoute(r.id); }, 150); });

  function gate(wrong) {
    chrome();
    app.innerHTML = '<form class="card gate" id="gateForm"><h1 class="page" style="font-size:28px">Goal Tracker</h1><p class="sub">Type the view code your strategy team shared. You only need to do this once on this device.</p>' +
      (wrong ? '<div class="err" style="margin-top:12px">That code did not work.</div>' : '') +
      '<label class="f" style="margin-top:16px">View code<input type="password" name="code" autocomplete="off" required></label><button class="btn primary" style="margin-top:14px;width:100%">Open</button></form>';
    $('#gateForm').onsubmit = function (e) { e.preventDefault(); store.setItem(LS.view, this.elements.code.value.trim()); start(); };
  }
  function start(refresh) {
    if (refresh) toast('Refreshing…');
    load().then(function () {
      if (!DEMO && store.getItem(LS.edit) && store.getItem(LS.pass)) { S.passcode = store.getItem(LS.pass); S.editing = true; }
      if (DEMO && store.getItem(LS.edit)) { S.passcode = 'demo'; S.editing = true; }
      render(); if (refresh) toast('Up to date');
    }).catch(function (e) {
      if (e && e.gate) return gate(e.wrong);
      app.innerHTML = '<div class="card empty">Could not load the data. ' + esc(e && e.message || e) + ' <button class="btn" type="button" onclick="location.reload()">Try again</button></div>';
    });
  }
  start();
})();
