// ================================================================ Today: what needs doing, then where each goal stands
// The first screen answers two questions, in this order: what needs someone today, and where is each goal in its plan.
// Colour shows only where something is late or blocked. Everything else is ink on paper.
S.todayAll = false;

// ---- where a goal is in its plan
// Its stages are its milestones in date order. The current stage is the first one not finished, and the work
// going on in it is what has started there (or, if nothing has, what is next).
const msIn = (m, focus) => !focus || (focus === COMMON ? (m.statesEff || []).indexOf(HO) >= 0 || !(M.g[m.goal].states || []).length : (m.statesEff || []).indexOf(focus) >= 0);
const isStarted = t => t.status !== 'Not started';
function flowOf(g, focus) {
  const tsIn = id => D.tasks.filter(t => t.goal === g.id && (t.milestone || '') === id && !t.cancelled && inFocus(t, focus));
  const ms = D.milestones.filter(m => m.goal === g.id && msIn(m, focus)).sort(byKey(m => m.due || '9')).map(m => {
    const ts = tsIn(m.id), dn = ts.filter(t => t.done).length;
    return { m, ts, dn, done: ts.length ? dn === ts.length : false };
  });
  const loose = tsIn('');
  const ci = ms.findIndex(s => !s.done), cur = ci >= 0 ? ms[ci] : null;
  const pool = (cur ? cur.ts : loose).filter(t => !t.done);
  return { ms, cur, ci, loose, units: unitsOf(cur ? cur.ts : loose, pool) };
}
// the same task repeated in each state is one piece of work, with a copy per state
function unitsOf(all, open) {
  const by = {}, out = [];
  open.forEach(t => {
    const k = t.group || t.id;
    if (!by[k]) { by[k] = { k, ts: all.filter(x => (x.group || x.id) === k), open: [] }; out.push(by[k]); }
    by[k].open.push(t);
  });
  out.forEach(u => {
    u.open.sort((a, b) => sev(b) - sev(a) || (a.currentDeadline < b.currentDeadline ? -1 : 1));
    u.t = u.open[0]; u.multi = u.ts.length > 1; u.dn = u.ts.filter(t => t.done).length;
    u.on = u.open.some(isStarted); u.stuck = u.open.filter(stuck);
    u.ready = u.open.some(t => !(t.waitingOn || []).length);
  });
  // under way first, then what can start now, then the rest, each by date
  const rank = u => u.stuck.length ? 0 : u.on ? 1 : u.ready ? 2 : 3;
  return out.sort((a, b) => rank(a) - rank(b) || (a.t.currentDeadline < b.t.currentDeadline ? -1 : 1));
}
// the goal's (or one state's) pace in a few words, plus a reason when it is not on pace
function paceOf(g, focus) {
  const c = focus ? cellOf(g, focus) : g;
  if (!c) return null;
  const done = focus ? cellDone(c) : g.total > 0 && g.doneCount === g.total;
  const tn = done ? 'ok' : tone(c.health), off = !done && (c.health === 'Off track' || c.health === 'At risk');
  let big, small;
  if (done) { big = 'Done'; small = ''; }
  else if (c.daysLeft === null) { big = 'No date'; small = ''; }
  else if (c.daysLeft < 0) { big = plural(-c.daysLeft, 'day') + ' past'; small = 'its date'; }
  else { big = plural(c.daysLeft, 'day') + ' left'; small = c.health === 'Off track' ? (c.daysToSpare < 0 ? 'forecast ' + plural(-c.daysToSpare, 'day') + ' late' : 'off track') : c.health === 'At risk' ? 'at risk' : 'on pace'; }
  let why = '';
  if (off) {
    if (focus) why = shortWhy(c);
    else {
      // name the state whose own work is in trouble: off track first, then work of its own (not waiting on Head office), then a state over Head office
      const cs = goalCells(g), bad = cs.filter(trouble), score = x => (x.health === 'Off track' ? 0 : 4) + (x.holdupId && x.upstreamId === x.holdupId ? 2 : 0) + (x.state === COMMON ? 1 : 0) - (x.holdupId && M.t[x.holdupId] && stuck(M.t[x.holdupId]) ? 0.5 : 0);
      const w = bad.slice().sort((a, b) => score(a) - score(b))[0];
      why = isMulti(g) ? rowSay(g) + (w ? '. ' + (bad.length > 1 ? stShort(w.state) + ': ' + lc(shortWhy(w)) : shortWhy(w)) : '') : w ? shortWhy(w) : say(g).t;
    }
  }
  return { c, tn: off ? tn : 'mute', big, small, why, done };
}

