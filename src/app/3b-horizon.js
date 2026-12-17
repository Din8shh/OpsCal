// ================================================================ The horizon: the Today page's picture of every goal
// Each goal is one row on a shared line of time. Its stages (the milestones) run as a band, and under the band,
// in words, is whatever is blocked or late, who has it, and what it holds up. Nothing needs a hover.
// Click a goal and it opens on its own dates, so a long goal elsewhere never squeezes it: a lane per state,
// every task on it, the blockers, and the lanes that wait on them.
S.hzOpen = {}; S.hzAll = {};
S.zoom = ['6w', '3m', 'all'].indexOf(sess('gt.zoom')) >= 0 ? sess('gt.zoom') : '3m';
S.home = sess('gt.home') === 'grid' ? 'grid' : 'tl';
const CRUNCH = 4; // deadlines in one week for one person, team or state
const ZOOMS = [['6w', '6 weeks'], ['3m', '3 months'], ['all', 'Whole plan']];
const pc = v => v.toFixed(3) + '%';
const fmtS = d => { if (!d) return ''; const p = P(d); return p.d + ' ' + MON[p.m - 1]; };
function setZoom(z) { S.zoom = z; sess('gt.zoom', z); render(false); }
function setHome(h) { S.home = h === 'grid' ? 'grid' : 'tl'; sess('gt.home', S.home); render(false); }

// ---- time scales: x(date) is a percentage of the track
function hxScale(a, b) {
  const span = Math.max(1, L.diff(b, a)), x = d => L.diff(d, a) / span * 100;
  x.a = a; x.b = b; x.span = span; x.c = d => clamp(x(d), 0, 100); return x;
}
function zoomScale(goals) {
  const t = S.today;
  if (S.zoom === '6w') return hxScale(L.addDays(t, -14), L.addDays(t, 42));
  if (S.zoom === '3m') return hxScale(L.addDays(t, -21), L.addDays(t, 98));
  let a = t, b = t;
  goals.forEach(g => { if (g.start && g.start < a) a = g.start; [g.target, g.plannedFinish].forEach(d => { if (d && d > b) b = d; }); });
  const pad = Math.max(4, Math.round(L.diff(b, a) * .02));
  return hxScale(L.addDays(a, -pad), L.addDays(b, pad));
}
// one goal on its own dates: from its first piece of work to its last date or forecast
function ownScale(g, lanes) {
  let a = g.start || S.today, b = g.target || S.today;
  const see = d => { if (d && d > b) b = d; };
  lanes.forEach(l => l.ts.forEach(t => { const s = t.start || t.currentDeadline; if (s && s < a) a = s; see(t.currentDeadline); }));
  see(g.plannedFinish); goalCells(g).forEach(c => { see(c.target); see(c.plannedFinish); });
  if (S.today < a) a = S.today; if (S.today > b) b = S.today;
  const pad = Math.max(2, Math.round(L.diff(b, a) * .025));
  return hxScale(L.addDays(a, -pad), L.addDays(b, pad));
}
const ymd1 = (y, m) => y + '-' + String(m).padStart(2, '0') + '-01';
function monthsIn(x) { const out = [], p = P(x.a); let y = p.y, m = p.m; while (ymd1(y, m) <= x.b && out.length < 40) { out.push(ymd1(y, m)); m++; if (m > 12) { m = 1; y++; } } return out; }
function mondaysIn(x) { const out = []; let d = L.addDays(x.a, (8 - dow(x.a)) % 7); while (d <= x.b && out.length < 80) { out.push(d); d = L.addDays(d, 7); } return out; }
const weekly = x => x.span <= 150;
function axisH(x) {
  const ms = monthsIn(x).filter((m, i, a) => x(m) >= 0 || !a[i + 1] || x(a[i + 1]) > 9);
  return '<div class="hxax" aria-hidden="true">' + ms.map((m, i) => { const p = P(m); return '<span class="am" style="left:' + pc(Math.max(0, x(m))) + '">' + MON[p.m - 1] + (p.m === 1 || i === 0 ? ' ' + p.y : '') + '</span>'; }).join('') +
    (weekly(x) ? mondaysIn(x).map(w => '<span class="aw" style="left:' + pc(x(w)) + '">' + P(w).d + '</span>').join('') : '') +
    (x(S.today) >= 0 && x(S.today) <= 100 ? '<span class="atd" style="left:' + pc(x(S.today)) + '">Today</span>' : '') + '</div>';
}
function gridH(x) {
  return '<div class="hxg" aria-hidden="true">' + monthsIn(x).filter(m => x(m) > 0).map(m => '<i class="gm" style="left:' + pc(x(m)) + '"></i>').join('') +
    (weekly(x) ? mondaysIn(x).map(w => '<i class="gw" style="left:' + pc(x(w)) + '"></i>').join('') : '') +
    (x(S.today) >= 0 && x(S.today) <= 100 ? '<i class="gt" style="left:' + pc(x(S.today)) + '"></i>' : '') + '</div>';
}

