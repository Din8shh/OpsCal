/* Goal Tracker rules. One file, used by the website and by the Apps Script service.
   Input:  { goals, milestones, tasks, people, updates, settings }, today "YYYY-MM-DD"
   Output: the same records with every worked-out field filled in. Dates are "YYYY-MM-DD" strings. */
var GoalLogic = (function () {
  var DAY = 86400000;
  var TASK_STATUSES = ['Not started', 'In progress', 'Delayed', 'Blocked', 'Done', 'Cancelled'];
  var APPROVAL_STATUSES = ['Not started', 'Waiting', 'Approved', 'Sent back', 'Cancelled'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(d) { var p = String(d).split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1]; }
  var GOAL_STATES = ['Active', 'Achieved', 'On hold', 'Dropped'];
  var PRIORITIES = ['High', 'Medium', 'Low'];

  function toMs(d) { var p = String(d).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function diff(a, b) { return Math.round((toMs(a) - toMs(b)) / DAY); } // a - b, in days
  function addDays(d, n) { return new Date(toMs(d) + n * DAY).toISOString().slice(0, 10); }
  function maxDate(list) { var m = ''; list.forEach(function (d) { if (d && d > m) m = d; }); return m; }
  function deadline(t) { return t.revisedDue || t.due; }
  function isDone(t) { return t.status === 'Done' || t.status === 'Approved'; }
  function isClosed(t) { return isDone(t) || t.status === 'Cancelled'; } // nothing more will happen on it
  function days(n) { return n + ' day' + (n === 1 ? '' : 's'); }
  function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  function list(v) { return (Array.isArray(v) ? v : String(v || '').split(',')).map(function (s) { return String(s).trim(); }).filter(Boolean); }

  // Steps: a checklist inside a task, kept in one cell, one line per step.
  // "[x] 2026-12-15 Get three quotes" is done (on that day), "[ ] Raise the PO" is not. A plain line is a step not done yet.
  function parseSteps(v) {
    if (Array.isArray(v)) return v.map(function (s) { return typeof s === 'string' ? parseSteps(s)[0] : { title: String(s && s.title || '').trim(), done: !!(s && s.done), on: s && s.done && /^\d{4}-\d{2}-\d{2}$/.test(s.on || '') ? s.on : '' }; }).filter(function (s) { return s && s.title; });
    return String(v || '').split(/\r?\n/).map(function (line) {
      var m = line.match(/^\s*\[\s*([xX\u2713])?\s*(\d{4}-\d{2}-\d{2})?\s*\]\s*(.*)$/);
      if (m) return { title: m[3].trim(), done: !!m[1], on: m[1] ? (m[2] || '') : '' };
      return { title: line.replace(/^\s*[-\u2022*]\s*/, '').trim(), done: false, on: '' };
    }).filter(function (s) { return s.title; });
  }
  function formatSteps(v) { return parseSteps(v).map(function (s) { return '[' + (s.done ? 'x' + (s.on ? ' ' + s.on : '') : ' ') + '] ' + s.title; }).join('\n'); }

  var DEFAULT_STATES = ['Andhra Pradesh', 'Gujarat', 'Haryana', 'Karnataka', 'Madhya Pradesh', 'Maharashtra', 'Punjab', 'Rajasthan', 'Telangana', 'Uttar Pradesh', 'Head office'];
  var STATE_CODES = { 'Andhra Pradesh': 'AP', 'Haryana': 'HR', 'Uttar Pradesh': 'UP', 'Punjab': 'PB', 'Madhya Pradesh': 'MP', 'Rajasthan': 'RJ', 'Telangana': 'TG', 'Gujarat': 'GJ', 'Maharashtra': 'MH', 'Karnataka': 'KA', 'Head office': 'HO' };
  function stateCode(s) { return STATE_CODES[s] || String(s || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').toUpperCase().slice(0, 3); }
  function yes(v) { return v === true || /^(yes|true|1)$/i.test(String(v || '').trim()); }
  var HEALTH_RANK = { 'Off track': 0, 'At risk': 1, 'On track': 2 };

  function compute(data, today) {
    var st = data.settings || {};
    var dueSoon = Number(st.dueSoonDays) || 7;
    var approvalWait = Number(st.approvalWaitDays) || 3;
    var escDays = list(st.escalateDays && st.escalateDays.length ? st.escalateDays : [1, 3]).map(Number);
    var people = (data.people || []).map(copy);
    var teamOf = {}; people.forEach(function (p) { teamOf[p.person] = p.team; });
    var head = people.filter(function (p) { return p.team === 'Business Head' && p.active !== false; })[0];
    var rawGoal = {}; (data.goals || []).forEach(function (g) { rawGoal[g.id] = g; });
    function goalStatesOf(id) { return rawGoal[id] ? list(rawGoal[id].states) : []; }
    var byId = {};
    var tasks = (data.tasks || []).map(function (t) {
      var c = copy(t);
      c.type = c.type === 'Approval' ? 'Approval' : 'Task';
      c.dependsOn = list(t.dependsOn);
      c.supportingTeams = list(t.supportingTeams);
      c.states = list(t.states);
      c.statesEff = c.states.length ? c.states : goalStatesOf(c.goal);
      c.group = c.group || '';
      c.milestone = c.milestone || '';
      c.team = teamOf[c.owner] || c.team || '';
      c.steps = parseSteps(t.steps);
      c.stepsDone = c.steps.filter(function (x) { return x.done; }).length;
      byId[c.id] = c; return c;
    });

    // ---- tasks
    tasks.forEach(function (t) {
      var dl = deadline(t), open = !isClosed(t);
      t.done = !open; t.cancelled = t.status === 'Cancelled';
      t.currentDeadline = dl;
      if (!open) t.delayedBy = (t.doneOn && t.due && diff(t.doneOn, t.due) > 0) ? diff(t.doneOn, t.due) : 0;
      else t.delayedBy = (t.due && diff(today, t.due) > 0) ? diff(today, t.due) : 0;
      t.overdueBy = (open && dl && diff(today, dl) > 0) ? diff(today, dl) : 0;
      t.daysLeft = dl ? diff(dl, today) : null;
      t.statusDays = t.statusSince ? Math.max(0, diff(today, t.statusSince)) : null;
      t.pending = !open ? '' : t.overdueBy > 0 ? 'Overdue' : (dl && t.daysLeft <= dueSoon) ? 'Due soon' : '';
      t.waitingOn = open ? t.dependsOn.filter(function (id) { return !byId[id] || !isClosed(byId[id]); }) : []; // an id we cannot see is confidential work, still open
      t.dependents = [];
      // Blockers: escalate to the goal owner, then to the Business Head
      t.escalatedTo = ''; t.escalationLevel = 0; t.clearOverdueBy = 0;
      if (t.status === 'Blocked') {
        var owner = rawGoal[t.goal] ? rawGoal[t.goal].owner : '', bh = head ? head.person : '';
        if (owner === t.owner) owner = ''; if (bh === t.owner) bh = '';
        var d = t.statusDays === null ? -1 : t.statusDays;
        if (d >= (escDays[1] || 3) && (bh || owner)) { t.escalatedTo = bh || owner; t.escalationLevel = bh ? 2 : 1; }
        else if (d >= (escDays[0] || 1) && (owner || bh)) { t.escalatedTo = owner || bh; t.escalationLevel = owner ? 1 : 2; }
        if (t.clearDate && diff(today, t.clearDate) > 0) t.clearOverdueBy = diff(today, t.clearDate);
      }
    });
    tasks.forEach(function (t) { t.dependsOn.forEach(function (id) { if (byId[id]) byId[id].dependents.push(t.id); }); });
    tasks.forEach(function (t) {
      // everything downstream that is still open
      var seen = {}, stack = t.dependents.slice();
      while (stack.length) { var id = stack.pop(); if (seen[id]) continue; seen[id] = 1; if (byId[id]) stack = stack.concat(byId[id].dependents); }
      t.unblocks = Object.keys(seen).filter(function (id) { return byId[id] && !isClosed(byId[id]); }).length;
      t.attention = attention(t, approvalWait);
      t.lateText = lateText(t);
    });

    // ---- milestones
    var milestones = (data.milestones || []).map(function (m) {
      var c = copy(m);
      c.states = list(m.states);
      c.statesEff = c.states.length ? c.states : goalStatesOf(c.goal);
      var mt = tasks.filter(function (t) { return t.milestone === m.id && !t.cancelled; });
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

    // How one goal (or one state of it) stands against a target date
    function stats(gt, gm, target, active) {
      gt = gt.filter(function (t) { return !t.cancelled; });
      var o = {}, open = gt.filter(function (t) { return !t.done; });
      o.total = gt.length; o.doneCount = gt.length - open.length;
      o.pct = gt.length ? Math.round(o.doneCount / gt.length * 100) : 0;
      o.progress = o.doneCount + ' of ' + o.total + ' tasks done';
      o.milestonesTotal = gm.length; o.milestonesDone = gm.filter(function (m) { return m.done; }).length;
      o.target = target || '';
      o.daysLeft = target ? diff(target, today) : null;
      // a milestone counts with the dates of the tasks in this list (one state's share of it), or its own date when it has no tasks yet
      var whole = gt.length === tasks.filter(function (t) { return t.goal === (gt[0] && gt[0].goal); }).length;
      var msLate = {};
      var openMs = gm.filter(function (m) { return !m.done; }).map(function (m) {
        if (whole) { msLate[m.id] = m.late; return m.forecast; }
        var mine = gt.filter(function (t) { return t.milestone === m.id; }), op = mine.filter(function (t) { return !t.done; });
        if (!mine.length) { msLate[m.id] = m.total ? false : m.late; return m.total ? '' : m.forecast; }
        var f = op.length ? maxDate(op.map(deadline)) : '';
        msLate[m.id] = !!f && !!m.due && (f > m.due || diff(today, m.due) > 0);
        return f;
      }).filter(Boolean);
      o.plannedFinish = (open.length || openMs.length) ? maxDate(open.map(deadline).concat(openMs)) : maxDate(gt.map(function (t) { return t.doneOn || deadline(t); }));
      o.daysToSpare = (target && o.plannedFinish) ? diff(target, o.plannedFinish) : null;
      // Holding things up: the open task in the worst trouble. Blocked and sent back count most.
      var pastTarget = function (t) { return !!target && deadline(t) > target; };
      var offPlan = o.daysToSpare !== null && o.daysToSpare < 0;
      var ranked = open.map(function (t) {
        var late = Math.max(t.overdueBy, t.delayedBy);
        var stuck = t.status === 'Blocked' || t.status === 'Sent back';
        // a task re-planned to a new date it is still within is not holding anything up, unless the goal is now late because of it
        return { t: t, score: late + (stuck ? 1000 : 0) + (t.critical ? 0.5 : 0) + t.unblocks / 100, hit: t.overdueBy > 0 || stuck || pastTarget(t) || (offPlan && t.delayedBy > 0) };
      }).filter(function (x) { return x.hit; }).sort(function (a, b) { return b.score - a.score; });
      var hold = ranked.length ? ranked[0].t : null;
      o.holdupId = hold ? hold.id : ''; o.holdup = hold ? hold.title : ''; o.holdupWhy = hold ? hold.lateText : ''; o.holdupWaiting = hold ? hold.unblocks : 0;
      var trouble = open.some(function (t) { return t.overdueBy > 0 || t.status === 'Blocked' || t.status === 'Sent back'; }) || gm.some(function (m) { return msLate[m.id]; });
      if (!active) o.health = '';
      else if (o.daysToSpare !== null && o.daysToSpare < 0) o.health = 'Off track';
      else if (target && diff(today, target) > 0 && (open.length || openMs.length || !gt.length)) o.health = 'Off track';
      else if (trouble) o.health = 'At risk';
      else o.health = 'On track';
      // Next step: the earliest open deadline, critical path first on a tie
      var next = open.slice().sort(function (a, b) { return deadline(a) < deadline(b) ? -1 : deadline(a) > deadline(b) ? 1 : (a.critical ? 0 : 1) - (b.critical ? 0 : 1); })[0];
      o.nextTaskId = next ? next.id : '';
      var nm = gm.filter(function (m) { return !m.done; }).sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; })[0];
      o.nextMilestoneId = nm ? nm.id : '';
      return o;
    }

    function inTrouble(t) { return !t.done && (t.overdueBy > 0 || t.status === 'Blocked' || t.status === 'Sent back'); }
    function troubleScore(t) { return t ? Math.max(t.overdueBy, t.delayedBy) + (t.status === 'Blocked' || t.status === 'Sent back' ? 1000 : 0) : -1; }
    // the worst piece of trouble, outside state s, that the open work in s waits on (directly or further back)
    function upstreamTrouble(list, s) {
      var seen = {}, found = null;
      list.forEach(function (t) {
        if (t.done) return;
        var stack = t.dependsOn.slice();
        while (stack.length) {
          var id = stack.pop(); if (seen[id]) continue; seen[id] = 1;
          var d = byId[id]; if (!d || d.done) continue;
          if (d.statesEff.indexOf(s) < 0 && inTrouble(d) && troubleScore(d) > troubleScore(found)) found = d;
          stack = stack.concat(d.dependsOn);
        }
      });
      return found;
    }

    // ---- goals
    var gsRows = data.goalStates || [];
    var goals = (data.goals || []).map(function (g) {
      var c = copy(g);
      c.priority = c.priority || 'Medium';
      c.confidential = yes(g.confidential);
      c.states = list(g.states);
      c.ownerTeam = teamOf[g.owner] || '';
      c.stateTargets = {};
      c.states.forEach(function (s) {
        var row = gsRows.filter(function (r) { return r.goal === g.id && r.state === s; })[0];
        c.stateTargets[s] = (row && row.target) || g.target || '';
      });
      if (c.states.length) c.target = maxDate(c.states.map(function (s) { return c.stateTargets[s]; })) || g.target;
      var gt = tasks.filter(function (t) { return t.goal === g.id; });
      var gm = milestones.filter(function (m) { return m.goal === g.id; });
      // When the goal's clock started: its start date (the day it was planned), or its first task if that is earlier
      c.start = [g.start].concat(gt.map(function (t) { return t.start || t.due; })).filter(Boolean).sort()[0] || '';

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

      var active = !g.state || g.state === 'Active';
      var all = stats(gt, gm, c.target, active);
      for (var k in all) c[k] = all[k];
      // each state against its own date; the goal is as bad as its worst state
      c.byState = {};
      c.states.forEach(function (s) {
        var st = gt.filter(function (t) { return t.statesEff.indexOf(s) >= 0; });
        var o = stats(st, gm.filter(function (m) { return m.statesEff.indexOf(s) >= 0; }), c.stateTargets[s], active);
        o.state = s;
        // Work done elsewhere (Head office, or once for other states) that this state's work waits on:
        // when it is late, blocked or sent back, this state is at risk too, and that work is what holds it up
        var up = active ? upstreamTrouble(st, s) : null;
        o.upstreamId = up ? up.id : '';
        if (up) {
          if (o.health === 'On track') o.health = 'At risk';
          if (!o.holdupId || troubleScore(up) > troubleScore(byId[o.holdupId])) { o.holdupId = up.id; o.holdup = up.title; o.holdupWhy = up.lateText; o.holdupWaiting = up.unblocks; }
        }
        c.byState[s] = o;
        if (active && HEALTH_RANK[o.health] < HEALTH_RANK[c.health]) c.health = o.health;
      });
      // Common work: Head office work, and work done once for several states. Shown as its own column.
      var multi = c.states.length > 1;
      var ct = c.states.length ? gt.filter(function (t) { return t.statesEff.indexOf('Head office') >= 0 || (multi && t.statesEff.length > 1); }) : gt;
      var cm = c.states.length ? gm.filter(function (m) { return m.statesEff.indexOf('Head office') >= 0; }) : gm;
      c.common = ct.length ? stats(ct, cm, c.stateTargets['Head office'] || c.target, active) : null;
      var cup = c.common && active && c.states.length ? upstreamTrouble(ct, 'Head office') : null;
      if (cup) {
        if (c.common.health === 'On track') c.common.health = 'At risk';
        if (!c.common.holdupId) { c.common.holdupId = cup.id; c.common.holdup = cup.title; c.common.holdupWhy = cup.lateText; c.common.holdupWaiting = cup.unblocks; }
        c.common.upstreamId = cup.id;
      }
      if (c.common) { c.common.state = 'Common'; c.common.serves = ct.some(function (t) { return t.dependents.some(function (id) { return byId[id] && ct.indexOf(byId[id]) < 0; }); }) || multi; }
      if (!active) c.health = g.state;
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
    if (t.status === 'Blocked') {
      var extra = [t.clearOverdueBy ? 'should have cleared ' + days(t.clearOverdueBy) + ' ago' : '', t.escalatedTo ? 'escalated to ' + t.escalatedTo : ''].filter(Boolean).join(', ');
      return { rank: 0, badge: 'Blocked', tone: 'red', why: (t.delayReason || 'Blocked') + (extra ? ' · ' + extra.charAt(0).toUpperCase() + extra.slice(1) : '') };
    }
    if (t.status === 'Sent back') return { rank: 0, badge: 'Sent back', tone: 'red', why: t.delayReason || 'Approval sent back' };
    var waiting = t.type === 'Approval' && t.status === 'Waiting' && t.statusDays !== null ? 'Waiting on ' + (t.owner || 'the approver') + ' for ' + days(t.statusDays) : '';
    if (t.overdueBy > 0) return { rank: 1, badge: days(t.overdueBy) + ' late', tone: 'amber', why: waiting ? waiting + ', ' + days(t.overdueBy) + ' past due' : 'Overdue by ' + days(t.overdueBy) };
    if (t.status === 'Delayed') return { rank: 2, badge: 'Delayed', tone: 'amber', why: (t.delayedBy > 0 ? 'Delayed by ' + days(t.delayedBy) : t.revisedDue ? 'Moved to ' + nice(t.revisedDue) + ' (+' + days(diff(t.revisedDue, t.due)) + ')' : 'Delayed') + (t.delayReason ? ': ' + t.delayReason : '') };
    if (waiting && t.statusDays > approvalWait) return { rank: 3, badge: 'Waiting ' + days(t.statusDays), tone: 'violet', why: waiting };
    if (t.pending === 'Due soon') return { rank: 4, badge: t.daysLeft === 0 ? 'Due today' : t.daysLeft === 1 ? 'Due tomorrow' : 'Due in ' + days(t.daysLeft), tone: 'blue', why: '' };
    return null;
  }
  function lateText(t) {
    if (t.done) return t.delayedBy > 0 ? 'Finished ' + days(t.delayedBy) + ' late' : '';
    if (t.status === 'Blocked') return 'Blocked' + (t.statusDays ? ' for ' + days(t.statusDays) : '');
    if (t.status === 'Sent back') return 'Sent back' + (t.statusDays ? ' ' + days(t.statusDays) + ' ago' : '');
    if (t.overdueBy > 0) return days(t.overdueBy) + ' overdue';
    if (t.revisedDue && t.due && t.revisedDue > t.due) return 'Re-planned +' + days(diff(t.revisedDue, t.due));
    if (t.delayedBy > 0) return 'Delayed by ' + days(t.delayedBy);
    return '';
  }

  // Share of the time from the goal's start to its target that has passed, 0 to 100
  function timeUsed(g, today) {
    if (g.state === 'Achieved') return 100;
    if (!g.start || !g.target) return 0;
    var span = diff(g.target, g.start);
    return span > 0 ? Math.max(0, Math.min(100, Math.round(diff(today, g.start) / span * 100))) : 100;
  }

  return { compute: compute, timeUsed: timeUsed, stateCode: stateCode, parseSteps: parseSteps, formatSteps: formatSteps, yes: yes, DEFAULT_STATES: DEFAULT_STATES, BLOCKER_TYPES: ['Internal team', 'External party', 'Decision needed', 'Money or budget'], diff: diff, addDays: addDays, deadline: deadline, isDone: isDone, isClosed: isClosed, list: list,
    TASK_STATUSES: TASK_STATUSES, APPROVAL_STATUSES: APPROVAL_STATUSES, GOAL_STATES: GOAL_STATES, PRIORITIES: PRIORITIES };
})();
if (typeof module !== 'undefined') module.exports = GoalLogic;