// ---- the stage line: a short bar per stage, and the current one named
function stagesH(f, g) {
  if (!f.ms.length) return '<span class="gst faint">' + (f.loose.length ? 'No stages yet' : 'Nothing planned yet') + '</span>';
  const n = f.ms.length, cur = f.cur;
  const bars = '<span class="sbar" aria-hidden="true">' + f.ms.map((s, i) => '<i class="' + (s.done ? 'd' : i === f.ci ? 'c' + (s.m.late ? ' late' : '') : '') + '"></i>').join('') + '</span>';
  const txt = cur ? 'Stage ' + (f.ci + 1) + ' of ' + n + ' · <b>' + esc(cur.m.title) + '</b>' + (cur.m.due ? ' <span class="faint">by ' + esc(fmt(cur.m.due)) + '</span>' : '')
    : 'All ' + plural(n, 'stage') + ' done';
  return '<span class="gst">' + bars + '<span>' + txt + '</span></span>';
}
// ---- the work going on now in the current stage, with its steps
function unitWho(u) { const ow = uniq(u.open.map(t => t.owner).filter(Boolean)); return ow.length > 1 ? plural(ow.length, 'person') : ow[0] || 'No owner'; }
function unitState(u) {
  const t = u.t;
  if (u.multi) {
    const bits = [u.dn + ' of ' + u.ts.length + ' states done'];
    if (u.stuck.length) bits.push((u.stuck.length === 1 ? 'stuck in ' : 'stuck in ') + codes(uniq([].concat.apply([], u.stuck.map(x => x.statesEff || []))), 3));
    return bits.join(', ');
  }
  if (stuck(t)) return lc(issueHead(t));
  if (t.type === 'Approval' && t.status === 'Waiting') return 'waiting for sign-off';
  if ((t.steps || []).length) return t.stepsDone + ' of ' + plural(t.steps.length, 'step');
  if (t.overdueBy > 0) return plural(t.overdueBy, 'day') + ' late';
  return isStarted(t) ? lc(t.status) : (t.waitingOn || []).length ? 'not started, waiting on ' + plural(t.waitingOn.length, 'task') : 'not started';
}
function unitH(u, lead) {
  const t = u.t, bad = u.stuck.length ? 'bad' : t.overdueBy > 0 ? 'warn' : '';
  const dots = !u.multi && (t.steps || []).length ? stepDots(t) : u.multi ? '<span class="sdots" aria-hidden="true">' + u.ts.map(x => '<i class="' + (x.done ? 'on' : stuck(x) ? 'bad' : '') + '"></i>').join('') + '</span>' : '';
  return '<button type="button" class="gnow" data-open="' + esc(t.id) + '"' + (u.multi ? ' data-marks="' + esc(u.ts.filter(x => !x.done).map(x => x.id).join(',')) + '"' : '') + '>' +
    '<span class="lab">' + lead + '</span><span class="nt">' + esc(t.title) + '</span><span class="nwho">' + esc(unitWho(u)) + '</span>' + dots + '<span class="ns' + (bad ? ' tone-' + bad : '') + '">' + esc(unitState(u)) + '</span></button>';
}
const stateCount = g => { const n = g.states.filter(x => x !== HO).length, ho = g.states.length > n; return n ? plural(n, 'state') + (ho ? ' and Head office' : '') : 'Head office'; };
function goalLine(g, focus, i) {
  const f = flowOf(g, focus), p = paceOf(g, focus); if (!p) return '';
  const u = f.units, lead = u[0] && (u[0].on || u[0].stuck.length) ? 'Now' : 'Next';
  const nowH = u.length ? unitH(u[0], lead) + (u.length > 1 ? '<span class="gmore">+' + (u.length - 1) + ' more in this stage</span>' : '') : '';
  return '<article class="gl rise' + (p.tn !== 'mute' ? ' off' : '') + '" style="--i:' + i + '">' +
    '<a class="glk" href="#goal-' + esc(g.id) + '"' + (focus ? ' data-gostate="' + esc(g.id + '|' + focus) + '"' : '') + ' aria-label="Open ' + esc(g.title) + '"></a>' +
    ring(focus ? Object.assign({}, g, p.c) : g, 44, { center: false, now: false }) +
    '<div class="gmain"><div class="gt1"><b>' + esc(g.title) + '</b>' + lockTag(g) + (isMulti(g) && !focus ? '<span class="gsn">' + stateCount(g) + '</span>' : '') + '</div>' + stagesH(f, g) +
    (nowH ? '<div class="gnowr">' + nowH + '</div>' : '') +
    (p.why ? '<div class="gwhy tone-' + p.tn + '" title="' + esc(p.why) + '">' + esc(p.why) + '</div>' : '') + '</div>' +
    '<div class="gpace tone-' + p.tn + '"><b class="num">' + esc(p.big) + '</b>' + (p.small ? '<small>' + esc(p.small) + '</small>' : '') + '</div></article>';
}