// ---- trouble, and what it holds up
const stuck = t => t.status === 'Blocked' || t.status === 'Sent back';
const inTrouble = t => !!t && !t.done && !t.cancelled && (t.overdueBy > 0 || stuck(t));
const sev = t => (stuck(t) ? 1000 : 0) + Math.max(t.overdueBy, t.delayedBy) + (t.unblocks || 0) / 100;
function walk(t, key) { // every open task linked to t, upstream (dependsOn) or downstream (dependents)
  const seen = {}, st = (t[key] || []).slice(), out = [];
  while (st.length) { const id = st.pop(); if (seen[id]) continue; seen[id] = 1; const d = M.t[id]; if (!d || d.done || d.cancelled) continue; out.push(d); st.push.apply(st, d[key] || []); }
  return out;
}
const upTrouble = t => walk(t, 'dependsOn').filter(inTrouble);
const isMulti = g => (g.states || []).length > 1;
const codes = (ss, max) => { const c = ss.map(s => stCode(s)); return c.length > (max || 4) ? plural(c.length, 'state') : c.join(' '); };
const whereOf = t => { const s = t.statesEff || [], g = M.g[t.goal]; return !isMulti(g) ? '' : s.indexOf(HO) >= 0 ? 'Head office' : s.length === (g.states || []).length ? 'every state' : codes(s); };
function issueHead(t) {
  if (t.status === 'Blocked') return 'Blocked' + (t.statusDays ? ' ' + plural(t.statusDays, 'day') : '');
  if (t.status === 'Sent back') return 'Sent back' + (t.statusDays ? ' ' + plural(t.statusDays, 'day') + ' ago' : '');
  return (t.type === 'Approval' ? 'Approval ' : '') + plural(t.overdueBy, 'day') + ' late';
}
function issueWho(t) {
  const bits = [];
  if (t.type === 'Approval' && t.status === 'Waiting') bits.push('With ' + (t.owner || 'the approver') + (t.statusSince ? ' since ' + fmt(t.statusSince) : ''));
  else bits.push(t.owner || 'No owner');
  if (stuck(t) && t.delayReason) bits.push(lc(t.delayReason));
  if (t.status === 'Blocked' && t.clearBy) bits.push(t.clearBy + ' to clear it' + (t.clearOverdueBy ? ', ' + plural(t.clearOverdueBy, 'day') + ' overdue' : t.clearDate ? ' by ' + fmt(t.clearDate) : ''));
  if (!stuck(t) && t.type !== 'Approval') bits.push('was due ' + fmt(t.currentDeadline));
  return bits.join(' · ');
}
// "Holds 16 tasks in 7 states", or the first thing that waits on it
function holdsText(g, down) {
  if (!down.length) return '';
  const st = isMulti(g) ? uniq([].concat.apply([], down.map(t => t.statesEff || []))).filter(s => s !== HO) : [];
  const ho = isMulti(g) && down.some(t => (t.statesEff || []).indexOf(HO) >= 0);
  if (st.length >= 2) return 'Holds ' + plural(down.length, 'task') + ' in ' + plural(st.length, 'state') + (ho ? ' and Head office' : '');
  const first = down.slice().sort(byKey(t => t.currentDeadline))[0], n = down.length - 1;
  return 'Holds ' + q(first.title) + (st.length === 1 ? ' in ' + stCode(st[0]) : '') + (n ? ' and ' + n + ' more' : '');
}
// The issues of a goal: late or blocked work at its root (work late only because of it folds into it), the same task
// repeated across states as one issue, and states whose forecast runs past their own date.
function goalIssues(g, focus) {
  const list = [], by = {};
  D.tasks.filter(t => t.goal === g.id && inTrouble(t) && (!focus || inFocus(t, focus)) && !upTrouble(t).length).forEach(t => {
    const k = (t.group || t.id) + '|' + t.title;
    if (!by[k]) { by[k] = { kind: 'task', ts: [] }; list.push(by[k]); }
    by[k].ts.push(t);
  });
  list.forEach(o => {
    o.ts.sort((a, b) => sev(b) - sev(a)); o.t = o.ts[0]; o.sev = sev(o.t); o.tone = stuck(o.t) ? 'bad' : 'warn';
    o.d = o.ts.map(t => t.currentDeadline).sort()[0];
    const seen = {}; o.down = [];
    o.ts.forEach(t => walk(t, 'dependents').forEach(d => { if (!seen[d.id] && o.ts.indexOf(d) < 0) { seen[d.id] = 1; o.down.push(d); } }));
  });
  // a state forecast to finish after its own date
  const pl = {};
  (focus ? [cellOf(g, focus)] : goalCells(g)).filter(c => c && !cellDone(c) && c.daysToSpare !== null && c.daysToSpare < 0 && c.target).forEach(c => {
    const setter = setByMs(c) || D.tasks.filter(t => t.goal === g.id && !t.done && !t.cancelled && t.currentDeadline === c.plannedFinish && (c.state === COMMON ? inFocus(t, COMMON) : (t.statesEff || []).indexOf(c.state) >= 0))[0] || null;
    const k = (setter ? setter.id : '') + '|' + c.plannedFinish;
    if (!pl[k]) { pl[k] = { kind: 'plan', cells: [], setter, f: c.plannedFinish, tone: c.health === 'Off track' ? 'bad' : 'warn' }; list.push(pl[k]); }
    pl[k].cells.push(c);
  });
  Object.keys(pl).forEach(k => { const o = pl[k]; o.d = o.cells.map(c => c.target).sort()[0]; o.late = Math.max.apply(null, o.cells.map(c => -c.daysToSpare)); o.sev = 900 + o.late; });
  return list.sort((a, b) => b.sev - a.sev);
}
function nextOf(g, focus) {
  const c = focus ? cellOf(g, focus) : g;
  return c && c.nextTaskId && M.t[c.nextTaskId] && !M.t[c.nextTaskId].done ? M.t[c.nextTaskId] : null;
}
// one issue, written out: what it is, who has it, why, and what waits on it
function calloutH(g, o, x, n) {
  if (o.kind === 'plan') {
    const ss = o.cells.map(c => c.state), one = o.cells.length === 1, c0 = o.cells[0], st = o.setter;
    const why = st ? (D.milestones.indexOf(st) >= 0 ? 'Set by the milestone ' + q(st.title) + ', due ' + fmt(st.due) + (st.total ? '' : ', which has no tasks yet') : 'Set by ' + q(st.title) + ', due ' + fmt(st.currentDeadline) + (st.owner ? ' · ' + st.owner : '')) : '';
    return '<button type="button" class="pk co tone-' + o.tone + '" data-cell="' + esc(g.id + '|' + c0.state) + '" data-x="' + x.c(o.d).toFixed(3) + '">' + (n ? '<span class="cn">' + n + '</span>' : '') +
      '<span class="ck">Forecast ' + plural(o.late, 'day') + ' past ' + (one ? (c0.state === COMMON ? 'its' : esc(stCode(c0.state)) + '\'s') : 'their') + ' date</span>' +
      '<b class="ct">' + esc(one ? stShort(c0.state) : codes(ss, 6)) + ': forecast ' + esc(fmt(o.f)) + ', date ' + esc(one ? fmt(c0.target) : uniq(o.cells.map(c => fmt(c.target))).join(', ')) + '</b>' +
      (why ? '<span class="cm">' + esc(why) + '</span>' : '') + '</button>';
  }
  const t = o.t, more = o.ts.slice(1), hold = holdsText(g, o.down), wh = whereOf(t);
  return '<button type="button" class="pk co tone-' + o.tone + '" data-open="' + esc(t.id) + '" data-x="' + x.c(t.currentDeadline).toFixed(3) + '">' + (n ? '<span class="cn">' + n + '</span>' : '') +
    '<span class="ck">' + (t.status === 'Blocked' ? '<em>⛔</em>' : '') + esc(issueHead(t)) + (wh ? '<span class="cw">' + esc(wh === 'Head office' ? 'HO' : wh) + '</span>' : '') + '</span>' +
    '<b class="ct">' + (t.type === 'Approval' ? icon('approve', 13) : '') + esc(t.title) + '</b>' +
    '<span class="cm">' + esc(issueWho(t)) + '</span>' +
    (more.length ? '<span class="cm">' + esc('Also ' + more.map(m => lc(issueHead(m)) + ' in ' + whereOf(m) + (m.owner ? ' (' + m.owner + ')' : '')).join(', ')) + '</span>' : '') +
    (hold ? '<span class="ch2">' + icon('arrow', 12) + esc(hold) + '</span>' : '') + '</button>';
}
function nextCallH(t, x, n) {
  const wh = whereOf(t);
  return '<button type="button" class="pk co nx" data-open="' + esc(t.id) + '" data-x="' + x.c(t.currentDeadline).toFixed(3) + '">' + (n ? '<span class="cn">' + n + '</span>' : '') +
    '<span class="ck">Next' + (wh ? '<span class="cw">' + esc(wh === 'Head office' ? 'HO' : wh) + '</span>' : '') + '</span><b class="ct">' + (t.type === 'Approval' ? icon('approve', 13) : '') + esc(t.title) + '</b><span class="cm">' + esc((t.owner || 'No owner') + ' · due ' + fmt(t.currentDeadline)) + '</span></button>';
}

