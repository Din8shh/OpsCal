// ================================================================ Horizon: every goal, stage by stage
// Each goal reads left to right, one milestone (stage) at a time, ending at its target. Finished stages fold to a tick.
// The current stage opens to show its tasks in date order: what is done, what is going on now and which of its
// steps are finished, and what comes next. Dates are labels, not a scale, so a long goal never squeezes a short one.
// "States" shows the same goals as a grid of states, for reviews with the state teams.
S.hz = sess('gt.hz') === 'states' ? 'states' : 'flow';
S.hzSel = {};
function setHz(v) { S.hz = v === 'states' ? 'states' : 'flow'; sess('gt.hz', S.hz); render(false); }

// ---- trouble, and what it holds up
const stuck = t => t.status === 'Blocked' || t.status === 'Sent back';
const inTrouble = t => !!t && !t.done && !t.cancelled && (t.overdueBy > 0 || stuck(t));
const sev = t => (stuck(t) ? 1000 : 0) + Math.max(t.overdueBy, t.delayedBy) + (t.unblocks || 0) / 100;
function walk(t, key) { // every open task linked to t, upstream (dependsOn) or downstream (dependents)
  const seen = {}, st = (t[key] || []).slice(), out = [];
  while (st.length) { const id = st.pop(); if (seen[id]) continue; seen[id] = 1; const d = M.t[id]; if (!d || d.done || d.cancelled) continue; out.push(d); st.push.apply(st, d[key] || []); }
  return out;
}
const isMulti = g => (g.states || []).length > 1;
const codes = (ss, max) => { const c = ss.map(s => stCode(s)); return c.length > (max || 4) ? plural(c.length, 'state') : c.join(' '); };
function issueHead(t) {
  if (t.status === 'Blocked') return 'Blocked' + (t.statusDays ? ' ' + plural(t.statusDays, 'day') : '');
  if (t.status === 'Sent back') return 'Sent back' + (t.statusDays ? ' ' + plural(t.statusDays, 'day') + ' ago' : '');
  return (t.type === 'Approval' ? 'Approval ' : '') + plural(t.overdueBy, 'day') + ' late';
}
// "Holds 16 tasks in 7 states", or the first thing that waits on it
function holdsText(g, down) {
  if (!down.length) return '';
  const st = isMulti(g) ? uniq([].concat.apply([], down.map(t => t.statesEff || []))).filter(s => s !== HO) : [];
  const ho = isMulti(g) && down.some(t => (t.statesEff || []).indexOf(HO) >= 0);
  if (st.length >= 2) return 'Holds up ' + plural(down.length, 'task') + ' in ' + plural(st.length, 'state') + (ho ? ' and Head office' : '');
  const first = down.slice().sort(byKey(t => t.currentDeadline))[0], n = down.length - 1;
  return 'Holds up ' + q(first.title) + (st.length === 1 ? ' in ' + stCode(st[0]) : '') + (n ? ' and ' + n + ' more' : '');
}