// ---- today's list: everything that needs someone, across goals
function todayItems(focus) {
  const list = attention().filter(t => inFocus(t, focus) && (t.attention.rank < 4 || (t.daysLeft !== null && t.daysLeft <= 2)));
  const kind = t => t.attention.rank === 0 ? 0 : t.attention.rank <= 2 ? 1 : t.attention.rank;
  const out = [], at = {};
  list.forEach(t => { const k = t.goal + '|' + t.title + '|' + kind(t); if (at[k] === undefined) { at[k] = out.length; out.push([t]); } else out[at[k]].push(t); });
  return out;
}
function badgeOf(ts) {
  const t = ts[0];
  if (stuck(t)) return issueHead(t);
  if (t.attention.rank === 1) return ts.length > 1 ? 'Late' : t.attention.badge;
  return t.attention.badge;
}
function itemWhy(ts) {
  const t = ts[0], g = M.g[t.goal], bits = [g ? g.title : ''];
  if (t.status === 'Blocked') bits.push(t.delayReason ? lc(t.delayReason) : 'blocked', t.clearBy ? t.clearBy + ' to clear it' : '');
  else if (t.status === 'Sent back') bits.push(t.delayReason ? lc(t.delayReason.replace(/^Sent back by /, 'sent back by ')) : '');
  else if (t.type === 'Approval' && t.status === 'Waiting') bits.push('with ' + (t.owner || 'the approver') + (t.statusSince ? ' since ' + fmt(t.statusSince) : ''));
  else if (t.status === 'Delayed' && t.delayReason) bits.push(lc(t.delayReason));
  if (ts.length === 1 && (t.steps || []).length && !t.done) { const n = nextStep(t); bits.push(t.stepsDone + ' of ' + plural(t.steps.length, 'step') + (n ? ', next: ' + n.title : '')); }
  return bits.filter(Boolean).join(' · ');
}
function itemH(ts, i) {
  const t = ts[0], tn = attTone(t), owners = uniq(ts.map(x => x.owner).filter(Boolean)), one = ts.length === 1;
  const act = one ? checkBtn(t) : '<span class="check grp" aria-hidden="true">' + ts.length + '</span>';
  const nudgeB = owners.length === 1 ? '<button class="btn sm nb" type="button" data-nudge="' + esc(owners[0]) + '">' + icon('bell', 14) + 'Nudge</button>'
    : owners.length ? '<button class="btn sm nb" type="button" data-nudges="' + esc(owners.join('|')) + '" aria-haspopup="menu">' + icon('bell', 14) + 'Nudge ' + owners.length + '</button>' : '';
  return '<li class="ti rise" style="--i:' + i + '" data-row="' + esc(t.id) + '">' + act +
    '<button type="button" class="tm" ' + (one ? 'data-open="' + esc(t.id) + '"' : 'data-marks="' + esc(ts.map(x => x.id).join(',')) + '" aria-haspopup="menu"') + '><span class="tt1">' + (t.type === 'Approval' ? icon('approve', 14) : '') + esc(t.title) + tagsOf(ts) + '</span><span class="tt2">' + esc(itemWhy(ts)) + '</span></button>' +
    '<span class="tw">' + (owners.length === 1 ? avatar(owners[0], 22) + '<span>' + esc(firstName(owners[0])) + '</span>' : owners.length ? '<span>' + plural(owners.length, 'person') + '</span>' : '<span class="faint">No owner</span>') + '</span>' +
    '<span class="tb tone-' + tn + '">' + esc(badgeOf(ts)) + (ts.length > 1 ? ' · ' + ts.length : '') + '</span>' + nudgeB + '</li>';
}
function nudgeMenu(btn) {
  const ns = btn.dataset.nudges.split('|'), pop = $('#pop'), r = btn.getBoundingClientRect();
  pop.innerHTML = ns.map(n => '<button type="button" role="menuitem" class="mk" data-nudge="' + esc(n) + '"><span class="t">' + avatar(n, 20) + ' ' + esc(n) + '</span></button>').join('');
  pop.setAttribute('role', 'menu'); pop.hidden = false; popFrom = btn;
  pop.style.top = Math.max(10, Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 10)) + 'px';
  pop.style.left = clamp(r.right - pop.offsetWidth, 10, innerWidth - pop.offsetWidth - 10) + 'px';
  const f = pop.querySelector('button'); if (f) f.focus();
}
function stateSel(cols, focus) {
  if (cols.length < 2) return '';
  return '<label class="focussel' + (focus ? ' on' : '') + '"><span class="vh">Show</span><select data-focussel aria-label="Show one state">' + [''].concat(cols).map(s => '<option value="' + esc(s) + '"' + (s === focus ? ' selected' : '') + '>' + esc(s ? stName(s) : 'All states') + '</option>').join('') + '</select></label>';
}

