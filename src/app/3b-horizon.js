// ================================================================ Horizon: every goal, and every state of it, on one line of time
// Grouped by goal (a lane for each state under it) or by state (a lane for each goal in it).
// A strip at the top counts the deadlines in each week and flags the weeks where one person, team or state has too many.
S.hzOpen = {}; S.hzAll = {};
const tdl = x => '<i class="tdl" style="left:' + x(S.today).toFixed(2) + '%"></i>'; // the Today line, per lane, for the phone
const CRUNCH = 4; // deadlines in one week for one person, team or state
function hzTrouble(key) {
  const p = key.split(':');
  if (p[0] === 'g') { const g = M.g[p[1]]; return !!g && goalCells(g).some(trouble); }
  return active().some(g => { const c = cellOf(g, p[1]); return c && trouble(c); });
}
const hzIsOpen = key => S.hzOpen[key] !== undefined ? S.hzOpen[key] : hzTrouble(key);
// a state's share of a goal on the time line: from its first piece of work to that state's date
function laneSpan(c) {
  const g = c.goal, mine = D.tasks.filter(t => t.goal === g.id && !t.cancelled && (c.state === COMMON ? inFocus(t, COMMON) : (t.statesEff || []).indexOf(c.state) >= 0));
  const st = mine.map(t => t.start || t.due).filter(Boolean).sort()[0] || g.start || S.today;
  return { s: g.start && g.start < st ? g.start : st, e: c.target || g.target, list: mine };
}
function stateMs(g, s) {
  const n = (g.states || []).length;
  return D.milestones.filter(m => m.goal === g.id && (s === COMMON ? (m.statesEff || []).indexOf(HO) >= 0 && (m.statesEff || []).length < n : (m.statesEff || []).indexOf(s) >= 0 && (m.statesEff || []).length < n));
}
const msDot = (m, x, gid) => '<a class="s' + (m.done ? ' done' : m.late ? ' late' : '') + '" href="#goal-' + esc(gid) + '" style="left:' + x(m.due).toFixed(2) + '%" title="' + esc(m.title + ', ' + (m.done ? 'done' : 'by ' + fmt(m.due))) + '" aria-label="' + esc(m.title) + '"></a>';
const flag = (d, x, tn, label, small) => '<span class="tg' + (small ? ' sm' : '') + (tn ? ' tone-' + tn : '') + '" style="left:' + x(d).toFixed(2) + '%" title="' + esc(label) + '"><svg width="' + (small ? 11 : 14) + '" height="' + (small ? 22 : 30) + '" viewBox="0 0 22 48" aria-hidden="true"><path d="M2 2v46" stroke="currentColor" stroke-width="3"/><path d="M3 3h15l-3.5 5L18 13H3z" fill="currentColor"/></svg></span>';
// one state of one goal (or one goal in one state): its bar, its date, its forecast and its own markers
function subLane(c, x, label, i) {
  const sp = laneSpan(c), tn = cellTone(c), w = Math.max(.5, x(sp.e) - x(sp.s)), late = !cellDone(c) && c.plannedFinish && c.target && c.plannedFinish > c.target;
  const own = sp.list.filter(t => c.state === COMMON || (t.statesEff || []).length < (c.goal.states || []).length || (c.goal.states || []).length < 2);
  return '<div class="lane sub"><button type="button" class="lt" data-cell="' + esc(c.goal.id + '|' + c.state) + '">' + label + '</button><div class="lb">' + tdl(x) +
    '<div class="bar2 tone-' + tn + '" style="left:' + x(sp.s).toFixed(2) + '%;width:' + w.toFixed(2) + '%;--w:' + (cellDone(c) ? 100 : c.pct || 0) + '%;--i:' + i + '"><i></i></div>' +
    (late ? '<div class="lateb" style="left:' + x(c.target).toFixed(2) + '%;width:' + Math.max(.4, x(c.plannedFinish) - x(c.target)).toFixed(2) + '%" title="Forecast ' + esc(fmt(c.plannedFinish)) + ', ' + plural(-c.daysToSpare, 'day') + ' late"></div>' : '') +
    stateMs(c.goal, c.state).map(m => msDot(m, x, c.goal.id)).join('') + markList(own).map(t => mark1(t, x(t.currentDeadline))).join('') +
    flag(c.target, x, tn, stName(c.state) + ' date ' + fmt(c.target), true) + '</div></div>';
}
function goalGroup(g, x, i, open) {
  const cs = goalCells(g), key = 'g:' + g.id, multi = cs.length > 1, st = g.start || S.today, w = Math.max(.5, x(g.target) - x(st));
  const ms = D.milestones.filter(m => m.goal === g.id && (!open || stateMs(g, COMMON).indexOf(m) < 0 && !(g.states || []).some(s => stateMs(g, s).indexOf(m) >= 0)));
  const head = '<div class="lane gl' + (open && multi ? ' open' : '') + '"><div class="lt">' + (multi ? '<button type="button" class="tog" data-hzt="' + key + '" aria-expanded="' + !!open + '" aria-label="' + (open ? 'Hide' : 'Show') + ' the states of ' + esc(g.title) + '">' + icon('arrow', 14) + '</button>' : '<span class="tog sp"></span>') +
    '<a href="#goal-' + esc(g.id) + '">' + ring(g, 34, { center: false, now: false }) + '<span>' + esc(g.title) + lockTag(g) + '<small class="tone-' + worstTone(cs) + '">' + esc(rowSay(g)) + '</small></span></a></div><div class="lb">' + tdl(x) +
    '<div class="bar2 tone-' + tone(g.health) + '" style="left:' + x(st).toFixed(2) + '%;width:' + w.toFixed(2) + '%;--w:' + (g.pct || 0) + '%;--i:' + i + '"><i></i></div>' +
    ms.map(m => msDot(m, x, g.id)).join('') + (open && multi ? markList(D.tasks.filter(t => t.goal === g.id && inFocus(t, COMMON) && (g.states || []).length > 1)).map(t => mark1(t, x(t.currentDeadline))).join('') : marks(g, x)) +
    (multi && !open ? cs.filter(c => c.target && c.target !== g.target).map(c => '<span class="tick tone-' + cellTone(c) + '" style="left:' + x(c.target).toFixed(2) + '%" title="' + esc(stName(c.state) + ' date ' + fmt(c.target) + ' · ' + (cellDone(c) ? 'done' : c.health)) + '"></span>').join('') : '') +
    flag(g.target, x, '', 'Target ' + fmt(g.target)) + '</div></div>';
  if (!open || !multi) return head;
  // states that need nothing from you fold into one line, unless their date differs from the rest (a later wave)
  const dates = {}; cs.forEach(c => { dates[c.target] = (dates[c.target] || 0) + 1; });
  const common = Object.keys(dates).sort((a, b) => dates[b] - dates[a])[0];
  const quiet = S.hzAll[g.id] ? [] : cs.filter(c => c.state !== COMMON && !trouble(c) && c.target === common);
  const shown = quiet.length > 1 ? cs.filter(c => quiet.indexOf(c) < 0) : cs;
  const lane = (c, j) => subLane(c, x, '<span class="sbadge tone-' + cellTone(c) + '">' + esc(stCode(c.state)) + '</span><span>' + esc(stShort(c.state)) + '<small>' + esc(fmt(c.target)) + ' · ' + esc(cellDone(c) ? 'done' : cellFig(c).big + ' ' + cellFig(c).small) + '</small></span>', i + j);
  return head + shown.map(lane).join('') + (quiet.length > 1 ? '<div class="lane sub fold"><button type="button" class="lt" data-hzmore="' + esc(g.id) + '"><span class="sbadge tone-ok">+' + quiet.length + '</span><span>' + plural(quiet.length, 'more state') + ' on pace<small>' + esc(quiet.map(c => L.stateCode(c.state)).join(', ')) + ' · all due ' + esc(fmt(common)) + '</small></span></button><div class="lb">' + tdl(x) +
    '<span class="tick tone-ok" style="left:' + x(common).toFixed(2) + '%" title="' + esc(plural(quiet.length, 'state') + ' due ' + fmt(common)) + '"></span></div></div>' : S.hzAll[g.id] && cs.length > 2 ? '<div class="lane sub fold"><button type="button" class="lt" data-hzmore="' + esc(g.id) + '"><span class="sbadge">−</span><span>Fold the states on pace</span></button><div class="lb"></div></div>' : '');
}
function stateGroup(s, goals, x, i, open) {
  const cs = goals.map(g => cellOf(g, s)).filter(Boolean), key = 's:' + s;
  if (!cs.length) return '';
  const spans = cs.map(laneSpan), st = spans.map(p => p.s).sort()[0], en = spans.map(p => p.e).sort().pop(), w = Math.max(.5, x(en) - x(st));
  const head = '<div class="lane gl' + (open ? ' open' : '') + '"><div class="lt"><button type="button" class="tog" data-hzt="' + esc(key) + '" aria-expanded="' + !!open + '" aria-label="' + (open ? 'Hide' : 'Show') + ' the goals in ' + esc(stName(s)) + '">' + icon('arrow', 14) + '</button>' +
    '<button type="button" class="stl" data-focus="' + esc(s) + '"><span class="sbadge tone-' + worstTone(cs) + '">' + esc(stCode(s)) + '</span><span>' + esc(stName(s)) + '<small>' + esc(stateSay(s, goals)) + '</small></span></button></div><div class="lb">' + tdl(x) +
    '<div class="bar2 tone-mute" style="left:' + x(st).toFixed(2) + '%;width:' + w.toFixed(2) + '%;--w:0%;--i:' + i + '"><i></i></div>' +
    (open ? '' : cs.map(c => '<span class="tick tone-' + cellTone(c) + '" style="left:' + x(c.target).toFixed(2) + '%" title="' + esc(c.goal.title + ' · ' + fmt(c.target) + ' · ' + (cellDone(c) ? 'done' : c.health)) + '"></span>').join('')) + '</div></div>';
  if (!open) return head;
  return head + cs.map((c, j) => subLane(c, x, ring(c.goal, 22, { center: false, now: false }) + '<span>' + esc(c.goal.title) + '<small>' + esc(fmt(c.target)) + ' · ' + esc(cellDone(c) ? 'done' : cellFig(c).big + ' ' + cellFig(c).small) + '</small></span>', i + j)).join('');
}
// deadlines in each week, from the first week on the line to the last
function weeksOf(first, last, focus) {
  const out = [], dl = [];
  D.tasks.forEach(t => { if (!t.done && !t.cancelled && t.currentDeadline && isActive(t.goal) && inFocus(t, focus)) dl.push({ d: t.currentDeadline, t }); });
  let w = L.addDays(first, -((dow(first) + 6) % 7)); // the Monday on or before the first day
  while (w < last && out.length < 80) {
    const e = L.addDays(w, 7), items = dl.filter(o => o.d >= w && o.d < e).map(o => o.t), by = {};
    items.forEach(t => {
      const add = k => { by[k] = (by[k] || 0) + 1; };
      if (t.owner) add('p:' + t.owner);
      if (t.team) add('t:' + t.team);
      if ((t.statesEff || []).length === 1) add('s:' + t.statesEff[0]);
    });
    const top = Object.keys(by).sort((a, b) => by[b] - by[a]).filter(k => by[k] >= CRUNCH);
    out.push({ w, e, items, top: top.map(k => ({ k, n: by[k] })) });
    w = e;
  }
  return out;
}
const crunchWho = k => { const p = k.split(':'), v = k.slice(2); return p[0] === 's' ? stShort(v) : v; };
function crunchStrip(weeks, x) {
  const max = Math.max(4, ...weeks.map(w => w.items.length));
  return '<div class="lane crunch"><div class="lt"><span>Deadlines each week<small>Amber: one person, team or state has ' + CRUNCH + ' or more</small></span></div><div class="lb">' + tdl(x) +
    weeks.map(w => {
      if (!w.items.length) return '';
      const h = Math.max(4, Math.round(w.items.length / max * 26)), cr = w.top.length > 0, tip = 'Week of ' + fmt(w.w) + ': ' + plural(w.items.length, 'deadline') + (cr ? '. ' + w.top.slice(0, 2).map(o => crunchWho(o.k) + ' has ' + o.n).join(', ') : '');
      return '<button type="button" class="wk' + (cr ? ' tone-warn cr' : '') + '" data-crunch="' + esc(w.w) + '" style="left:' + x(w.w).toFixed(2) + '%;width:calc(' + Math.max(.3, x(w.e) - x(w.w)).toFixed(2) + '% - 2px);--h:' + h + 'px" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"><i></i>' + (cr ? '<b>' + w.items.length + '</b>' : '') + '</button>';
    }).join('') + '</div></div>';
}
function crunchMenu(btn) {
  const w = (S.hzWeeks || []).filter(o => o.w === btn.dataset.crunch)[0]; if (!w) return;
  const pop = $('#pop'), r = btn.getBoundingClientRect();
  pop.innerHTML = '<div class="peek"><div class="pk1"><span>Week of ' + esc(fmtL(w.w)) + '</span><button type="button" class="pkx" data-pkclose aria-label="Close">' + icon('x', 14) + '</button></div><h3>' + plural(w.items.length, 'deadline') + '</h3>' +
    (w.top.length ? '<div class="pkst"><b>Crunch.</b> ' + esc(w.top.slice(0, 3).map(o => crunchWho(o.k) + ' has ' + o.n).join(', ')) + '. Worth moving something or warning them now.</div>' : '<div class="pkst">No one has more than ' + (CRUNCH - 1) + ' this week.</div>') +
    '<div class="pklist">' + w.items.slice().sort(byKey(t => t.currentDeadline)).slice(0, 14).map(t => '<button type="button" class="pkrow" data-open="' + esc(t.id) + '"><span class="lab">' + esc(DAYN[dow(t.currentDeadline)] + ' ' + fmt(t.currentDeadline)) + '</span><b>' + (t.type === 'Approval' ? APL : '') + esc(t.title) + stTags(t) + '</b><span>' + esc((t.owner || 'No owner') + ' · ' + M.g[t.goal].title) + '</span></button>').join('') +
    (w.items.length > 14 ? '<p class="faint" style="margin:6px 10px">and ' + (w.items.length - 14) + ' more</p>' : '') + '</div></div>';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Week of ' + fmtL(w.w)); pop.classList.add('peekp'); pop.hidden = false; popFrom = btn;
  pop.style.top = Math.max(10, Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 10)) + 'px';
  pop.style.left = clamp(r.left + r.width / 2 - pop.offsetWidth / 2, 10, innerWidth - pop.offsetWidth - 10) + 'px';
  const b = pop.querySelector('.pkrow'); if (b) b.focus({ preventScroll: true });
}
function viewHorizon() {
  const goals = active(), cols = boardCols(goals);
  if (S.focus && cols.indexOf(S.focus) < 0) S.focus = '';
  const focus = S.focus, byState = S.lens === 'state' && !focus;
  const head = '<section class="hero"><div class="eyebrow">The horizon' + (focus ? ' · ' + esc(stName(focus)) : '') + '</div><h1>' + (focus ? esc(stShort(focus)) + ', week by week.' : 'Every goal, in every state, on one line of time.') + '</h1><p class="lede">' +
    (focus ? 'Each bar is one goal in ' + esc(stShort(focus)) + ', from its first task to this state\'s date. The coloured part is work done; if it trails the Today line, it is behind pace.'
      : 'Each goal opens into a lane per state, so you can see each wave land. The strip on top counts the deadlines in each week; amber weeks are crunch weeks. Tap a lane or a week for the detail.') + '</p></section>';
  if (!goals.length) return head + '<div class="card empty" style="margin-top:26px"><h3>No goals in motion</h3><p>Plan a goal and it shows here as a bar from its start to its target date.</p><div class="acts"><button class="btn primary" type="button" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button></div></div>';
  const s0 = goals.reduce((m, g) => g.start && g.start < m ? g.start : m, S.today), e0 = goals.reduce((m, g) => g.target > m ? g.target : m, S.today);
  const a = P(s0), b = P(e0), months = [];
  let y = a.y, mo = a.m;
  while ((y < b.y || (y === b.y && mo <= b.m)) && months.length < 48) { months.push([y, mo]); mo++; if (mo > 12) { mo = 1; y++; } }
  const first = months[0][0] + '-' + String(months[0][1]).padStart(2, '0') + '-01';
  const lm = months[months.length - 1], last = (lm[1] === 12 ? lm[0] + 1 : lm[0]) + '-' + String(lm[1] === 12 ? 1 : lm[1] + 1).padStart(2, '0') + '-01';
  const span = Math.max(1, L.diff(last, first)), x = d => clamp(L.diff(d, first) / span * 100, 0, 100);
  const weeks = S.hzWeeks = weeksOf(first, last, focus);
  let lanes;
  if (focus) lanes = goals.map(g => cellOf(g, focus)).filter(Boolean).map((c, i) => subLane(c, x, ring(c.goal, 26, { center: false, now: false }) + '<span>' + esc(c.goal.title) + lockTag(c.goal) + '<small class="tone-' + cellTone(c) + '">' + esc(fmt(c.target)) + ' · ' + esc(cellDone(c) ? 'done' : c.health === 'On track' ? cellFig(c).big + ' ' + cellFig(c).small : c.health) + '</small></span>', i)).join('');
  else if (byState) lanes = cols.map((s, i) => stateGroup(s, goals, x, i, hzIsOpen('s:' + s))).join('');
  else lanes = goals.map((g, i) => goalGroup(g, x, i, hzIsOpen('g:' + g.id))).join('');
  const keys = focus ? [] : byState ? cols.map(s => 's:' + s) : goals.filter(g => goalCells(g).length > 1).map(g => 'g:' + g.id);
  const allOpen = keys.length && keys.every(hzIsOpen);
  const key = '<div class="hzkey"><span><i class="k s"></i>Milestone</span><span><i class="k fl"></i>A state\'s date</span><span><i class="k lt"></i>Forecast past the date</span><span><i class="k hm ap"></i>Approval</span><span><i class="k hm od"></i>Overdue, with days late</span>' +
    (keys.length ? '<button type="button" class="linkb" data-hzall="' + (allOpen ? '0' : '1') + '">' + (allOpen ? 'Fold every ' + (byState ? 'state' : 'goal') : 'Open every ' + (byState ? 'state' : 'goal')) + '</button>' : '') + '</div>';
  // the agenda: what lands in the next five weeks
  const items = [];
  for (let i = 0; i < 35; i++) { const d = L.addDays(S.today, i); eventsOn(d, focus).forEach(e => items.push(Object.assign({ d }, e))); }
  const overdue = D.tasks.filter(t => !t.done && t.overdueBy > 0 && isActive(t.goal) && inFocus(t, focus)).sort(byKey(t => t.currentDeadline));
  const wk = d => { const n = L.diff(d, S.today); return n < 7 ? 'This week' : n < 14 ? 'Next week' : 'In ' + Math.floor(n / 7) + ' weeks'; };
  let lastW = '', ag = '';
  if (overdue.length) ag += '<div class="wk" style="color:var(--bad-ink)">Overdue</div>' + overdue.map(t => '<button class="ag" type="button" data-open="' + esc(t.id) + '"><span class="dt">' + DAYN[dow(t.currentDeadline)] + ' ' + fmt(t.currentDeadline) + '</span><span>' + (t.type === 'Approval' ? APL : '') + esc(t.title) + stTags(t) + '<span class="faint" style="display:block;font-size:13px">' + esc(M.g[t.goal].title) + (t.owner ? ' · ' + (t.type === 'Approval' ? 'with ' : '') + esc(t.owner) : '') + '</span></span><span class="st tone-bad">' + esc(t.lateText || 'Overdue') + '</span></button>').join('');
  const grouped = [], at = {};
  items.forEach(e => { const k = e.id ? e.d + '|' + e.g + '|' + e.t + '|' + M.t[e.id].status : ''; if (k && at[k] !== undefined) grouped[at[k]].more.push(M.t[e.id]); else { if (k) at[k] = grouped.length; grouped.push(Object.assign({ more: e.id ? [M.t[e.id]] : [] }, e)); } });
  grouped.forEach(e => {
    const w = wk(e.d); if (w !== lastW) { ag += '<div class="wk">' + w + '</div>'; lastW = w; }
    const t = e.id && M.t[e.id], many = e.more.length > 1, owners = uniq(e.more.map(x => x.owner));
    const inner = '<span class="dt">' + DAYN[dow(e.d)] + ' ' + fmt(e.d) + '</span><span>' + (e.k === 'goal' ? '<b>⚑ ' + esc(e.t) + '</b>' : e.k === 'ms' ? '<b>◆ ' + esc(e.t) + '</b>' : (e.a ? APL : '') + esc(e.t) + (many ? tagsOf(e.more) : stTags(t))) + '<span class="faint" style="display:block;font-size:13px">' + esc(M.g[e.g].title) + (t && t.owner ? ' · ' + (e.a ? 'with ' : '') + esc(owners.length > 2 ? plural(owners.length, 'owner') : owners.join(', ')) : '') + '</span></span>' + (t ? '<span class="st tone-' + stTone(t.status) + '">' + esc(t.status) + '</span>' : '<span></span>');
    ag += e.id ? '<button class="ag" type="button" data-open="' + esc(e.id) + '">' + inner + '</button>' : '<a href="#goal-' + esc(e.g) + '">' + inner + '</a>';
  });
  return head + lensBar(cols) + key + '<div class="card hz"><div class="in"><div class="months" style="grid-template-columns:repeat(' + months.length + ',minmax(0,1fr))">' + months.map((m, i) => '<div' + (phone() ? ' title="' + MONTH[m[1] - 1] + ' ' + m[0] + '"' : '') + '>' + (phone() ? MON[m[1] - 1].slice(0, months.length > 8 ? 1 : 3) : MON[m[1] - 1] + (m[1] === 1 || i === 0 ? ' ' + m[0] : '')) + '</div>').join('') + '</div>' +
    '<div style="position:relative">' + crunchStrip(weeks, x) + lanes + '<div class="hzl"><div class="todayl" style="left:' + x(S.today).toFixed(2) + '%"><span>Today</span></div></div></div></div></div>' +
    '<div class="sec"><h2>Coming up in the next five weeks' + (focus ? ' in ' + esc(stShort(focus)) : '') + '</h2></div><div class="card agenda">' + (ag || '<p class="muted" style="padding:20px 0">Nothing due.</p>') + '</div>';
}