// ---- stages: the milestones in date order, each a stretch of the band from the one before it
function stagesOf(g, focus) {
  let ms = D.milestones.filter(m => m.goal === g.id && m.due);
  if (focus) ms = ms.filter(m => { const s = m.statesEff || []; return !s.length || s.indexOf(focus === COMMON ? HO : focus) >= 0 || s.indexOf(HO) >= 0; });
  ms = ms.slice().sort(byKey(m => m.due));
  let from = g.start || S.today;
  const out = ms.map((m, i) => { const o = { m, n: i + 1, a: from, b: m.due }; if (m.due > from) from = m.due; return o; });
  const c = focus ? cellOf(g, focus) : null, end = (c && c.target) || g.target;
  if (end && end > from) out.push({ m: null, n: out.length + 1, a: from, b: end });
  return out;
}
function stageCls(o) {
  const m = o.m;
  if (!m) return S.today > o.b ? 'late' : S.today >= o.a ? 'now' : 'fut';
  if (m.done) return 'done';
  if (m.late) return 'late';
  if (S.today >= o.a && S.today <= o.b) return 'now';
  return 'fut';
}
function bandH(g, x, focus, big) {
  return stagesOf(g, focus).map(o => {
    const l = x(o.a), r = x(o.b); if (r <= 0 || l >= 100 || r <= l) return '';
    const L0 = clamp(l, 0, 100), R0 = clamp(r, 0, 100), cls = stageCls(o), m = o.m;
    const p = m ? (m.done ? 100 : m.total ? Math.round(m.doneCount / m.total * 100) : 0) : 0;
    const title = m ? m.title : 'To the finish';
    const sub = m ? (m.done ? 'Done' : m.total ? m.doneCount + ' of ' + m.total + ' done' : 'No tasks yet') + (m.late && !m.done && m.forecast > m.due ? ' · forecast ' + fmt(m.forecast) : '') + ' · by ' + fmt(m.due) : 'Target ' + fmt(o.b);
    const tip = title + ': ' + sub;
    return '<a class="sg ' + cls + (l < 0 ? ' cl' : '') + (r > 100 ? ' cr' : '') + (m && !m.total ? ' emp' : '') + '" href="#goal-' + esc(g.id) + '" style="left:' + pc(L0) + ';width:' + pc(R0 - L0) + ';--p:' + p + '%" title="' + esc(tip) + '" aria-label="' + esc('Stage ' + o.n + '. ' + tip) + '"><i class="fill"></i>' +
      '<span class="sn">' + (m && m.done ? '✓' : o.n) + '</span><span class="stx"><span class="stt">' + esc(title) + '</span>' + (big ? '<small>' + esc(sub) + '</small>' : '') + '</span>' +
      (!big && m && m.total && !m.done ? '<span class="sp">' + m.doneCount + '/' + m.total + '</span>' : '') + '</a>';
  }).join('');
}
const flagSm = '<svg width="11" height="20" viewBox="0 0 22 40" aria-hidden="true"><path d="M2 2v38" stroke="currentColor" stroke-width="3"/><path d="M3 3h15l-3.5 5L18 13H3z" fill="currentColor"/></svg>';
// the dates where states land, when they differ: "HR PB UP" over 28 Feb, "MH" over 31 May
function wavesH(g, x, cs) {
  const at = {}; cs.forEach(c => { if (c.target) (at[c.target] = at[c.target] || []).push(c); });
  const ds = Object.keys(at).sort(); if (ds.length < 2) return '';
  return '<div class="wvs" data-pack="tag" data-rh="17">' + ds.filter(d => x(d) >= 0 && x(d) <= 100).map(d => {
    const c = at[d], tn = worstTone(c), lab = c.length === cs.length ? 'All' : codes(c.map(z => z.state), 4);
    return '<span class="pk wv tone-' + tn + '" data-x="' + x(d).toFixed(3) + '" title="' + esc(c.map(z => stName(z.state)).join(', ') + ': date ' + fmt(d)) + '"><i></i>' + esc(lab) + '<small>' + esc(fmtS(d)) + '</small></span>';
  }).join('') + '</div>';
}
function targetH(g, x, end, bare) {
  if (!end) return '';
  const v = x(end);
  if (v > 100) return '<span class="edge">' + esc(fmtS(end)) + icon('arrow', 12) + '</span>';
  if (v < 0) return '';
  return '<span class="flg' + (v > 88 && phone() ? ' lf' : '') + '" style="left:' + pc(v) + '">' + flagSm + (bare ? '' : '<small>' + esc(fmtS(end)) + '</small>') + '</span>';
}
function overrunH(x, target, f, label) {
  if (!target || !f || f <= target) return '';
  const l = x.c(target), r = x.c(f); if (r - l <= 0) return '';
  return '<span class="ovr" style="left:' + pc(l) + ';width:' + pc(r - l) + '" title="' + esc('Forecast ' + fmt(f) + ', ' + plural(L.diff(f, target), 'day') + ' after the date') + '">' + (label ? '<small>' + esc(label) + '</small>' : '') + '</span>';
}

