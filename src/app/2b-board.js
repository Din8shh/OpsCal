// ================================================================ Today: every goal in every state
// One square = one goal in one state (or its Head office and shared work). The square's colour is its health,
// the number is the days left to that state's date, the bar under it is the work done there.
const COMMON = 'Common', HO = 'Head office';
S.lens = sess('gt.lens') === 'state' ? 'state' : 'goal';
S.focus = sess('gt.focus') || '';
const stName = s => s === COMMON ? 'Head office and shared work' : s;
const stShort = s => s === COMMON ? 'Head office' : s;
const stCode = s => s === COMMON ? 'HO' : L.stateCode(s);
const lc = s => { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); };
const q = s => '“' + s + '”';
function setLens(l) { S.lens = l === 'state' ? 'state' : 'goal'; sess('gt.lens', S.lens); render(false); }
function setFocus(s) { S.focus = s || ''; sess('gt.focus', S.focus || null); render(false); window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); }

// the columns: Head office and shared work first, then every state in play, in the Settings order
function boardCols(goals) {
  const order = allStates().filter(s => s !== HO);
  const used = uniq([].concat.apply([], goals.map(g => (g.states || []).filter(s => s !== HO))));
  return (goals.some(g => cellOf(g, COMMON)) ? [COMMON] : []).concat(order.filter(s => used.indexOf(s) >= 0), used.filter(s => order.indexOf(s) < 0));
}
function cellOf(g, s) {
  if (!g) return null;
  if (s === COMMON) { const c = g.common || (!(g.states || []).length ? g : null); return c ? Object.assign({}, c, { goal: g, state: COMMON }) : null; }
  const b = g.byState && g.byState[s]; return b ? Object.assign({}, b, { goal: g, state: s }) : null;
}
const goalCells = g => boardCols([g]).map(s => cellOf(g, s)).filter(Boolean);
const cellDone = c => c.total > 0 && c.doneCount === c.total;
const cellTone = c => cellDone(c) ? 'ok' : tone(c.health);
const trouble = c => !cellDone(c) && (c.health === 'Off track' || c.health === 'At risk');
const RANKT = { bad: 0, warn: 1, ok: 2, mute: 3, done: 2 };
const worstTone = cs => cs.map(cellTone).sort((a, b) => RANKT[a] - RANKT[b])[0] || 'mute';
function cellFig(c) {
  if (cellDone(c)) return { big: '✓', small: 'done' };
  if (c.daysLeft === null) return { big: '–', small: 'no date' };
  if (c.daysLeft < 0) return { big: '+' + (-c.daysLeft) + 'd', small: 'past date' };
  if (c.daysToSpare !== null && c.daysToSpare < 0) return { big: (-c.daysToSpare) + 'd', small: 'late' };
  return { big: c.daysLeft + 'd', small: 'left' };
}
// the milestone with no tasks yet that sets this state's forecast, if any
function setByMs(c) {
  const ms = D.milestones.filter(m => m.goal === c.goal.id && !m.done && !m.total && (c.state === COMMON ? (m.statesEff || []).indexOf(HO) >= 0 : (m.statesEff || []).indexOf(c.state) >= 0));
  return ms.filter(m => m.due === c.plannedFinish)[0] || null;
}
const holdText = c => q(c.holdup) + ', ' + lc(c.holdupWhy || 'running late');
function cellWhy(c) {
  if (cellDone(c)) return 'All ' + plural(c.total, 'task') + ' done';
  if (c.health === 'Off track') {
    const m = c.daysLeft >= 0 ? setByMs(c) : null;
    const base = c.daysLeft < 0 ? 'Its date passed ' + plural(-c.daysLeft, 'day') + ' ago' : 'Forecast ' + fmt(c.plannedFinish) + ', ' + plural(-c.daysToSpare, 'day') + ' after its date of ' + fmt(c.target);
    return base + (m ? ', because ' + q(m.title) + ' is due ' + fmt(m.due) : '') + (c.holdup ? '. In the way: ' + holdText(c) : '');
  }
  if (c.health === 'At risk') return c.holdup ? 'In the way: ' + holdText(c) : 'A milestone is running late';
  if (!c.total) return 'No tasks yet';
  return c.daysToSpare > 0 ? plural(c.daysToSpare, 'day') + ' to spare' : 'Right on time';
}
function cellH(c, label) {
  if (!c) return '<span class="cx" aria-hidden="true"><i></i></span>';
  const f = cellFig(c), tn = cellTone(c), why = cellWhy(c), up = c.state !== COMMON && c.upstreamId && c.upstreamId === c.holdupId;
  return '<button type="button" class="cell tone-' + tn + '" data-cell="' + esc(c.goal.id + '|' + c.state) + '" aria-haspopup="dialog" aria-label="' + esc(label + '. ' + (cellDone(c) ? 'Done' : c.health) + '. ' + why) + '" title="' + esc(why) + '">' +
    '<b class="num">' + f.big + '</b><small>' + f.small + '</small>' + (up ? '<i class="up" aria-hidden="true">HO</i>' : '') +
    '<span class="pb" aria-hidden="true"><i style="width:' + (cellDone(c) ? 100 : c.pct || 0) + '%"></i></span></button>';
}
const names = cs => { const n = cs.map(c => stShort(c.state)); return n.length <= 3 ? (n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0]) : plural(n.filter(x => x !== HO).length, 'state') + (n.indexOf(HO) >= 0 ? ' and Head office' : ''); };
// the work that holds up two or more states of a goal at once
function sharedHold(cs) {
  const by = {}; cs.forEach(c => { if (c.holdupId && c.state !== COMMON) (by[c.holdupId] = by[c.holdupId] || []).push(c); });
  const id = Object.keys(by).filter(k => by[k].length >= 2).sort((a, b) => by[b].length - by[a].length)[0];
  return id ? { t: M.t[id], cells: by[id] } : null;
}
function rowSay(g) {
  const cs = goalCells(g), bad = cs.filter(trouble), states = cs.filter(c => c.state !== COMMON).length;
  if (g.state !== 'Active') return say(g).t;
  if (!bad.length) return states <= 1 ? (cellDone(cs[cs.length - 1]) ? 'Done' : cellWhy(cs[cs.length - 1])) : 'On pace in ' + (states === 2 ? 'both states' : 'all ' + plural(states, 'state'));
  const sh = sharedHold(bad);
  if (sh && sh.cells.length === states) return 'Held up in all ' + plural(states, 'state') + ' by one item';
  const off = bad.filter(c => c.health === 'Off track'), risk = bad.filter(c => c.health === 'At risk');
  return [off.length ? 'Off track in ' + names(off) : '', risk.length ? (off.length ? 'at risk in ' : 'At risk in ') + names(risk) : ''].filter(Boolean).join(', ');
}
// one short reason for a square: what is in the way, else why the forecast is late
function shortWhy(c) {
  const t = c.holdupId && M.t[c.holdupId];
  const hold = t ? q(t.title) + ' is ' + lc(t.status === 'Blocked' && t.delayReason ? 'blocked: ' + t.delayReason : t.lateText || 'running late') : '';
  if (c.health === 'Off track' && c.daysToSpare < 0 && c.daysLeft >= 0) {
    const m = setByMs(c);
    return 'Forecast ' + plural(-c.daysToSpare, 'day') + ' past its ' + fmt(c.target) + ' date' + (m ? ' (' + q(m.title) + ' is due ' + fmt(m.due) + ')' : '') + (hold ? ', and ' + hold : '');
  }
  return hold ? cap(hold) : cellWhy(c);
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function goalLine(g) {
  const cs = goalCells(g), bad = cs.filter(trouble), states = cs.filter(c => c.state !== COMMON).length;
  const sh = sharedHold(bad), t = sh && sh.t;
  if (t) {
    const n = sh.cells.length, at = (t.statesEff || []).indexOf(HO) >= 0 ? ' at Head office' : '';
    return '<b>' + esc(g.title) + '</b> is held up' + at + ' in ' + (n === states ? 'all ' + plural(n, 'state') : names(sh.cells)) + ': ' + esc(q(t.title)) + ' is ' + esc(lc(t.lateText || 'running late')) + '.';
  }
  const off = bad.filter(c => c.health === 'Off track'), risk = bad.filter(c => c.health === 'At risk');
  const w = off.concat(risk).filter(c => c.state !== COMMON)[0] || bad[0];
  const where = [off.length ? 'off track in ' + names(off) : '', risk.length ? 'at risk in ' + names(risk) : ''].filter(Boolean).join(' and ');
  return '<b>' + esc(g.title) + '</b> is ' + esc(where) + '. ' + esc((bad.length > 1 ? stShort(w.state) + ': ' + lc(shortWhy(w)) : shortWhy(w))) + '.';
}
function brief2(goals, focus) {
  if (!goals.length) return { head: 'No goals in motion yet.', lines: ['Start from the finish line: name the outcome and its date, then plan backwards.'] };
  if (focus) {
    const cs = goals.map(g => cellOf(g, focus)).filter(Boolean), bad = cs.filter(trouble);
    if (!cs.length) return { head: stShort(focus) + ' has no goals in motion.', lines: [] };
    return { head: stShort(focus) + ': ' + (bad.length ? word(bad.length, true) + ' of ' + plural(cs.length, 'goal') + (bad.length === 1 ? ' needs' : ' need') + ' you.' : 'every goal is on pace.'),
      lines: bad.map(c => ({ h: '<b>' + esc(c.goal.title) + '</b>: ' + esc(lc(shortWhy(c))) + '.', tn: cellTone(c) })).concat(cs.length - bad.length && bad.length ? [{ h: word(cs.length - bad.length) + ' other' + (cs.length - bad.length === 1 ? ' is' : 's are') + ' on pace here.', tn: 'ok' }] : []) };
  }
  const need = goals.filter(g => goalCells(g).some(trouble));
  if (!need.length) return { head: 'Every goal is on pace, in every state.', lines: [plural(goals.length, 'goal') + ' across ' + plural(boardCols(goals).filter(s => s !== COMMON).length, 'state') + '. Nothing is late, blocked or held up.'] };
  const places = uniq([].concat.apply([], need.map(g => goalCells(g).filter(trouble).map(c => c.state))));
  const ns = places.filter(s => s !== COMMON).length, hoToo = places.indexOf(COMMON) >= 0;
  const rank = g => goalCells(g).some(c => trouble(c) && c.health === 'Off track') ? 0 : 1;
  const lines = need.slice().sort((a, b) => rank(a) - rank(b)).map(g => ({ h: goalLine(g), tn: worstTone(goalCells(g)) }));
  const others = goals.length - need.length;
  if (others) lines.push({ h: word(others) + ' other goal' + (others === 1 ? ' is' : 's are') + ' on pace.', tn: 'ok' });
  return { head: word(need.length) + ' goal' + (need.length === 1 ? ' needs' : 's need') + ' you, in ' + (ns ? plural(ns, 'state') : '') + (ns && hoToo ? ' and ' : '') + (hoToo ? 'Head office' : '') + '.', lines };
}

function lensBar(cols) {
  const opts = [''].concat(cols);
  return '<div class="lensbar"><div class="seg" role="group" aria-label="Arrange the board">' +
    [['goal', 'By goal'], ['state', 'By state']].map(x => '<button type="button" data-lens="' + x[0] + '" aria-pressed="' + (S.lens === x[0] && !S.focus) + '"' + (S.lens === x[0] && !S.focus ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' +
    '<label class="focussel' + (S.focus ? ' on' : '') + '"><span>' + icon('eye', 15) + 'Focus</span><select data-focussel aria-label="Focus on one state">' + opts.map(s => '<option value="' + esc(s) + '"' + (s === S.focus ? ' selected' : '') + '>' + esc(s ? stName(s) : 'All states') + '</option>').join('') + '</select></label>' +
    (S.focus ? '<button type="button" class="btn sm ghost" data-focus="">' + icon('x', 14) + 'Show all states</button>' : '') + '</div>';
}
function tally(cs) {
  const n = { bad: 0, warn: 0, ok: 0 }; cs.forEach(c => { const t = cellTone(c); if (n[t] !== undefined) n[t]++; });
  return '<div class="tally"><span class="tone-bad"><i></i><b class="num">' + n.bad + '</b> off track</span><span class="tone-warn"><i></i><b class="num">' + n.warn + '</b> at risk</span><span class="tone-ok"><i></i><b class="num">' + n.ok + '</b> on pace or done</span>' +
    '<span class="key">Each square is one goal in one state: days left to that state\'s date, and a bar for work done. <b>HO</b> marks a state held up by Head office work. Tap a square for the detail.</span></div>';
}
function colHead(s, goals) {
  const cs = goals.map(g => cellOf(g, s)).filter(Boolean);
  return '<button type="button" class="ch tone-' + worstTone(cs) + '" data-focus="' + esc(s) + '" title="Focus on ' + esc(stName(s)) + '"><b>' + esc(s === COMMON ? 'HO' : L.stateCode(s)) + '</b><small>' + esc(s === COMMON ? 'Head office' : s) + '</small><i aria-hidden="true"></i></button>';
}
function boardByGoal(goals, cols) {
  return '<div class="board rise" style="--cols:' + cols.length + '"><div class="bh"><span class="corner">Goal, nearest finish first</span>' + cols.map(s => colHead(s, goals)).join('') + '</div>' +
    goals.map((g, i) => '<div class="br" style="--i:' + i + '"><a class="rh" href="#goal-' + esc(g.id) + '">' + ring(g, 40, { center: false, now: false }) + '<span><b>' + esc(g.title) + lockTag(g) + '</b><small class="tone-' + worstTone(goalCells(g)) + '">' + esc(rowSay(g)) + '</small></span></a>' +
      cols.map(s => cellH(cellOf(g, s), g.title + ', ' + stName(s))).join('') + '</div>').join('') + '</div>';
}
function stateSay(s, goals) {
  const cs = goals.map(g => cellOf(g, s)).filter(Boolean), bad = cs.filter(trouble), h = s === COMMON ? null : stateHead(s);
  return (bad.length ? bad.length + ' of ' + plural(cs.length, 'goal') + ' need you' : (cs.length === 1 ? 'Its goal is' : 'All ' + cs.length + ' goals are') + ' on pace') + (h ? ' · ' + h.person : '');
}
function boardByState(goals, cols) {
  return '<div class="board bystate rise" style="--cols:' + goals.length + '"><div class="bh"><span class="corner">State</span>' +
    goals.map(g => '<a class="ch g" href="#goal-' + esc(g.id) + '" title="' + esc(g.title) + '">' + ring(g, 24, { center: false, now: false }) + '<small>' + esc(g.title) + '</small></a>').join('') + '</div>' +
    cols.map((s, i) => '<div class="br" style="--i:' + i + '"><button type="button" class="rh" data-focus="' + esc(s) + '" title="Focus on ' + esc(stName(s)) + '"><span class="sbadge tone-' + worstTone(goals.map(g => cellOf(g, s)).filter(Boolean)) + '">' + esc(stCode(s)) + '</span><span><b>' + esc(stName(s)) + '</b><small>' + esc(stateSay(s, goals)) + '</small></span></button>' +
      goals.map(g => cellH(cellOf(g, s), g.title + ', ' + stName(s))).join('') + '</div>').join('') + '</div>';
}
// on a phone: one card per goal (or per state) with a chip for each state (or goal)
function chipH(c, text) {
  const f = cellFig(c);
  return '<button type="button" class="schip tone-' + cellTone(c) + '" data-cell="' + esc(c.goal.id + '|' + c.state) + '" aria-label="' + esc(text + '. ' + cellWhy(c)) + '"><b>' + esc(text) + '</b><span class="num">' + f.big + '</span></button>';
}
function boardPhone(goals, cols) {
  if (S.lens === 'state') return '<div class="pboard">' + cols.map((s, i) => {
    const cs = goals.map(g => cellOf(g, s)).filter(Boolean);
    return '<div class="card pcard rise" style="--i:' + i + '"><button type="button" class="ph" data-focus="' + esc(s) + '"><span class="sbadge tone-' + worstTone(cs) + '">' + esc(stCode(s)) + '</span><span><b>' + esc(stName(s)) + '</b><small>' + esc(stateSay(s, goals)) + '</small></span>' + icon('arrow', 16) + '</button><div class="chips">' + cs.map(c => chipH(c, shortT(c.goal.title))).join('') + '</div></div>';
  }).join('') + '</div>';
  return '<div class="pboard">' + goals.map((g, i) => '<div class="card pcard rise" style="--i:' + i + '"><a class="ph" href="#goal-' + esc(g.id) + '">' + ring(g, 40, { center: false, now: false }) + '<span><b>' + esc(g.title) + lockTag(g) + '</b><small class="tone-' + worstTone(goalCells(g)) + '">' + esc(rowSay(g)) + '</small></span>' + icon('arrow', 16) + '</a><div class="chips">' +
    goalCells(g).map(c => chipH(c, stCode(c.state))).join('') + '</div></div>').join('') + '</div>';
}

// Focus on one state: each of its goals as a row with that state's date, pace, what is in the way and what is next
function paceBar(c) {
  const g = c.goal, st = g.start || S.today, span = c.target ? Math.max(1, L.diff(c.target, st)) : 0;
  const tp = span ? clamp(L.diff(S.today, st) / span * 100, 0, 100) : 0, wp = cellDone(c) ? 100 : c.pct || 0;
  return '<div class="pace tone-' + cellTone(c) + '" role="img" aria-label="' + Math.round(tp) + '% of the time used, ' + wp + '% of the work done"><i class="w" style="width:' + wp + '%"></i><i class="t" style="left:' + tp.toFixed(1) + '%"></i></div>' +
    '<div class="pcap"><span>' + Math.round(tp) + '% of the time used</span><span>' + c.doneCount + ' of ' + plural(c.total, 'task') + ' done</span></div>';
}
function personLine(t) { return t ? esc(t.owner || 'No owner') + (t.done ? '' : ' · ' + (t.overdueBy > 0 ? plural(t.overdueBy, 'day') + ' late' : 'due ' + fmt(t.currentDeadline))) : ''; }
function focusList(goals, s) {
  const cs = goals.map(g => cellOf(g, s)).filter(Boolean).sort((a, b) => (RANKT[cellTone(a)] - RANKT[cellTone(b)]) || ((a.target || '9') < (b.target || '9') ? -1 : 1));
  if (!cs.length) return '<div class="card empty"><h3>No goals in ' + esc(stShort(s)) + '</h3><p>Pick another state, or show all states.</p></div>';
  return '<div class="flist">' + cs.map((c, i) => {
    const g = c.goal, f = cellFig(c), hold = c.holdupId && M.t[c.holdupId], next = c.nextTaskId && M.t[c.nextTaskId];
    return '<section class="card fgoal tone-' + cellTone(c) + ' rise" style="--i:' + i + '"><div class="fg1"><div class="fbig"><b class="num">' + f.big + '</b><small>' + f.small + '</small></div><div class="fgt"><a href="#goal-' + esc(g.id) + '" data-gostate="' + esc(g.id + '|' + s) + '"><h3>' + esc(g.title) + lockTag(g) + '</h3></a>' +
      '<div class="fsay">' + esc(cellDone(c) ? 'Done here' : c.health) + ' · ' + esc(cellWhy(c)) + '</div><div class="fmeta">' + (s === COMMON ? 'Head office date ' : stShort(s) + ' date ') + '<b>' + esc(fmtL(c.target)) + '</b>' + (c.plannedFinish && !cellDone(c) ? ' · forecast <b>' + esc(fmt(c.plannedFinish)) + '</b>' : '') + ' · goal owner ' + esc(g.owner || 'none') + '</div></div>' +
      '<button type="button" class="btn sm" data-gostate="' + esc(g.id + '|' + s) + '">Open' + icon('arrow', 14) + '</button></div>' + paceBar(c) +
      (hold || (next && next !== hold) ? '<div class="fnext">' + (hold ? '<button type="button" class="fn bad" data-open="' + esc(hold.id) + '"><span class="lab">In the way' + (c.upstreamId === hold.id ? ' · Head office' : '') + '</span><b>' + esc(hold.title) + '</b><span>' + personLine(hold) + '</span></button>' : '') +
        (next && next !== hold ? '<button type="button" class="fn" data-open="' + esc(next.id) + '"><span class="lab">Next</span><b>' + esc(next.title) + '</b><span>' + personLine(next) + '</span></button>' : '') + '</div>' : '') + '</section>';
  }).join('') + '</div>';
}
// what belongs to a state: its own work, and Head office work that its work waits on
function inFocus(t, s) {
  if (!s) return true;
  if (s === COMMON) return (t.statesEff || []).indexOf(HO) >= 0 || !(M.g[t.goal].states || []).length;
  if ((t.statesEff || []).indexOf(s) >= 0) return true;
  const c = cellOf(M.g[t.goal], s); return !!(c && c.upstreamId === t.id);
}
// state codes after a task's title, when its goal runs in more than one state
function stTags(t) {
  const g = M.g[t.goal]; if (!g || (g.states || []).length < 2) return '';
  const st = t.statesEff || [];
  if (st.length === g.states.length) return '<span class="stag" title="Every state of this goal">All</span>';
  return st.length > 3 ? '<span class="stag" title="' + esc(st.join(', ')) + '">' + st.length + ' states</span>' : st.map(stateTag).join('');
}
function peek(btn) {
  const parts = btn.dataset.cell.split('|'), g = M.g[parts[0]], s = parts[1], c = cellOf(g, s); if (!c) return;
  const hold = c.holdupId && M.t[c.holdupId], next = c.nextTaskId && M.t[c.nextTaskId], pop = $('#pop'), r = btn.getBoundingClientRect(), f = cellFig(c);
  pop.innerHTML = '<div class="peek tone-' + cellTone(c) + '"><div class="pk1"><span class="sbadge tone-' + cellTone(c) + '">' + esc(stCode(s)) + '</span><span>' + esc(stName(s)) + '</span><button type="button" class="pkx" data-pkclose aria-label="Close">' + icon('x', 14) + '</button></div>' +
    '<h3>' + esc(g.title) + '</h3><div class="pkst"><b>' + esc(cellDone(c) ? 'Done' : c.health) + '.</b> ' + esc(cellWhy(c)) + '.</div>' +
    '<div class="pkdl"><div><span>' + (s === COMMON ? 'Date' : 'State date') + '</span><b>' + esc(fmt(c.target) || '–') + '</b></div><div><span>Forecast</span><b>' + esc(cellDone(c) ? 'Done' : fmt(c.plannedFinish) || '–') + '</b></div><div><span>' + (f.small === 'left' ? 'Days left' : f.small === 'late' ? 'Late by' : f.small === 'past date' ? 'Past its date' : 'Status') + '</span><b class="num">' + f.big + '</b></div><div><span>Work done</span><b>' + c.doneCount + ' of ' + c.total + '</b></div></div>' +
    (hold ? '<button type="button" class="pkrow bad" data-open="' + esc(hold.id) + '"><span class="lab">In the way' + (c.upstreamId === hold.id ? ' · Head office work' : '') + '</span><b>' + esc(hold.title) + '</b><span>' + personLine(hold) + '</span></button>' : '') +
    (next && next !== hold ? '<button type="button" class="pkrow" data-open="' + esc(next.id) + '"><span class="lab">Next</span><b>' + esc(next.title) + '</b><span>' + personLine(next) + '</span></button>' : '') +
    '<div class="pkacts"><button type="button" class="pbtn primary" data-gostate="' + esc(g.id + '|' + s) + '">Open the goal' + (s === COMMON ? '' : ' in ' + esc(L.stateCode(s))) + '</button>' +
    (S.focus !== s ? '<button type="button" class="pbtn" data-focus="' + esc(s) + '">All goals in ' + esc(s === COMMON ? 'Head office' : L.stateCode(s)) + '</button>' : '') +
    (hold && hold.owner ? '<button type="button" class="pbtn" data-nudge="' + esc(hold.owner) + '">' + icon('bell', 14) + 'Nudge ' + esc(firstName(hold.owner)) + '</button>' : '') + '</div></div>';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', g.title + ', ' + stName(s)); pop.classList.add('peekp'); pop.hidden = false; popFrom = btn;
  const below = r.bottom + 8 + pop.offsetHeight < innerHeight - 10;
  pop.style.top = (below ? r.bottom + 8 : Math.max(10, r.top - pop.offsetHeight - 8)) + 'px';
  pop.style.left = clamp(r.left + r.width / 2 - pop.offsetWidth / 2, 10, innerWidth - pop.offsetWidth - 10) + 'px';
  const b = pop.querySelector('.pkacts button'); if (b) b.focus({ preventScroll: true });
}

function viewToday() {
  const goals = active(), cols = boardCols(goals);
  if (S.focus && cols.indexOf(S.focus) < 0) S.focus = '';
  const focus = S.focus, d = S.today, p = P(d), b = brief2(goals, focus);
  const fgoals = focus ? goals.filter(g => cellOf(g, focus)) : goals;
  const att = attention().filter(t => inFocus(t, focus));
  const hero = '<section class="hero"><div class="eyebrow">' + DAYF[dow(d)] + ', ' + p.d + ' ' + MONTH[p.m - 1] + (focus ? ' · ' + esc(stName(focus)) : '') + '</div><h1>' + esc(b.head) + '</h1>' + (b.lines.length ? '<ul class="blist">' + b.lines.map(l => typeof l === 'string' ? '<li class="tone-mute"><i></i><span>' + l + '</span></li>' : '<li class="tone-' + l.tn + '"><i></i><span>' + l.h + '</span></li>').join('') + '</ul>' : '') + '</section>';
  const cellsAll = [].concat.apply([], fgoals.map(g => focus ? [cellOf(g, focus)] : goalCells(g))).filter(Boolean);
  const boardH = !goals.length ? '<div class="card empty" style="margin-top:22px"><h3>No goals in motion</h3><p>Plan a goal and every state it covers shows here.</p><div class="acts"><button class="btn primary" type="button" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button></div></div>'
    : lensBar(cols) + (focus ? focusList(goals, focus) : tally(cellsAll) + (phone() ? boardPhone(goals, cols) : S.lens === 'state' ? boardByState(goals, cols) : boardByGoal(goals, cols)));
  const nudgeH = '<section><div class="sec"><h2>Who to nudge' + (focus ? ' in ' + esc(stShort(focus)) : '') + '</h2><span class="aside">' + plural(att.length, 'item') + ' waiting on someone</span></div>' + chase(att) + '</section>';
  const ups = D.updates.filter(u => (!u.goal || isActive(u.goal)) && (!focus || (u.goal && fgoals.some(g => g.id === u.goal) && (!M.t[u.item] || inFocus(M.t[u.item], focus)))));
  const feedH = '<section><div class="sec"><h2>Latest from the team</h2><a class="aside" href="#work">All work</a></div><div class="card feed rise">' + feed(ups.slice(0, 6), true) + '</div></section>';
  const past = D.goals.filter(g => g.state !== 'Active');
  const pastH = past.length && !focus ? '<div class="sec"><h2>Achieved, paused or dropped</h2><span class="aside">' + plural(past.length, 'goal') + '</span></div><div class="pastg">' +
    past.map(g => '<a class="card" href="#goal-' + esc(g.id) + '">' + ring(g, 36, { center: false, now: false }) + '<span style="flex:1"><b style="display:block;color:var(--ink)">' + esc(g.title) + lockTag(g) + '</b><span>' + esc(g.state) + ' · target ' + esc(fmtL(g.target)) + '</span></span></a>').join('') + '</div>' : '';
  const plan = '<button class="btn" type="button" style="margin-top:14px;border-style:dashed" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button>';
  const weekH = '<div class="sec"><h2>The next seven days' + (focus ? ' in ' + esc(stShort(focus)) : '') + '</h2><a class="aside" href="#calendar">Open the horizon</a></div>';
  if (phone()) return hero + boardH + nudgeH + weekH + weekPhone(focus) + feedH + pastH;
  return hero + boardH + (goals.length && !focus ? plan : '') + '<div class="two">' + nudgeH + feedH + '</div>' + weekH + week(focus) + pastH;
}
