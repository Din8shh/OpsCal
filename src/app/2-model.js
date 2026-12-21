// ================================================================ the step model
// A goal is a row of numbered steps (its milestones, in date order). Each state stands on the step it has reached,
// and every problem is said in one sentence written from the Sheet. Home, the goal page and Review all draw from this.
const RANK = { bad: 3, warn: 2, mute: 1, ok: 0 };
const worst = a => a.reduce((w, x) => RANK[x] > RANK[w] ? x : w, 'ok');
const HL = { ok: ['On track', '●'], warn: ['At risk', '▲'], bad: ['Off track', '■'] };
const htone = h => h === 'Off track' ? 'bad' : h === 'At risk' ? 'warn' : 'ok';
const dn = d => d ? L.diff(d, S.today) : 0; // days from today to d
const fds = d => { if (!d) return ''; const p = P(d); return p.d + ' ' + MON[p.m - 1]; };
const lc = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
// a chain step titled "Head office approval: Pune lease" reads "Head office approval of Pune lease" in a sentence
const short = s => { const x = String(s || ''), i = x.indexOf(':'), a = x.slice(0, i).trim(), b = x.slice(i + 1).trim(); return i > 0 && b && /approval$/i.test(a) ? a + ' of ' + b : x; };
const nb = s => esc(String(s == null ? '' : s)).replace(/(\d)-(\d)/g, '$1\u2011$2');
const plain = h => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const isAppr = t => t.type === 'Approval';
const code = s => s ? L.stateCode(s) : 'All';
const placeName = s => s || 'This goal';
const dueWords2 = d => d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : 'due in ' + d + ' days';
const apprWait = () => Number((D.settings || {}).approvalWaitDays) || 3;

let PM = {};
// The places a goal runs in. A goal with no states listed is one place.
const lanesOf = g => g.states && g.states.length ? g.states.concat(g.otherStates || []) : ['']; // the goal's states, then any other place its work names
const inLane = (t, s) => !s || (t.statesEff || []).indexOf(s) >= 0;
const stepsOf = gid => D.milestones.filter(m => m.goal === gid).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (a.id < b.id ? -1 : 1));
const laneTarget = (g, s) => (s && g.stateTargets && g.stateTargets[s]) || g.target;
// "Head office" in a list of places makes them places; otherwise they are states
const placeWord = (g, n) => plural(n, lanesOf(g).indexOf('Head office') >= 0 && lanesOf(g).length > 1 ? 'place' : 'state');

function prep(g) {
  const ms = stepsOf(g.id), all = D.tasks.filter(t => t.goal === g.id && !t.cancelled), lanes = lanesOf(g);
  let prev = g.start || S.today;
  const info = ms.map(m => {
    const tasks = all.filter(t => t.milestone === m.id);
    const done = tasks.length > 0 && tasks.every(t => t.done);
    const dues = tasks.map(t => t.currentDeadline).filter(Boolean).sort();
    let end = m.due || dues[dues.length - 1] || prev;
    if (done) { const f = tasks.map(t => t.doneOn || t.currentDeadline).filter(Boolean).sort().pop(); if (f) end = f; if (end > S.today) end = S.today; if (end < prev) end = prev; }
    const o = { m, tasks, done, start: prev < end ? prev : end, end, hasDate: !!(m.due || dues.length) };
    prev = end; return o;
  });
  // a place outside the goal's states (see logic.js otherStates) only takes part in the steps that name it or hold its tasks
  const other = s => (g.otherStates || []).indexOf(s) >= 0;
  const applies = (x, s) => !s || (other(s) ? (x.m.statesEff || []).indexOf(s) >= 0 || x.tasks.some(t => inLane(t, s)) : !(x.m.statesEff || []).length || x.m.statesEff.indexOf(s) >= 0);
  const pos = {}, sh = {};
  lanes.forEach(s => {
    const i = info.findIndex(x => applies(x, s) && (x.tasks.length === 0 || x.tasks.some(t => !t.done && inLane(t, s))));
    pos[s] = i < 0 ? info.length : i;
    sh[s] = s && g.byState && g.byState[s] ? htone(g.byState[s].health) : htone(g.health);
  });
  const cur = Math.min.apply(null, lanes.map(s => pos[s]).concat([info.length]));
  return { info, pos, sh, cur, tone: g.state === 'Active' ? worst([htone(g.health)].concat(lanes.map(s => sh[s]))) : 'ok', applies, lanes, all };
}
function buildModel() { PM = {}; D.goals.forEach(g => { PM[g.id] = prep(g); }); }
const PI = g => PM[g.id] || (PM[g.id] = prep(g));
const NS = p => p.info.length;
const stepNo = p => Math.min(p.cur, p.info.length - 1) + 1;
// states worst first, then alphabetical
const stOrd = (g, p) => p.lanes.slice().sort((a, b) => RANK[p.sh[b] || 'ok'] - RANK[p.sh[a] || 'ok'] || a.localeCompare(b));
// a step's look: done (every state has passed it), now (a state is on it), up (not reached)
function look10(g, p, k) {
  const on = p.lanes.filter(s => p.pos[s] === k);
  if (on.length) return { look: 'now', tone: worst(on.map(s => p.sh[s] || 'ok')), on };
  if (p.lanes.length && p.lanes.every(s => p.pos[s] > k)) return { look: 'done', on: [] };
  return { look: 'up', on: [] };
}