// ---- one goal as a line of stations: each stage, then the target
const flagI = '<svg width="13" height="22" viewBox="0 0 22 40" aria-hidden="true"><path d="M2 2v38" stroke="currentColor" stroke-width="3.2"/><path d="M3 3h15l-3.5 5L18 13H3z" fill="currentColor"/></svg>';
function stationsOf(g, f) {
  const st = f.ms.map((s, i) => ({ id: s.m.id, s, i, title: s.m.title, due: s.m.due, done: s.done, cur: i === f.ci, late: !s.done && s.m.late, n: s.ts.length, dn: s.dn }));
  if (f.loose.length && f.ms.length) st.push({ id: '', s: { ts: f.loose }, i: st.length, title: 'Not in a stage', due: '', done: f.loose.every(t => t.done), cur: false, late: false, n: f.loose.length, dn: f.loose.filter(t => t.done).length, other: true });
  return st;
}
function trackH(g, f, sel, focus, p) {
  const st = stationsOf(g, f), c = p.c;
  const end = (focus && c && c.target) || g.target;
  const cell = x => {
    const cls = 'hs' + (x.done ? ' d' : x.cur ? ' c' : '') + (x.late ? ' late' : '') + (x.other ? ' o' : '') + (x.id === sel ? ' sel' : '');
    const mark = x.done ? icon('check', 13, ' stroke-width="3"') : x.cur ? '<i></i>' : '';
    const sub = x.done ? 'Done' + (x.due ? ' · ' + fmt(x.due) : '') : x.other ? plural(x.n - x.dn, 'open task') : (x.cur ? 'Now · ' : '') + (x.due ? 'by ' + fmt(x.due) : 'No date') + (x.late ? ' · late' : '');
    return '<button type="button" class="' + cls + '" data-hzs="' + esc(g.id + '|' + x.id) + '" aria-pressed="' + (x.id === sel) + '" title="' + esc(x.title + ': ' + (x.n ? x.dn + ' of ' + plural(x.n, 'task') + ' done' : 'no tasks yet')) + '">' +
      '<span class="hsm">' + mark + '</span><span class="hsl"><b>' + esc(x.title) + '</b><small>' + esc(sub) + '</small></span></button>';
  };
  const done = p.done, late = !done && c && c.daysToSpare !== null && c.daysToSpare < 0;
  const tgt = '<div class="hs t' + (late ? ' late' : '') + '"><span class="hsm">' + flagI + '</span><span class="hsl"><b>Target</b><small>' + esc(end ? fmt(end) : 'No date') + (late ? ' · forecast ' + esc(fmt(c.plannedFinish)) : '') + '</small></span></div>';
  return '<div class="htrack" style="--n:' + (st.length + 1) + '">' + st.map(cell).join('') + tgt + '</div>';
}