// ---- one goal as a row on the shared line
function goalLabel(g, cs, focus, open) {
  const tn = worstTone(cs), c = focus ? cs[0] : null;
  return '<div class="hxl"><button type="button" class="gtg" data-hzg="' + esc(g.id) + '" aria-expanded="' + open + '" title="' + (open ? 'Fold' : 'Open') + ' this goal on its own dates">' + ring(g, 36, { center: false, now: false }) +
    '<span class="gtt"><b>' + esc(g.title) + lockTag(g) + '</b><small class="tone-' + tn + '">' + esc(c ? (cellDone(c) ? 'Done here' : c.health + ' · ' + lc(shortWhy(c))) : rowSay(g)) + '</small></span><span class="chev" aria-hidden="true">' + icon('arrow', 14) + '</span></button>' +
    (cs.length > 1 ? '<div class="scs">' + cs.map(c => '<button type="button" class="sc tone-' + cellTone(c) + '" data-cell="' + esc(g.id + '|' + c.state) + '" aria-haspopup="dialog" aria-label="' + esc(stName(c.state) + ': ' + (cellDone(c) ? 'done' : c.health)) + '" title="' + esc(stName(c.state) + ': ' + (cellDone(c) ? 'done' : c.health) + ', date ' + fmt(c.target)) + '">' + esc(stCode(c.state)) + '</button>').join('') + '</div>' : '') + '</div>';
}
function goalRow(g, x, focus, i) {
  const cs = (focus ? [cellOf(g, focus)] : goalCells(g)).filter(Boolean);
  if (S.hzOpen[g.id]) return goalOpen(g, cs, focus, i);
  const own = phone(), gx = own ? ownScale(g, []) : x;
  const iss = goalIssues(g, focus), shown = iss.slice(0, own ? 4 : 3), more = iss.length - shown.length, nx = !iss.length ? nextOf(g, focus) : null;
  const c = focus ? cs[0] : null, end = (c && c.target) || g.target, fin = c ? c.plannedFinish : g.plannedFinish;
  const pins = shown.map((o, k) => { const v = o.kind === 'plan' ? o.d : o.t.currentDeadline; return '<i class="pin tone-' + o.tone + '" style="left:' + pc(gx.c(v)) + '">' + (own ? k + 1 : '') + '</i>'; }).join('') + (nx ? '<i class="pin nx" style="left:' + pc(gx.c(nx.currentDeadline)) + '"></i>' : '');
  const calls = shown.map((o, k) => calloutH(g, o, gx, own ? k + 1 : 0)).join('') + (nx ? nextCallH(nx, gx, 0) : '') +
    (more > 0 ? '<button type="button" class="pk co mo" data-hzg="' + esc(g.id) + '" data-x="100">+' + plural(more, 'more issue') + icon('arrow', 12) + '</button>' : '');
  const wv = focus ? '' : wavesH(g, gx, cs);
  const track = '<div class="hxt">' + (own ? '<div class="mx"><span>' + esc(fmtS(gx.a)) + '</span><span>' + esc(fmtS(gx.b)) + '</span></div>' : '') + gridH(gx) + wv +
    '<div class="band">' + bandH(g, gx, focus, false) + overrunH(gx, end, fin, '') + pins + targetH(g, gx, end, !!wv) + '</div>' +
    '<div class="cos" data-pack="' + (own ? 'stack' : 'co') + '">' + calls + '</div></div>';
  return '<div class="hxr gr tone-' + worstTone(cs) + (iss.length ? ' has' : '') + '" data-g="' + esc(g.id) + '" style="--i:' + i + '">' + goalLabel(g, cs, focus, false) + track + '</div>';
}