// ---- task words: status in plain words and a tone. Anything due within 3 days is amber; waiting on others is not "due".
const waitList = t => (t.waitingOn || []).map(id => M.t[id] || { title: 'a confidential task', hidden: true });
// cannot start until other open work is done: no Nudge or Mark done for it, and its owner is not counted late for it
const cantStart = t => !t.done && !t.cancelled && waitList(t).length > 0;
// the open work at the head of what t waits on (in the same goal), and whether any of it is listed in Needs action itself
const upRoots = t => { const seen = {}, out = []; let st = waitList(t).slice(); while (st.length) { const u = st.pop(); if (!u || u.hidden || seen[u.id]) continue; seen[u.id] = 1; const w = waitList(u); if (!u.done && !u.cancelled && !w.length && u.goal === t.goal) out.push(u); st = st.concat(w); } return out; };
const listedSelf = u => { const d = u.daysLeft === null ? 999 : u.daysLeft; return ts(u).tone === 'bad' || d <= 3 || troubled(u); };
// late work that cannot start folds under the item it waits on only when that item is listed (it shows there as "Holding up")
const folded = t => cantStart(t) && upRoots(t).some(listedSelf);
// a late row that cannot start says what it waits on
const waitsNote = t => { if (!cantStart(t) || ts(t).wait) return ''; const w = waitList(t); return '<span class="wtn"><strong>Waits on:</strong> ' + esc(w.slice(0, 2).map(u => u.hidden ? u.title : short(u.title) + (u.owner ? ' (' + u.owner + ')' : '')).join(' · ') + (w.length > 2 ? ' and ' + (w.length - 2) + ' more' : '')) + '</span>'; };
const waitWords = w => w.length === 1 ? (w[0].hidden ? w[0].title : short(w[0].title)) : plural(w.length, w.every(x => isAppr(x)) ? 'approval' : 'task');
function ts(t) {
  if (t.cancelled) return { txt: 'Cancelled', tone: 'mute' };
  if (t.done) return { txt: (t.status === 'Approved' ? 'Approved ' : 'Done ') + fds(t.doneOn), tone: 'ok' };
  if (t.status === 'Sent back') return { txt: 'Sent back', tone: 'bad' };
  if (t.status === 'Blocked') return { txt: 'Blocked', tone: 'bad' };
  const d = t.daysLeft === null ? 999 : t.daysLeft;
  if (t.overdueBy > 0) return { txt: plural(t.overdueBy, 'day') + ' late', tone: 'bad' };
  const w = waitList(t);
  if (w.length) return { txt: 'Waits on: ' + waitWords(w), tone: d <= 3 ? 'warn' : 'mute', wait: 1 };
  if (isAppr(t) && t.status === 'Waiting') {
    const wd = t.statusDays || 0;
    if (wd > apprWait()) return { txt: 'Waiting ' + plural(wd, 'day'), tone: 'warn', lw: 1 };
    return { txt: 'With ' + firstName(t.owner || 'the approver') + ', ' + (d <= 3 ? dueWords2(d) : 'due ' + fds(t.currentDeadline)), tone: d <= 3 ? 'warn' : 'mute' };
  }
  if (d <= 3) return { txt: cap(dueWords2(d)) + (t.status === 'In progress' ? ', in progress' : ''), tone: 'warn' };
  if (t.status === 'Delayed' && t.revisedDue) return { txt: 'Moved to ' + fds(t.revisedDue), tone: 'mute' };
  return { txt: t.status === 'In progress' ? 'In progress' : 'Not started', tone: 'mute' };
}
// late, blocked, sent back or an approval waiting too long: what puts a goal at risk
const troubled = t => !t.done && !t.cancelled && (t.overdueBy > 0 || t.status === 'Blocked' || t.status === 'Sent back' || (isAppr(t) && t.status === 'Waiting' && (t.statusDays || 0) > apprWait()));

