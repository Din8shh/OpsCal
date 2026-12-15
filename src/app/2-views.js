
// ================================================================ derived
const active = () => D.goals.filter(g => g.state === 'Active').sort((a, b) => a.target < b.target ? -1 : a.target > b.target ? 1 : 0);
const isActive = id => M.g[id] && M.g[id].state === 'Active';
const tone = h => ({ 'On track': 'ok', 'At risk': 'warn', 'Off track': 'bad', Achieved: 'done', Done: 'ok', Late: 'bad' })[h] || 'mute';
const stTone = s => ({ 'Not started': 'mute', 'In progress': 'done', Waiting: 'done', Delayed: 'warn', 'Sent back': 'warn', Blocked: 'bad', Done: 'ok', Approved: 'ok', Cancelled: 'mute' })[s] || 'mute';
const timePct = g => L.timeUsed(g, S.today);
function gv(g) { const st = S.stateSel[g.id]; if (!st || !g.byState || !g.byState[st]) return g; const o = Object.assign({}, g, g.byState[st]); if (g.state !== 'Active') o.health = g.state; return o; }
function say(g) {
  if (g.state === 'Achieved') return { ic: 'check', t: 'Achieved' };
  if (g.state !== 'Active') return { ic: 'clock', t: g.state };
  if (g.health === 'Off track') return { ic: 'alert', t: g.daysLeft < 0 ? 'Target passed ' + plural(-g.daysLeft, 'day') + ' ago' : g.daysToSpare < 0 ? 'Forecast ' + plural(-g.daysToSpare, 'day') + ' late' : 'Off track' };
  if (g.health === 'At risk') { const lm = g.holdup ? null : lateMs(g); return { ic: 'alert', t: g.holdup ? g.holdup + ': ' + String(g.holdupWhy || '').toLowerCase() : lm ? lm.m.title + ' ' + lm.why : 'Some work is slipping' }; }
  if (!g.total) return { ic: 'plus', t: 'No tasks yet. Plan it next' };
  return { ic: 'check', t: g.daysToSpare > 0 ? plural(g.daysToSpare, 'day') + ' to spare' : 'Right on time' };
}
// At risk with nothing overdue or blocked means a milestone is late: say which one and what pushes it out
function lateMs(g) {
  const st = S.stateSel[g.id];
  const m = D.milestones.filter(x => x.goal === g.id && x.late && (!st || !x.statesEff || x.statesEff.indexOf(st) >= 0)).sort(byKey(x => x.due || '9'))[0];
  return m ? { m, why: msLateWhy(m) } : null;
}
// here = said under the milestone itself, so it need not repeat its name and date
function msLateWhy(m, here) {
  const open = D.tasks.filter(t => t.milestone === m.id && !t.done && !t.cancelled).sort(byKey(t => t.currentDeadline || ''));
  const last = open[open.length - 1];
  if (last && m.forecast > m.due) return here ? last.title + ' is due ' + fmt(last.currentDeadline) + ', after this milestone\'s date' : 'finishes after its date (' + fmt(m.due) + '): ' + last.title + ' is due ' + fmt(last.currentDeadline);
  if (!m.total) return here ? 'its date has passed and it has no tasks yet' : 'was due ' + fmt(m.due) + ' and has no tasks yet';
  return here ? 'its date has passed' : 'was due ' + fmt(m.due) + ' and is not reached yet';
}
function chainOf(t) {
  if (t.type !== 'Approval') return null;
  let first = t, guard = 0;
  while (guard++ < 10) { const p = (first.dependsOn || []).map(id => M.t[id]).find(x => x && x.type === 'Approval' && x.milestone === first.milestone); if (!p) break; first = p; }
  const list = [first]; guard = 0;
  while (guard++ < 10) { const cur = list[list.length - 1]; const n = D.tasks.find(x => x.type === 'Approval' && x.milestone === cur.milestone && (x.dependsOn || []).indexOf(cur.id) >= 0 && list.indexOf(x) < 0); if (!n) break; list.push(n); }
  return list.length > 1 ? list : null;
}
// The request an approval chain waits on
function chainRequest(t) {
  const seen = {}; let stack = (t.dependsOn || []).slice();
  while (stack.length) { const x = M.t[stack.shift()]; if (!x || seen[x.id]) continue; seen[x.id] = 1; if (x.type !== 'Approval') return x; stack = stack.concat(x.dependsOn); }
  return null;
}
const attention = () => D.tasks.filter(t => t.attention && isActive(t.goal)).sort((a, b) => a.attention.rank - b.attention.rank || (a.currentDeadline < b.currentDeadline ? -1 : 1));
const allStates = () => { const st = (S.base.settings || {}).states; return L.list(st).length ? L.list(st) : L.DEFAULT_STATES; };
const stateHead = st => S.base.people.find(p => p.state === st && p.active !== false);
const stateTag = s => '<span class="stag" title="' + esc(s) + '">' + esc(L.stateCode(s)) + '</span>';
function settings() {
  const st = S.base.settings || {};
  return { areas: st.areas && st.areas.length ? st.areas : ['Maintenance', 'Operations', 'HR', 'Finance', 'Compliance', 'Tech', 'Marketing'], teams: uniq((st.teams || []).concat(S.base.people.map(p => p.team))) };
}
function teamOrder() {
  const pref = ['Head office', 'Business Head', 'Finance', 'HR', 'Maintenance', 'Operations', 'Compliance', 'Tech', 'Marketing', 'Strategy'];
  const all = settings().teams;
  return pref.filter(x => all.indexOf(x) >= 0).concat(all.filter(x => pref.indexOf(x) < 0));
}
const roleList = () => uniq(S.base.people.map(p => p.role)).sort();
const lockTag = g => g.confidential ? ' <span class="lock" title="Confidential: only people with the edit passcode see it, and only after they turn on Show confidential">' + icon('lock', 11) + 'Confidential</span>' : '';
// File links: say what kind of file it is, and open it in a new tab
function linkKind(u) {
  u = String(u || '').toLowerCase();
  if (/docs\.google\.com\/spreadsheets/.test(u)) return 'Google Sheet';
  if (/docs\.google\.com\/document/.test(u)) return 'Google Doc';
  if (/docs\.google\.com\/presentation/.test(u)) return 'Google Slides';
  if (/\.xlsx?(\?|#|$)|\/:x:\/|excel|sharepoint\.com\/.*x(ls|lsx)/.test(u)) return 'Excel file';
  if (/sharepoint\.com|onedrive|1drv\.ms/.test(u)) return 'OneDrive file';
  if (/drive\.google\.com/.test(u)) return 'Drive file';
  return 'Link';
}
function fileLink(u, label) {
  if (!u || !/^https?:\/\//i.test(u)) return '';
  const k = linkKind(u);
  return '<a class="filelink" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" title="' + esc(k + ' (opens in a new tab)') + '">' + icon('file', 15) + '<span>' + esc(label || (k === 'Link' ? 'Open file' : 'Open ' + k)) + '</span></a>';
}

// ================================================================ the pace ring
function ring(g, size, opts) {
  opts = opts || {};
  const v = gv(g), tp = timePct(v), wp = v.state === 'Achieved' ? 100 : v.pct || 0, tn = tone(v.health);
  const prev = S.prev && S.prev[g.id];
  const a = (tp / 100) * Math.PI * 2 - Math.PI / 2, nx = 60 + 55 * Math.cos(a), ny = 60 + 55 * Math.sin(a);
  const center = opts.center === false ? '' : v.state !== 'Active' ? '<text x="60" y="68" font-size="26" font-weight="650">' + (v.state === 'Achieved' ? '✓' : '–') + '</text>'
    : v.daysLeft === null ? '' : v.daysLeft >= 0 ? '<text x="60" y="63" font-size="30" font-weight="650" letter-spacing="-1">' + v.daysLeft + '</text><text x="60" y="80" font-size="10.5" style="fill:var(--mute)">' + (v.daysLeft === 1 ? 'day left' : 'days left') + '</text>'
    : '<text x="60" y="63" font-size="28" font-weight="650">' + (-v.daysLeft) + '</text><text x="60" y="80" font-size="10.5" style="fill:var(--mute)">days over</text>';
  const label = g.title + ': ' + Math.round(wp) + '% of the work done, ' + Math.round(tp) + '% of the time used, ' + (v.health || v.state);
  return '<svg class="ring tone-' + tn + '" data-ring="' + esc(g.id) + '" width="' + size + '" height="' + size + '" viewBox="0 0 120 120" role="img" aria-label="' + esc(label) + '"' + (opts.vt ? ' style="view-transition-name:' + opts.vt + '"' : '') + '>' +
    '<g transform="rotate(-90 60 60)"><circle class="tt" cx="60" cy="60" r="55" stroke-width="3"/>' +
    '<circle class="tf" cx="60" cy="60" r="55" stroke-width="3" pathLength="100"' + (tp <= 0 && !prev ? ' opacity="0"' : '') + ' style="--p:' + (prev ? prev.t : tp).toFixed(1) + '"' + (prev ? ' data-to="' + tp.toFixed(1) + '"' : '') + '/>' +
    '<circle class="wt" cx="60" cy="60" r="43" stroke-width="12"/>' +
    '<circle class="wf" cx="60" cy="60" r="43" stroke-width="12" pathLength="100"' + (wp <= 0 && !prev ? ' opacity="0"' : '') + ' style="--p:' + (prev ? prev.w : wp).toFixed(1) + '"' + (prev ? ' data-to="' + wp.toFixed(1) + '"' : '') + '/></g>' +
    (tp > 0 && tp < 100 && opts.now !== false ? '<circle class="now" cx="' + nx.toFixed(1) + '" cy="' + ny.toFixed(1) + '" r="4"/>' : '') + center + '</svg>';
}
function snapPrev() { if (!D) return; S.prev = {}; D.goals.forEach(g => { const v = gv(g); S.prev[g.id] = { t: timePct(v), w: v.state === 'Achieved' ? 100 : v.pct || 0 }; }); }
function playPrev() {
  if (!S.prev) return; S.prev = null;
  const els = $$('[data-to]');
  requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(el => { el.style.setProperty('--p', el.dataset.to); el.removeAttribute('opacity'); el.removeAttribute('data-to'); })));
}

// ================================================================ routing and chrome
function parse() {
  let h = decodeURIComponent((location.hash || '#today').slice(1)).replace(/^\//, '');
  if (h.indexOf('goal-') === 0 && h.length > 5) return { name: 'goal', id: h.slice(5) };
  if (h.indexOf('goal/') === 0) return { name: 'goal', id: h.split('/')[1] }; // links from the earlier design
  if (h === 'tasks') h = 'work';
  if (['work', 'calendar', 'people', 'you', 'install'].indexOf(h) >= 0) return { name: h };
  return { name: 'today' };
}
function dock() {
  const r = S.route;
  $('#dock').innerHTML = active().map((g, i) => {
    const v = gv(g);
    return '<a class="chip' + (r.name === 'goal' && r.id === g.id ? ' on' : '') + '" href="#goal-' + esc(g.id) + '" title="' + esc(g.title + ' · ' + v.health) + '"' + (r.name === 'goal' && r.id === g.id ? ' aria-current="page"' : '') + '>' + ring(g, 26, { center: false, now: false }) +
      '<span>' + esc(g.title) + (g.confidential ? ' ' + icon('lock', 12) : '') + '</span><b class="num">' + (v.daysLeft === null ? '' : v.daysLeft >= 0 ? v.daysLeft + 'd' : '+' + (-v.daysLeft) + 'd') + '</b>' + (i < 9 ? '<span class="k" aria-hidden="true">' + (i + 1) + '</span>' : '') + '</a>';
  }).join('') + '<button class="chip" type="button" data-act="plan">' + icon('plus', 16) + '<span>New goal</span></button>';
  $$('#nav a').forEach(a => { const on = a.dataset.r === r.name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const n = S.base.goals.filter(g => L.yes(g.confidential) && (g.state || 'Active') === 'Active').length;
  const cb = $('#confBtn');
  cb.hidden = !n && !S.showConf; cb.setAttribute('aria-pressed', S.showConf ? 'true' : 'false');
  cb.innerHTML = icon(S.showConf ? 'eye' : 'lock', 16) + '<span class="bt">' + (S.showConf ? 'Showing confidential' : 'Show ' + n + ' confidential') + '</span>';
  cb.setAttribute('aria-label', S.showConf ? 'Hide confidential goals' : 'Show confidential goals'); cb.title = S.showConf ? 'Turn this off before sharing your screen' : 'Confidential goals are hidden until you show them';
}
function syncPill() {
  const el = $('#sync'); if (!el) return;
  el.className = 'sync' + (S.saving ? ' busy' : DEMO ? ' demo' : S.offline ? ' off' : '');
  el.innerHTML = S.saving ? '<i></i><span>Saving…</span>' : DEMO ? '<i></i><span>Sample data</span>' : S.offline ? '<i></i><span>Offline</span>' : S.base ? '<i></i><span>Saved</span>' : '';
  netbar();
  el.title = S.saving ? 'Saving your change to the Google Sheet' : DEMO ? 'Changes stay in this tab' : S.offline ? 'Could not reach the Sheet. Showing the last copy on this device.' : 'Everything is saved in the Google Sheet';
}
function fyLabel(d) { const y = +String(d).slice(0, 4), m = +String(d).slice(5, 7), a = m >= 4 ? y : y - 1; return 'FY ' + a + '-' + String(a + 1).slice(2); }
function footer() {
  const f = $('#foot'); if (!S.base) { f.innerHTML = ''; return; }
  const ago = S.loadedAt ? Math.floor((new Date() - S.loadedAt) / 60000) : 0;
  f.innerHTML = '<span>' + fyLabel(S.today) + ' · as of ' + esc(fmtL(S.today)) + (DEMO ? ' · sample data, changes stay in this tab' : ' · checked with the Sheet ' + (ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : 'over an hour ago')) + '</span>' +
    (DEMO ? '<button type="button" data-act="reset">Reset the sample data</button>' : '<button type="button" data-act="refresh">Refresh now</button>') +
    (!DEMO && S.passcode ? '<button type="button" data-act="lock">Lock editing on this device</button>' : '') +
    (S.who ? '<span>Saving as ' + esc(S.who) + '</span>' : '') + (standalone() ? '' : '<a href="#install">Install Pace</a>');
}
// Redraw without losing what someone is typing or where the cursor is
function keepInputs(root, fn) {
  const ae = document.activeElement, vals = {};
  $$('input[id],textarea[id],select[id]', root).forEach(el => { vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const focus = ae && ae.id && root.contains(ae) ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null;
  fn();
  for (const id in vals) { const el = document.getElementById(id); if (el && root.contains(el)) { if (el.type === 'checkbox') el.checked = vals[id]; else if (el.value !== vals[id]) el.value = vals[id]; } }
  if (focus) { const el = document.getElementById(focus.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(focus.s, focus.e); } catch (x) {} } }
}
function render(intro) {
  if (!D) return;
  S.route = parse();
  const app = $('#app');
  app.classList.remove('intro');
  const v = { today: viewToday, goal: viewGoal, work: viewWork, calendar: viewHorizon, people: viewPeople, you: viewYou, install: viewInstall }[S.route.name];
  keepInputs(app, () => {
    try { app.innerHTML = v(); }
    catch (e) { console.error(e); app.innerHTML = '<div class="card empty"><h3>Something went wrong on this page</h3><p>' + esc(e.message) + '</p><div class="acts"><a class="btn" href="#today">Go to Today</a></div></div>'; }
  });
  if (intro && !reduced) { void app.offsetWidth; app.classList.add('intro'); }
  document.body.classList.remove('gated');
  dock(); syncPill(); footer(); phoneChrome();
  document.title = (S.route.name === 'goal' && M.g[S.route.id] ? M.g[S.route.id].title + ' · ' : '') + 'Pace · Goal Tracker';
  playPrev();
}
function refresh() { render(false); if (S.sheet) renderSheet(); }
function navigate() {
  const next = parse();
  const go = () => { render(true); window.scrollTo(0, 0); };
  if (S.route.name === 'goal') S.lastGoal = S.route.id;
  if (document.startViewTransition && !reduced) {
    if (next.name === 'goal') { const r = $('main [data-ring="' + CSS.escape(next.id) + '"]'); if (r) r.style.viewTransitionName = 'hero-ring'; }
    const vt = document.startViewTransition(go);
    // a second tap while one is running skips the first: that is fine, so keep it out of the console
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p => p && p.catch(() => {}));
  } else go();
}

// ================================================================ Today
function brief(goals) {
  const off = goals.filter(g => g.health === 'Off track'), risk = goals.filter(g => g.health === 'At risk');
  const need = off.length + risk.length;
  const head = !goals.length ? 'No goals in motion yet.' : need ? word(need) + ' goal' + (need === 1 ? ' needs' : 's need') + ' you today.' : 'Every goal is on pace.';
  const lines = off.map(g => '<b>' + esc(g.title) + '</b> ' + (g.daysLeft < 0 ? 'is past its target by ' + plural(-g.daysLeft, 'day') : g.daysToSpare < 0 ? 'is forecast ' + plural(-g.daysToSpare, 'day') + ' late' : 'is off track') + '.')
    .concat(risk.map(g => { const lm = g.holdup ? null : lateMs(g); return '<b>' + esc(g.title) + '</b> ' + (g.holdup ? 'is held up by ' + esc(g.holdup.toLowerCase()) : lm ? 'has a late milestone: ' + esc(lm.m.title) + ' ' + esc(lm.why) : 'has work slipping') + '.'; }));
  const others = goals.length - need;
  if (need && others > 0) lines.push(word(others) + ' other' + (others === 1 ? ' is' : 's are') + ' on pace.');
  if (!goals.length) lines.push('Start from the finish line: name the outcome and its date, then plan backwards.');
  return { head, lines };
}
function viewToday() {
  const goals = active(), att = attention(), d = S.today, p = P(d), b = brief(goals);
  const cards = goals.map((g, i) => {
    const v = gv(g), s = say(v);
    return '<a class="card gcard tone-' + tone(v.health) + '" href="#goal-' + esc(g.id) + '" style="--i:' + i + '">' +
      ring(g, 132, { vt: S.lastGoal === g.id ? 'hero-ring' : '' }) +
      '<h3>' + esc(g.title) + lockTag(g) + '</h3>' +
      '<div class="say">' + icon(s.ic, 15) + '<span>' + esc(s.t) + '</span></div>' + who(g.owner, 22) + '</a>';
  }).join('') + '<button type="button" class="card gcard rise newcard" data-act="plan" style="--i:' + goals.length + '">' +
    '<span class="nc">' + icon('plus', 34) + '</span><b>Plan a new goal</b><span>Start from the finish line</span></button>';
  const past = D.goals.filter(g => g.state !== 'Active');
  const hero = '<section class="hero"><div class="eyebrow">' + DAYF[dow(d)] + ', ' + p.d + ' ' + MONTH[p.m - 1] + '</div><h1>' + esc(b.head) + '</h1><p class="lede">' + b.lines.join(' ') + '</p></section>';
  const goalsH = '<div class="sec"><h2>Goals, nearest finish first</h2><span class="aside wide">Outer ring is time used, inner ring is work done</span></div><div class="goals">' + cards + '</div>';
  const nudgeH = '<section><div class="sec"><h2>Who to nudge</h2><span class="aside">' + plural(att.length, 'item') + ' waiting on someone</span></div>' + chase(att) + '</section>';
  const feedH = '<section><div class="sec"><h2>Latest from the team</h2><a class="aside" href="#work">All work</a></div><div class="card feed rise">' + feed(D.updates.filter(u => !u.goal || isActive(u.goal)).slice(0, 6), true) + '</div></section>';
  const pastH = past.length ? '<div class="sec"><h2>Achieved, paused or dropped</h2><span class="aside">' + plural(past.length, 'goal') + '</span></div><div class="pastg">' +
    past.map(g => '<a class="card" href="#goal-' + esc(g.id) + '">' + ring(g, 36, { center: false, now: false }) + '<span style="flex:1"><b style="display:block;color:var(--ink)">' + esc(g.title) + lockTag(g) + '</b><span>' + esc(g.state) + ' · target ' + esc(fmtL(g.target)) + '</span></span></a>').join('') + '</div>' : '';
  // On a phone: the goals slide sideways, then who to nudge, the week and the latest news, one under another
  if (phone()) return hero + goalsH + nudgeH + '<div class="sec"><h2>The next seven days</h2><a class="aside" href="#calendar">Horizon</a></div>' + weekPhone() + feedH + pastH;
  return hero + goalsH + ribbon(goals) + '<div class="two">' + nudgeH + feedH + '</div>' +
    '<div class="sec"><h2>The next seven days</h2><a class="aside" href="#calendar">Open the horizon</a></div>' + week() + pastH;
}
function ribbon(goals) {
  if (!goals.length) return '';
  const end = goals.reduce((m, g) => g.target > m ? g.target : m, S.today), span = Math.max(1, L.diff(end, S.today));
  const pins = goals.map((g, i) => ({ g, x: 4 + clamp(L.diff(g.target, S.today), 0, span) / span * 92, i }));
  return '<div class="ribbon rise" role="img" aria-label="Countdown to each goal\'s target date"><div class="ln"></div>' +
    '<div class="pin today dn first" style="left:4%"><span class="dot"></span><span class="lab"><b>Today</b>' + fmt(S.today) + '</span></div>' +
    pins.map(o => '<a class="pin ' + (o.i % 2 ? 'dn' : 'up') + (o.i === pins.length - 1 && o.x > 80 ? ' last' : '') + ' tone-' + tone(o.g.health) + '" style="left:' + o.x.toFixed(2) + '%" href="#goal-' + esc(o.g.id) + '"><span class="dot"></span><span class="lab"><b>' + esc(shortT(o.g.title)) + '</b>' + fmt(o.g.target) + '</span></a>').join('') + '</div>';
}
const shortT = t => t.length > 26 ? t.split(' ').slice(0, 3).join(' ') + '…' : t;
const attTone = t => t.attention.tone === 'red' ? 'bad' : t.attention.tone === 'amber' ? 'warn' : t.attention.tone === 'violet' ? 'done' : 'mute';
function chase(att) {
  if (!att.length) return '<div class="card" style="padding:28px;text-align:center"><b>Nobody to chase today.</b><p class="muted">Nothing is late, blocked or waiting too long.</p></div>';
  const by = {}; att.forEach(t => { (by[t.owner || ''] = by[t.owner || ''] || []).push(t); });
  return '<div class="card chase rise">' + Object.keys(by).map(n => {
    const p = S.base.people.find(x => x.person === n) || {};
    return '<div class="person">' + avatar(n || '?', 44) + '<div><div class="nm">' + esc(n || 'No owner') + '</div><div class="role">' + esc([p.role, p.team].filter(Boolean).join(' · ')) + '</div><ul>' +
      by[n].map(t => '<li><button type="button" data-open="' + esc(t.id) + '"><span class="tag tone-' + attTone(t) + '">' + esc(t.attention.badge) + '</span><span>' + esc(t.title) + '<span class="faint"> · ' + esc(M.g[t.goal].title) + '</span></span></button></li>').join('') +
      '</ul></div>' + (n ? '<button class="btn sm" type="button" data-nudge="' + esc(n) + '">' + icon('bell', 15) + 'Nudge</button>' : '') + '</div>';
  }).join('') + '</div>';
}
function feed(list, showGoal) {
  if (!list.length) return '<p class="muted" style="padding:18px 0">No updates yet. Notes and status changes will show here.</p>';
  return list.map(u => '<div class="fi">' + avatar(u.who || '?', 32) + '<div><div class="t"><b>' + esc(u.who || 'Someone') + '</b> ' + esc(u.text) + '</div><div class="w">' + esc(when(u.at)) +
    (showGoal && M.g[u.goal] ? ' · <a href="#goal-' + esc(u.goal) + '">' + esc(M.g[u.goal].title) + '</a>' : '') + '</div></div></div>').join('');
}
function when(at) { at = String(at || ''); const d = at.slice(0, 10), t = at.slice(11, 16), n = d ? L.diff(S.today, d) : 99; return n === 0 ? 'Today' + (t ? ' ' + t : '') : n === 1 ? 'Yesterday' + (t ? ' ' + t : '') : n > 1 && n < 7 ? plural(n, 'day') + ' ago' : fmt(d); }
function eventsOn(d, st) {
  const ev = [], inSt = x => !st || (x.statesEff || []).indexOf(st) >= 0;
  active().forEach(g => { if (g.target === d) ev.push({ k: 'goal', t: g.title + ' target', g: g.id }); });
  D.milestones.forEach(m => { if (m.due === d && !m.done && isActive(m.goal) && inSt(m)) ev.push({ k: 'ms', t: m.title, g: m.goal }); });
  D.tasks.forEach(t => { if (!t.done && !t.cancelled && t.currentDeadline === d && isActive(t.goal) && inSt(t)) ev.push({ k: 'task', t: t.title, id: t.id, g: t.goal, a: t.type === 'Approval' }); });
  return ev;
}
const evBtn = e => e.id ? '<button class="ev' + (e.a ? ' ap' : '') + '" type="button" data-open="' + esc(e.id) + '"' + (e.a ? ' title="Approval, with ' + esc(M.t[e.id].owner || 'no approver yet') + '"' : '') + '>' + (e.a ? icon('approve', 12) + ' ' : '') + esc(e.t) + '</button>'
  : '<a class="ev ' + e.k + '" href="#goal-' + esc(e.g) + '">' + (e.k === 'goal' ? '⚑ ' : '◆ ') + esc(e.t) + '</a>';
function week() {
  let h = '';
  for (let i = 0; i < 7; i++) {
    const d = L.addDays(S.today, i), w = dow(d), ev = eventsOn(d);
    h += '<div class="day' + (i === 0 ? ' today' : w === 0 || w === 6 ? ' wknd' : '') + '"><div><div class="dn">' + (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAYN[w]) + '</div><div class="dd num">' + P(d).d + '</div></div>' +
      ev.map(evBtn).join('') + '</div>';
  }
  return '<div class="card week rise">' + h + '</div>';
}
// On a phone the week is a short list: only the days that have something due, and always today
function weekPhone() {
  let h = '', any = false;
  for (let i = 0; i < 7; i++) {
    const d = L.addDays(S.today, i), ev = eventsOn(d);
    if (!ev.length && i) continue;
    any = any || ev.length > 0;
    h += '<div class="pday' + (i === 0 ? ' today' : '') + '"><div class="pd"><b>' + (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAYF[dow(d)]) + '</b><span class="num">' + fmt(d) + '</span></div><div class="pev">' +
      (ev.length ? ev.map(evBtn).join('') : '<span class="faint">Nothing due today</span>') + '</div></div>';
  }
  return '<div class="card pweek rise">' + h + (any ? '' : '<p class="faint" style="margin:0;padding:4px 0 2px;font-size:14px">Nothing else is due this week.</p>') + '</div>';
}

// ================================================================ Goal
function viewGoal() {
  const g0 = M.g[S.route.id];
  if (!g0) {
    const hidden = S.base.goals.some(g => g.id === S.route.id);
    return '<a class="back" href="#today">' + icon('back', 16) + 'Today</a><div class="card empty" style="margin-top:20px"><h2>' + (hidden ? 'This goal is confidential' : 'This goal is hidden or gone') + '</h2><p>' + (hidden ? 'Turn on Show confidential at the top to see it. Turn it off again before sharing your screen.' : 'It may have been deleted, or it is confidential and you only have the view code.') + '</p>' +
      (hidden ? '<div class="acts"><button class="btn primary" type="button" data-act="conf">' + icon('eye', 15) + 'Show confidential goals</button></div>' : '') + '</div>';
  }
  if (S.stateSel[g0.id] && (g0.states || []).indexOf(S.stateSel[g0.id]) < 0) delete S.stateSel[g0.id];
  const g = gv(g0), st = S.stateSel[g0.id] || '', s = say(g), tn = tone(g.health);
  const ms = D.milestones.filter(m => m.goal === g0.id).sort(byKey(m => m.due || '9'));
  const inSt = x => !st || (x.statesEff || []).indexOf(st) >= 0;
  const tasks = D.tasks.filter(t => t.goal === g0.id && inSt(t));
  const hold = g.holdupId && M.t[g.holdupId];
  const ups = D.updates.filter(u => u.goal === g0.id), showAll = S.storyAll[g0.id];
  let h = '<a class="back" href="#today">' + icon('back', 16) + 'Today</a>' +
    '<section class="ghead">' + ring(g0, 176, { vt: 'hero-ring' }) + '<div><h1>' + esc(g0.title) + lockTag(g0) + (g0.priority === 'High' ? ' <span class="ptag">High priority</span>' : '') + '</h1>' +
    (g0.doneMeans ? '<p class="means">Done means <b>' + esc(g0.doneMeans) + '</b></p>' : '') +
    '<div class="meta">' + who(g0.owner, 24) + (g0.area ? '<span style="display:inline-flex;gap:6px;align-items:center">' + icon(g0.area, 16) + esc(g0.area) + '</span>' : '') +
    ((g0.states || []).length ? '<span>' + esc(g0.states.join(', ')) + '</span>' : '') + '<span>Target ' + esc(fmtL(g.target || g0.target)) + '</span>' + fileLink(g0.link) + '</div>' +
    '<div class="status tone-' + tn + '">' + icon(s.ic, 18) + esc(s.t) + '</div>' +
    '<div class="gacts"><button class="btn primary sm" type="button" data-act="addtask" data-goal="' + esc(g0.id) + '">' + icon('plus', 15) + 'Add task</button><button class="btn sm" type="button" data-act="addms" data-goal="' + esc(g0.id) + '">' + icon('flag', 15) + 'Add milestone</button><button class="btn sm" type="button" data-act="addchain" data-goal="' + esc(g0.id) + '">' + icon('approve', 15) + 'Approval chain</button><button class="btn sm" type="button" data-act="editgoal" data-id="' + esc(g0.id) + '">' + icon('edit', 15) + 'Edit goal</button></div></div></section>';
  if ((g0.states || []).length > 1) {
    h += '<div class="stabs" role="tablist" aria-label="States">' + [''].concat(g0.states).map(x => {
      const b = x ? g0.byState[x] : g0, sub = x ? fmt(g0.stateTargets[x]) : plural(g0.states.length, 'state');
      return '<button class="stab' + (st === x ? ' on' : '') + '" type="button" role="tab" aria-selected="' + (st === x) + '" data-state="' + esc(x) + '">' + '<span class="tone-' + tone(b.health) + '" style="width:10px;height:10px;border-radius:50%;background:var(--tone);margin-left:4px" aria-hidden="true"></span>' + esc(x || 'All states') + ' <span class="d">' + esc(sub) + '</span></button>';
    }).join('') + '</div>';
  }
  const loose = tasks.filter(t => !t.milestone || !M.m[t.milestone]);
  const chaptersH = ms.filter(inSt).map((m, i) => chapter(m, i, tasks.filter(t => t.milestone === m.id))).join('') +
    (loose.length ? chapter({ id: '', goal: g0.id, title: 'Not in a milestone', due: '' }, ms.length, loose) : '') +
    (!ms.length && !loose.length ? '<div class="card empty"><h3>Start at the finish line</h3><p>Add the last milestone first, then ask what must be true before it. Add the tasks behind each one.</p><div class="acts"><button class="btn primary" type="button" data-act="addms" data-goal="' + esc(g0.id) + '">' + icon('flag', 15) + 'Add the last milestone</button><button class="btn" type="button" data-act="addtask" data-goal="' + esc(g0.id) + '">Add a task</button></div></div>'
      : '<button class="btn" type="button" style="border-style:dashed" data-act="addms" data-goal="' + esc(g0.id) + '">' + icon('plus', 15) + 'Add milestone</button>');
  const storyH = '<aside class="card story"><h3>Story so far</h3><div class="feed">' + feed(showAll ? ups : ups.slice(0, 8), false) + '</div>' +
    (ups.length > 8 ? '<button class="linkb more" type="button" data-act="story" data-goal="' + esc(g0.id) + '">' + (showAll ? 'Show fewer' : 'Show all ' + ups.length + ' updates') + '</button>' : '') +
    '<form class="compose" data-form="update" data-goal="' + esc(g0.id) + '"><label class="lbl" for="upd" style="margin-top:0;display:block">Post an update for the team</label><textarea id="upd" name="text" placeholder="What changed? What is next?"></textarea><div class="r"><button class="btn sm primary" type="submit">Post</button></div></form></aside>';
  // On a phone: what is in the way comes first, then one of three views: the journey (top to bottom), the tasks, the story
  if (phone()) {
    const tab = S.gtab || 'journey', live = tasks.filter(t => !t.cancelled);
    if (hold) h += inWay(hold, g);
    h += '<div class="tabs3" role="tablist" aria-label="Goal view">' + [['journey', 'Journey', ''], ['tasks', 'Tasks', live.filter(t => t.done).length + '/' + live.length], ['story', 'Story', ups.length || '']].map(x =>
      '<button type="button" role="tab" data-gtab="' + x[0] + '" aria-selected="' + (tab === x[0]) + '"' + (tab === x[0] ? ' class="on"' : '') + '>' + x[1] + (x[2] !== '' ? ' <span class="c num">' + x[2] + '</span>' : '') + '</button>').join('') + '</div>';
    return h + (tab === 'tasks' ? '<div class="gtasks">' + chaptersH + '</div>' : tab === 'story' ? storyH : journeyV(g, ms.filter(inSt), tasks));
  }
  h += journey(g, ms.filter(inSt), tasks);
  if (hold) h += inWay(hold, g);
  h += '<div class="cols"><div>' + chaptersH + '</div>' + storyH + '</div>';
  return h;
}
function journey(g, ms, tasks) {
  const pts = [S.today, g.target, g.plannedFinish].concat(ms.map(m => m.due)).filter(Boolean);
  const s0 = g.start && g.start < S.today ? g.start : pts.reduce((a, b) => a < b ? a : b);
  const e0 = pts.reduce((a, b) => a > b ? a : b), span = Math.max(1, L.diff(e0, s0));
  const x = d => clamp(L.diff(d, s0) / span * 100, 0, 100);
  const tx = x(S.today), late = g.plannedFinish && g.target && g.plannedFinish > g.target;
  const hm = tasks ? journeyMarks(tasks, x, ms.map(m => x(m.due)).concat([tx])) : '';
  const info = g.state !== 'Active' ? esc(g.state) : late ? 'Forecast <b>' + fmt(g.plannedFinish) + '</b>, ' + plural(-g.daysToSpare, 'day') + ' after the target' : g.plannedFinish ? 'Forecast <b>' + fmt(g.plannedFinish) + '</b>' + (g.daysToSpare > 0 ? ', ' + plural(g.daysToSpare, 'day') + ' to spare' : ', right on the target') : 'No forecast yet';
  return '<section class="card journey"><div class="jh"><span>Started <b>' + (g.start ? fmt(g.start) : 'not yet') + '</b> · ' + Math.round(timePct(g)) + '% of the time used · ' + (g.doneCount || 0) + ' of ' + plural(g.total || 0, 'task') + ' done</span><span>' + info + '</span></div>' +
    '<div class="track" role="img" aria-label="Journey from start to target with milestones' + (hm ? ', open approvals and overdue work' : '') + '">' +
    '<div class="base"></div><div class="past" style="--w:' + tx.toFixed(2) + '%"></div>' +
    (late ? '<div class="late" style="left:' + x(g.target).toFixed(2) + '%;width:' + (x(g.plannedFinish) - x(g.target)).toFixed(2) + '%"></div>' : '') +
    ms.map((m, i) => '<button class="stn ' + (i % 2 || Math.abs(x(m.due) - x(g.target)) < 12 ? 'dn' : 'up') + (m.done ? ' done' : m.late ? ' bad' : m.atRisk ? ' warn' : '') + '" type="button" data-jump="ms-' + esc(m.id) + '" data-ms="' + esc(m.id) + '" style="left:' + x(m.due).toFixed(2) + '%;--i:' + i + '"><span class="o">' + (m.done ? icon('check', 13, ' stroke-width="2.6"') : '') + '</span><span class="l"><b>' + esc(m.title) + '</b><span>' + (m.done ? 'Done' : 'by ' + fmt(m.due)) + '</span></span></button>').join('') +
    '<div class="mark" style="left:' + tx.toFixed(2) + '%"><span class="ml">Today</span><span class="me"></span></div>' +
    (g.target ? '<div class="flag' + (x(g.target) > 85 ? ' right' : '') + '" style="left:' + x(g.target).toFixed(2) + '%">' + flagSvg + '<span class="fl">Target ' + fmt(g.target) + '</span></div>' : '') +
    (late ? '<div class="fore" style="left:' + x(g.plannedFinish).toFixed(2) + '%"><span>Forecast ' + fmt(g.plannedFinish) + '</span></div>' : '') + hm +
    '</div>' + (hm ? '<div class="hzkey jkey"><span><i class="k s2"></i>Milestone</span><span><i class="k hm ap"></i>Approval</span><span><i class="k hm od"></i>Overdue, with days late</span>' + (hm.indexOf('hm many') >= 0 ? '<span><i class="k hm many">2</i>More than one on the same day</span>' : '') + '</div>' : '') + '</section>';
}
function inWay(t, g) {
  const days = t.statusDays || 0, blocked = t.status === 'Blocked';
  const line = blocked ? (t.delayReason || 'Blocked') + (t.clearBy ? '. ' + t.clearBy + ' must clear it' : '') + (t.clearDate ? ', expected ' + fmt(t.clearDate) : '') + '.' : String((t.attention ? t.attention.why || t.attention.badge : t.lateText) || 'Running late').replace(/\.$/, '') + '.';
  return '<section class="card inway"><div class="ico">' + icon('alert', 26) + '</div><div><div class="faint" style="font-size:13px;font-weight:600;color:var(--bad-ink)">In the way' + (blocked ? ' · blocked ' + plural(days, 'day') : t.lateText ? ' · ' + esc(t.lateText.toLowerCase()) : '') + '</div><h3>' + esc(t.title) + '</h3><p>' + esc(line) + (t.escalatedTo ? ' Escalated to ' + esc(String(t.escalatedTo).replace(/\.$/, '')) + '.' : '') + (t.unblocks ? ' Holds up ' + plural(t.unblocks, 'task') + ' after it.' : '') + '</p></div>' +
    '<div class="acts">' + (t.owner ? '<button class="btn sm" type="button" data-nudge="' + esc(t.owner) + '">' + icon('bell', 15) + 'Nudge ' + esc(firstName(t.owner)) + '</button>' : '') + (blocked ? '<button class="btn sm primary" type="button" data-act="unblock" data-id="' + esc(t.id) + '">' + icon('check', 15) + 'Cleared</button>' : '<button class="btn sm primary" type="button" data-open="' + esc(t.id) + '">Open</button>') + '</div></section>';
}
function chapter(m, i, list) {
  const live = list.filter(t => !t.cancelled), done = live.filter(t => t.done).length, isDone = m.id && M.m[m.id] && M.m[m.id].done;
  const seen = {}, rows = [];
  list.slice().sort((a, b) => a.currentDeadline < b.currentDeadline ? -1 : 1).forEach(t => {
    if (seen[t.id]) return;
    const ch = chainOf(t);
    if (ch && ch.every(x => list.indexOf(x) >= 0)) { ch.forEach(x => { seen[x.id] = 1; }); rows.push(chainRow(ch)); }
    else { seen[t.id] = 1; rows.push(row(t)); }
  });
  const mm = m.id && M.m[m.id];
  return '<section class="card chap' + (isDone ? ' done' : '') + '" id="ms-' + esc(m.id) + '"><div class="ch"><span class="no">' + (isDone ? icon('check', 14, ' stroke-width="2.6"') : i + 1) + '</span><div><h3>' + esc(m.title) + '</h3>' + (m.due ? '<div class="by">' + (isDone ? 'Reached' : 'by ' + fmt(m.due) + ' · ' + dueWords(L.diff(m.due, S.today))) + (mm && mm.link ? ' · ' + fileLink(mm.link, 'File') : '') + '</div>' : '') + (mm && mm.late && !isDone ? '<div class="by tone-warn" style="color:var(--tone-ink)">' + icon('alert', 13) + ' Running late: ' + esc(msLateWhy(mm, true)) + '</div>' : '') + '</div>' +
    (m.id ? '<button class="icob" type="button" data-act="editms" data-ms="' + esc(m.id) + '" aria-label="Edit milestone ' + esc(m.title) + '" title="Edit milestone">' + icon('edit', 15) + '</button>' : '') +
    '<span class="pips" role="img" aria-label="' + done + ' of ' + live.length + ' done">' + live.map(t => '<i class="pip' + (t.done ? ' on' : t.lateText ? ' late' : '') + '"></i>').join('') + '</span>' +
    (m.id ? '<button class="addb" type="button" data-act="msbefore" data-ms="' + esc(m.id) + '" title="Add a milestone that has to land before this one">Add a step before</button>' : '') + '</div>' + rows.join('') +
    '<div class="addrow"><button type="button" data-act="addtask" data-goal="' + esc(m.goal) + '" data-ms="' + esc(m.id) + '">' + icon('plus', 15) + 'Task</button><button type="button" data-act="addtask" data-type="Approval" data-goal="' + esc(m.goal) + '" data-ms="' + esc(m.id) + '">' + icon('check', 15) + 'Approval</button><button type="button" data-act="addchain" data-goal="' + esc(m.goal) + '" data-ms="' + esc(m.id) + '">' + icon('approve', 15) + 'Approval chain</button></div></section>';
}
function sub(t) {
  if (t.cancelled) return '<div class="sub">Cancelled' + (t.delayReason ? ': ' + esc(t.delayReason) : '') + '</div>';
  if (t.done) return '<div class="sub">' + (t.type === 'Approval' ? 'Approved ' : 'Done ') + fmt(t.doneOn) + (t.delayedBy > 0 ? ' · ' + plural(t.delayedBy, 'day') + ' late' : '') + '</div>';
  if (t.status === 'Blocked') return '<div class="sub red">' + esc(t.delayReason || 'Blocked') + (t.escalatedTo ? ' · escalated to ' + esc(t.escalatedTo) : '') + '</div>';
  if (t.delayReason && /^Sent back by /.test(t.delayReason)) return '<div class="sub red">' + esc(t.delayReason) + '</div>';
  if (t.lateText) return '<div class="sub amber">' + esc(t.lateText) + (t.delayReason ? ': ' + esc(t.delayReason) : '') + '</div>';
  if (t.waitingOn.length) return '<div class="sub">After ' + esc(t.waitingOn.map(id => M.t[id] ? M.t[id].title : 'a confidential task').join(', ')) + '</div>';
  return '';
}
function checkBtn(t) {
  if (t.cancelled) return '<button class="check" type="button" data-open="' + esc(t.id) + '" aria-label="Cancelled: ' + esc(t.title) + '" style="border-style:dotted">' + icon('x', 12) + '</button>';
  const on = t.done, cls = 'check' + (on ? ' on' : '') + (t.type === 'Approval' ? ' appr' : '') + (t.status === 'Blocked' ? ' blocked' : '');
  const to = on ? (t.type === 'Approval' ? 'Waiting' : 'In progress') : (t.type === 'Approval' ? 'Approved' : 'Done');
  return '<button class="' + cls + '" type="button" data-set="' + esc(t.id) + '" data-to="' + to + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Mark not done: ' : (t.type === 'Approval' ? 'Mark approved: ' : 'Mark done: ')) + esc(t.title) + '">' + icon('check', 14, ' stroke-width="2.6"') + '</button>';
}
// On a phone the owner and date columns do not fit, so they go on a small line under the title
const mline = t => '<div class="mline">' + esc([t.owner || 'No owner', t.done || t.cancelled || !t.currentDeadline ? '' : 'due ' + fmt(t.currentDeadline)].filter(Boolean).join(' · ')) + '</div>';
function row(t, showGoal) {
  const g = M.g[t.goal], gg = g && (g.states || []).length > 1 && t.states.length ? t.states.map(stateTag).join('') : '';
  return '<div class="row' + (t.done ? ' isdone' : '') + '" data-row="' + esc(t.id) + '">' + checkBtn(t) + '<div><button class="tt" type="button" data-open="' + esc(t.id) + '">' + esc(t.title) + '</button>' + gg + sub(t) +
    (showGoal && g ? '<div class="gtag">' + ring(g, 16, { center: false, now: false }) + esc(g.title) + '</div>' : '') + (phone() ? mline(t) : '') + '</div>' + who(t.owner, 24) +
    '<span class="due num">' + esc(fmt(t.currentDeadline)) + '</span><button class="st tone-' + stTone(t.status) + '" type="button" data-menu="' + esc(t.id) + '" aria-label="Status: ' + esc(t.status) + '. Change status">' + esc(t.status) + '</button></div>';
}
function chainRow(ch) {
  const cur = ch.find(x => !x.done) || ch[ch.length - 1], idx = ch.indexOf(cur), all = ch.every(x => x.done);
  const common = ch.map(x => x.title.split(':')[1]).filter(Boolean);
  const title = common.length === ch.length && common.every(c => c === common[0]) ? 'Approvals:' + common[0] : 'Approval chain';
  return '<div class="row' + (all ? ' isdone' : '') + '" data-row="' + esc(cur.id) + '">' + checkBtn(cur) + '<div><button class="tt" type="button" data-open="' + esc(cur.id) + '">' + esc(title) + '</button>' +
    '<div class="sub' + (cur.status === 'Sent back' ? ' red' : cur.lateText && !all ? ' amber' : '') + '">' + (all ? 'All ' + ch.length + ' sign-offs done' : 'Step ' + (idx + 1) + ' of ' + ch.length + ', with ' + esc(cur.owner || 'no one yet') + (cur.status === 'Sent back' ? ' · sent back' : cur.lateText ? ' · ' + esc(cur.lateText) : '')) + '</div>' +
    '<div class="chain">' + ch.map((x, i) => (i ? '<i aria-hidden="true"></i>' : '') + '<button class="n' + (x.done ? ' ok' : x === cur && cur.status === 'Waiting' ? ' now' : '') + '" type="button" data-open="' + esc(x.id) + '" style="border:0;cursor:pointer" title="' + esc(x.title + ' · ' + x.status) + '">' + esc(x.title.split(' approval')[0] || x.team || x.owner) + '</button>').join('') + '</div></div>' +
    who(cur.owner, 24) + '<span class="due num">' + esc(fmt(cur.currentDeadline)) + '</span><button class="st tone-' + stTone(cur.status) + '" type="button" data-menu="' + esc(cur.id) + '" aria-label="Status: ' + esc(cur.status) + '. Change status">' + esc(cur.status) + '</button></div>';
}
