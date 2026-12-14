/* Goal Tracker rules. One file, used by the website (demo mode) and by the Apps Script service.
   Input:  { goals:[...], tasks:[...], people:[...], settings:{dueSoonDays} }, today "YYYY-MM-DD"
   Output: the same records with every "auto" field filled in. Dates are "YYYY-MM-DD" strings. */
var GoalLogic = (function () {
  var DAY = 86400000;
  function toMs(d) { var p = String(d).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function diff(a, b) { return Math.round((toMs(a) - toMs(b)) / DAY); } // a - b in days
  function maxDate(list) { var m = ''; list.forEach(function (d) { if (d && d > m) m = d; }); return m; }
  function deadline(t) { return t.revisedDue || t.due; }
  function isOpen(t) { return t.status !== 'Done'; }

  function personLabel(name, people) {
    if (!name) return '';
    var p = (people || []).filter(function (x) { return x.person === name; })[0];
    return p && p.team ? name + ' (' + p.team + ')' : name;
  }

  function compute(data, today) {
    var dueSoon = Number((data.settings || {}).dueSoonDays) || 7;
    var people = data.people || [];
    var byId = {};
    var tasks = (data.tasks || []).map(function (t) {
      var c = {}; for (var k in t) c[k] = t[k];
      c.dependsOn = (t.dependsOn || []).filter(Boolean);
      c.supportingTeams = (t.supportingTeams || []).filter(Boolean);
      byId[c.id] = c; return c;
    });

    // --- per task
    tasks.forEach(function (t) {
      var dl = deadline(t);
      t.currentDeadline = dl;
      t.ownerLabel = t.owner ? t.owner + (t.team ? ' (' + t.team + ')' : '') : t.team;
      // Delayed by: always against the ORIGINAL due date
      if (t.status === 'Done') t.delayedBy = (t.doneOn && t.due && diff(t.doneOn, t.due) > 0) ? diff(t.doneOn, t.due) : 0;
      else t.delayedBy = (t.due && diff(today, t.due) > 0) ? diff(today, t.due) : 0;
      // Pending: against the CURRENT deadline
      t.overdueBy = (isOpen(t) && dl && diff(today, dl) > 0) ? diff(today, dl) : 0;
      t.daysLeft = dl ? diff(dl, today) : null;
      if (!isOpen(t)) t.pending = '';
      else if (t.overdueBy > 0) t.pending = 'Overdue';
      else if (dl && diff(dl, today) <= dueSoon) t.pending = 'Due soon';
      else t.pending = '';
      // Waiting on: unfinished tasks this one depends on
      var w = [];
      if (isOpen(t)) t.dependsOn.forEach(function (id) {
        var d = byId[id];
        if (d && isOpen(d)) { var lab = d.team + (d.owner ? ' (' + d.owner + ')' : ''); if (w.indexOf(lab) < 0) w.push(lab); }
      });
      t.waitingOn = w;
      // How late, in words
      if (!isOpen(t)) t.lateText = t.delayedBy > 0 ? 'Done ' + t.delayedBy + ' day' + (t.delayedBy === 1 ? '' : 's') + ' late' : '';
      else if (t.overdueBy > 0) t.lateText = 'Overdue by ' + t.overdueBy + ' day' + (t.overdueBy === 1 ? '' : 's');
      else if (t.delayedBy > 0) t.lateText = 'Delayed by ' + t.delayedBy + ' day' + (t.delayedBy === 1 ? '' : 's');
      else if (t.status === 'Blocked') t.lateText = 'Blocked';
      else t.lateText = '';
      t.dependents = [];
    });
    tasks.forEach(function (t) { t.dependsOn.forEach(function (id) { if (byId[id]) byId[id].dependents.push(t.id); }); });

    // --- per goal
    var goals = (data.goals || []).map(function (g) {
      var c = {}; for (var k in g) c[k] = g[k];
      var gt = tasks.filter(function (t) { return t.goal === g.id; });
      var open = gt.filter(isOpen);
      c.ownerLabel = personLabel(g.owner, people);
      c.total = gt.length;
      c.done = gt.length - open.length;
      c.progress = c.done + ' of ' + c.total + ' tasks done';
      c.daysLeft = g.target ? diff(g.target, today) : null;
      c.plannedFinish = open.length ? maxDate(open.map(deadline)) : maxDate(gt.map(function (t) { return t.doneOn || deadline(t); }));
      c.daysToSpare = (g.target && c.plannedFinish) ? diff(g.target, c.plannedFinish) : null;
      c.start = gt.length ? gt.map(function (t) { return t.start || t.due; }).filter(Boolean).sort()[0] : null;

      // Critical path: from the last-finishing task, walk back along the latest-finishing dependency
      var crit = [];
      if (gt.length) {
        var endT = gt.slice().sort(function (a, b) {
          var x = deadline(a), y = deadline(b);
          if (x !== y) return x < y ? 1 : -1;
          return (b.milestone ? 1 : 0) - (a.milestone ? 1 : 0);
        })[0];
        var cur = endT, guard = 0;
        while (cur && guard++ < 200) {
          crit.unshift(cur.id);
          var deps = cur.dependsOn.map(function (id) { return byId[id]; }).filter(function (d) { return d && d.goal === g.id && crit.indexOf(d.id) < 0; });
          if (!deps.length) break;
          deps.sort(function (a, b) { var x = a.status === 'Done' ? (a.doneOn || deadline(a)) : deadline(a), y = b.status === 'Done' ? (b.doneOn || deadline(b)) : deadline(b); return x < y ? 1 : x > y ? -1 : 0; });
          cur = deps[0];
        }
      }
      gt.forEach(function (t) { t.critical = crit.indexOf(t.id) >= 0; });
      c.criticalPath = crit;

      // Biggest holdup: the open task that is latest, worst first; Blocked counts as serious
      var ranked = open.map(function (t) {
        var late = Math.max(t.overdueBy, t.delayedBy);
        return { t: t, score: late + (t.status === 'Blocked' ? 1000 : 0) + (t.critical ? 0.5 : 0) };
      }).filter(function (x) { return x.score >= 1 || x.t.status === 'Blocked'; })
        .sort(function (a, b) { return b.score - a.score; });
      var hold = ranked.length ? ranked[0].t : null;
      c.holdupId = hold ? hold.id : '';
      if (hold) {
        // everything downstream that is still open
        var seen = {}, stack = hold.dependents.slice();
        while (stack.length) { var id = stack.pop(); if (seen[id]) continue; seen[id] = 1; var d = byId[id]; if (d) stack = stack.concat(d.dependents); }
        c.holdupWaiting = Object.keys(seen).filter(function (id) { return byId[id] && isOpen(byId[id]); }).length;
        c.holdup = hold.title + ', ' + hold.lateText.charAt(0).toLowerCase() + hold.lateText.slice(1);
      } else { c.holdupWaiting = 0; c.holdup = ''; }

      // Health
      var anyTrouble = open.some(function (t) { return t.overdueBy > 0 || t.status === 'Delayed' || t.status === 'Blocked' || t.delayedBy > 0; });
      if (g.state === 'Achieved') c.health = 'Achieved';
      else if (c.daysToSpare !== null && c.daysToSpare < 0) c.health = 'Late';
      else if (g.target && diff(today, g.target) > 0 && open.length) c.health = 'Late';
      else if (anyTrouble) c.health = 'At risk';
      else c.health = 'On track';

      // Where are we: first unfinished step on the critical path
      var idx = -1;
      for (var i = 0; i < crit.length; i++) if (isOpen(byId[crit[i]])) { idx = i; break; }
      c.stepIndex = idx < 0 ? crit.length : idx + 1;
      c.stepCount = crit.length;
      var ms = open.filter(function (t) { return t.milestone; }).sort(function (a, b) { return deadline(a) < deadline(b) ? -1 : 1; });
      c.nextMilestone = ms.length ? { id: ms[0].id, title: ms[0].title, due: deadline(ms[0]) } : null;
      return c;
    });

    var order = { 'Late': 0, 'At risk': 1, 'On track': 2, 'Achieved': 3 };
    goals.sort(function (a, b) {
      var sa = a.state === 'Active' ? 0 : 1, sb = b.state === 'Active' ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return (a.target || '9') < (b.target || '9') ? -1 : (a.target || '9') > (b.target || '9') ? 1 : order[a.health] - order[b.health];
    });
    return { goals: goals, tasks: tasks, people: people, settings: data.settings || {}, today: today };
  }

  return { compute: compute, diff: diff, deadline: deadline };
})();
if (typeof module !== 'undefined') module.exports = GoalLogic;