// ---- the sentences: written by the system from the Sheet, never typed
// The open work downstream of a task, and the other states it sits in
function heldBy(t) {
  const seen = {}; let stack = (t.dependents || []).slice();
  while (stack.length) { const id = stack.pop(); if (seen[id]) continue; seen[id] = 1; const x = M.t[id]; if (x) stack = stack.concat(x.dependents || []); }
  return Object.keys(seen).map(id => M.t[id]).filter(x => x && !x.done && !x.cancelled);
}
function whoFor(g, p, t) {
  const L0 = p.lanes, st = L0.filter(s => inLane(t, s));
  if (!st.length || (st.length === L0.length && L0.length > 1)) return { names: L0.length > 1 ? 'All ' + placeWord(g, L0.length) : placeName(L0[0]), lanes: L0 };
  return { names: andList(st.map(placeName)), lanes: st };
}
function problems(g, p) {
  const out = [], aw = apprWait(), hit = {};
  p.all.forEach(t => {
    if (t.done) return;
    const w = whoFor(g, p, t), S0 = '<b>' + esc(w.names) + '</b>', who = t.owner ? ' (' + esc(t.owner) + ').' : '.', nm = esc(short(t.title));
    const tg = w.lanes.map(s => laneTarget(g, s)).filter(Boolean).sort()[0] || g.target;
    let rank = 0, html = '', words = '';
    const reason = String(t.delayReason || '').replace(/^Sent back by [^:]*: ?/, '').replace(/\.$/, '').trim();
    const tail = (reason ? ' ' + esc(reason) : '') + (t.owner ? ' (' + esc(t.owner) + ')' : '') + (reason || t.owner ? '.' : '');
    if (t.status === 'Blocked') { rank = 3e6; html = S0 + ': ' + nm + ' is blocked' + (reason ? '.' : '') + tail + (reason || t.owner ? '' : '.'); words = 'blocked'; }
    else if (t.status === 'Sent back') { rank = 2e6; html = S0 + ': ' + nm + ' was sent back' + (reason ? '.' : '') + tail + (reason || t.owner ? '' : '.'); words = 'sent back'; }
    else if (t.overdueBy > 0) { const Lt = '<em class="xl">' + plural(t.overdueBy, 'day') + ' late</em>'; rank = 1e6 + t.overdueBy; html = isAppr(t) ? S0 + ' is waiting for ' + nm + ', ' + Lt + who : S0 + ': ' + nm + ' is ' + Lt + who; words = plural(t.overdueBy, 'day') + ' late'; }
    else if (isAppr(t) && t.status === 'Waiting' && (t.statusDays || 0) > aw) { rank = 5e5 + t.statusDays; html = S0 + ' has waited <em class="xw">' + plural(t.statusDays, 'day') + '</em> for ' + nm + who; words = 'waiting ' + plural(t.statusDays, 'day'); }
    else if (tg && t.currentDeadline && t.currentDeadline > tg) { rank = 8e5; html = S0 + ': ' + nm + ' is due ' + fds(t.currentDeadline) + ', after the ' + fds(tg) + ' target' + who; words = 'due after the target'; }
    if (!html) return;
    const h = heldBy(t).filter(x => x.goal === g.id);
    if (h.length) {
      const others = uniq([].concat.apply([], h.map(x => x.statesEff || []))).filter(s => w.lanes.indexOf(s) < 0);
      html += w.lanes.length === 1 && w.lanes[0] === 'Head office' && others.length ? ' It holds up ' + plural(others.length, 'state') + '.' : ' It holds up ' + plural(h.length, 'task') + '.';
    }
    if (t.milestone) hit[t.milestone] = 1;
    out.push({ rank, html, lanes: w.lanes, t, words, tone: worst(w.lanes.map(s => p.sh[s] || 'ok')) });
  });
  // an item that cannot start until an item already written is done gets no sentence: that sentence's "It holds up" covers it
  const held = {}; out.forEach(x => heldBy(x.t).forEach(y => { held[y.id] = 1; }));
  for (let i = out.length - 1; i >= 0; i--) if (held[out[i].t.id]) out.splice(i, 1);
  // a step that is late with no late task inside says so too, so "At risk" always has a reason
  p.info.forEach((x, k) => {
    const m = x.m; if (x.done || !m.late || hit[m.id]) return;
    const S0 = '<b>Step ' + (k + 1) + ', ' + esc(m.title) + '</b>', past = m.due && dn(m.due) < 0;
    const html = past ? S0 + ' was due ' + fds(m.due) + (x.tasks.length ? ' and is <em class="xl">' + plural(-dn(m.due), 'day') + ' late</em>.' : ' and has no tasks yet.') : S0 + ' is due ' + fds(m.due) + ', but its work runs to ' + fds(m.forecast) + '.';
    // only the places still working in that step (or every place, when the step has no tasks yet)
    const lanes = p.lanes.filter(s => p.applies(x, s) && (!x.tasks.length || x.tasks.some(t => !t.done && inLane(t, s))));
    if (!lanes.length) return;
    out.push({ rank: 7e5 + (past ? -dn(m.due) : 0), html, lanes, words: past ? 'step late' : 'step runs late', tone: worst(lanes.map(s => p.sh[s] || 'ok')), step: k });
  });
  out.sort((a, b) => b.rank - a.rank);
  // one sentence per troubled place first, worst first; a second one for the same place only after every place has one
  const seen = {}, first = [], rest = [];
  out.forEach(x => { if (x.lanes.some(s => !seen[s])) { x.lanes.forEach(s => { seen[s] = 1; }); first.push(x); } else rest.push(x); });
  return first.concat(rest);
}
const SHP = (h, s) => {
  s = s || 8; const a = 'class="shp hs ' + h + '" aria-hidden="true"';
  if (h === 'warn') return '<svg ' + a + ' width="' + (s + 2) + '" height="' + s + '" viewBox="0 0 10 8.6"><path d="M5 0 10 8.6H0Z" fill="currentColor"/></svg>';
  if (h === 'bad') return '<svg ' + a + ' width="' + s + '" height="' + s + '" viewBox="0 0 8 8"><rect width="8" height="8" rx="1.2" fill="currentColor"/></svg>';
  return '<svg ' + a + ' width="' + s + '" height="' + s + '" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="currentColor"/></svg>';
};
const sent = (x, cls) => '<p class="' + (cls || 'snt') + '">' + SHP(x.tone === 'ok' ? 'warn' : x.tone, 9) + '<span>' + x.html + '</span></p>';
const pill = t => '<span class="pill ' + t + '">' + SHP(t, 8) + HL[t][0] + '</span>';
const gpill = (g, p) => g.state === 'Active' ? pill(p.tone) : '<span class="badge">' + esc(g.state) + '</span>';

