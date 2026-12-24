// ================================================================ derived
const active = () => D.goals.filter(g => g.state === 'Active').sort((a, b) => a.target < b.target ? -1 : a.target > b.target ? 1 : 0);
const isActive = id => M.g[id] && M.g[id].state === 'Active';
const tone = h => ({ 'On track': 'ok', 'At risk': 'warn', 'Off track': 'bad', Achieved: 'done', Done: 'ok', Late: 'bad' })[h] || 'mute';
const stTone = s => ({ 'Not started': 'mute', 'In progress': 'done', Waiting: 'done', Delayed: 'warn', 'Sent back': 'warn', Blocked: 'bad', Done: 'ok', Approved: 'ok', Cancelled: 'mute' })[s] || 'mute';
// The request an approval chain waits on
function chainRequest(t) {
  const seen = {}; let stack = (t.dependsOn || []).slice();
  while (stack.length) { const x = M.t[stack.shift()]; if (!x || seen[x.id]) continue; seen[x.id] = 1; if (x.type !== 'Approval') return x; stack = stack.concat(x.dependsOn); }
  return null;
}
const attention = () => D.tasks.filter(t => t.attention && isActive(t.goal)).sort((a, b) => a.attention.rank - b.attention.rank || (a.currentDeadline < b.currentDeadline ? -1 : 1));
const allStates = () => { const st = (S.base.settings || {}).states; return L.list(st).length ? L.list(st) : L.DEFAULT_STATES; };
const stateHead = st => S.base.people.find(p => p.state === st && p.active !== false);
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
const LOCK = '<svg class="lock" width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-label="Confidential" role="img"><rect x="2.5" y="6" width="9" height="6.5" rx="1.5"/><path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6"/></svg>';
const lockTag = g => g.confidential ? ' <span class="lockt" title="Confidential: only people with the edit passcode see it, and only after they turn on Show confidential">' + LOCK + '</span>' : '';
// the goal's name with its lock kept on the same line as the last word
const nmL = g => { if (!g.confidential) return nb(g.title); const w = String(g.title).split(' '), l = w.pop(); return nb(w.join(' ')) + (w.length ? ' ' : '') + '<span class="nw0">' + nb(l) + LOCK + '</span>'; };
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
function feed(list, showGoal) {
  if (!list.length) return '<p class="clear">No updates yet. Notes and status changes will show here.</p>';
  return list.map(u => '<div class="upd">' + avatar(u.who || '?', 30) + '<div><b>' + esc(u.who || 'Someone') + '</b> <span class="m num">' + esc(when(u.at)) +
    (showGoal && M.g[u.goal] ? ' · <a href="#goal-' + esc(u.goal) + '">' + nb(M.g[u.goal].title) + '</a>' : '') + '</span><p>' + esc(u.text) + '</p></div></div>').join('');
}
function when(at) { at = String(at || ''); const d = at.slice(0, 10), t = at.slice(11, 16), n = d ? L.diff(S.today, d) : 99; return n === 0 ? 'Today' + (t ? ' ' + t : '') : n === 1 ? 'Yesterday' + (t ? ' ' + t : '') : n > 1 && n < 7 ? plural(n, 'day') + ' ago' : fmt(d); }
// The rings and their animations were retired with the step design (v10). Kept as no-ops so saving code can call them.
function snapPrev() {}
function playPrev() {}

const TICK = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.3 4.9 8.6 9.5 3.6"/></svg>';
const FLAG = '<svg width="10" height="12" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 17V1.5"/><path d="M2 2h10.5l-2.5 3.5L12.5 9H2"/></svg>';
const BACK = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5 4.5 7 9 11.5"/></svg>';