function viewToday() {
  const goals = active(), cols = boardCols(goals);
  if (S.focus && cols.indexOf(S.focus) < 0) S.focus = '';
  const focus = S.focus, d = S.today, p = P(d);
  const fgoals = focus ? goals.filter(g => cellOf(g, focus)) : goals;
  const items = todayItems(focus), MAX = 7, shown = S.todayAll ? items : items.slice(0, MAX);
  const paces = fgoals.map(g => paceOf(g, focus)).filter(Boolean), behind = paces.filter(x => x.tn !== 'mute').length;
  const urgent = items.filter(ts => ts[0].attention.rank < 4).length;
  const head = !goals.length ? 'No goals in motion yet.' : items.length ? (urgent ? word(urgent) + (urgent === 1 ? ' thing needs' : ' things need') + ' you today.' : 'Nothing is stuck. ' + word(items.length) + ' due soon.') : 'Nothing needs you today.';
  const sub = goals.length ? (behind ? word(fgoals.length - behind) + ' of ' + word(fgoals.length, true) + ' goals on pace, ' + word(behind, true) + ' behind.' : (fgoals.length === 1 ? 'The goal is' : 'All ' + word(fgoals.length, true) + ' goals are') + ' on pace.') : 'Start from the finish line: name the outcome and its date, then plan backwards.';
  const hero = '<section class="hero calm"><div class="eyebrow">' + DAYF[dow(d)] + ', ' + p.d + ' ' + MONTH[p.m - 1] + (focus ? ' · ' + esc(stName(focus)) : '') + '</div><h1>' + esc(head) + '</h1><p class="hsub">' + esc(sub) + '</p></section>';
  if (!goals.length) return hero + '<div class="card empty" style="margin-top:22px"><h3>No goals in motion</h3><p>Plan a goal and it shows here.</p><div class="acts"><button class="btn primary" type="button" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button></div></div>';
  const later = attention().filter(t => inFocus(t, focus) && t.attention.rank === 4 && t.daysLeft > 2).length;
  const todayH = '<section class="tsec"><div class="sec"><h2>Today</h2><span class="aside">' + (items.length ? plural(items.length, 'item') : '') + '</span>' + stateSel(cols, focus) + '</div>' +
    (items.length ? '<ul class="tlist card">' + shown.map(itemH).join('') + '</ul>' : '<div class="card tnone">' + icon('check', 18) + '<span><b>All clear.</b> Nothing is late, blocked or due in the next two days' + (focus ? ' in ' + esc(stShort(focus)) : '') + '.</span></div>') +
    '<div class="tfoot">' + (items.length > MAX ? '<button type="button" class="lnk" data-todayall>' + (S.todayAll ? 'Show fewer' : 'Show all ' + items.length) + '</button>' : '') +
    (later ? '<a class="lnk" href="#work" data-seg="week">' + plural(later, 'more item') + ' due later this week</a>' : '') + '</div></section>';
  const goalsH = '<section class="gsec"><div class="sec"><h2>Goals</h2><span class="aside">nearest finish first</span><a class="lnk r" href="#calendar">See every stage on Horizon' + icon('arrow', 14) + '</a></div>' +
    (fgoals.length ? '<div class="glist">' + fgoals.map((g, i) => goalLine(g, focus, i)).join('') + '</div>' : '<div class="card empty"><h3>No goals in ' + esc(stShort(focus)) + '</h3><p>Pick another state, or show all states.</p></div>') +
    (!focus ? '<button class="btn" type="button" style="margin-top:14px;border-style:dashed" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button>' : '') + '</section>';
  const ups = D.updates.filter(u => (!u.goal || isActive(u.goal)) && (!focus || (u.goal && fgoals.some(g => g.id === u.goal))));
  const past = D.goals.filter(g => g.state !== 'Active');
  const extra = '<div class="quiet">' + (ups.length ? '<details class="qd"><summary>Latest from the team <span class="faint">' + ups.length + '</span></summary><div class="card feed">' + feed(ups.slice(0, 6), true) + '</div></details>' : '') +
    (past.length && !focus ? '<details class="qd"><summary>Achieved, paused or dropped <span class="faint">' + past.length + '</span></summary><div class="pastg">' +
      past.map(g => '<a class="card" href="#goal-' + esc(g.id) + '">' + ring(g, 36, { center: false, now: false }) + '<span style="flex:1"><b style="display:block;color:var(--ink)">' + esc(g.title) + lockTag(g) + '</b><span>' + esc(g.state) + ' · target ' + esc(fmtL(g.target)) + '</span></span></a>').join('') + '</div></details>' : '') + '</div>';
  return hero + todayH + goalsH + extra;
}