// plain words for screen readers and for the band's spoken label
function spoken(g, p, pr) {
  const N = NS(p), lanes = p.lanes, parts = [g.title + '.', (g.state === 'Active' ? HL[p.tone][0] : g.state) + '.'];
  if (!N) parts.push('No steps yet.');
  else {
    parts.push('Step ' + stepNo(p) + ' of ' + N + ', ' + p.info[stepNo(p) - 1].m.title + '.');
    const at = (ss, k) => k >= N ? (ss.length > 1 ? ' have' : ' has') + ' finished every step' : (ss.length > 1 ? ' are' : ' is') + ' on step ' + (k + 1);
    const by = {}; stOrd(g, p).forEach(s => { (by[p.pos[s]] = by[p.pos[s]] || []).push(s); });
    Object.keys(by).map(Number).sort((a, b) => a - b).forEach(k => {
      const ss = by[k], bad = ss.filter(s => (p.sh[s] || 'ok') !== 'ok'), ok = ss.filter(s => (p.sh[s] || 'ok') === 'ok');
      bad.forEach(s => parts.push(placeName(s) + at([s], k) + ', ' + lc(HL[p.sh[s]][0]) + '.'));
      if (ok.length) parts.push(andList(ok.map(placeName)) + at(ok, k) + '.');
    });
  }
  pr.slice(0, 2).forEach(x => parts.push(plain(x.html)));
  if (pr.length > 2) parts.push('And ' + (pr.length - 2) + ' more.');
  if (g.target) parts.push('Target ' + fds(g.target) + ', ' + (dn(g.target) < 0 ? plural(-dn(g.target), 'day') + ' over target' : plural(dn(g.target), 'day') + ' left') + '.');
  return parts.join(' ');
}
// the open task a state is busy with: the worst first, then the earliest
function curTask(g, s) {
  const o = PI(g).all.filter(t => !t.done && inLane(t, s)).map(t => ({ t, s: ts(t) }));
  o.sort((a, b) => RANK[b.s.tone] - RANK[a.s.tone] || ((a.t.currentDeadline || '9') < (b.t.currentDeadline || '9') ? -1 : 1));
  return o[0];
}
function stepTag(t) {
  if (!t.milestone) return '';
  const p = PI(M.g[t.goal] || { id: t.goal }), k = p.info.findIndex(x => x.m.id === t.milestone);
  return k < 0 ? '' : '<span class="stag"><i>' + (k + 1) + '</i>' + esc(p.info[k].m.title) + '</span>';
}
const stagM = t => { const s = M.g[t.goal] ? stepTag(t) : ''; return s ? '<span class="sep"> · </span>' + s : ''; };
// where a task sits: its states (in full, so Haryana never reads as the HR team), then its goal
function where(t, withGoal) {
  const g = M.g[t.goal]; if (!g) return '';
  const lanes = lanesOf(g), st = lanes.length > 1 ? (t.states && t.states.length ? t.states.join(', ') : 'All ' + placeWord(g, lanes.length)) : '';
  return [st, withGoal ? g.title : ''].filter(Boolean).join(' · ');
}