// ---- one goal opened on its own dates
const laneName = (g, s) => s === COMMON ? ((g.states || []).indexOf(HO) >= 0 || !isMulti(g) ? 'Head office' : 'Shared by all') : s;
function laneTasks(g, s) {
  return D.tasks.filter(t => {
    if (t.goal !== g.id || t.cancelled) return false;
    const st = t.statesEff || [];
    if (s === COMMON) return !(g.states || []).length || st.indexOf(HO) >= 0 || st.length > 1;
    return st.length === 1 && st[0] === s;
  }).sort(byKey(t => (t.start || t.currentDeadline) + t.currentDeadline));
}
function lanesOf(g, focus) {
  let cs = goalCells(g);
  if (focus) cs = cs.filter(c => c.state === COMMON || c.state === focus);
  return cs.map(c => ({ c, ts: laneTasks(g, c.state) })).filter(l => l.ts.length || l.c.state !== COMMON);
}
// a task on its lane: a bar from its start to its date, a red tail when late, its name beside it
function chipH(it, x) {
  const late = it.late > 0, s = it.a && it.a < it.b ? it.a : '';
  const cls = 'pk tk' + (it.done ? ' done' : '') + (it.iss ? ' iss' : '') + (it.held ? ' held' : '') + (s ? '' : ' pt') + (it.tone ? ' tone-' + it.tone : '');
  return '<button type="button" class="' + cls + '" data-open="' + esc(it.id) + '" data-x="' + x(s || it.b).toFixed(3) + '" data-x2="' + x(it.b).toFixed(3) + '"' + (late ? ' data-x3="' + x(S.today).toFixed(3) + '"' : '') + (it.iss ? ' data-span="2"' : '') + ' title="' + esc(it.tip) + '">' +
    '<i class="tkb"></i>' + (late ? '<i class="tail"></i>' : '') + '<span class="tl"><span class="tt">' + (it.done ? '✓ ' : '') + (it.ap ? icon('approve', 12) : '') + esc(it.title) + (it.badge ? '<span class="tb">' + esc(it.badge) + '</span>' : '') + '</span>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span></button>';
}
function taskItem(g, t) {
  const iss = inTrouble(t) && !upTrouble(t).length, held = !t.done && !iss && upTrouble(t).length > 0;
  const hold = iss ? holdsText(g, walk(t, 'dependents')) : '';
  return { id: t.id, title: t.title, a: t.start, b: t.currentDeadline, done: t.done, ap: t.type === 'Approval', iss, held, late: t.overdueBy,
    tone: iss ? (stuck(t) ? 'bad' : 'warn') : held ? 'warn' : '', badge: iss ? issueHead(t) : t.overdueBy > 0 ? plural(t.overdueBy, 'day') + ' late' : '',
    sub: iss ? issueWho(t) + (hold ? ' · ' + hold : '') : '',
    tip: t.title + ' · ' + (t.owner || 'no owner') + ' · ' + t.status + ' · ' + (t.done ? 'done' + (t.doneOn ? ' ' + fmt(t.doneOn) : '') : 'due ' + fmt(t.currentDeadline)) + (held ? ' · waits on late work' : '') };
}
// quiet states folded into one lane: the same task across them as one bar
function foldItems(g, lanes) {
  const by = {}, out = [];
  lanes.forEach(l => l.ts.forEach(t => { const k = (t.group || t.id) + '|' + t.title; if (!by[k]) { by[k] = []; out.push(by[k]); } by[k].push(t); }));
  return out.map(ts => {
    const a = ts.map(t => t.start || t.currentDeadline).sort()[0], b = ts.map(t => t.currentDeadline).sort().pop(), dn = ts.filter(t => t.done).length;
    const ss = uniq([].concat.apply([], ts.map(t => t.statesEff || [])));
    return { id: ts[0].id, title: ts[0].title, a: ts.some(t => t.start) ? a : '', b, done: dn === ts.length, ap: ts[0].type === 'Approval', badge: ts.length > 1 ? codes(ss, 3) + (dn && dn < ts.length ? ' · ' + dn + ' done' : '') : codes(ss, 3),
      tip: ts[0].title + ' · ' + plural(ts.length, 'state') + ' · ' + dn + ' done · last due ' + fmt(b) };
  });
}
function laneMeta(g, c, ts, x) {
  const st = ts.map(t => t.start || t.currentDeadline).sort()[0] || g.start, en = c.target;
  const ms = D.milestones.filter(m => m.goal === g.id && m.due && (c.state === COMMON ? (m.statesEff || []).indexOf(HO) >= 0 : (m.statesEff || []).indexOf(c.state) >= 0) && (m.statesEff || []).length < (g.states || []).length);
  return (st && en && en > st ? '<i class="base" style="left:' + pc(x.c(st)) + ';width:' + pc(x.c(en) - x.c(st)) + '"></i>' : '') +
    ms.map(m => '<i class="dm' + (m.done ? ' done' : m.late ? ' late' : '') + '" style="left:' + pc(x.c(m.due)) + '" title="' + esc(m.title + ', ' + (m.done ? 'done' : 'by ' + fmt(m.due))) + '"></i>').join('') +
    overrunH(x, en, cellDone(c) ? '' : c.plannedFinish, 'forecast ' + fmtS(c.plannedFinish)) + (en && x(en) <= 100 ? '<span class="flg sm tone-' + cellTone(c) + '" style="left:' + pc(x(en)) + '">' + flagSm + '</span>' : '');
}
function laneRow(g, l, x, k, lanes) {
  const c = l.c, tn = cellTone(c), up = c.upstreamId && M.t[c.upstreamId];
  const mine = l.ts.filter(t => inTrouble(t)), holds = (lanes || []).filter(o => o !== l && o.c.upstreamId && mine.some(t => t.id === o.c.upstreamId));
  const hd = holds.length ? '<em class="hd tone-' + (mine.some(stuck) ? 'bad' : 'warn') + '">' + icon('arrow', 11) + esc('Holds ' + (holds.length === lanes.length - 1 && holds.length > 1 ? 'every other lane' : holds.map(o => o.c.state === COMMON ? 'Head office' : stCode(o.c.state)).join(', '))) + '</em>' : '';
  const items = l.ts.map(t => taskItem(g, t));
  return '<div class="xr lane tone-' + tn + (up ? ' wait' : '') + '" style="--i:' + k + '"><button type="button" class="xl" data-cell="' + esc(g.id + '|' + c.state) + '" aria-haspopup="dialog"><span class="sbadge tone-' + tn + '">' + esc(stCode(c.state)) + '</span><span class="xln"><b>' + esc(laneName(g, c.state)) + '</b>' +
    '<small>' + esc((c.target ? fmt(c.target) + ' · ' : '') + (cellDone(c) ? 'done' : cellFig(c).big + ' ' + cellFig(c).small)) + '</small>' + hd +
    (up ? '<em class="wt">' + icon('back', 11) + esc('Waits on ' + (up.type === 'Approval' ? 'an approval' : 'work') + ((whereOf(up) || 'Head office') === 'Head office' ? ' at Head office' : ' in ' + whereOf(up)) + ', ' + lc(up.lateText || 'running late')) + '</em>' : '') + '</span></button>' +
    '<div class="xt"><div class="lm">' + laneMeta(g, c, l.ts, x) + '</div><div class="tks" data-pack="chip" data-rh="24">' + items.map(it => chipH(it, x)).join('') + '</div></div></div>';
}
function goalOpen(g, cs, focus, i) {
  const lanes = lanesOf(g, focus), x = ownScale(g, lanes);
  const quiet = !focus && !S.hzAll[g.id] && lanes.length > 6 ? lanes.filter(l => l.c.state !== COMMON && !trouble(l.c) && !l.c.upstreamId && !l.ts.some(t => inTrouble(t) || t.overdueBy > 0)) : [];
  const fold = quiet.length >= 3 ? quiet : [], shown = lanes.filter(l => fold.indexOf(l) < 0);
  const c = focus ? cs[0] : null, end = (c && c.target) || g.target, fin = c ? c.plannedFinish : g.plannedFinish;
  const tot = focus ? c : g;
  const facts = '<div class="gxf"><span><small>Target</small><b>' + esc(fmtL(end)) + '</b></span><span><small>Forecast</small><b class="' + (fin && end && fin > end ? 'tone-bad' : '') + '">' + esc(fin ? fmt(fin) : '–') + '</b></span>' +
    '<span><small>Work done</small><b>' + tot.doneCount + ' of ' + plural(tot.total, 'task') + '</b></span><span><small>Owner</small><b>' + esc(g.owner || 'None') + '</b></span>' +
    '<span class="gxa"><a class="btn sm" href="#goal-' + esc(g.id) + '"' + (focus && focus !== COMMON ? ' data-gostate="' + esc(g.id + '|' + focus) + '"' : '') + '>Open the goal page' + icon('arrow', 14) + '</a><button type="button" class="btn sm ghost" data-hzg="' + esc(g.id) + '">' + icon('x', 14) + 'Fold</button></span></div>';
  const foldRow = fold.length ? '<div class="xr lane fold"><button type="button" class="xl" data-hzall="' + esc(g.id) + '"><span class="sbadge tone-ok">+' + fold.length + '</span><span class="xln"><b>' + plural(fold.length, 'more state') + ' on pace</b><small>' + esc(fold.map(l => stCode(l.c.state)).join(' ')) + '</small><em class="sh">Show each state</em></span></button>' +
    '<div class="xt"><div class="lm"></div><div class="tks" data-pack="chip" data-rh="24">' + foldItems(g, fold).map(it => chipH(it, x)).join('') + '</div></div></div>'
    : S.hzAll[g.id] ? '<div class="xr lane fold"><button type="button" class="xl" data-hzall="' + esc(g.id) + '"><span class="sbadge">−</span><span class="xln"><b>Fold the states on pace</b></span></button><div class="xt"></div></div>' : '';
  return '<section class="hxr gopen tone-' + worstTone(cs) + (S.hzJust === g.id ? ' just' : '') + '" data-g="' + esc(g.id) + '" style="--i:' + i + '" aria-label="' + esc(g.title + ', on its own dates') + '">' +
    '<div class="gxh">' + goalLabel(g, cs, focus, true) + '<div class="gxr">' + facts + '<div class="gxn">On its own dates, ' + esc(fmtL(x.a)) + ' to ' + esc(fmtL(x.b)) + '. Other goals do not change this scale.</div></div></div>' +
    '<div class="gxb">' + gridH(x) +
    '<div class="xr axr"><div class="xl0"></div><div class="xt">' + axisH(x) + '</div></div>' +
    '<div class="xr stg"><div class="xl0"><b>Stages</b><small>' + plural(stagesOf(g, focus).filter(o => o.m).length, 'milestone') + '</small></div><div class="xt"><div class="band big">' + bandH(g, x, focus, true) + overrunH(x, end, fin, 'forecast ' + fmtS(fin)) + targetH(g, x, end) + '</div></div></div>' +
    shown.map((l, k) => laneRow(g, l, x, k, lanes)).join('') + foldRow + '</div></section>';
}