// ---- the open stage: its tasks in date order, the ongoing ones with their steps
function stepFlow(t) {
  return '<span class="sflow">' + t.steps.map((s, i) => (i ? '<i class="ar" aria-hidden="true"></i>' : '') + '<span class="sfc' + (s.done ? ' d' : i === t.steps.findIndex(x => !x.done) ? ' nx' : '') + '">' + (s.done ? icon('check', 11, ' stroke-width="3"') : '') + esc(s.title) + '</span>').join('') + '</span>';
}
function markOf(t) {
  if (t.done) return '<span class="tmk d">' + icon('check', 11, ' stroke-width="3"') + '</span>';
  if (stuck(t)) return '<span class="tmk bad"></span>';
  if (t.overdueBy > 0) return '<span class="tmk warn"></span>';
  return '<span class="tmk' + (isStarted(t) ? ' on' : '') + '"></span>';
}
function unitRow(g, u) {
  const t = u.t || u.ts[0], all = u.ts, done = all.every(x => x.done), multi = all.length > 1;
  const live = !done && (u.on || u.stuck && u.stuck.length);
  const rep = done ? all[0] : t;
  const ow = uniq(all.filter(x => !x.done).map(x => x.owner).filter(Boolean));
  const when = done ? (multi ? 'Done' : 'Done ' + fmt(rep.doneOn)) : (rep.overdueBy > 0 ? plural(rep.overdueBy, 'day') + ' late' : 'due ' + fmt(rep.currentDeadline));
  let line2 = '';
  if (multi) {
    line2 = '<span class="sts">' + all.map(x => '<button type="button" class="sc2' + (x.done ? ' d' : stuck(x) ? ' bad' : x.overdueBy > 0 ? ' warn' : isStarted(x) ? ' on' : '') + '" data-open="' + esc(x.id) + '" title="' + esc((x.statesEff || []).join(', ') + ' · ' + (x.owner || 'No owner') + ' · ' + x.status + ((x.steps || []).length ? ' · ' + x.stepsDone + ' of ' + x.steps.length + ' steps' : '')) + '">' +
      esc(codes(x.statesEff || [], 2)) + ((x.steps || []).length && !x.done ? stepDots(x, 'mini') : x.done ? icon('check', 10, ' stroke-width="3"') : '') + '</button>').join('') + '</span>';
  } else if ((t.steps || []).length && live) line2 = stepFlow(t);
  else if ((t.steps || []).length) line2 = '<span class="faint">' + (done ? 'All ' + plural(t.steps.length, 'step') + ' done' : plural(t.steps.length, 'step') + (t.stepsDone ? ', ' + t.stepsDone + ' done' : '')) + '</span>';
  let why = '';
  if (!done && u.stuck && u.stuck.length) {
    const s0 = u.stuck[0], hold = holdsText(g, walk(s0, 'dependents'));
    why = '<span class="why tone-bad">' + esc(issueHead(s0) + (multi ? ' in ' + codes(s0.statesEff || [], 3) : '') + (s0.delayReason ? ': ' + lc(s0.delayReason.replace(/^Sent back by /, 'sent back by ')) : '') + (s0.clearBy ? ' · ' + s0.clearBy + ' to clear it' : '')) + (hold ? '<span class="hold">' + icon('arrow', 12) + esc(hold) + '</span>' : '') + '</span>';
  } else if (!done && !multi && t.type === 'Approval' && t.status === 'Waiting') why = '<span class="why">With ' + esc(t.owner || 'the approver') + (t.statusSince ? ' since ' + esc(fmt(t.statusSince)) : '') + '</span>';
  else if (!done && !isStarted(t) && (t.waitingOn || []).length) why = '<span class="why faint">After ' + esc(t.waitingOn.map(id => M.t[id] ? M.t[id].title : 'a confidential task').join(', ')) + '</span>';
  return '<div class="ur' + (done ? ' d' : '') + (live ? ' live' : '') + '">' + markOf(done ? rep : t) +
    '<div class="um"><div class="u1"><button type="button" class="ut" data-open="' + esc(rep.id) + '">' + (rep.type === 'Approval' ? icon('approve', 13) : '') + esc(rep.title) + '</button>' + (live ? '<span class="nowtag">Now</span>' : '') + (multi ? '<span class="faint ucount">' + all.filter(x => x.done).length + ' of ' + plural(all.length, 'state') + ' done</span>' : '') + '</div>' +
    (line2 ? '<div class="u2">' + line2 + '</div>' : '') + why + '</div>' +
    '<span class="uw">' + (ow.length === 1 ? avatar(ow[0], 20) + '<span>' + esc(firstName(ow[0])) + '</span>' : ow.length ? '<span>' + plural(ow.length, 'person') + '</span>' : '') + '</span>' +
    '<span class="ud num' + (!done && rep.overdueBy > 0 ? ' tone-warn' : '') + '">' + esc(when) + '</span></div>';
}
function panelH(g, f, sel) {
  const st = stationsOf(g, f), x = st.find(s => s.id === sel) || null;
  const ts = x ? x.s.ts : f.loose;
  if (!ts.length) return '<div class="pnl"><div class="ph2">' + (x ? '<b>' + esc(x.title) + '</b> has no tasks yet.' : 'No tasks yet.') + '</div><button type="button" class="btn sm" data-act="addtask" data-goal="' + esc(g.id) + '" data-ms="' + esc(sel || '') + '">' + icon('plus', 14) + 'Add a task</button></div>';
  // repeated tasks fold into one row; rows run in date order, done first
  const units = unitsOf(ts, ts.filter(t => !t.done));
  const doneU = []; const seen = {}; units.forEach(u => { seen[u.k] = 1; });
  ts.filter(t => t.done && !seen[t.group || t.id]).forEach(t => { const k = t.group || t.id; if (!seen[k]) { seen[k] = 1; doneU.push({ k, ts: ts.filter(y => (y.group || y.id) === k), t: null, on: false, stuck: [] }); } });
  const dkey = u => u.ts.every(y => y.done) ? '0' + (u.ts.map(y => y.doneOn || '').sort().pop() || '') : '1' + u.t.currentDeadline;
  const rows = doneU.concat(units).sort(byKey(dkey));
  const n = x ? x.n : ts.length, dn = x ? x.dn : ts.filter(t => t.done).length;
  const head = x ? (x.other ? 'Tasks not in a stage' : 'Stage ' + (x.i + 1) + ' of ' + f.ms.length + ' · <b>' + esc(x.title) + '</b>' + (x.due ? ' <span class="faint">by ' + esc(fmtL(x.due)) + '</span>' : '')) : 'Tasks';
  return '<div class="pnl"><div class="ph2"><span>' + head + '</span><span class="faint num">' + dn + ' of ' + plural(n, 'task') + ' done</span></div>' + rows.map(u => unitRow(g, u)).join('') + '</div>';
}
function flowCard(g, focus, i) {
  const f = flowOf(g, focus), p = paceOf(g, focus); if (!p) return '';
  const st = stationsOf(g, f), want = S.hzSel[g.id];
  const sel = want !== undefined && st.some(s => s.id === want) ? want : f.cur ? f.cur.m.id : st.length ? st[st.length - 1].id : '';
  return '<section class="card fc rise" style="--i:' + i + '" id="hz-' + esc(g.id) + '"><div class="fch"><a class="fct" href="#goal-' + esc(g.id) + '"' + (focus ? ' data-gostate="' + esc(g.id + '|' + focus) + '"' : '') + '>' + ring(focus ? Object.assign({}, g, p.c) : g, 36, { center: false, now: false }) + '<span><b>' + esc(g.title) + '</b>' + lockTag(g) + '<small>' + esc([g.owner, isMulti(g) && !focus ? stateCount(g) : focus ? stName(focus) : ''].filter(Boolean).join(' · ')) + '</small></span></a>' +
    '<span class="gpace tone-' + p.tn + '"><b class="num">' + esc(p.big) + '</b>' + (p.small ? '<small>' + esc(p.small) + '</small>' : '') + '</span></div>' +
    (p.why ? '<div class="gwhy tone-' + p.tn + '">' + esc(p.why) + '</div>' : '') +
    (st.length ? trackH(g, f, sel, focus, p) : '') + panelH(g, f, sel) + '</section>';
}
function viewHorizon() {
  const goals = active(), cols = boardCols(goals);
  if (S.focus && cols.indexOf(S.focus) < 0) S.focus = '';
  const focus = S.focus, fgoals = focus ? goals.filter(g => cellOf(g, focus)) : goals;
  const bar = '<div class="lensbar"><div class="seg" role="group" aria-label="Show as">' + [['flow', 'Stages'], ['states', 'States']].map(o => '<button type="button" data-hz="' + o[0] + '" aria-pressed="' + (S.hz === o[0]) + '"' + (S.hz === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>').join('') + '</div>' + stateSel(cols, focus) +
    (S.hz === 'states' && !focus && !phone() ? '<div class="seg" role="group" aria-label="Arrange the grid">' + [['goal', 'By goal'], ['state', 'By state']].map(x => '<button type="button" data-lens="' + x[0] + '" aria-pressed="' + (S.lens === x[0]) + '"' + (S.lens === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' : '') + '</div>';
  const head = '<section class="hero calm"><div class="eyebrow">Horizon' + (focus ? ' · ' + esc(stName(focus)) : '') + '</div><h1>' + (S.hz === 'states' ? 'Every goal, state by state.' : 'Every goal, stage by stage.') + '</h1><p class="hsub">' + (S.hz === 'states' ? 'Each square is one goal in one state: days left to that state\'s date, and a bar for work done.' : 'Finished stages fold to a tick. The open stage shows its tasks, what is going on now and which steps are done. Tap any stage to see its tasks.') + '</p></section>';
  if (!goals.length) return head + '<div class="card empty"><h3>No goals in motion</h3><p>Plan a goal and it shows here.</p></div>';
  if (S.hz === 'states') {
    const cellsAll = [].concat.apply([], fgoals.map(g => focus ? [cellOf(g, focus)] : goalCells(g))).filter(Boolean);
    return head + bar + (focus ? focusList(goals, focus) : tally(cellsAll) + (phone() ? boardPhone(goals, cols) : S.lens === 'state' ? boardByState(goals, cols) : boardByGoal(goals, cols)));
  }
  return head + bar + '<div class="flows">' + fgoals.map((g, i) => flowCard(g, focus, i)).join('') + '</div>';
}
// switch the open stage of one goal without redrawing the page
function hzStage(v) {
  const p = v.split('|'), g = M.g[p[0]]; if (!g) return;
  S.hzSel[g.id] = p[1];
  const el = document.getElementById('hz-' + g.id); if (!el) { render(false); return; }
  const tmp = document.createElement('div'); tmp.innerHTML = flowCard(g, S.focus, 0);
  const nu = tmp.firstElementChild; nu.classList.remove('rise'); el.replaceWith(nu);
  const b = nu.querySelector('.hs.sel'); if (b) b.focus({ preventScroll: true });
}