// ================================================================ routing and the shell
// #home, #goals, #work, #people, #you, #install, #goal-G-01 and #goal-G-01/AP (opened at a state)
function parse() {
  let h = decodeURIComponent((location.hash || '#home').slice(1)).replace(/^\//, '');
  if (h.indexOf('goal-') === 0 && h.length > 5) { const p = h.slice(5).split('/'); return { name: 'goal', id: p[0], st: p[1] || '' }; }
  if (h.indexOf('goal/') === 0) return { name: 'goal', id: h.split('/')[1], st: '' }; // links from the earlier design
  if (h === 'tasks') h = 'work';
  if (['goals', 'calendar', 'work', 'people', 'you', 'install'].indexOf(h) >= 0) return { name: h };
  return { name: 'home' }; // also #today from the earlier design
}
const mainW = () => { const m = $('#app'), cs = getComputedStyle(m); return m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); };
const narrow = () => mainW() < 660; // the phone picture of Home and the goal page
const wide = () => S.route.name === 'goal' || S.route.name === 'calendar'; // pages that need the width: the menu folds to icons
function sideMode() {
  if (innerWidth < 680) return 'phone';
  if (S.sideOver) return 'over';
  return innerWidth >= 1100 && !wide() && (store.get('gt.side') || 'open') === 'open' ? 'open' : 'rail';
}
function side() {
  const m = sideMode(), sh = $('#shell'); if (!sh) return;
  sh.className = 'app' + (m === 'open' ? '' : ' ' + m); $('#side').classList.toggle('open', m === 'over');
  const t = $('#tog'), lab = m === 'open' || m === 'over' ? 'Fold the sidebar' : 'Open the sidebar';
  if (t) { t.setAttribute('aria-label', lab); t.title = lab + (t.dataset.mac ? ' (⌘\\)' : ' (Ctrl \\)'); t.setAttribute('aria-expanded', m === 'open' || m === 'over'); }
  const r = S.route.name, pg = r === 'goal' ? 'goals' : r === 'install' ? 'you' : r;
  $$('#side .nav a').forEach(a => { const on = a.dataset.pg === pg; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const y = $('#youBtn');
  if (y) { y.classList.toggle('on', pg === 'you'); y.innerHTML = (S.who ? avatar(S.who, 24) : '<span class="av av0" aria-hidden="true">' + userSvg + '</span>') + '<span class="sbt">' + esc(S.who || 'You') + '</span>'; y.title = (S.who ? S.who + ': ' : '') + 'you and settings'; }
}
function toggleSide() {
  const m = sideMode(); if (m === 'phone') return;
  if (m === 'over') S.sideOver = false;
  else if (m === 'open') store.set('gt.side', 'rail');
  else if (innerWidth >= 1100 && !wide()) store.set('gt.side', 'open');
  else S.sideOver = true;
  side();
}
function syncPill() {
  const el = $('#sync'); if (!el) return;
  el.className = 'sync' + (S.saving ? ' busy' : DEMO ? ' demo' : S.offline ? ' off' : '');
  el.innerHTML = S.saving ? '<i></i><span class="sbt">Saving…</span>' : DEMO ? '<i></i><span class="sbt">Sample data</span>' : S.offline ? '<i></i><span class="sbt">Offline</span>' : S.base ? '<i></i><span class="sbt">Saved</span>' : '';
  netbar();
  el.title = S.saving ? 'Saving your change to the Google Sheet' : DEMO ? 'Sample data: changes stay in this tab' : S.offline ? 'Could not reach the Sheet. Showing the last copy on this device.' : 'Everything is saved in the Google Sheet';
}
function fyLabel(d) { const y = +String(d).slice(0, 4), m = +String(d).slice(5, 7), a = m >= 4 ? y : y - 1; return 'FY ' + a + '-' + String(a + 1).slice(2); }
function footer() {
  const f = $('#foot'); if (!S.base) { f.innerHTML = ''; return; }
  const ago = S.loadedAt ? Math.floor((new Date() - S.loadedAt) / 60000) : 0;
  f.innerHTML = '<span>' + fyLabel(S.today) + ' · as of ' + esc(fmtL(S.today)) + (DEMO ? ' · sample data, changes stay in this tab' : ' · checked with the Sheet ' + (ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : 'over an hour ago')) + '</span>' +
    (DEMO ? '<button type="button" class="lk" data-act="reset">Reset the sample data</button>' : '<button type="button" class="lk" data-act="refresh">Refresh now</button>') +
    (!DEMO && S.passcode ? '<button type="button" class="lk" data-act="lock">Lock editing on this device</button>' : '') +
    (S.who ? '<span>Saving as ' + esc(S.who) + '</span>' : '') + (standalone() ? '' : '<a class="lk" href="#install">Install Pace</a>');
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
function render() {
  if (!D) return;
  const prev = S.route;
  S.route = parse();
  if (S.route.name === 'goal') goalRoute(prev);
  side();
  const app = $('#app');
  const v = { home: viewHome, goal: viewGoal, goals: viewGoals, calendar: viewCalendar, work: viewWork, people: viewPeople, you: viewYou, install: viewInstall }[S.route.name];
  keepInputs(app, () => {
    try { app.innerHTML = v(); }
    catch (e) { console.error(e); app.innerHTML = '<section class="card fr"><h2>Something went wrong on this page</h2><p>' + esc(e.message) + '</p><div class="acts left"><a class="btn" href="#home">Go to Home</a></div></section>'; }
  });
  document.body.classList.remove('gated');
  syncPill(); footer(); phoneChrome();
  document.title = (S.route.name === 'goal' && M.g[S.route.id] ? M.g[S.route.id].title + ' · ' : S.route.name === 'calendar' ? 'Operations calendar · ' : '') + 'Pace · Goal Tracker';
  S.lastW = mainW();
  if (S.route.name === 'goal') afterGoal();
  if (S.route.name === 'calendar') Cal.after();
}
function refresh() { render(); if (S.sheet) renderSheet(); }
function navigate() {
  render();
  if (!(S.route.name === 'goal' && S.jump != null)) window.scrollTo(0, 0);
}
// Widths change the picture (the phone bands, the goal's timeline): redraw when the space really changed
if (window.ResizeObserver) new ResizeObserver(() => {
  if (!D || !$('#app')) return; const w = mainW();
  if (Math.abs(w - (S.lastW || 0)) > 4 && (narrow() !== (S.lastW < 660) || wide())) render(); // the goal page: the timeline's scale, and grid or state blocks; the calendar: its width and the year's scale
  else S.lastW = w;
  side();
}).observe(document.documentElement);

// ================================================================ Home: the verdict, one band per goal, and what needs action
function chip10(g, p, s, fin) {
  const h = p.sh[s] || 'ok', one = p.lanes.length === 1, c = fin ? null : curTask(g, s);
  const tip = placeName(s) + (fin ? ': finished every step' : ': ' + HL[h][0] + (c ? '. Now: ' + c.t.title + ', ' + lc(c.s.txt) : ''));
  return '<button class="c10 ' + (fin ? 'fin' : h) + '" type="button" tabindex="-1" data-chip="' + esc(g.id) + '" data-st="' + esc(code(s)) + '" title="' + esc(tip) + '" aria-label="' + esc(placeName(s) + ', ' + (fin ? 'finished' : HL[h][0])) + '">' + (fin ? TICK : SHP(h, 8)) + '<span>' + esc(one ? placeName(s) : code(s)) + '</span></button>';
}
const circ = (k, lk, tn, big) => '<span class="sc ' + lk + (lk === 'now' ? ' ' + tn : '') + (big ? ' big' : '') + '" aria-hidden="true">' + (k + 1) + '</span>';
const daysLeftHtml = g => { const d = dn(g.target), over = d < 0; return '<span class="b-dl num' + (over ? ' bad' : '') + '">' + (over ? plural(-d, 'day') + ' over target' : plural(d, 'day') + ' left') + '</span>'; };
function band10(g, o) {
  o = o || {};
  const p = PI(g), N = NS(p), ord = stOrd(g, p), pr = problems(g, p);
  const fin = N ? ord.filter(s => p.pos[s] >= N) : [];
  const id = '<div class="b-id"><a class="b-nm" href="#goal-' + esc(g.id) + '" tabindex="-1">' + nmL(g) + '</a><div class="b-hl">' + gpill(g, p) + '<span class="b-sn num">' + (N ? 'Step ' + stepNo(p) + ' of ' + N : '') + '</span></div></div>';
  let tr;
  if (!N) tr = '<div class="b-tr none"><p>No steps yet · ' + plural(p.all.filter(t => !t.done).length, 'open task') + '</p></div>';
  else tr = '<ol class="b-tr" style="--n:' + N + '">' + p.info.map((x, k) => {
    const lk = look10(g, p, k), chips = lk.look === 'now' ? ord.filter(s => p.pos[s] === k).map(s => chip10(g, p, s)).join('') : '';
    return '<li class="b-st ' + lk.look + '"><div class="b-rl"><button class="b-cb" type="button" tabindex="-1" data-gostep="' + esc(g.id) + '" data-k="' + k + '" aria-label="Step ' + (k + 1) + ', ' + esc(x.m.title) + '">' + circ(k, lk.look, lk.tone) + '</button><i class="b-ln' + (lk.look === 'done' ? ' dk' : '') + '"></i></div>' +
      '<button class="b-nmk" type="button" tabindex="-1" data-gostep="' + esc(g.id) + '" data-k="' + k + '">' + esc(x.m.title) + '</button>' + (lk.look === 'done' ? '<span class="b-dn">Done</span>' : '') + (chips ? '<div class="b-ch">' + chips + '</div>' : '') + '</li>';
  }).join('') + '</ol>';
  const tg = '<div class="b-tg">' + (g.target ? '<span class="b-fl num">' + FLAG + fds(g.target) + '</span>' + daysLeftHtml(g) : '<span class="b-dl">No target date</span>') + (fin.length ? '<div class="b-ch fin">' + fin.map(s => chip10(g, p, s, 1)).join('') + '</div>' : '') + '</div>';
  const ss = pr.length ? '<div class="b-ss">' + pr.slice(0, 2).map(x => sent(x)).join('') + (pr.length > 2 && !o.rv ? '<button class="lk b-more" type="button" data-more="' + esc(g.id) + '">and ' + (pr.length - 2) + ' more</button>' : pr.length > 2 ? '<p class="b-more m">and ' + (pr.length - 2) + ' more</p>' : '') + '</div>' : '';
  return '<div class="b10 ' + p.tone + (o.big ? ' big' : '') + '"' + (o.rv ? ' role="group"' : ' role="link" tabindex="0" data-band="' + esc(g.id) + '"') + ' aria-label="' + esc(spoken(g, p, pr)) + '">' + id + tr + tg + ss + '</div>';
}
// the phone band: name, a line of words, the numbered path, then the steps that have states
function pband10(g, o) {
  o = o || {};
  const p = PI(g), N = NS(p), ord = stOrd(g, p), pr = problems(g, p), d = dn(g.target), over = d < 0, fin = N ? ord.filter(s => p.pos[s] >= N) : [];
  let h = '<div class="pb10"' + (o.rv ? ' role="group"' : ' role="link" tabindex="0" data-band="' + esc(g.id) + '"') + ' aria-label="' + esc(spoken(g, p, pr)) + '"><a class="b-nm" href="#goal-' + esc(g.id) + '" tabindex="-1">' + nmL(g) + '</a>' +
    '<div class="b-hl">' + gpill(g, p) + '<span class="b-sn num">' + (N ? 'Step ' + stepNo(p) + ' of ' + N + (g.target ? ' · ' : '') : '') + (g.target ? '<span class="' + (over ? 'bad' : '') + '">' + (over ? plural(-d, 'day') + ' over target' : plural(d, 'day') + ' left') + '</span>' : '') + '</span></div>';
  if (N) {
    h += '<div class="pb-path' + (N >= 6 ? ' many' : '') + '">' + p.info.map((x, k) => { const lk = look10(g, p, k); return circ(k, lk.look, lk.tone) + '<i class="b-ln' + (lk.look === 'done' ? ' dk' : '') + '"></i>'; }).join('') + (g.target ? '<span class="b-fl num">' + FLAG + fds(g.target) + '</span>' : '') + '</div>';
    p.info.forEach((x, k) => { const on = ord.filter(s => p.pos[s] === k); if (!on.length) return;
      h += '<div class="pb-st"><p><b class="num">' + (k + 1) + '</b> ' + esc(x.m.title) + '</p><div class="b-ch">' + on.map(s => chip10(g, p, s)).join('') + '</div></div>'; });
    if (fin.length) h += '<div class="pb-st"><p><b>' + TICK + '</b> Finished every step</p><div class="b-ch">' + fin.map(s => chip10(g, p, s, 1)).join('') + '</div></div>';
  } else h += '<p class="b-none">No steps yet · ' + plural(p.all.filter(t => !t.done).length, 'open task') + '</p>';
  if (pr.length) h += sent(pr[0]) + (pr.length > 1 ? (o.rv ? '<p class="b-more m">and ' + (pr.length - 1) + ' more</p>' : '<button class="lk b-more" type="button" data-more="' + esc(g.id) + '">and ' + (pr.length - 1) + ' more</button>') : '');
  return h + '</div>';
}
function firstRun() {
  return '<section class="card fr"><h2>Start with your first goal</h2><p>Goals are where everything starts. Give it a target date and its steps, then add the tasks under each step and the people who own them.</p><div class="acts left"><button class="btn pri" type="button" data-act="plan">Plan your first goal</button><button class="btn" type="button" data-addperson="">Add your people</button></div></section>';
}
const KW = { late: 'Late', soon: 'Due soon', appr: 'Waiting on approval' };
function viewHome() {
  const gs = homeGoals(), bad = gs.filter(g => PI(g).tone !== 'ok'), c = counts(), p0 = P(S.today);
  const wt = worst(bad.map(g => PI(g).tone));
  const verdict = !gs.length ? 'No goals yet' : bad.length ? '<span class="' + wt + '">' + bad.length + ' of ' + plural(gs.length, 'goal') + '</span> need' + (bad.length === 1 ? 's' : '') + ' attention' : 'All ' + (gs.length === 1 ? '1 goal is' : gs.length + ' goals are') + ' on track';
  const ZW = { late: 'nothing late', soon: 'nothing due soon', appr: 'no approvals waiting' };
  const part = (k, n, l, t) => n ? '<button class="hk ' + t + (S.kind === k ? ' on' : '') + '" type="button" data-kind="' + k + '" aria-pressed="' + (S.kind === k) + '" title="Show these in Needs action">' + n + ' ' + l + '</button>' : '<span class="z">' + ZW[k] + '</span>';
  const nc = S.base.goals.filter(g => L.yes(g.confidential) && (g.state || 'Active') === 'Active').length;
  const conf = nc || S.showConf ? '<button class="chip" type="button" data-act="conftoggle" aria-pressed="' + S.showConf + '" title="' + (S.showConf ? 'Hide confidential goals. Turn this off before sharing your screen.' : 'Show the confidential goals until this tab closes') + '">' + LOCK + (S.showConf ? 'Confidential shown' : 'Confidential hidden') + '</button>' : '';
  let h = '<div class="hhd"><div><p class="date">' + DAYF[dow(S.today)] + ', ' + p0.d + ' ' + MON[p0.m - 1] + ' ' + p0.y + '</p><h1>' + verdict + '</h1>' +
    (gs.length ? '<p class="cn10">' + part('late', c.late, 'late', 'bad') + '<i aria-hidden="true">·</i>' + part('soon', c.soon, 'due soon', 'warn') + '<i aria-hidden="true">·</i>' + part('appr', c.appr, 'waiting on approval', '') + '</p>' : '') +
    '</div><div class="hctl">' + conf + '</div></div>';
  if (!gs.length) return h + firstRun() + doneGoals();
  const ph = narrow();
  h += '<section class="card b10s' + (ph ? ' phn' : '') + '" aria-label="Goals, worst first">' + gs.map(g => ph ? pband10(g) : band10(g)).join('') + '</section>';
  const lt = S.ltab || 'na', na = actionItems().length;
  h += '<section class="card lst" id="low"><div class="lsth"><div class="rng" role="tablist" aria-label="Lists">' + [['na', 'Needs action', na], ['next', 'Next 14 days'], ['upd', 'Updates']].map(x => '<button type="button" role="tab" data-ltab="' + x[0] + '" aria-selected="' + (lt === x[0]) + '">' + x[1] + (x[2] ? '<span class="n num">' + x[2] + '</span>' : '') + '</button>').join('') + '</div>' +
    (S.kind && lt === 'na' ? '<span class="lsf">' + KW[S.kind] + ' only</span><button class="clr" type="button" data-kind="">Show all</button>' : '') + '</div>' +
    '<div>' + (lt === 'na' ? needsHtml() : lt === 'next' ? '<div class="ag">' + agendaHtml() + '</div>' : '<div class="ups">' + feed(D.updates.filter(u => isActive(u.goal)).slice(0, 8), true) + '</div>') + '</div></section>';
  return h + doneGoals();
}
// Achieved, paused or dropped goals stay one click away
function doneGoals() {
  const n = D.goals.filter(g => g.state !== 'Active').length;
  return n ? '<p class="hnote"><a class="lk" href="#goals">' + plural(n, 'goal') + ' achieved, on hold or dropped</a></p>' : '';
}
// ---- Needs action, grouped by person
function people4() {
  const items = actionItems(S.kind), by = {};
  items.forEach(a => { const k = a.t.owner || 'No owner'; (by[k] = by[k] || []).push(a); });
  const list = Object.keys(by).map(who => { const a = by[who]; a.sort((x, y) => RANK[y.s.tone] - RANK[x.s.tone] || x.d - y.d); return { who, a, tone: a[0].s.tone, d: a[0].d }; });
  list.sort((x, y) => RANK[y.tone] - RANK[x.tone] || x.d - y.d);
  return list;
}
const doneBtn = t => '<button class="dn" type="button" data-set="' + esc(t.id) + '" data-to="' + (isAppr(t) ? 'Approved' : 'Done') + '" aria-label="' + (isAppr(t) ? 'Mark approved: ' : 'Mark done: ') + esc(t.title) + '">' + TICK + (isAppr(t) ? 'Mark approved' : 'Mark done') + '</button>';
const nudgeBtn = (who, label) => who ? '<button class="nud" type="button" data-nudge="' + esc(who) + '"' + (label ? ' aria-label="' + esc(label) + '"' : '') + '>Nudge</button>' : '';
function needsHtml() {
  const list = people4();
  if (!list.length) return '<p class="clear">' + (S.kind ? 'Nothing here right now.' : 'Nothing late or due in the next 3 days.') + '</p>';
  // "Holding up" only when the held task is late or due within 7 days
  const heldLine = x => { const hh = heldBy(x.t).filter(y => y.goal === x.t.goal && (y.daysLeft === null ? 999 : y.daysLeft) <= 7); return hh.length ? '<span class="h"><strong>Holding up</strong> ' + esc(hh.slice(0, 3).map(y => short(y.title) + ' (' + firstName(y.owner || '') + (where(y) ? ', ' + where(y) : '') + ', ' + (y.overdueBy > 0 ? 'late' : y.daysLeft <= 3 ? dueWords2(y.daysLeft) : 'due ' + fds(y.currentDeadline)) + ')').join(' · ') + (hh.length > 3 ? ' and ' + (hh.length - 3) + ' more' : '')) + '</span>' : ''; };
  const st = x => x.s.tone === 'bad' || x.s.wait || x.s.lw ? x.s.txt : cap(dueWords2(x.d));
  const sub = x => esc(where(x.t, true)) + stagM(x.t);
  const CAP = 8, rest = list.slice(CAP), more = rest.reduce((n, x) => n + x.a.length, 0), total = list.reduce((n, x) => n + x.a.length, 0);
  return list.slice(0, CAP).map(P0 => {
    const a = P0.a, nud = P0.who !== 'No owner' && a.some(x => !cantStart(x.t)) ? nudgeBtn(P0.who, 'Nudge ' + P0.who) : '', dnB = t => cantStart(t) ? '' : doneBtn(t);
    if (a.length === 1) { const x = a[0];
      return '<div class="pp one">' + avatar(P0.who, 30) + '<div><span class="s ' + x.s.tone + '">' + esc(st(x)) + '</span><button class="t" type="button" data-open="' + esc(x.t.id) + '">' + esc(x.t.title) + '</button><span class="m">' + esc(P0.who) + ' · ' + sub(x) + '</span>' + waitsNote(x.t) + heldLine(x) + '</div><span class="bt">' + dnB(x.t) + nud + '</span></div>'; }
    const ap = a.filter(x => isAppr(x.t)).length, tk = a.length - ap, what = [ap ? plural(ap, 'approval') : '', tk ? plural(tk, 'task') : ''].filter(Boolean).join(', ');
    return '<div class="pp"><div class="pph">' + avatar(P0.who, 30) + '<div><b>' + esc(P0.who) + '</b><span class="' + (P0.tone === 'bad' ? 'bad' : 'warn') + '">' + esc(what + ' · ' + lc(st(a[0]))) + '</span></div>' + nud + '</div>' +
      a.map(x => '<div class="ai"><div><span class="s ' + x.s.tone + '">' + esc(st(x)) + '</span><button class="t" type="button" data-open="' + esc(x.t.id) + '">' + esc(x.t.title) + '</button><span class="m">' + sub(x) + '</span>' + waitsNote(x.t) + heldLine(x) + '</div>' + dnB(x.t) + '</div>').join('') + '</div>';
  }).join('') + (more ? '<div class="seeall"><span class="m">' + (rest.length === 1 ? '1 more person' : rest.length + ' more people') + (more > rest.length ? ', ' + more + ' items' : '') + '</span><button class="btn sm" type="button" data-wseg="na">See all ' + total + ' in Work</button></div>' : '');
}
// ---- the next 14 days: steps due, targets and tasks, a day at a time
function agendaHtml() {
  const ev = [];
  homeGoals().forEach(g => {
    const p = PI(g);
    p.info.forEach((x, k) => { if (!x.done && x.m.due) { const d = dn(x.m.due); if (d >= 0 && d <= 14) ev.push({ d, ms: 1, t: 'Step ' + (k + 1) + ' due: ' + x.m.title, sub: g.title, g: g.id }); } });
    if (g.target && dn(g.target) >= 0 && dn(g.target) <= 14) ev.push({ d: dn(g.target), ms: 1, t: 'Target: ' + g.title, sub: '', g: g.id });
    const by = {};
    p.all.forEach(t => { if (t.done || !t.currentDeadline) return; const d = dn(t.currentDeadline); if (d >= 0 && d <= 14) (by[t.currentDeadline + '|' + t.title] = by[t.currentDeadline + '|' + t.title] || []).push(t); });
    Object.keys(by).forEach(k => { const a = by[k], t = a[0], wt = a.filter(x => waitList(x).length), w = wt.length ? waitList(wt[0]) : [];
      const sts = uniq([].concat.apply([], a.map(x => x.states && x.states.length ? x.states : []))), multi = p.lanes.length > 1;
      ev.push({ d: dn(t.currentDeadline), t: t.title, id: t.id, wait: w.length ? (multi && wt.length < a.length ? uniq([].concat.apply([], wt.map(x => x.states || []))).join(', ') + ' waits on: ' : 'Waits on: ') + waitWords(w) : '',
        sub: (multi ? (sts.length ? sts.join(', ') : 'All ' + placeWord(g, p.lanes.length)) + ' · ' : '') + g.title, tag: stepTag(t) }); });
  });
  ev.sort((a, b) => a.d - b.d || (b.ms || 0) - (a.ms || 0));
  if (!ev.length) return '<p class="clear">Nothing due in the next 14 days.</p>';
  let out = '', last = null;
  ev.forEach(e => {
    if (e.d !== last) { const dd = L.addDays(S.today, e.d); out += '<p class="agd num">' + DAYN[dow(dd)] + ' ' + fds(dd) + '<em>' + (e.d === 0 ? 'today' : e.d === 1 ? 'tomorrow' : 'in ' + e.d + ' days') + '</em></p>'; last = e.d; }
    out += '<div class="ae"><i class="' + (e.ms ? 'ms' : '') + '" aria-hidden="true"></i><span>' + (e.id ? '<button class="t" type="button" data-open="' + esc(e.id) + '">' + esc(e.t) + '</button>' : '<a href="#goal-' + esc(e.g) + '">' + esc(e.t) + '</a>') + (e.wait ? '<small class="w">' + esc(e.wait) + '</small>' : '') + (e.sub ? '<small>' + esc(e.sub) + (e.tag ? '<span class="sep"> · </span>' + e.tag : '') + '</small>' : '') + '</span></div>';
  });
  return out;
}
