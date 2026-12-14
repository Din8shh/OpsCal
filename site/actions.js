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
  function areas(db) { return (db.settings && db.settings.areas && db.settings.areas.length) ? db.settings.areas : ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing']; }

  function goalFields(db, g, d) {
    if (d.title !== undefined) g.title = need(d.title, 'Give the goal a name, for example "Start Madhya Pradesh operations".');
    if (d.doneMeans !== undefined) g.doneMeans = str(d.doneMeans);
    if (d.target !== undefined) g.target = date(d.target, 'Target date', true);
    if (d.owner !== undefined) { g.owner = need(d.owner, 'Every goal needs an owner.'); person(db, g.owner, d.ownerTeam); }
    if (d.area !== undefined) { g.area = str(d.area); if (g.area && areas(db).indexOf(g.area) < 0) fail('Area should be one of: ' + areas(db).join(', ') + '.'); }
    if (d.priority !== undefined) { g.priority = str(d.priority) || 'Medium'; if (L.PRIORITIES.indexOf(g.priority) < 0) fail('Priority should be High, Medium or Low.'); }
    if (d.state !== undefined) { g.state = str(d.state) || 'Active'; if (L.GOAL_STATES.indexOf(g.state) < 0) fail('State should be one of: ' + L.GOAL_STATES.join(', ') + '.'); }
  }
  function milestone(db, ctx, d) {
    var m = { id: nextId(db.milestones, 'M-', 3), goal: d.goal, title: need(d.title, 'Give the milestone a name, for example "Equipment sourced".'), due: date(d.due, 'Milestone date', true), lastUpdated: ctx.today };
    db.milestones.push(m); return m;
  }
  function taskFields(db, t, d) {
    if (d.title !== undefined) t.title = need(d.title, 'Give the task a name so people know what it is.');
    if (d.type !== undefined) t.type = d.type === 'Approval' ? 'Approval' : 'Task';
    if (d.owner !== undefined) { t.owner = need(d.owner, t.type === 'Approval' ? 'Who needs to approve this?' : 'Every task needs an owner.'); t.team = person(db, t.owner, d.ownerTeam); }
    if (d.milestone !== undefined) { t.milestone = str(d.milestone); if (t.milestone) { var m = find(db.milestones, t.milestone, 'milestone'); if (m.goal !== t.goal) fail('That milestone belongs to another goal.'); } }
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
      var g = { id: nextId(db.goals, 'G-', 2), title: '', doneMeans: '', target: '', owner: '', area: '', priority: 'Medium', state: 'Active', lastUpdated: ctx.today };
      goalFields(db, g, { title: d.title, doneMeans: d.doneMeans, target: d.target, owner: d.owner, ownerTeam: d.ownerTeam, area: d.area || '', priority: d.priority || 'Medium' });
      db.goals.push(g);
      var ms = (d.milestones || []).filter(function (m) { return str(m.title); }).map(function (m) { return milestone(db, ctx, { goal: g.id, title: m.title, due: m.due || g.target }); });
      (d.tasks || []).filter(function (t) { return str(t.title); }).forEach(function (t) {
        var m = ms[Number(t.milestoneIndex)];
        A.addTask(db, { goal: g.id, milestone: m ? m.id : '', title: t.title, owner: t.owner, ownerTeam: t.ownerTeam, due: t.due, type: t.type }, ctx, true);
      });
      log(db, ctx, g.id, g.id, 'Created the goal');
      return g.id;
    },
    updateGoal: function (db, d, ctx) {
      var g = find(db.goals, d.id, 'goal'), was = g.state, wasTarget = g.target;
      goalFields(db, g, d);
      g.lastUpdated = ctx.today;
      log(db, ctx, g.id, g.id, was !== g.state ? 'Marked the goal ' + g.state.toLowerCase() : wasTarget !== g.target ? 'Moved the target date to ' + nice(g.target) : 'Edited the goal');
      return g.id;
    },
    removeGoal: function (db, d) {
      var g = find(db.goals, d.id, 'goal');
      if (db.tasks.some(function (t) { return t.goal === g.id && t.status !== 'Not started'; }))
        fail('Work on this goal has already started, so it cannot be deleted. Mark it as Dropped instead to keep the record.');
      db.tasks = db.tasks.filter(function (t) { return t.goal !== g.id; });
      db.milestones = db.milestones.filter(function (m) { return m.goal !== g.id; });
      db.goals = db.goals.filter(function (x) { return x.id !== g.id; });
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
      var t = { id: nextId(db.tasks, 'T-', 4), goal: g.id, milestone: '', type: d.type === 'Approval' ? 'Approval' : 'Task', title: '', team: '', owner: '',
        supportingTeams: [], dependsOn: [], start: '', due: '', revisedDue: '', status: 'Not started', statusSince: ctx.today, delayReason: '', remarks: '', doneOn: '', lastUpdated: ctx.today };
      taskFields(db, t, { title: d.title, owner: d.owner, ownerTeam: d.ownerTeam, milestone: d.milestone || '', supportingTeams: d.supportingTeams || [], dependsOn: d.dependsOn || [], start: d.start || '', due: d.due, remarks: d.remarks || '' });
      db.tasks.push(t);
      if (d.beforeTaskId) { // planning backwards: the later task now waits on this one
        var next = find(db.tasks, d.beforeTaskId, 'task');
        var deps = L.list(next.dependsOn); if (deps.indexOf(t.id) < 0) deps.push(t.id); next.dependsOn = deps;
      }
      if (!quiet) log(db, ctx, g.id, t.id, 'Added the ' + (t.type === 'Approval' ? 'approval' : 'task') + ' "' + t.title + '"');
      return t.id;
    },
    updateTask: function (db, d, ctx) {
      var t = find(db.tasks, d.id, 'task'), wasDue = t.due;
      var f = {}; ['title', 'type', 'owner', 'ownerTeam', 'milestone', 'supportingTeams', 'dependsOn', 'start', 'due', 'remarks'].forEach(function (k) { if (d[k] !== undefined) f[k] = d[k]; });
      if (f.ownerTeam !== undefined && f.owner === undefined) f.owner = t.owner;
      taskFields(db, t, f);
      t.lastUpdated = ctx.today;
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
      if (d.status === 'Sent back' && !str(d.delayReason)) fail('Say why it was sent back and what needs to change.');
      if (d.status !== t.status) t.statusSince = ctx.today;
      var was = t.status;
      t.status = d.status;
      if (d.revisedDue !== undefined) t.revisedDue = date(d.revisedDue, 'New date');
      if (t.revisedDue && t.revisedDue === t.due) t.revisedDue = '';
      if (d.delayReason !== undefined) t.delayReason = str(d.delayReason);
      if (t.status === 'Done' || t.status === 'Approved') t.doneOn = date(d.doneOn, 'Done date') || ctx.today; else t.doneOn = '';
      if (t.status === 'Not started' || t.status === 'In progress' || t.status === 'Waiting' || t.status === 'Done' || t.status === 'Approved') { if (was === 'Blocked' || was === 'Sent back') t.delayReason = ''; }
      t.lastUpdated = ctx.today;
      var text = 'Set "' + t.title + '" to ' + t.status;
      if (t.status === 'Delayed') text += ', new date ' + nice(t.revisedDue) + '. Reason: ' + t.delayReason;
      else if (t.status === 'Blocked' || t.status === 'Sent back') text += '. ' + t.delayReason;
      if (str(d.note)) text += '. ' + str(d.note);
      log(db, ctx, t.goal, t.id, text);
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
    addPerson: function (db, d) { person(db, need(d.person, 'Type a name.'), need(d.team, 'Pick a team.')); return d.person; }
  };

  function run(db, action, data, ctx) {
    if (!A[action]) fail('Unknown action');
    ['goals', 'milestones', 'tasks', 'people', 'updates'].forEach(function (k) { db[k] = db[k] || []; });
    return A[action](db, data || {}, ctx);
  }
  return { run: run, has: function (a) { return !!A[a]; } };
})();
if (typeof module !== 'undefined') module.exports = GoalActions;
