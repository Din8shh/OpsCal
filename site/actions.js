/* Goal Tracker changes. One file, used by the Apps Script service (to change the Sheet) and by the website
   (to show a change at once, and to run the demo). Every action takes the stored records and changes them in place.
   db:  { goals, milestones, tasks, people, updates, settings }
   ctx: { today: "YYYY-MM-DD", now: "YYYY-MM-DD HH:mm", who: "name of the person saving" } */
var GoalActions = (function () {
  var L = (typeof GoalLogic !== 'undefined') ? GoalLogic : require('./logic.js');
  var C = (typeof SeasonCal !== 'undefined') ? SeasonCal : require('./season.js'); // the operations calendar's rules

  function fail(msg) { var e = new Error(msg); e.userFacing = true; throw e; }
  function str(v) { return v === undefined || v === null ? '' : String(v).trim(); }
  function need(v, msg) { if (!str(v)) fail(msg); return str(v); }
  function isDate(s) {
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function date(v, label, required) {
    var s = str(v);
    if (!s) { if (required) fail('Pick a ' + label.toLowerCase() + '.'); return ''; }
    if (!isDate(s)) fail(label + ' should be a date.');
    return s;
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(d) { if (!isDate(d)) return d; var p = d.split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + ' ' + p[0]; }
  // IDs are never reused: the highest number ever given out is kept in Settings ("Last IDs"),
  // so a deleted task's number (and its history) can't pass to a new one.
  function nextId(db, rows, prefix, width, field) {
    db.settings = db.settings || {};
    var last = db.settings.lastIds = db.settings.lastIds || {};
    var n = Number(last[prefix]) || 0;
    rows.forEach(function (r) { var m = String(r[field || 'id'] || '').match(/(\d+)$/); if (m) n = Math.max(n, Number(m[1])); });
    last[prefix] = n + 1;
    var s = String(n + 1); while (s.length < width) s = '0' + s; return prefix + s;
  }
  // A file link (Google Sheet, Excel on OneDrive or SharePoint, any web address). Blank clears it.
  function link(v) {
    var s = str(v); if (!s) return '';
    if (!/^https?:\/\//i.test(s)) { if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(s)) s = 'https://' + s; else fail('The file link should be a web address, like https://docs.google.com/spreadsheets/... Copy it from the address bar or the Share button.'); }
    if (/\s/.test(s) || s.length > 2000) fail('That file link doesn\'t look right. Copy it again from the Share button.');
    return s;
  }
  function find(rows, id, what) { var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) fail('That ' + what + ' no longer exists. Refresh to see the latest.'); return r; }
  function same(a, b) { return str(a).toLowerCase().replace(/\s+/g, ' ') === str(b).toLowerCase().replace(/\s+/g, ' '); }
  function who(db, name) { return db.people.filter(function (x) { return same(x.person, name); })[0]; }
  function teamOf(db, name) { var p = who(db, name); return p ? p.team : ''; }
  function canon(db, name) { var p = who(db, name); return p ? p.person : str(name); }
  function headOf(db, state) { return db.people.filter(function (x) { return x.state === state && x.active !== false; })[0]; }
  // Returns the team; names are matched ignoring case, so "ravi" is the same person as "Ravi".
  function person(db, name, team) {
    name = str(name); if (!name) return '';
    if (who(db, name)) return who(db, name).team;
    if (!str(team)) fail(name + ' is new here. Pick their team so we can save them for next time.');
    db.people.push({ team: str(team), person: name, role: '', active: true });
    return str(team);
  }
  function log(db, ctx, goal, item, text) {
    db.updates = db.updates || [];
    db.updates.push({ id: nextId(db, db.updates, 'U-', 5), at: ctx.now || ctx.today, who: ctx.who || '', goal: goal || '', item: item || '', text: text });
  }
  function settingsList(db, key, dflt) { var v = db.settings && db.settings[key]; v = L.list(v); return v.length ? v : dflt; }
  function allStates(db) { return settingsList(db, 'states', L.DEFAULT_STATES); }
  function chainSteps(db) { return settingsList(db, 'approvalChain', ['Head office', 'Business Head', 'Finance']); }
  // States for a milestone or task: must be some of the goal's states. Empty means all of the goal's states.
  function itemStates(db, goalId, v) {
    var g = find(db.goals, goalId, 'goal'), gs = L.list(g.states), s = L.list(v);
    if (!gs.length) return [];
    s.forEach(function (x) { if (gs.indexOf(x) < 0) fail(x + ' is not one of this goal\'s states. Add it to the goal first.'); });
    return s.length === gs.length ? [] : s;
  }
  function groupId(db) { return nextId(db, db.tasks, 'R-', 3, 'group'); }
  function areas(db) { return (db.settings && db.settings.areas && db.settings.areas.length) ? db.settings.areas : ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing']; }

  // A goal's states change. Work already planned keeps the states it was planned for:
  // - added states: milestones and tasks that covered "all states" are pinned to the old list, so nothing spreads silently;
  // - removed states: they come off each milestone and task; a task left with no state is deleted if it never started,
  //   otherwise set to Cancelled (kept on record); a milestone left with no state is removed (its tasks are kept).
  function changeGoalStates(db, g, was, now, ctx) {
    if (!was.length) return;
    var added = now.filter(function (x) { return was.indexOf(x) < 0; }), gone = was.filter(function (x) { return now.indexOf(x) < 0; });
    if (!added.length && !gone.length) return;
    if (!now.length) { db.milestones.concat(db.tasks).forEach(function (r) { if (r.goal === g.id) r.states = []; }); return; }
    var kept = was.filter(function (x) { return now.indexOf(x) >= 0; });
    var dropT = [], dropM = [];
    db.milestones.concat(db.tasks).forEach(function (r) {
      if (r.goal !== g.id) return;
      var l = L.list(r.states), isTask = db.tasks.indexOf(r) >= 0;
      if (!l.length) { if (added.length) r.states = kept.slice(); return; }
      var left = l.filter(function (x) { return gone.indexOf(x) < 0; });
      if (left.length === l.length) return;
      if (left.length) { r.states = left; return; }
      if (!isTask) dropM.push(r);
      else if (r.status === 'Not started' || (r.type === 'Approval' && r.status === 'Waiting')) dropT.push(r);
      else if (!L.isClosed(r)) { r.status = 'Cancelled'; r.statusSince = ctx.today; r.delayReason = 'State removed from the goal'; r.blockerType = ''; r.clearBy = ''; r.clearDate = ''; r.lastUpdated = ctx.today; }
    });
    dropM.forEach(function (m) {
      db.tasks.forEach(function (t) { if (t.milestone === m.id) t.milestone = ''; });
      db.milestones = db.milestones.filter(function (x) { return x !== m; });
    });
    var hit = [];
    dropT.forEach(function (t) { hit = hit.concat(dropTask(db, t)); });
    settleChains(db, ctx, hit.filter(function (x) { return db.tasks.indexOf(x) >= 0; }));
    log(db, ctx, g.id, g.id, (gone.length ? 'Removed ' + gone.join(', ') + ' from the goal' : 'Added ' + added.join(', ') + ' to the goal') +
      (gone.length && added.length ? ', added ' + added.join(', ') : '') +
      (dropT.length ? '. Deleted ' + dropT.length + ' unstarted task(s) for ' + gone.join(', ') : ''));
  }
  // Take a task out and every link to it
  function dropTask(db, t) {
    var hit = [];
    db.tasks = db.tasks.filter(function (x) { return x !== t; });
    db.tasks.forEach(function (x) { var l = L.list(x.dependsOn); if (l.indexOf(t.id) >= 0) { hit.push(x); x.dependsOn = l.filter(function (id) { return id !== t.id; }); } });
    return hit;
  }
  function dependents(db, t) { return db.tasks.filter(function (x) { return L.list(x.dependsOn).indexOf(t.id) >= 0; }); }
  // After a task is deleted or reopened, approvals follow what they wait on:
  // every step whose earlier steps are all closed is Waiting; any later step goes back to Not started.
  function settleChains(db, ctx, list) {
    list.forEach(function (x) {
      if (x.type !== 'Approval' || (x.status !== 'Not started' && x.status !== 'Waiting')) return;
      var deps = L.list(x.dependsOn).map(function (id) { return db.tasks.filter(function (y) { return y.id === id; })[0]; }).filter(Boolean);
      var ready = deps.every(L.isClosed);
      var want = ready ? 'Waiting' : 'Not started';
      if (x.status === want) return;
      x.status = want; x.statusSince = ctx.today; x.lastUpdated = ctx.today;
      if (want === 'Waiting') log(db, ctx, x.goal, x.id, '"' + x.title + '" is now waiting on ' + (x.owner || 'the approver'));
    });
  }
  function goalFields(db, g, d, ctx) {
    if (d.title !== undefined) g.title = need(d.title, 'Give the goal a name, for example "Start Madhya Pradesh operations".');
    if (d.doneMeans !== undefined) g.doneMeans = str(d.doneMeans);
    if (d.link !== undefined) g.link = link(d.link);
    if (d.target !== undefined) g.target = date(d.target, 'Target date');
    if (d.start !== undefined) g.start = date(d.start, 'Start date');
    if (d.confidential !== undefined) g.confidential = L.yes(d.confidential);
    if (d.states !== undefined) {
      var ok = allStates(db), ss = L.list(d.states);
      ss.forEach(function (x) { if (ok.indexOf(x) < 0) fail(x + ' is not on the list of states. Add it in Settings first.'); });
      var was = L.list(g.states);
      if (g.id) changeGoalStates(db, g, was, ss, ctx);
      g.states = ss;
    }
    if (d.states !== undefined || d.stateTargets !== undefined) {
      db.goalStates = db.goalStates || [];
      var tg = d.stateTargets || {}, mine = db.goalStates.filter(function (r) { return r.goal === g.id; }), keep = [];
      L.list(g.states).forEach(function (s) {
        var row = mine.filter(function (r) { return r.state === s; })[0];
        var dt = tg[s] !== undefined && str(tg[s]) ? date(tg[s], s + ' target date') : (row && row.target) || g.target;
        if (!dt) fail('Pick a target date for ' + s + '.');
        keep.push({ goal: g.id, state: s, target: dt });
      });
      db.goalStates = db.goalStates.filter(function (r) { return r.goal !== g.id; }).concat(keep);
      if (keep.length) g.target = keep.map(function (r) { return r.target; }).sort().pop();
    }
    if (!g.target) fail('Pick a target date.');
    if (g.start && g.start > g.target) fail('The start date is after the target date.');
    if (d.owner !== undefined) { g.owner = canon(db, need(d.owner, 'Every goal needs an owner.')); person(db, g.owner, d.ownerTeam); }
    if (d.area !== undefined) { g.area = str(d.area); if (g.area && areas(db).indexOf(g.area) < 0) fail('Area should be one of: ' + areas(db).join(', ') + '.'); }
    if (d.priority !== undefined) { g.priority = str(d.priority) || 'Medium'; if (L.PRIORITIES.indexOf(g.priority) < 0) fail('Priority should be High, Medium or Low.'); }
    if (d.state !== undefined) { g.state = str(d.state) || 'Active'; if (L.GOAL_STATES.indexOf(g.state) < 0) fail('State should be one of: ' + L.GOAL_STATES.join(', ') + '.'); }
  }
  function milestone(db, ctx, d) {
    var m = { id: nextId(db, db.milestones, 'M-', 3), goal: d.goal, title: need(d.title, 'Give the milestone a name, for example "Equipment sourced".'), due: date(d.due, 'Milestone date', true), states: itemStates(db, d.goal, d.states), link: link(d.link), lastUpdated: ctx.today };
    db.milestones.push(m); return m;
  }
  var TO_APPROVAL = { 'Not started': 'Not started', 'In progress': 'Waiting', 'Delayed': 'Waiting', 'Blocked': 'Waiting', 'Done': 'Approved', 'Cancelled': 'Cancelled' };
  var TO_TASK = { 'Not started': 'Not started', 'Waiting': 'In progress', 'Sent back': 'In progress', 'Approved': 'Done', 'Cancelled': 'Cancelled' };
  // Someone else changed a field after this person opened the form: say who, instead of overwriting their change.
  function shown(v) { return Array.isArray(v) ? v.join(', ') : str(v); }
  function checkStale(db, r, d) {
    var was = d._was; if (!was || typeof was !== 'object') return;
    for (var k in was) {
      if (d[k] === undefined || r[k] === undefined) continue;
      if (shown(r[k]) === shown(was[k]) || shown(r[k]) === shown(d[k])) continue;
      var last = (db.updates || []).filter(function (u) { return u.item === r.id; }).pop();
      fail((last && last.who ? last.who : 'Someone') + ' changed this' + (last ? ' on ' + nice(String(last.at).slice(0, 10)) : '') + ' while you were editing (' + k.replace(/([A-Z])/g, ' $1').toLowerCase() + ' is now "' + shown(r[k]) + '"). Refresh to see their change, then make yours again.');
    }
  }
  function taskFields(db, t, d) {
    if (d.title !== undefined) t.title = need(d.title, 'Give the task a name so people know what it is.');
    if (d.type !== undefined) {
      var ty = d.type === 'Approval' ? 'Approval' : 'Task';
      if (t.type && ty !== t.type) t.status = (ty === 'Approval' ? TO_APPROVAL : TO_TASK)[t.status] || 'Not started';
      t.type = ty;
    }
    if (d.owner !== undefined) { t.owner = canon(db, need(d.owner, t.type === 'Approval' ? 'Who needs to approve this?' : 'Every task needs an owner.')); t.team = person(db, t.owner, d.ownerTeam); }
    if (d.milestone !== undefined) { t.milestone = str(d.milestone); if (t.milestone) { var m = find(db.milestones, t.milestone, 'milestone'); if (m.goal !== t.goal) fail('That milestone belongs to another goal.'); } }
    if (d.states !== undefined) t.states = itemStates(db, t.goal, d.states);
    if (d.supportingTeams !== undefined) t.supportingTeams = L.list(d.supportingTeams);
    if (d.dependsOn !== undefined) {
      // "hidden" stands for tasks in confidential goals the person could not see: keep those links as they are
      var asked = L.list(d.dependsOn);
      if (asked.indexOf('hidden') >= 0) {
        var conf = {}; db.goals.forEach(function (g) { if (L.yes(g.confidential)) conf[g.id] = 1; });
        var kept = L.list(t.dependsOn).filter(function (id) { var x = db.tasks.filter(function (k) { return k.id === id; })[0]; return x && conf[x.goal]; });
        asked = asked.filter(function (id) { return id !== 'hidden'; }).concat(kept.filter(function (id) { return asked.indexOf(id) < 0; }));
      }
      t.dependsOn = asked.filter(function (id) { return id !== t.id; });
      t.dependsOn.forEach(function (id) { find(db.tasks, id, 'task'); });
      // refuse loops: nothing this task depends on may depend on it
      var seen = {}, stack = t.dependsOn.slice();
      while (stack.length) { var id = stack.pop(); if (id === t.id) fail('That would make the tasks wait on each other in a loop. Pick a different task.'); if (seen[id]) continue; seen[id] = 1; var x = db.tasks.filter(function (k) { return k.id === id; })[0]; if (x) stack = stack.concat(L.list(x.dependsOn)); }
    }
    if (d.start !== undefined) t.start = date(d.start, 'Start date');
    if (d.due !== undefined) t.due = date(d.due, 'Due date', true);
    if (d.remarks !== undefined) t.remarks = str(d.remarks);
    if (d.link !== undefined) t.link = link(d.link);
    if (t.start && t.due && t.start > t.due) fail('The start date is after the due date.');
  }

  var A = {
    checkPasscode: function () { return 'ok'; },

    // A goal, optionally with its milestones and first tasks, in one go (the "Create goal" steps).
    addGoal: function (db, d, ctx) {
      var g = { id: nextId(db, db.goals, 'G-', 2), title: '', doneMeans: '', link: '', start: ctx.today, target: '', owner: '', area: '', priority: 'Medium', state: 'Active', confidential: false, states: [], lastUpdated: ctx.today };
      goalFields(db, g, { title: d.title, doneMeans: d.doneMeans, link: d.link || '', start: d.start || (d.target && d.target < ctx.today ? d.target : ctx.today), target: d.target || '', owner: d.owner, ownerTeam: d.ownerTeam, area: d.area || '', priority: d.priority || 'Medium',
        confidential: !!d.confidential, states: d.states || [], stateTargets: d.stateTargets || {} }, ctx);
      db.goals.push(g);
      var ms = (d.milestones || []).filter(function (m) { return str(m.title); }).map(function (m) { return milestone(db, ctx, { goal: g.id, title: m.title, due: m.due || g.target, states: m.states || [] }); });
      (d.tasks || []).filter(function (t) { return str(t.title); }).forEach(function (t) {
        var m = ms[Number(t.milestoneIndex)];
        A.addTask(db, { goal: g.id, milestone: m ? m.id : '', title: t.title, owner: t.owner, ownerTeam: t.ownerTeam, due: t.due, type: t.type, states: t.states || [], repeat: t.repeat, perState: t.perState }, ctx, true);
      });
      log(db, ctx, g.id, g.id, 'Created the goal');
      return g.id;
    },
    updateGoal: function (db, d, ctx) {
      var g = find(db.goals, d.id, 'goal'), was = g.state, wasTarget = g.target, wasConf = L.yes(g.confidential);
      checkStale(db, g, d);
      goalFields(db, g, d, ctx);
      g.lastUpdated = ctx.today;
      log(db, ctx, g.id, g.id, was !== g.state ? 'Marked the goal ' + g.state.toLowerCase() : wasTarget !== g.target ? 'Moved the target date to ' + nice(g.target) : d.confidential !== undefined && L.yes(d.confidential) !== wasConf ? (g.confidential ? 'Made the goal confidential' : 'Made the goal visible to everyone') : 'Edited the goal');
      return g.id;
    },
    removeGoal: function (db, d, ctx) {
      var g = find(db.goals, d.id, 'goal');
      if (db.tasks.some(function (t) { return t.goal === g.id && t.status !== 'Not started' && !(t.type === 'Approval' && t.status === 'Waiting'); }))
        fail('Work on this goal has already started, so it cannot be deleted. Mark it as Dropped instead to keep the record.');
      var hit = [];
      db.tasks.filter(function (t) { return t.goal === g.id; }).forEach(function (t) { hit = hit.concat(dropTask(db, t)); });
      db.milestones = db.milestones.filter(function (m) { return m.goal !== g.id; });
      db.goals = db.goals.filter(function (x) { return x.id !== g.id; });
      db.goalStates = (db.goalStates || []).filter(function (r) { return r.goal !== g.id; });
      db.updates = (db.updates || []).filter(function (u) { return u.goal !== g.id; });
      settleChains(db, ctx, hit.filter(function (x) { return db.tasks.indexOf(x) >= 0; }));
      log(db, ctx, '', '', 'Deleted ' + (L.yes(g.confidential) ? 'a confidential goal' : 'the goal "' + g.title + '"') + ' (' + g.id + ')' + (hit.some(function (x) { return x.goal !== g.id; }) ? '. Tasks in other goals no longer wait on it.' : ''));
      return g.id;
    },

    addMilestone: function (db, d, ctx) {
      var g = find(db.goals, d.goal, 'goal');
      var m = milestone(db, ctx, d);
      log(db, ctx, g.id, m.id, 'Added the milestone "' + m.title + '"');
      return m.id;
    },
    updateMilestone: function (db, d, ctx) {
      var m = find(db.milestones, d.id, 'milestone');
      checkStale(db, m, d);
      if (d.title !== undefined) m.title = need(d.title, 'Give the milestone a name.');
      if (d.due !== undefined) m.due = date(d.due, 'Milestone date', true);
      if (d.link !== undefined) m.link = link(d.link);
      if (d.states !== undefined) m.states = itemStates(db, m.goal, d.states);
      m.lastUpdated = ctx.today;
      log(db, ctx, m.goal, m.id, 'Edited the milestone "' + m.title + '"');
      return m.id;
    },
    removeMilestone: function (db, d, ctx) {
      var m = find(db.milestones, d.id, 'milestone');
      db.tasks.forEach(function (t) { if (t.milestone === m.id) t.milestone = ''; });
      db.milestones = db.milestones.filter(function (x) { return x.id !== m.id; });
      log(db, ctx, m.goal, '', 'Removed the milestone "' + m.title + '". Its tasks were kept.');
      return m.id;
    },

    addTask: function (db, d, ctx, quiet) {
      var g = find(db.goals, d.goal, 'goal');
      // "Repeat for each state": one linked copy per state, each with its own owner and dates
      if (d.repeat && d.perState && d.perState.length) {
        var grp = groupId(db), ids = [];
        d.perState.forEach(function (p) {
          var one = {}; for (var k in d) one[k] = d[k];
          delete one.repeat; delete one.perState;
          one.states = [need(p.state, 'Pick a state for each copy.')];
          if (p.owner !== undefined) { one.owner = p.owner; one.ownerTeam = p.ownerTeam; }
          if (p.due !== undefined) one.due = p.due;
          if (p.start !== undefined) one.start = p.start;
          var id = A.addTask(db, one, ctx, true);
          find(db.tasks, id, 'task').group = grp; ids.push(id);
        });
        if (!quiet) log(db, ctx, g.id, ids[0], 'Added "' + str(d.title) + '" for ' + d.perState.map(function (p) { return p.state; }).join(', '));
        return ids[0];
      }
      var t = { id: nextId(db, db.tasks, 'T-', 4), goal: g.id, milestone: '', type: d.type === 'Approval' ? 'Approval' : 'Task', title: '', team: '', owner: '',
        supportingTeams: [], dependsOn: [], start: '', due: '', revisedDue: '', status: d.status === 'Waiting' && d.type === 'Approval' ? 'Waiting' : 'Not started', statusSince: ctx.today, delayReason: '', remarks: '', link: '', doneOn: '',
        states: [], group: '', blockerType: '', clearBy: '', clearDate: '', lastUpdated: ctx.today };
      taskFields(db, t, { title: d.title, owner: d.owner, ownerTeam: d.ownerTeam, milestone: d.milestone || '', states: d.states || [], supportingTeams: d.supportingTeams || [], dependsOn: d.dependsOn || [], start: d.start || '', due: d.due, remarks: d.remarks || '', link: d.link || '' });
      db.tasks.push(t);
      if (d.beforeTaskId) { // planning backwards: the later task now waits on this one
        var next = find(db.tasks, d.beforeTaskId, 'task');
        var deps = L.list(next.dependsOn); if (deps.indexOf(t.id) < 0) deps.push(t.id); next.dependsOn = deps;
      }
      if (!quiet) log(db, ctx, g.id, t.id, 'Added the ' + (t.type === 'Approval' ? 'approval' : 'task') + ' "' + t.title + '"');
      return t.id;
    },
    updateTask: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task'), wasDue = t.due, wasTitle = t.title, wasOpen = !L.isClosed(t);
      checkStale(db, t, d);
      var f = {}; ['title', 'type', 'owner', 'ownerTeam', 'milestone', 'states', 'supportingTeams', 'dependsOn', 'start', 'due', 'remarks', 'link'].forEach(function (k) { if (d[k] !== undefined) f[k] = d[k]; });
      if (f.ownerTeam !== undefined && f.owner === undefined) f.owner = t.owner;
      if (t.group && f.states !== undefined && L.list(f.states).length !== 1) fail('This task is one of a set repeated for each state, so it covers exactly one state.');
      taskFields(db, t, f);
      if (wasOpen && L.isClosed(t)) moveChain(db, ctx, t); else if (!wasOpen && !L.isClosed(t)) settleChains(db, ctx, dependents(db, t));
      t.lastUpdated = ctx.today;
      if (d.renameGroup && t.group && t.title !== wasTitle) {
        db.tasks.forEach(function (x) { if (x.group === t.group && x.id !== t.id) { x.title = t.title; x.lastUpdated = ctx.today; } });
        log(db, ctx, t.goal, t.id, 'Renamed "' + wasTitle + '" to "' + t.title + '" for every state');
        return t.id;
      }
      log(db, ctx, t.goal, t.id, wasDue !== t.due ? 'Changed the planned due date of "' + t.title + '" to ' + nice(t.due) : 'Edited "' + t.title + '"');
      return t.id;
    },
    updateStatus: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task'), undo = !!d._undo;
      var allowed = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES;
      if (allowed.indexOf(d.status) < 0) fail('Status should be one of: ' + allowed.join(', ') + '.');
      if (!undo) {
        if (d.status === 'Delayed') {
          var nd = date(d.revisedDue, 'New date');
          if (!nd) fail('Pick the new date this will be done by.');
          if (t.due && nd <= t.due) fail('The new date should be after the planned date (' + nice(t.due) + '). If it is still on time, keep it In progress.');
          if (nd < ctx.today) fail('The new date is already past. Pick the date it will really be done by.');
          if (!str(d.delayReason)) fail('Add a short reason for the delay, so others know what happened.');
        }
        if (d.status === 'Blocked' && !str(d.delayReason)) fail('Say what is in the way, so someone can help clear it.');
        if (d.status === 'Blocked' && str(d.blockerType) && L.BLOCKER_TYPES.indexOf(str(d.blockerType)) < 0) fail('Pick what kind of blocker this is.');
        if (d.status === 'Sent back' && !str(d.delayReason)) fail('Say why it was sent back and what needs to change.');
        if ((d.status === 'Done' || d.status === 'Approved') && str(d.doneOn) && date(d.doneOn, 'Done date') > ctx.today) fail('The done date can\'t be in the future.');
        if (t.type === 'Approval' && (d.status === 'Approved' || d.status === 'Sent back')) {
          var early = L.list(t.dependsOn).map(function (id) { return db.tasks.filter(function (y) { return y.id === id; })[0]; })
            .filter(function (k) { return k && k.type === 'Approval' && !L.isClosed(k); })[0];
          if (early) fail('"' + early.title + '" comes first in this approval chain and is still ' + early.status.toLowerCase() + '. Approvals go in order.');
        }
      }
      var was = t.status, wasOpen = !L.isClosed(t);
      if (d.status !== t.status) t.statusSince = ctx.today;
      t.status = d.status;
      if (undo) {
        // Undo puts back exactly what was there before, including the blocker details and how long it had been in that status
        ['revisedDue', 'delayReason', 'doneOn', 'blockerType', 'clearBy', 'clearDate', 'statusSince'].forEach(function (k) { if (d[k] !== undefined) t[k] = str(d[k]); });
      } else {
        if (d.revisedDue !== undefined) t.revisedDue = date(d.revisedDue, 'New date');
        if (t.revisedDue && t.revisedDue === t.due) t.revisedDue = '';
        if (d.delayReason !== undefined) t.delayReason = str(d.delayReason);
        if (t.status === 'Done' || t.status === 'Approved') t.doneOn = date(d.doneOn, 'Done date') || ctx.today; else t.doneOn = '';
        if (t.status === 'Not started' || t.status === 'In progress' || t.status === 'Waiting' || t.status === 'Done' || t.status === 'Approved') { if (was === 'Blocked' || was === 'Sent back' || was === 'In progress') t.delayReason = ''; }
        if (t.status === 'Blocked') {
          if (d.blockerType !== undefined) t.blockerType = str(d.blockerType);
          if (d.clearBy !== undefined) t.clearBy = canon(db, d.clearBy);
          if (d.clearDate !== undefined) t.clearDate = date(d.clearDate, 'Expected clear date');
        } else { t.blockerType = ''; t.clearBy = ''; t.clearDate = ''; }
      }
      t.lastUpdated = ctx.today;
      var text = 'Set "' + t.title + '" to ' + t.status;
      if (undo) text = 'Undid the change: "' + t.title + '" is ' + t.status + ' again';
      else if (was === 'Blocked' && t.status !== 'Blocked') text = 'Unblocked "' + t.title + '"' + (t.status !== 'In progress' ? ', now ' + t.status : '');
      if (undo) {} else if (t.status === 'Delayed') text += ', new date ' + nice(t.revisedDue) + '. Reason: ' + t.delayReason;
      else if (t.status === 'Blocked') text += '. ' + t.delayReason + (t.blockerType ? ' (' + t.blockerType.toLowerCase() + (t.clearBy ? ', ' + t.clearBy + ' to clear' : '') + (t.clearDate ? ' by ' + nice(t.clearDate) : '') + ')' : '');
      else if (t.status === 'Sent back') text += '. ' + t.delayReason;
      if (str(d.note)) text += '. ' + str(d.note);
      log(db, ctx, t.goal, t.id, text);
      if (t.status === 'Sent back' && was !== 'Sent back') reopenRequest(db, ctx, t);
      if (L.isClosed(t) && wasOpen) moveChain(db, ctx, t);
      if (!L.isClosed(t) && !wasOpen) settleChains(db, ctx, dependents(db, t));
      return t.id;
    },
    removeTask: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task');
      if (t.status !== 'Not started' && !(t.type === 'Approval' && t.status === 'Waiting'))
        fail('Only work that has not started can be deleted, so the record stays complete. Set it to Cancelled instead.');
      var hit = dropTask(db, t);
      log(db, ctx, t.goal, '', 'Deleted the ' + (t.type === 'Approval' ? 'approval' : 'task') + ' "' + t.title + '"');
      settleChains(db, ctx, hit);
      return t.id;
    },
    addNote: function (db, d, ctx) {
      var text = need(d.text, 'Write the update first.');
      var goal = d.goal;
      if (d.item && d.item.indexOf('T-') === 0) goal = find(db.tasks, d.item, 'task').goal;
      if (d.item && d.item.indexOf('M-') === 0) goal = find(db.milestones, d.item, 'milestone').goal;
      find(db.goals, goal, 'goal');
      log(db, ctx, goal, d.item || goal, text);
      return 'ok';
    },
    // Each state has its own head; they are filled in as owners when a task is repeated in each state
    setStateHead: function (db, d, ctx) {
      var st = need(d.state, 'Pick a state.');
      if (allStates(db).indexOf(st) < 0) fail(st + ' is not on the list of states.');
      var name = str(d.person);
      db.people.forEach(function (x) { if (x.state === st) x.state = ''; });
      if (name) { person(db, name, d.team); who(db, name).state = st; }
      return st;
    },
    // The team directory: add or edit a person ahead of time so they can be picked from lists
    savePerson: function (db, d, ctx) {
      var name = need(d.person, 'Type their name.'), team = need(d.team, 'Pick their team.'), p, states = allStates(db);
      if (str(d.original)) {
        p = who(db, d.original); if (!p) fail('That person is no longer on the list. Refresh to see the latest.');
        if (name !== p.person) {
          if (db.people.some(function (x) { return x !== p && same(x.person, name); })) fail(name + ' is already on the list.');
          var old = p.person;
          db.tasks.forEach(function (t) { if (t.owner === old) t.owner = name; if (t.clearBy === old) t.clearBy = name; });
          db.goals.forEach(function (g) { if (g.owner === old) g.owner = name; });
          p.person = name;
        }
      } else {
        if (who(db, name)) fail(who(db, name).person + ' is already on the list. Open them from the list to make changes.');
        p = { person: name, role: '', states: [], state: '', active: true }; db.people.push(p);
      }
      p.team = team;
      if (d.role !== undefined) p.role = str(d.role);
      if (d.states !== undefined) p.states = L.list(d.states).filter(function (x) { return states.indexOf(x) >= 0; });
      if (d.active !== undefined) p.active = d.active !== false;
      if (d.headOf !== undefined) {
        var h = str(d.headOf); if (h && states.indexOf(h) < 0) fail(h + ' is not on the list of states.');
        if (h) db.people.forEach(function (x) { if (x !== p && x.state === h) x.state = ''; });
        p.state = h;
        if (h && L.list(p.states).indexOf(h) < 0) p.states = L.list(p.states).concat([h]);
      }
      log(db, ctx, '', '', (d.original ? 'Updated ' : 'Added ') + name + ' (' + team + ') in Teams & People');
      return name;
    },
    addPerson: function (db, d) { person(db, need(d.person, 'Type a name.'), need(d.team, 'Pick a team.')); return d.person; },
    // A new team (a group people belong to). It is kept in Settings, so it shows even before anyone is in it.
    addTeam: function (db, d, ctx) {
      var name = need(d.team, 'Type the team name.');
      if (name.length > 60) fail('Keep the team name short.');
      db.settings = db.settings || {};
      var teams = L.list(db.settings.teams), known = teams.concat(db.people.map(function (p) { return p.team; }));
      if (known.some(function (t) { return same(t, name); })) fail(name + ' is already a team.');
      db.settings.teams = teams.concat([name]);
      log(db, ctx, '', '', 'Added the team ' + name);
      return name;
    }
  };

  // The request an approval chain is waiting on: walk back through approvals to the first plain task.
  function chainRequest(db, t) {
    var seen = {}, stack = L.list(t.dependsOn).slice();
    while (stack.length) {
      var id = stack.shift(); if (seen[id]) continue; seen[id] = 1;
      var x = db.tasks.filter(function (k) { return k.id === id; })[0]; if (!x) continue;
      if (x.type !== 'Approval') return x;
      stack = stack.concat(L.list(x.dependsOn));
    }
    return null;
  }
  // Sent back: the request goes back to its owner with the reason
  function reopenRequest(db, ctx, appr) {
    var r = chainRequest(db, appr); if (!r) return;
    if (r.status === 'Done') { r.status = 'In progress'; r.doneOn = ''; r.statusSince = ctx.today; }
    r.delayReason = 'Sent back by ' + (appr.owner || 'the approver') + ': ' + appr.delayReason;
    r.lastUpdated = ctx.today;
    log(db, ctx, r.goal, r.id, 'Reopened "' + r.title + '" because ' + (appr.owner || 'the approver') + ' sent it back: ' + appr.delayReason);
  }
  // Approvals after a task, in chain order
  function laterApprovals(db, t) {
    var out = [], seen = {}, stack = dependents(db, t);
    while (stack.length) {
      var x = stack.shift(); if (seen[x.id] || x.type !== 'Approval') continue; seen[x.id] = 1;
      out.push(x); stack = stack.concat(dependents(db, x));
    }
    return out;
  }
  // Done, approved or cancelled: the next approval in line starts waiting.
  // A request that was sent back and is now done again goes through the whole chain again:
  // the first approver checks the changed request, everyone after waits their turn.
  function moveChain(db, ctx, t) {
    if (t.type !== 'Approval') {
      var chain = laterApprovals(db, t);
      if (chain.some(function (x) { return x.status === 'Sent back' && (chainRequest(db, x) || {}).id === t.id; })) {
        chain.forEach(function (x) {
          if (x.status === 'Cancelled') return;
          x.status = 'Not started'; x.statusSince = ctx.today; x.doneOn = ''; x.delayReason = ''; x.lastUpdated = ctx.today;
        });
        log(db, ctx, t.goal, t.id, 'Resubmitted "' + t.title + '" after the changes. The approvals start again from the first step.');
      }
    }
    db.tasks.forEach(function (x) {
      if (x.type !== 'Approval' || x.status !== 'Not started' || L.list(x.dependsOn).indexOf(t.id) < 0) return;
      var ready = L.list(x.dependsOn).every(function (id) { var k = db.tasks.filter(function (y) { return y.id === id; })[0]; return !k || L.isClosed(k); });
      if (!ready) return;
      x.status = 'Waiting'; x.statusSince = ctx.today; x.delayReason = ''; x.lastUpdated = ctx.today;
      log(db, ctx, x.goal, x.id, '"' + x.title + '" is now waiting on ' + (x.owner || 'the approver'));
    });
  }

  A.addApprovalChain = function (db, d, ctx) {
    var g = find(db.goals, d.goal, 'goal');
    var subject = need(d.subject, 'Say what needs approving, for example "Factory lease".');
    var req = str(d.requestId) ? find(db.tasks, d.requestId, 'task') : null;
    if (req && req.goal !== g.id) fail('That request belongs to another goal.');
    var steps = (d.steps || []).filter(function (s) { return s.include !== false && str(s.label); });
    if (!steps.length) fail('Keep at least one approval step.');
    var prev = req ? req.id : '', ids = [], lastDue = req ? (req.revisedDue || req.due) : '', lastLabel = 'the request';
    steps.forEach(function (s) { // check every step before adding any
      if (!str(s.owner)) fail('Who approves the ' + str(s.label) + ' step?');
      if (!str(s.due)) fail('Pick a date for the ' + str(s.label) + ' approval.');
      var due = date(s.due, str(s.label) + ' date', true);
      if (lastDue && due < lastDue) fail('The ' + str(s.label) + ' approval is dated before ' + lastLabel + ' (' + nice(lastDue) + '). Approvals happen in order, so each date should be on or after the one before.');
      lastDue = due; lastLabel = 'the ' + str(s.label) + ' approval';
    });
    steps.forEach(function (s) {
      var waiting = ids.length === 0 && (!req || L.isClosed(req));
      var id = A.addTask(db, { goal: g.id, milestone: d.milestone || '', type: 'Approval', title: str(s.label) + ' approval: ' + subject, owner: s.owner, ownerTeam: s.ownerTeam || s.label,
        due: s.due, states: d.states || [], dependsOn: prev ? [prev] : [], status: waiting ? 'Waiting' : 'Not started' }, ctx, true);
      ids.push(id); prev = id;
    });
    log(db, ctx, g.id, ids[0], 'Added an approval chain for "' + subject + '": ' + steps.map(function (s) { return str(s.label); }).join(', then '));
    return ids[0];
  };

  // ---------------------------------------------------------------- the operations calendar
  // One action for the four buttons (Record update, Change plan, Add item, Season settings) and for removing an item.
  // data: { form: the form as the person filled it in, seen: the form as it opened }. The form is applied to the
  // latest rows with the calendar's own rules (site/season.js), so the page and the Sheet check it the same way.
  function calReady(db) {
    if (db.calMissing) fail('The calendar is not switched on yet: its tabs are not in the Google Sheet. Run setup in Apps Script first.');
    if (!(db.seasons || []).length) fail('The calendar has no seasons yet: its starting template is not in the Google Sheet.');
    var D = C.fromRows(db, ''), p = C.problem(D);
    if (p) fail('The calendar can\'t be changed until the Sheet is fixed: ' + p);
  }
  A.calendar = function (db, d, ctx) {
    calReady(db);
    var before = {}; Object.keys(C.TABS).forEach(function (k) { before[k] = db[k].slice(); });
    var D0 = C.fromRows(db, ctx.today), F = C.rebase(D0, d.form || {}, d.seen);
    if (F.type === 'plan' && !str(F.who)) F = Object.assign({}, F, { who: ctx.who || '' });
    var r = C.apply(D0, F);
    if (r.err) fail(r.err);
    if (!r.saved) fail('Nothing was changed, so there is nothing to save.');
    C.toRows(r.D, db, function (prefix, rows) { return nextId(db, rows, prefix, 3); });
    log(db, ctx, '', 'Calendar', 'Calendar: ' + r.saved);
    return { saved: r.saved, undo: C.diffRows(before, db) }; // undo: the rows this save changed, as they were and as they are now
  };
  // Undo a calendar save: puts back the rows that save changed, unless someone has changed them since
  A.calendarUndo = function (db, d, ctx) {
    calReady(db);
    try { C.undoRows(db, d.rows || []); } catch (e) { fail(e.message); }
    log(db, ctx, '', 'Calendar', 'Calendar: undid "' + str(d.what) + '"');
    return 'Undone';
  };

  function run(db, action, data, ctx) {
    if (!A[action]) fail('Unknown action');
    ['goals', 'milestones', 'tasks', 'people', 'updates', 'goalStates'].forEach(function (k) { db[k] = db[k] || []; });
    ['seasons', 'seasonStates', 'seasonSteps', 'osmCounts', 'planChanges', 'calItems'].forEach(function (k) { db[k] = db[k] || []; });
    return A[action](db, data || {}, ctx);
  }
  // Which records an action created, in order, so the website can swap the IDs it guessed for the ones the Sheet gave out
  function snapshot(db) {
    var o = { groups: {} };
    ['goals', 'milestones', 'tasks', 'planChanges', 'calItems'].forEach(function (k) { o[k] = {}; (db[k] || []).forEach(function (r) { o[k][r.id] = 1; }); });
    (db.tasks || []).forEach(function (t) { if (t.group) o.groups[t.group] = 1; });
    return o;
  }
  function created(snap, db) {
    var o = {};
    ['goals', 'milestones', 'tasks', 'planChanges', 'calItems'].forEach(function (k) { o[k] = (db[k] || []).filter(function (r) { return !snap[k][r.id]; }).map(function (r) { return r.id; }); });
    o.groups = []; (db.tasks || []).forEach(function (t) { if (t.group && !snap.groups[t.group] && o.groups.indexOf(t.group) < 0) o.groups.push(t.group); });
    return o;
  }
  return { run: run, has: function (a) { return !!A[a]; }, chainSteps: chainSteps, allStates: allStates, snapshot: snapshot, created: created };
})();
if (typeof module !== 'undefined') module.exports = GoalActions;
