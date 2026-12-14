/* Goal Tracker rules. One file, used by the website and by the Apps Script service.
   Input:  { goals, milestones, tasks, people, updates, settings }, today "YYYY-MM-DD"
   Output: the same records with every worked-out field filled in. Dates are "YYYY-MM-DD" strings. */
var GoalLogic = (function () {
  var DAY = 86400000;
  var TASK_STATUSES = ['Not started', 'In progress', 'Delayed', 'Blocked', 'Done'];
  var APPROVAL_STATUSES = ['Not started', 'Waiting', 'Approved', 'Sent back'];
  var GOAL_STATES = ['Active', 'Achieved', 'On hold', 'Dropped'];
  var PRIORITIES = ['High', 'Medium', 'Low'];

  function toMs(d) { var p = String(d).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function diff(a, b) { return Math.round((toMs(a) - toMs(b)) / DAY); } // a - b, in days
  function addDays(d, n) { return new Date(toMs(d) + n * DAY).toISOString().slice(0, 10); }
  function maxDate(list) { var m = ''; list.forEach(function (d) { if (d && d > m) m = d; }); return m; }
  function deadline(t) { return t.revisedDue || t.due; }
  function isDone(t) { return t.status === 'Done' || t.status === 'Approved'; }
  function days(n) { return n + ' day' + (n === 1 ? '' : 's'); }
  function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  function list(v) { return (Array.isArray(v) ? v : String(v || '').split(',')).map(function (s) { return String(s).trim(); }).filter(Boolean); }

  function compute(data, today) {
    var st = data.settings || {};
    var dueSoon = Number(st.dueSoonDays) || 7;
    var approvalWait = Number(st.approvalWaitDays) || 3;
    var people = (data.people || []).map(copy);
    var teamOf = {}; people.forEach(function (p) { teamOf[p.person] = p.team; });
    var byId = {};
    var tasks = (data.tasks || []).map(function (t) {
      var c = copy(t);
      c.type = c.type === 'Approval' ? 'Approval' : 'Task';
      c.dependsOn = list(t.dependsOn);
      c.supportingTeams = list(t.supportingTeams);
      c.milestone = c.milestone || '';
      c.team = teamOf[c.owner] || c.team || '';
      byId[c.id] = c; return c;
    });

    // ---- tasks
    tasks.forEach(function (t) {
      var dl = deadline(t), open = !isDone(t);
      t.done = !open;
      t.currentDeadline = dl;
      if (!open) t.delayedBy = (t.doneOn && t.due && diff(t.doneOn, t.due) > 0) ? diff(t.doneOn, t.due) : 0;
      else t.delayedBy = (t.due && diff(today, t.due) > 0) ? diff(today, t.due) : 0;
      t.overdueBy = (open && dl && diff(today, dl) > 0) ? diff(today, dl) : 0;
      t.daysLeft = dl ? diff(dl, today) : null;
      t.statusDays = t.statusSince ? Math.max(0, diff(today, t.statusSince)) : null;
      t.pending = !open ? '' : t.overdueBy > 0 ? 'Overdue' : (dl && t.daysLeft <= dueSoon) ? 'Due soon' : '';
      t.waitingOn = open ? t.dependsOn.map(function (id) { return byId[id]; }).filter(function (d) { return d && !isDone(d); }).map(function (d) { return d.id; }) : [];
      t.dependents = [];
    });
    tasks.forEach(function (t) { t.dependsOn.forEach(function (id) { if (byId[id]) byId[id].dependents.push(t.id); }); });
    tasks.forEach(function (t) {
      // everything downstream that is still open
      var seen = {}, stack = t.dependents.slice();
      while (stack.length) { var id = stack.pop(); if (seen[id]) continue; seen[id] = 1; if (byId[id]) stack = stack.concat(byId[id].dependents); }
      t.unblocks = Object.keys(seen).filter(function (id) { return byId[id] && !isDone(byId[id]); }).length;
      t.attention = attention(t, approvalWait);
      t.lateText = lateText(t);
    });

    // ---- milestones
    var milestones = (data.milestones || []).map(function (m) {
      var c = copy(m);
      var mt = tasks.filter(function (t) { return t.milestone === m.id; });
      var open = mt.filter(function (t) { return !t.done; });
      c.total = mt.length; c.doneCount = mt.length - open.length;
      c.progress = c.total ? c.doneCount + ' of ' + c.total + ' done' : 'No tasks yet';
      c.forecast = open.length ? maxDate(open.map(deadline)) : (maxDate(mt.map(function (t) { return t.doneOn || deadline(t); })) || m.due);
      c.done = mt.length > 0 && !open.length;
      c.late = !c.done && !!m.due && (c.forecast > m.due || diff(today, m.due) > 0);
      c.atRisk = !c.done && !c.late && open.some(function (t) { return !!t.lateText; });
      c.health = c.done ? 'Done' : c.late ? 'Late' : c.atRisk ? 'At risk' : 'On track';
      c.daysLeft = m.due ? diff(m.due, today) : null;
      return c;
    });

    // ---- goals
    var goals = (data.goals || []).map(function (g) {
      var c = copy(g);
      c.priority = c.priority || 'Medium';
      var gt = tasks.filter(function (t) { return t.goal === g.id; });
      var open = gt.filter(function (t) { return !t.done; });
      var gm = milestones.filter(function (m) { return m.goal === g.id; });
      c.ownerTeam = teamOf[g.owner] || '';
      c.total = gt.length; c.doneCount = gt.length - open.length;
      c.pct = gt.length ? Math.round(c.doneCount / gt.length * 100) : 0;
      c.progress = c.doneCount + ' of ' + c.total + ' tasks done';
      c.milestonesTotal = gm.length; c.milestonesDone = gm.filter(function (m) { return m.done; }).length;
      c.daysLeft = g.target ? diff(g.target, today) : null;
      var openMs = gm.filter(function (m) { return !m.done; }).map(function (m) { return m.forecast; });
      c.plannedFinish = (open.length || openMs.length) ? maxDate(open.map(deadline).concat(openMs)) : maxDate(gt.map(function (t) { return t.doneOn || deadline(t); }));
      c.daysToSpare = (g.target && c.plannedFinish) ? diff(g.target, c.plannedFinish) : null;
      c.start = gt.map(function (t) { return t.start || t.due; }).filter(Boolean).sort()[0] || '';

      // Critical path: from the last-finishing task, walk back along the latest-finishing dependency
      var crit = [];
      if (gt.length) {
        var cur = gt.slice().sort(function (a, b) { return deadline(a) < deadline(b) ? 1 : deadline(a) > deadline(b) ? -1 : 0; })[0], guard = 0;
        while (cur && guard++ < 500) {
          crit.unshift(cur.id);
          var deps = cur.dependsOn.map(function (id) { return byId[id]; }).filter(function (d) { return d && d.goal === g.id && crit.indexOf(d.id) < 0; });
          if (!deps.length) break;
          deps.sort(function (a, b) { var x = a.done ? (a.doneOn || deadline(a)) : deadline(a), y = b.done ? (b.doneOn || deadline(b)) : deadline(b); return x < y ? 1 : x > y ? -1 : 0; });
          cur = deps[0];
        }
      }
      gt.forEach(function (t) { t.critical = crit.indexOf(t.id) >= 0; });
      c.criticalPath = crit;

      // Holding things up: the open task in the worst trouble. Blocked and sent back count most.
      var ranked = open.map(function (t) {
        var late = Math.max(t.overdueBy, t.delayedBy);
        var stuck = t.status === 'Blocked' || t.status === 'Sent back';
        return { t: t, score: late + (stuck ? 1000 : 0) + (t.critical ? 0.5 : 0) + t.unblocks / 100, hit: late > 0 || stuck };
      }).filter(function (x) { return x.hit; }).sort(function (a, b) { return b.score - a.score; });
      var hold = ranked.length ? ranked[0].t : null;
      c.holdupId = hold ? hold.id : '';
      c.holdup = hold ? hold.title : '';
      c.holdupWhy = hold ? hold.lateText : '';
      c.holdupWaiting = hold ? hold.unblocks : 0;

      var trouble = open.some(function (t) { return t.overdueBy > 0 || t.delayedBy > 0 || t.status === 'Delayed' || t.status === 'Blocked' || t.status === 'Sent back'; });
      if (g.state && g.state !== 'Active') c.health = g.state;
      else if (c.daysToSpare !== null && c.daysToSpare < 0) c.health = 'Off track';
      else if (g.target && diff(today, g.target) > 0 && open.length) c.health = 'Off track';
      else if (trouble) c.health = 'At risk';
      else c.health = 'On track';

      // Next step: the earliest open deadline, critical path first on a tie
      var next = open.slice().sort(function (a, b) { return deadline(a) < deadline(b) ? -1 : deadline(a) > deadline(b) ? 1 : (a.critical ? 0 : 1) - (b.critical ? 0 : 1); })[0];
      c.nextTaskId = next ? next.id : '';
      var nm = gm.filter(function (m) { return !m.done; }).sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; })[0];
      c.nextMilestoneId = nm ? nm.id : '';
      return c;
    });

    var order = { 'Off track': 0, 'At risk': 1, 'On track': 2 };
    goals.sort(function (a, b) {
      var sa = a.state === 'Active' ? 0 : 1, sb = b.state === 'Active' ? 0 : 1;
      if (sa !== sb) return sa - sb;
      if ((a.target || '9') !== (b.target || '9')) return (a.target || '9') < (b.target || '9') ? -1 : 1;
      return (order[a.health] || 9) - (order[b.health] || 9);
    });
    var updates = (data.updates || []).map(copy).sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : (a.id < b.id ? 1 : -1); });
    return { goals: goals, milestones: milestones, tasks: tasks, people: people, updates: updates, settings: st, today: today };
  }

  // Why a task needs attention, as a short badge, a reason and a rank (lower = more urgent). Null when fine.
  function attention(t, approvalWait) {
    if (t.done) return null;
    if (t.status === 'Blocked') return { rank: 0, badge: 'Blocked', tone: 'red', why: t.delayReason || 'Blocked' };
    if (t.status === 'Sent back') return { rank: 0, badge: 'Sent back', tone: 'red', why: t.delayReason || 'Approval sent back' };
    var waiting = t.type === 'Approval' && t.status === 'Waiting' && t.statusDays !== null ? 'Waiting on ' + (t.owner || 'the approver') + ' for ' + days(t.statusDays) : '';
    if (t.overdueBy > 0) return { rank: 1, badge: days(t.overdueBy) + ' late', tone: 'amber', why: waiting ? waiting + ', ' + days(t.overdueBy) + ' past due' : 'Overdue by ' + days(t.overdueBy) };
    if (t.status === 'Delayed') return { rank: 2, badge: 'Delayed', tone: 'amber', why: 'Delayed by ' + days(t.delayedBy) + (t.delayReason ? ': ' + t.delayReason : '') };
    if (waiting && t.statusDays > approvalWait) return { rank: 3, badge: 'Waiting ' + days(t.statusDays), tone: 'violet', why: waiting };
    if (t.pending === 'Due soon') return { rank: 4, badge: t.daysLeft === 0 ? 'Due today' : t.daysLeft === 1 ? 'Due tomorrow' : 'Due in ' + days(t.daysLeft), tone: 'blue', why: '' };
    return null;
  }
  function lateText(t) {
    if (t.done) return t.delayedBy > 0 ? 'Finished ' + days(t.delayedBy) + ' late' : '';
    if (t.status === 'Blocked') return 'Blocked' + (t.statusDays ? ' for ' + days(t.statusDays) : '');
    if (t.status === 'Sent back') return 'Sent back' + (t.statusDays ? ' ' + days(t.statusDays) + ' ago' : '');
    if (t.overdueBy > 0) return days(t.overdueBy) + ' overdue';
    if (t.delayedBy > 0) return 'Delayed by ' + days(t.delayedBy);
    return '';
  }

  return { compute: compute, diff: diff, addDays: addDays, deadline: deadline, isDone: isDone, list: list,
    TASK_STATUSES: TASK_STATUSES, APPROVAL_STATUSES: APPROVAL_STATUSES, GOAL_STATES: GOAL_STATES, PRIORITIES: PRIORITIES };
})();
if (typeof module !== 'undefined') module.exports = GoalLogic;
