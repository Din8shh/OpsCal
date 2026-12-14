/* Goal Tracker changes. One file, used by the Apps Script service (to change the Sheet) and by the website
   (to show a change at once, and to run the demo). Every action takes the stored records and changes them in place.
   db:  { goals, milestones, tasks, people, updates, settings }
   ctx: { today: "YYYY-MM-DD", now: "YYYY-MM-DD HH:mm", who: "name of the person saving" } */
var GoalActions = (function () {
  var L = (typeof GoalLogic !== 'undefined') ? GoalLogic : require('./logic.js');

  function fail(msg) { var e = new Error(msg); e.userFacing = true; throw e; }
  function str(v) { return v === undefined || v === null ? '' : String(v).trim(); }
  function need(v, msg) { if (!str(v)) fail(msg); return str(v); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)); }
  function date(v, label, required) {
    var s = str(v);
    if (!s) { if (required) fail('Pick a ' + label.toLowerCase() + '.'); return ''; }
    if (!isDate(s)) fail(label + ' should be a date.');
    return s;
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(d) { if (!isDate(d)) return d; var p = d.split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + ' ' + p[0]; }
  function nextId(rows, prefix, width) {
    var n = 0; rows.forEach(function (r) { var m = String(r.id).match(/(\d+)$/); if (m) n = Math.max(n, Number(m[1])); });
    var s = String(n + 1); while (s.length < width) s = '0' + s; return prefix + s;
  }
  function find(rows, id, what) { var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) fail('That ' + what + ' no longer exists. Refresh to see the latest.'); return r; }
  function teamOf(db, name) { var p = db.people.filter(function (x) { return x.person === name; })[0]; return p ? p.team : ''; }
  function headOf(db, state) { return db.people.filter(function (x) { return x.state === state && x.active !== false; })[0]; }
  function person(db, name, team) {
    name = str(name); if (!name) return '';
    if (teamOf(db, name)) return teamOf(db, name);
    if (!str(team)) fail(name + ' is new here. Pick their team so we can save them for next time.');
    db.people.push({ team: str(team), person: name, role: '', active: true });
    return str(team);
  }
  function log(db, ctx, goal, item, text) {
    db.updates = db.updates || [];
    db.updates.push({ id: nextId(db.updates, 'U-', 5), at: ctx.now || ctx.today, who: ctx.who || '', goal: goal || '', item: item || '', text: text });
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
  function groupId(db) {
    var n = 0; db.tasks.forEach(function (t) { var m = String(t.group || '').match(/(\d+)$/); if (m) n = Math.max(n, Number(m[1])); });
    var s = String(n + 1); while (s.length < 3) s = '0' + s; return 'R-' + s;
  }
  function areas(db) { return (db.settings && db.settings.areas && db.settings.areas.length) ? db.settings.areas : ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing']; }

  function goalFields(db, g, d) {
    if (d.title !== undefined) g.title = need(d.title, 'Give the goal a name, for example "Start Madhya Pradesh operations".');
    if (d.doneMeans !== undefined) g.doneMeans = str(d.doneMeans);
    if (d.target !== undefined) g.target = date(d.target, 'Target date');
    if (d.confidential !== undefined) g.confidential = L.yes(d.confidential);
    if (d.states !== undefined) {
      var ok = allStates(db), ss = L.list(d.states);
      ss.forEach(function (x) { if (ok.indexOf(x) < 0) fail(x + ' is not on the list of states. Add it in Settings first.'); });
      var was = L.list(g.states);
      g.states = ss;
      // states taken off the goal come off its milestones and tasks too
      was.filter(function (x) { return ss.indexOf(x) < 0; }).forEach(function (gone) {
        db.milestones.concat(db.tasks).forEach(function (r) {
          if (r.goal !== g.id) return;
          var l = L.list(r.states); if (l.indexOf(gone) < 0) return;
          l = l.filter(function (x) { return x !== gone; }); r.states = l;
        });
      });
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
    if (d.owner !== undefined) { g.owner = need(d.owner, 'Every goal needs an owner.'); person(db, g.owner, d.ownerTeam); }
    if (d.area !== undefined) { g.area = str(d.area); if (g.area && areas(db).indexOf(g.area) < 0) fail('Area should be one of: ' + areas(db).join(', ') + '.'); }
    if (d.priority !== undefined) { g.priority = str(d.priority) || 'Medium'; if (L.PRIORITIES.indexOf(g.priority) < 0) fail('Priority should be High, Medium or Low.'); }
    if (d.state !== undefined) { g.state = str(d.state) || 'Active'; if (L.GOAL_STATES.indexOf(g.state) < 0) fail('State should be one of: ' + L.GOAL_STATES.join(', ') + '.'); }
  }
  function milestone(db, ctx, d) {
    var m = { id: nextId(db.milestones, 'M-', 3), goal: d.goal, title: need(d.title, 'Give the milestone a name, for example "Equipment sourced".'), due: date(d.due, 'Milestone date', true), states: itemStates(db, d.goal, d.states), lastUpdated: ctx.today };
    db.milestones.push(m); return m;
  }
  function taskFields(db, t, d) {
    if (d.title !== undefined) t.title = need(d.title, 'Give the task a name so people know what it is.');
    if (d.type !== undefined) t.type = d.type === 'Approval' ? 'Approval' : 'Task';
    if (d.owner !== undefined) { t.owner = need(d.owner, t.type === 'Approval' ? 'Who needs to approve this?' : 'Every task needs an owner.'); t.team = person(db, t.owner, d.ownerTeam); }
    if (d.milestone !== undefined) { t.milestone = str(d.milestone); if (t.milestone) { var m = find(db.milestones, t.milestone, 'milestone'); if (m.goal !== t.goal) fail('That milestone belongs to another goal.'); } }
    if (d.states !== undefined) t.states = itemStates(db, t.goal, d.states);
    if (d.supportingTeams !== undefined) t.supportingTeams = L.list(d.supportingTeams);
    if (d.dependsOn !== undefined) {
      t.dependsOn = L.list(d.dependsOn).filter(function (id) { return id !== t.id; });
      t.dependsOn.forEach(function (id) { find(db.tasks, id, 'task'); });
      // refuse loops: nothing this task depends on may depend on it
      var seen = {}, stack = t.dependsOn.slice();
      while (stack.length) { var id = stack.pop(); if (id === t.id) fail('That would make the tasks wait on each other in a loop. Pick a different task.'); if (seen[id]) continue; seen[id] = 1; var x = db.tasks.filter(function (k) { return k.id === id; })[0]; if (x) stack = stack.concat(L.list(x.dependsOn)); }
    }
    if (d.start !== undefined) t.start = date(d.start, 'Start date');
    if (d.due !== undefined) t.due = date(d.due, 'Due date', true);
    if (d.remarks !== undefined) t.remarks = str(d.remarks);
    if (t.start && t.due && t.start > t.due) fail('The start date is after the due date.');
  }

  var A = {
    checkPasscode: function () { return 'ok'; },

    // A goal, optionally with its milestones and first tasks, in one go (the "Create goal" steps).
    addGoal: function (db, d, ctx) {
      var g = { id: nextId(db.goals, 'G-', 2), title: '', doneMeans: '', target: '', owner: '', area: '', priority: 'Medium', state: 'Active', confidential: false, states: [], lastUpdated: ctx.today };
      goalFields(db, g, { title: d.title, doneMeans: d.doneMeans, target: d.target || '', owner: d.owner, ownerTeam: d.ownerTeam, area: d.area || '', priority: d.priority || 'Medium',
        confidential: !!d.confidential, states: d.states || [], stateTargets: d.stateTargets || {} });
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
      goalFields(db, g, d);
      g.lastUpdated = ctx.today;
      log(db, ctx, g.id, g.id, was !== g.state ? 'Marked the goal ' + g.state.toLowerCase() : wasTarget !== g.target ? 'Moved the target date to ' + nice(g.target) : d.confidential !== undefined && L.yes(d.confidential) !== wasConf ? (g.confidential ? 'Made the goal confidential' : 'Made the goal visible to everyone') : 'Edited the goal');
      return g.id;
    },
    removeGoal: function (db, d) {
      var g = find(db.goals, d.id, 'goal');
      if (db.tasks.some(function (t) { return t.goal === g.id && t.status !== 'Not started'; }))
        fail('Work on this goal has already started, so it cannot be deleted. Mark it as Dropped instead to keep the record.');
      db.tasks = db.tasks.filter(function (t) { return t.goal !== g.id; });
      db.milestones = db.milestones.filter(function (m) { return m.goal !== g.id; });
      db.goals = db.goals.filter(function (x) { return x.id !== g.id; });
      db.goalStates = (db.goalStates || []).filter(function (r) { return r.goal !== g.id; });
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
      if (d.title !== undefined) m.title = need(d.title, 'Give the milestone a name.');
      if (d.due !== undefined) m.due = date(d.due, 'Milestone date', true);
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
          var who = db.people.filter(function (x) { return x.person === find(db.tasks, id, 'task').owner; })[0];
          if (who && !who.state && !headOf(db, one.states[0]) && one.states[0] !== 'Head office') who.state = one.states[0];
        });
        if (!quiet) log(db, ctx, g.id, ids[0], 'Added "' + str(d.title) + '" for ' + d.perState.map(function (p) { return p.state; }).join(', '));
        return ids[0];
      }
      var t = { id: nextId(db.tasks, 'T-', 4), goal: g.id, milestone: '', type: d.type === 'Approval' ? 'Approval' : 'Task', title: '', team: '', owner: '',
        supportingTeams: [], dependsOn: [], start: '', due: '', revisedDue: '', status: d.status === 'Waiting' && d.type === 'Approval' ? 'Waiting' : 'Not started', statusSince: ctx.today, delayReason: '', remarks: '', doneOn: '',
        states: [], group: '', blockerType: '', clearBy: '', clearDate: '', lastUpdated: ctx.today };
      taskFields(db, t, { title: d.title, owner: d.owner, ownerTeam: d.ownerTeam, milestone: d.milestone || '', states: d.states || [], supportingTeams: d.supportingTeams || [], dependsOn: d.dependsOn || [], start: d.start || '', due: d.due, remarks: d.remarks || '' });
      db.tasks.push(t);
      if (d.beforeTaskId) { // planning backwards: the later task now waits on this one
        var next = find(db.tasks, d.beforeTaskId, 'task');
        var deps = L.list(next.dependsOn); if (deps.indexOf(t.id) < 0) deps.push(t.id); next.dependsOn = deps;
      }
      if (!quiet) log(db, ctx, g.id, t.id, 'Added the ' + (t.type === 'Approval' ? 'approval' : 'task') + ' "' + t.title + '"');
      return t.id;
    },
    updateTask: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task'), wasDue = t.due, wasTitle = t.title;
      var f = {}; ['title', 'type', 'owner', 'ownerTeam', 'milestone', 'states', 'supportingTeams', 'dependsOn', 'start', 'due', 'remarks'].forEach(function (k) { if (d[k] !== undefined) f[k] = d[k]; });
      if (f.ownerTeam !== undefined && f.owner === undefined) f.owner = t.owner;
      if (t.group && f.states !== undefined && L.list(f.states).length !== 1) fail('This task is one of a set repeated for each state, so it covers exactly one state.');
      taskFields(db, t, f);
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
      var t = find(db.tasks, d.id, 'task');
      var allowed = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES;
      if (allowed.indexOf(d.status) < 0) fail('Status should be one of: ' + allowed.join(', ') + '.');
      if (d.status === 'Delayed' && !str(d.revisedDue)) fail('Pick the new date this will be done by.');
      if (d.status === 'Delayed' && !str(d.delayReason)) fail('Add a short reason for the delay, so others know what happened.');
      if (d.status === 'Blocked' && !str(d.delayReason)) fail('Say what is in the way, so someone can help clear it.');
      if (d.status === 'Blocked' && str(d.blockerType) && L.BLOCKER_TYPES.indexOf(str(d.blockerType)) < 0) fail('Pick what kind of blocker this is.');
      if (d.status === 'Sent back' && !str(d.delayReason)) fail('Say why it was sent back and what needs to change.');
      if (d.status !== t.status) t.statusSince = ctx.today;
      var was = t.status;
      t.status = d.status;
      if (d.revisedDue !== undefined) t.revisedDue = date(d.revisedDue, 'New date');
      if (t.revisedDue && t.revisedDue === t.due) t.revisedDue = '';
      if (d.delayReason !== undefined) t.delayReason = str(d.delayReason);
      if (t.status === 'Done' || t.status === 'Approved') t.doneOn = date(d.doneOn, 'Done date') || ctx.today; else t.doneOn = '';
      if (t.status === 'Not started' || t.status === 'In progress' || t.status === 'Waiting' || t.status === 'Done' || t.status === 'Approved') { if (was === 'Blocked' || was === 'Sent back' || was === 'In progress') t.delayReason = ''; }
      if (t.status === 'Blocked') {
        if (d.blockerType !== undefined) t.blockerType = str(d.blockerType);
        if (d.clearBy !== undefined) t.clearBy = str(d.clearBy);
        if (d.clearDate !== undefined) t.clearDate = date(d.clearDate, 'Expected clear date');
      } else { t.blockerType = ''; t.clearBy = ''; t.clearDate = ''; }
      t.lastUpdated = ctx.today;
      var text = 'Set "' + t.title + '" to ' + t.status;
      if (was === 'Blocked' && t.status !== 'Blocked') text = 'Unblocked "' + t.title + '"' + (t.status !== 'In progress' ? ', now ' + t.status : '');
      if (t.status === 'Delayed') text += ', new date ' + nice(t.revisedDue) + '. Reason: ' + t.delayReason;
      else if (t.status === 'Blocked') text += '. ' + t.delayReason + (t.blockerType ? ' (' + t.blockerType.toLowerCase() + (t.clearBy ? ', ' + t.clearBy + ' to clear' : '') + (t.clearDate ? ' by ' + nice(t.clearDate) : '') + ')' : '');
      else if (t.status === 'Sent back') text += '. ' + t.delayReason;
      if (str(d.note)) text += '. ' + str(d.note);
      log(db, ctx, t.goal, t.id, text);
      if (t.status === 'Sent back' && was !== 'Sent back') reopenRequest(db, ctx, t);
      if ((t.status === 'Done' || t.status === 'Approved') && was !== t.status) moveChain(db, ctx, t);
      return t.id;
    },
    removeTask: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task');
      if (t.status !== 'Not started') fail('Only tasks that have not started can be deleted. Started and finished work is kept on record.');
      db.tasks = db.tasks.filter(function (x) { return x.id !== t.id; });
      db.tasks.forEach(function (x) { x.dependsOn = L.list(x.dependsOn).filter(function (id) { return id !== t.id; }); });
      log(db, ctx, t.goal, '', 'Deleted the task "' + t.title + '"');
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
      if (name) { person(db, name, d.team); db.people.filter(function (x) { return x.person === name; })[0].state = st; }
      return st;
    },
    // The team directory: add or edit a person ahead of time so they can be picked from lists
    savePerson: function (db, d, ctx) {
      var name = need(d.person, 'Type their name.'), team = need(d.team, 'Pick their team.'), p, states = allStates(db);
      if (str(d.original)) {
        p = db.people.filter(function (x) { return x.person === d.original; })[0]; if (!p) fail('That person is no longer on the list. Refresh to see the latest.');
        if (name !== p.person) {
          if (db.people.some(function (x) { return x.person === name; })) fail(name + ' is already on the list.');
          var old = p.person;
          db.tasks.forEach(function (t) { if (t.owner === old) t.owner = name; if (t.clearBy === old) t.clearBy = name; });
          db.goals.forEach(function (g) { if (g.owner === old) g.owner = name; });
          p.person = name;
        }
      } else {
        if (db.people.some(function (x) { return x.person === name; })) fail(name + ' is already on the list. Open them from the list to make changes.');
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
    addPerson: function (db, d) { person(db, need(d.person, 'Type a name.'), need(d.team, 'Pick a team.')); return d.person; }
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
  // Done or approved: the next approval in line starts waiting; a resubmitted request goes back to whoever sent it back
  function moveChain(db, ctx, t) {
    db.tasks.forEach(function (x) {
      if (x.type !== 'Approval' || L.isDone(x)) return;
      var go = false;
      if (x.status === 'Not started' && L.list(x.dependsOn).indexOf(t.id) >= 0)
        go = L.list(x.dependsOn).every(function (id) { var k = db.tasks.filter(function (y) { return y.id === id; })[0]; return !k || L.isDone(k); });
      if (x.status === 'Sent back' && t.type !== 'Approval') { var r = chainRequest(db, x); go = !!r && r.id === t.id; }
      if (!go) return;
      var back = x.status === 'Sent back';
      x.status = 'Waiting'; x.statusSince = ctx.today; x.delayReason = ''; x.lastUpdated = ctx.today;
      log(db, ctx, x.goal, x.id, back ? 'Sent "' + x.title + '" back to ' + (x.owner || 'the approver') + ' after the changes' : '"' + x.title + '" is now waiting on ' + (x.owner || 'the approver'));
    });
  }

  A.addApprovalChain = function (db, d, ctx) {
    var g = find(db.goals, d.goal, 'goal');
    var subject = need(d.subject, 'Say what needs approving, for example "Factory lease".');
    var req = str(d.requestId) ? find(db.tasks, d.requestId, 'task') : null;
    if (req && req.goal !== g.id) fail('That request belongs to another goal.');
    var steps = (d.steps || []).filter(function (s) { return s.include !== false && str(s.label); });
    if (!steps.length) fail('Keep at least one approval step.');
    var prev = req ? req.id : '', ids = [];
    steps.forEach(function (s) {
      if (!str(s.owner)) fail('Who approves the ' + str(s.label) + ' step?');
      if (!str(s.due)) fail('Pick a date for the ' + str(s.label) + ' approval.');
      var waiting = ids.length === 0 && (!req || L.isDone(req));
      var id = A.addTask(db, { goal: g.id, milestone: d.milestone || '', type: 'Approval', title: str(s.label) + ' approval: ' + subject, owner: s.owner, ownerTeam: s.ownerTeam || s.label,
        due: s.due, states: d.states || [], dependsOn: prev ? [prev] : [], status: waiting ? 'Waiting' : 'Not started' }, ctx, true);
      ids.push(id); prev = id;
    });
    log(db, ctx, g.id, ids[0], 'Added an approval chain for "' + subject + '": ' + steps.map(function (s) { return str(s.label); }).join(', then '));
    return ids[0];
  };

  function run(db, action, data, ctx) {
    if (!A[action]) fail('Unknown action');
    ['goals', 'milestones', 'tasks', 'people', 'updates', 'goalStates'].forEach(function (k) { db[k] = db[k] || []; });
    return A[action](db, data || {}, ctx);
  }
  return { run: run, has: function (a) { return !!A[a]; }, chainSteps: chainSteps, allStates: allStates };
})();
if (typeof module !== 'undefined') module.exports = GoalActions;