// ---- deadlines in each week, and the weeks where one person, team or state has too many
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
function crunchRow(x, focus) {
  const weeks = S.hzWeeks = weeksOf(x.a, x.b, focus), max = Math.max(4, ...weeks.map(w => w.items.length));
  return '<div class="hxr crow"><div class="hxl"><span class="ckl">Deadlines each week<small>Amber: one person, team or state has ' + CRUNCH + ' or more. Tap a week.</small></span></div><div class="hxt">' + gridH(x) + '<div class="cks">' +
    weeks.map(w => {
      if (!w.items.length) return '';
      const l = x.c(w.w), r = x.c(w.e); if (r - l <= 0) return '';
      const h = Math.max(4, Math.round(w.items.length / max * 30)), cr = w.top.length > 0, tip = 'Week of ' + fmt(w.w) + ': ' + plural(w.items.length, 'deadline') + (cr ? '. ' + w.top.slice(0, 2).map(o => crunchWho(o.k) + ' has ' + o.n).join(', ') : '');
      return '<button type="button" class="wk' + (cr ? ' tone-warn cr' : '') + '" data-crunch="' + esc(w.w) + '" style="left:' + pc(l) + ';width:calc(' + pc(r - l) + ' - 3px);--h:' + h + 'px" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"><i></i><b>' + w.items.length + '</b></button>';
    }).join('') + '</div></div></div>';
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

// ---- the whole picture
function horizon(goals, focus) {
  const fg = focus ? goals.filter(g => cellOf(g, focus)) : goals, x = zoomScale(fg.length ? fg : goals), own = phone();
  if (!fg.length) return '<div class="card empty"><h3>No goals in ' + esc(stShort(focus)) + '</h3><p>Pick another state, or show all states.</p></div>';
  const key = '<div class="hxkey"><span><i class="k sgk"></i>Stage, up to its milestone</span><span><i class="k pin2"></i>Blocked or late, written out below</span><span><i class="k ov"></i>Forecast past the date</span><span><i class="k fl"></i>Date' + (focus ? '' : ', and when each state lands') + '</span><span class="tip">Click a goal to open it on its own dates, a lane per state.</span></div>';
  return '<div class="card hx' + (own ? ' own' : '') + '">' + (own ? '' : '<div class="hxr axr hxsticky"><div class="hxl"><span class="ckl">' + esc(fg.length + ' goal' + (fg.length === 1 ? '' : 's') + ', nearest finish first') + '</span></div><div class="hxt">' + axisH(x) + '</div></div>') +
    '<div class="hxbody">' + fg.map((g, i) => goalRow(g, x, focus, i)).join('') + (own || S.zoom === '6w' ? '' : crunchRow(x, focus)) + '</div>' + key + '</div>';
}
function homeBar(cols) {
  const opts = [''].concat(cols);
  return '<div class="lensbar hxbar"><div class="seg" role="group" aria-label="Show as">' + [['tl', 'Timeline'], ['grid', 'Grid']].map(o => '<button type="button" data-home="' + o[0] + '" aria-pressed="' + (S.home === o[0]) + '"' + (S.home === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>').join('') + '</div>' +
    '<label class="focussel' + (S.focus ? ' on' : '') + '"><span>' + icon('eye', 15) + 'Focus</span><select data-focussel aria-label="Focus on one state">' + opts.map(s => '<option value="' + esc(s) + '"' + (s === S.focus ? ' selected' : '') + '>' + esc(s ? stName(s) : 'All states') + '</option>').join('') + '</select></label>' +
    (S.focus ? '<button type="button" class="btn sm ghost" data-focus="">' + icon('x', 14) + 'Show all states</button>' : '') +
    (S.home === 'tl' && !phone() ? '<div class="seg zseg" role="group" aria-label="How far to look">' + ZOOMS.map(z => '<button type="button" data-zoom="' + z[0] + '" aria-pressed="' + (S.zoom === z[0]) + '"' + (S.zoom === z[0] ? ' class="on"' : '') + '>' + z[1] + '</button>').join('') + '</div>' : '') +
    (S.home === 'grid' && !S.focus && !phone() ? '<div class="seg" role="group" aria-label="Arrange the grid">' + [['goal', 'By goal'], ['state', 'By state']].map(x => '<button type="button" data-lens="' + x[0] + '" aria-pressed="' + (S.lens === x[0]) + '"' + (S.lens === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' : '') + '</div>';
}

// ---- after drawing: lay out the labels so none overlap, each joined to its place on the line
function hzLayout() {
  const top = $('.top'); if (top) document.documentElement.style.setProperty('--toph', top.offsetHeight + 'px');
  $$('[data-pack]').forEach(box => {
    const kind = box.dataset.pack; if (kind === 'stack') return;
    const W = box.clientWidth; if (!W) return;
    const rh = +box.dataset.rh || 24, rows = [], placed = [];
    const fits = (k, l, r) => !(rows[k] || []).some(p => l < p[1] + 6 && r > p[0] - 6);
    const items = $$(':scope > .pk', box).map(el => ({ el, x: (+el.dataset.x) / 100 * W, x2: el.dataset.x2 !== undefined ? (+el.dataset.x2) / 100 * W : null, x3: el.dataset.x3 !== undefined ? (+el.dataset.x3) / 100 * W : null, span: +el.dataset.span || 1 })).sort((a, b) => a.x - b.x);
    let h = 0;
    items.forEach(o => {
      const el = o.el; let l, r;
      if (kind === 'chip') {
        const pt = el.classList.contains('pt'), x0 = pt ? o.x2 - 5 : o.x, bw = pt ? 10 : Math.max(8, o.x2 - o.x), tail = o.x3 && o.x3 > o.x2 ? o.x3 - o.x2 : 0;
        const bar = el.querySelector('.tkb'), tl = el.querySelector('.tl'), tt = el.querySelector('.tail');
        bar.style.width = bw + 'px'; if (tt) { tt.style.left = (o.x2 - x0) + 'px'; tt.style.width = tail + 'px'; }
        el.classList.remove('in', 'lf');
        const lw = tl ? tl.offsetWidth : 0, iss = el.classList.contains('iss');
        if (tl && iss && W < 420) { const ll = clamp(x0, 0, Math.max(0, W - lw)) - x0; tl.style.left = ll + 'px'; l = Math.min(x0, x0 + ll); r = Math.max(x0 + bw + tail, x0 + ll + lw); o.span = Math.ceil((22 + tl.offsetHeight) / rh); }
        else if (tl && !iss && lw + 14 <= bw) { el.classList.add('in'); l = x0; r = x0 + bw; tl.style.left = '7px'; }
        else {
          // beside the bar: on the right when it fits, else on the left, else cut short on the roomier side
          const right = x0 + bw + tail + 6, roomR = W - right, roomL = x0 - 6;
          if (tl) tl.style.maxWidth = '';
          const goR = lw <= roomR || (lw > roomL && roomR >= roomL), cut = goR ? Math.min(lw, Math.max(40, roomR)) : Math.min(lw, Math.max(40, roomL));
          if (tl && cut < lw) tl.style.maxWidth = cut + 'px';
          if (goR) { if (tl) tl.style.left = (bw + tail + 6) + 'px'; l = x0; r = Math.min(W, right + cut); }
          else { el.classList.add('lf'); if (tl) tl.style.left = (-6 - cut) + 'px'; l = x0 - 6 - cut; r = x0 + bw + tail; }
        }
        el.style.left = x0 + 'px'; el.style.width = bw + 'px';
        o.l = l; o.r = r;
      } else if (kind === 'tag') {
        const w = el.offsetWidth; el.classList.toggle('rt', o.x - 1 + w > W); l = o.x - 1 + w > W ? o.x + 1 - w : o.x - 1; r = l + w; el.style.left = l + 'px'; o.l = l; o.r = r;
      } else { // callouts: a card under its place on the band; the nearest free spot wins, a row lower costs more than a step aside
        const w = Math.min(el.offsetWidth, W), pin = o.x, best = { cost: 1e9 };
        for (let k = 0; k < 8; k++) {
          const row = rows[k] || [], cand = [clamp(pin - 16, 0, Math.max(0, W - w))];
          row.forEach(p => { cand.push(p[1] + 10, p[0] - 10 - w); });
          cand.forEach(c0 => {
            if (c0 < 0 || c0 + w > W + .5) return;
            if (!fits(k, c0, c0 + w)) return;
            if (placed.some(p => (p.k < k && pin >= p.l - 4 && pin <= p.r + 4) || (p.k > k && p.x >= c0 - 4 && p.x <= c0 + w + 4))) return;
            const ax = clamp(pin, c0 + 14, c0 + w - 14), cost = k * 170 + Math.abs(ax - pin);
            if (cost < best.cost) Object.assign(best, { cost, k, l: c0 });
          });
          if (best.cost < (k + 1) * 170) break;
        }
        if (best.k === undefined) { best.k = rows.length; best.l = clamp(pin - 16, 0, Math.max(0, W - w)); }
        o.l = best.l; o.r = best.l + w; o.k = best.k; o.ax = clamp(pin, o.l + 14, o.l + w - 14);
        (rows[o.k] = rows[o.k] || []).push([o.l, o.r]); placed.push(o);
        return;
      }
      let k = 0;
      for (; k < 40; k++) {
        let ok = true;
        for (let s = 0; s < o.span; s++) if (!fits(k + s, l, r)) ok = false;
        if (ok) break;
      }
      for (let s = 0; s < o.span; s++) (rows[k + s] = rows[k + s] || []).push([l, r]);
      o.k = k; placed.push(o);
    });
    if (kind === 'co') {
      // rows of cards: each row as tall as its tallest card
      const hs = []; placed.forEach(o => { hs[o.k] = Math.max(hs[o.k] || 0, o.el.offsetHeight); });
      const tops = []; let y = 14; for (let k = 0; k < hs.length; k++) { tops[k] = y; y += (hs[k] || 0) + 10; }
      // the lines: straight down from the band, stepping aside just above the card when it had to move
      let svg = '';
      placed.forEach(o => {
        const el = o.el, t = tops[o.k], st = getComputedStyle(el).getPropertyValue('--tone').trim() || 'var(--faint)';
        el.style.left = o.l + 'px'; el.style.top = t + 'px';
        if (el.classList.contains('mo')) return;
        const x1 = Math.round(o.x) + .5, x2 = Math.round(o.ax) + .5, yb = t - 7;
        svg += '<path d="' + (Math.abs(x2 - x1) < 2 ? 'M' + x1 + ' 0V' + t : 'M' + x1 + ' 0V' + (yb - 4) + 'Q' + x1 + ' ' + yb + ' ' + (x1 + (x2 > x1 ? 4 : -4)) + ' ' + yb + 'H' + (x2 + (x2 > x1 ? -4 : 4)) + 'Q' + x2 + ' ' + yb + ' ' + x2 + ' ' + (yb + 4) + 'V' + t) + '" stroke="' + st + '"/>';
      });
      h = placed.length ? y - 4 : 0;
      let lds = box.querySelector(':scope > svg.lds');
      if (!lds) { lds = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lds.setAttribute('class', 'lds'); lds.setAttribute('aria-hidden', 'true'); box.insertBefore(lds, box.firstChild); }
      lds.setAttribute('width', W); lds.setAttribute('height', Math.max(1, h)); lds.innerHTML = svg;
    } else {
      placed.forEach(o => { o.el.style.top = (o.k * rh) + 'px'; });
      h = rows.length * rh;
    }
    box.style.height = h + 'px';
  });
}
let hzT = 0;
addEventListener('resize', () => { clearTimeout(hzT); hzT = setTimeout(() => { if (S.route && S.route.name === 'today' && S.home === 'tl') hzLayout(); }, 80); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (D && S.route && S.route.name === 'today') hzLayout(); });
// open or fold a goal, keeping its row where it was on the screen
function hzKeep(id, fn) {
  const sel = '.hxr[data-g="' + CSS.escape(id) + '"]', row = $(sel), y = row ? row.getBoundingClientRect().top : null;
  fn(); render(false);
  const n = $(sel); if (n && y !== null) window.scrollBy(0, n.getBoundingClientRect().top - y);
}
function hzToggle(id) {
  hzKeep(id, () => { S.hzOpen[id] = !S.hzOpen[id]; S.hzJust = S.hzOpen[id] ? id : ''; });
  S.hzJust = '';
  const b = $('.hxr[data-g="' + CSS.escape(id) + '"] .gtg'); if (b) b.focus({ preventScroll: true });
}