// ---- what needs action, and the headline counts
const actGoal = g => g && g.state === 'Active';
function kinds(t, s) {
  const k = [], d = t.daysLeft === null ? 999 : t.daysLeft;
  if (s.tone === 'bad' && !folded(t)) k.push('late');
  if (s.tone !== 'bad' && !s.wait && d <= 3) k.push('soon');
  if (isAppr(t) && (t.status === 'Waiting' || waitList(t).some(x => isAppr(x)))) k.push('appr');
  return k;
}
function actionItems(kind, gid) {
  const out = [];
  D.tasks.forEach(t => {
    if (t.done || t.cancelled || !actGoal(M.g[t.goal]) || (gid && t.goal !== gid)) return;
    const s = ts(t), d = t.daysLeft === null ? 999 : t.daysLeft;
    if (kind) { if (kinds(t, s).indexOf(kind) >= 0) out.push({ t, s, d }); return; }
    if (s.wait || folded(t)) return; // shown as "Holding up" under the item it waits on
    if (s.tone === 'bad' || d <= 3 || troubled(t)) out.push({ t, s, d });
  });
  return out;
}
function counts(list) {
  const c = { late: 0, soon: 0, appr: 0 };
  D.tasks.forEach(t => { if (t.done || t.cancelled || !actGoal(M.g[t.goal]) || (list && list.indexOf(t.goal) < 0)) return; kinds(t, ts(t)).forEach(k => c[k]++); });
  return c;
}
// Home's goals: worst first, then the fewest days left
function homeGoals() {
  return D.goals.filter(g => g.state === 'Active').sort((a, b) => RANK[PI(b).tone] - RANK[PI(a).tone] || ((a.target || '9') < (b.target || '9') ? -1 : (a.target || '9') > (b.target || '9') ? 1 : 0));
}
