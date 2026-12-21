// ================================================================ the opened goal: the same steps, one row per state
// The goal page keeps its own state in S.g: the tab, the chosen state and step, edit mode, the + Add menu, folded groups.
function goalRoute(prev) {
  const r = S.route, g = M.g[r.id];
  if (!S.g || S.g.id !== r.id) S.g = { id: r.id, tab: S.nextTab || 'steps', sel: null, sstep: null, edit: false, menu: false, unf: {}, hash: '', from: prev && prev.name && prev.name !== 'goal' ? prev.name : (S.g && S.g.from) || 'home' };
  S.nextTab = null;
  // a link such as #goal-G-01/AP opens the goal at that state, once per visit of the link
  if (S.g.hash !== location.hash) {
    S.g.hash = location.hash; S.g.menu = false;
    if (r.st && g) { const s = lanesOf(g).find(x => x && (code(x) === r.st || x === r.st)); if (s) { S.g.sel = s; S.g.sstep = null; S.g.tab = S.g.tab === 'story' ? 'steps' : S.g.tab; } }
  }
}
// After drawing: a click on a step on Home lands on that step's group of tasks, briefly lit
function afterGoal() {
  if (S.jump == null) return;
  const k = S.jump; S.jump = null;
  const g = M.g[S.route.id], p = g && PI(g); if (!p || !p.info[k]) return;
  if (look10(g, p, k).look === 'done' && !S.g.unf[g.id + ':' + k]) { S.g.unf[g.id + ':' + k] = true; $('#app').innerHTML = viewGoal(); }
  S.flashK = k; S.flashT = Date.now();
  requestAnimationFrame(() => { const el = document.getElementById('sg-' + k); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); } });
}
const flash10 = k => S.flashK === k && Date.now() - S.flashT < 1300 ? ' flash' : '';
function scrollTasks() { const el = $('#gtasks'); if (el && el.getBoundingClientRect().top > innerHeight - 120) el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); }

// ---- one cell of the state grid: what a state is doing at a step, in a few words
function cell10(g, p, s, k) {
  const x = p.info[k], mine = x.tasks.filter(t => inLane(t, s)), pos = p.pos[s];
  const na = !p.applies(x, s) || (x.tasks.length > 0 && !mine.length);
  if (k < pos) return na ? { c: 'na', h: '– Not needed' } : { c: 'cdn', h: TICK + 'Done' };
  if (k > pos) {
    if (na) return { c: 'na', h: '– Not needed' };
    if (mine.length) return k === pos + 1 && /now (warn|bad)/.test(cell10(g, p, s, pos).c) ? { c: 'up', h: 'Waits on step ' + (pos + 1) } : { c: 'up nr', h: '<span class="vh">Not reached</span>' };
    return { c: 'up', h: 'No tasks yet' };
  }
  if (!x.tasks.length) return { c: 'up now', h: 'No tasks yet' };
  const open = mine.filter(t => !t.done).map(t => ({ t, s: ts(t), d: t.daysLeft === null ? 999 : t.daysLeft }))
    .sort((a, b) => RANK[b.s.tone] - RANK[a.s.tone] || (a.s.wait || 0) - (b.s.wait || 0) || a.d - b.d);
  const sh = p.sh[s] || 'ok', top = open[0];
  if (top && (top.s.tone === 'bad' || troubled(top.t))) {
    const t = top.t, tn = sh === 'ok' ? 'warn' : sh;
    const w = t.status === 'Blocked' ? 'blocked' : t.status === 'Sent back' ? 'sent back' : t.overdueBy > 0 ? '<em class="xl">' + plural(t.overdueBy, 'day') + ' late</em>'
      : isAppr(t) && t.status === 'Waiting' ? 'waiting <em class="xw">' + plural(t.statusDays || 0, 'day') + '</em>' : esc(lc(top.s.txt));
    return { c: 'now ' + tn, h: SHP(tn, 8) + '<span>' + (isAppr(t) ? 'Approval ' : 'Task ') + w + '</span>' };
  }
  // the step's own date has passed with this state's work still open: say that first
  if (open.length && x.m.due && dn(x.m.due) < 0) { const tn = sh === 'ok' ? 'warn' : sh; return { c: 'now ' + tn, h: SHP(tn, 8) + '<span>Step <em class="xl">' + plural(-dn(x.m.due), 'day') + ' late</em></span>' }; }
  let w;
  const free = open.filter(o => !o.s.wait);
  if (!open.length) w = 'All done';
  else if (!free.length) {
    // waiting is grey words, short: the full sentence is in the task list below
    const wl = waitList(open[0].t), ks = uniq(wl.map(t => p.info.findIndex(y => y.m.id === t.milestone))).filter(i => i >= 0 && i !== k);
    return { c: 'now up', h: '<span>' + (wl.length && wl.every(t => isAppr(t)) ? 'Waits on approval' : ks.length === 1 ? 'Waits on step ' + (ks[0] + 1) : wl.length > 1 ? 'Waits on ' + plural(wl.length, 'task') : 'Waits on a task') + '</span>' };
  }
  else if (x.start > S.today && free.every(o => o.t.status === 'Not started')) w = 'Starts ' + fds(x.start);
  else {
    const md = Math.min.apply(null, free.map(o => o.d)), at = free.filter(o => o.d === md), kind = at.every(o => isAppr(o.t)) ? 'approval' : 'task';
    w = md <= 14 ? plural(at.length, kind) + ' ' + dueWords2(md) : md < 999 ? 'Next due ' + fds(at[0].t.currentDeadline) : free[0].s.txt;
  }
  return { c: 'now ok', h: SHP(sh, 8) + '<span>' + esc(w) + '</span>' };
}
function stepDates(x) {
  if (!x.hasDate && !x.done) return '';
  if (fds(x.start) === fds(x.end)) return fds(x.end);
  return P(x.start).m === P(x.end).m && P(x.start).y === P(x.end).y ? P(x.start).d + ' to ' + fds(x.end) : fds(x.start) + ' to ' + fds(x.end);
}
// the problems under each row: a problem of one state drops the state's name; one shared by several states keeps its words, under the first of them
function rowProblems(g, p, ord) {
  const by = {};
  problems(g, p).forEach(x => {
    const s = ord.find(z => x.lanes.indexOf(z) >= 0); if (s === undefined) return;
    const lead = '<b>' + esc(placeName(s)) + '</b>: ';
    const html = x.lanes.length === 1 && x.html.indexOf(lead) === 0 ? x.html.slice(lead.length) : x.html;
    (by[s] = by[s] || []).push(html);
  });
  return by;
}
function grid10(g, p, o) {
  o = o || {};
  const N = NS(p), ord = stOrd(g, p), rv = !!o.rv, sel = rv ? null : S.g.sel, ss = rv ? null : S.g.sstep, multi = p.lanes.length > 1;
  if (!N) return '<section class="card g10"><p class="clear pad">No steps yet. Add the steps in order with Edit plan, then the tasks under each step.</p></section>';
  const pr = rowProblems(g, p, ord), ti = rv ? ' tabindex="-1"' : '';
  let h = '<section class="card g10' + (rv ? ' rvm' : '') + '"><div class="g10w"><table class="stg" style="--n:' + N + '"><colgroup><col class="c-st">' + p.info.map(() => '<col>').join('') + '<col class="c-tg"></colgroup><thead><tr><th scope="col" class="th-st">' + (multi ? (p.lanes.indexOf('Head office') >= 0 ? 'Place' : 'State') : '') + '</th>' +
    p.info.map((x, k) => { const lk = look10(g, p, k); return '<th scope="col" class="sh ' + lk.look + (ss === k ? ' on' : '') + '"><button class="sh-b" type="button"' + ti + ' data-sstep="' + k + '" aria-pressed="' + (ss === k) + '">' + circ(k, lk.look, lk.tone) + '<b>' + esc(x.m.title) + '</b><span class="num">' + (lk.look === 'done' ? 'Done' : esc(stepDates(x))) + '</span></button></th>'; }).join('') +
    '<th scope="col" class="th-tg">Target</th></tr></thead><tbody>';
  ord.forEach(s => {
    const sh = p.sh[s] || 'ok', tg = laneTarget(g, s), fin = p.pos[s] >= N, mine = pr[s] || [], on = multi && sel === s;
    h += '<tr class="srow' + (on ? ' on' : '') + '"><th scope="row">' + (multi ? '<button class="sn" type="button"' + ti + ' data-ssel="' + esc(s) + '" aria-pressed="' + on + '">' : '<span class="sn">') + SHP(sh, 9) + '<span>' + esc(placeName(s)) + '</span>' + (multi ? '</button>' : '</span>') + '</th>' +
      p.info.map((x, k) => { const c = cell10(g, p, s, k); return '<td class="cl ' + c.c + (ss === k ? ' son' : '') + '"' + (rv ? '' : ' data-cell="' + esc(s) + '" data-k="' + k + '"') + '>' + c.h + '</td>'; }).join('') +
      '<td class="tgc num' + (tg && dn(tg) < 0 && !fin ? ' bad' : '') + '">' + (fin ? TICK : '') + (tg ? fds(tg) : '–') + '</td></tr>';
    if (mine.length) h += '<tr class="srow-s' + (on ? ' on' : '') + '"><td></td><td colspan="' + (N + 1) + '">' + mine.slice(0, 2).map(x => '<p class="snt">' + x + '</p>').join('') + (mine.length > 2 ? '<p class="snt m">and ' + (mine.length - 2) + ' more below.</p>' : '') + '</td></tr>';
  });
  return h + '</tbody></table></div></section>';
}
// the grid only while each step column keeps about 96 px; narrower than that, the state blocks below
const gridFits = (p, cw) => ((cw || mainW()) - (innerWidth <= 860 ? 226 : 286)) / Math.max(1, NS(p)) >= 96;
// the phone: the steps as a list you can tap, then each state with its own short path, the cell it is in, and its sentence
function gridPhone10(g, p, o) {
  o = o || {};
  const N = NS(p), ord = stOrd(g, p), rv = !!o.rv, multi = p.lanes.length > 1, pr = rowProblems(g, p, ord), tag = rv ? 'div' : 'button', ty = rv ? '' : ' type="button"';
  if (!N) return '<section class="card g10"><p class="clear pad">No steps yet.</p></section>';
  return '<section class="card g10 phn' + (rv ? ' rvm' : '') + '"><div class="gp-steps">' + p.info.map((x, k) => { const lk = look10(g, p, k); return '<' + tag + ty + ' class="gp-st ' + lk.look + '"' + (rv ? '' : ' data-sstep="' + k + '" aria-pressed="' + (S.g.sstep === k) + '"') + '>' + circ(k, lk.look, lk.tone) + '<span><b>' + esc(x.m.title) + '</b><small class="num">' + (lk.look === 'done' ? 'Done' : esc(stepDates(x))) + '</small></span></' + tag + '>'; }).join('') + '</div>' +
    ord.map(s => {
      const sh = p.sh[s] || 'ok', pos = p.pos[s], c = pos < N ? cell10(g, p, s, pos) : { c: 'cdn', h: TICK + 'Finished every step' }, tg = laneTarget(g, s), mine = pr[s] || [], on = multi && S.g && S.g.sel === s;
      const path = p.info.map((x, k) => { const cc = cell10(g, p, s, k).c, lk = cc.indexOf('now') === 0 ? 'now' : cc === 'cdn' ? 'done' : cc === 'na' ? 'na' : 'up'; return lk === 'na' ? '<span class="sc na" aria-hidden="true">–</span>' : circ(k, lk, sh); }).join('');
      const t2 = multi && !rv ? 'button' : 'div';
      return '<' + t2 + (t2 === 'button' ? ' type="button" data-ssel="' + esc(s) + '" aria-pressed="' + on + '"' : '') + ' class="gp-r' + (on ? ' on' : '') + '"><span class="gp-n">' + SHP(sh, 9) + '<b>' + esc(placeName(s)) + '</b><span class="num m">' + (tg ? fds(tg) : '') + '</span></span><span class="gp-p">' + path + '</span>' +
        '<span class="gp-c ' + c.c + '">' + (pos < N ? '<b class="num">' + (pos + 1) + '</b> ' : '') + c.h + '</span>' + (mine.length ? '<span class="snt">' + mine[0] + '</span>' : '') + '</' + t2 + '>';
    }).join('') + '</section>';
}

// ---- tasks, grouped under their numbered steps: the step a state is on first, then the next ones, then the finished ones folded
function trow10(g, t, o) {
  o = o || {};
  const st = ts(t), done = t.done || t.cancelled, multi = lanesOf(g).length > 1;
  const sts = multi ? (t.states && t.states.length ? t.states.join(', ') : 'All ' + placeWord(g, lanesOf(g).length)) : '';
  const meta = esc([t.owner || 'No owner', o.noState ? '' : sts, done ? '' : t.currentDeadline ? 'due ' + fmt(t.currentDeadline) : 'no due date'].filter(Boolean).join(' · ')) + (o.step ? stagM(t) : '');
  const needs = !st.wait && (st.tone === 'bad' || st.tone === 'warn' || st.lw);
  return '<div class="g-it' + (done ? ' gdn' : '') + '" data-row="' + esc(t.id) + '"><div><span class="s ' + st.tone + '">' + esc(st.txt) + '</span><button class="t" type="button" data-open="' + esc(t.id) + '">' + esc(t.title) + '</button><span class="m num">' + meta + '</span></div>' +
    (done ? '' : '<span class="bt">' + (st.wait ? '' : doneBtn(t)) + (needs && t.owner ? nudgeBtn(t.owner, 'Nudge ' + t.owner + ' about ' + t.title) : '') + '</span>') + '</div>';
}
function tasks10(g, p) {
  const G0 = S.g, sel = G0.sel, ss = G0.sstep, lanes = p.lanes, ed = G0.edit;
  const keep = t => !sel || inLane(t, sel);
  const sev = (a, b) => { const A = ts(a), B = ts(b); return (a.done ? 1 : 0) - (b.done ? 1 : 0) || RANK[B.tone] - RANK[A.tone] || (A.wait || 0) - (B.wait || 0) || ((a.currentDeadline || '9') < (b.currentDeadline || '9') ? -1 : (a.currentDeadline || '9') > (b.currentDeadline || '9') ? 1 : 0); };
  const groups = p.info.map((x, k) => { const lk = look10(g, p, k); return { k, x, lk, rank: lk.look === 'now' ? 0 : lk.look === 'up' ? 1 : 2 }; }).sort((a, b) => a.rank - b.rank || a.k - b.k);
  const edRow = (m, k) => '<div class="ed">' + '<button type="button" data-act="addtask" data-goal="' + esc(g.id) + '" data-ms="' + esc(m.id) + '">+ Task</button><button type="button" data-act="addtask" data-type="Approval" data-goal="' + esc(g.id) + '" data-ms="' + esc(m.id) + '">+ Approval</button><button type="button" data-act="addchain" data-goal="' + esc(g.id) + '" data-ms="' + esc(m.id) + '">+ Approval chain</button>' +
    '<button type="button" data-act="editms" data-ms="' + esc(m.id) + '">Edit step ' + (k + 1) + '</button><button type="button" data-act="msbefore" data-ms="' + esc(m.id) + '">Add a step before</button><button type="button" data-act="delms" data-ms="' + esc(m.id) + '">Delete step</button>' + (m.link ? fileLink(m.link) : '') + '</div>';
  let h = '';
  groups.forEach(G1 => {
    if (ss != null && ss !== G1.k) return;
    const all0 = G1.x.tasks.filter(keep).sort(sev), open = all0.filter(t => !t.done);
    const sts = uniq([].concat.apply([], all0.map(t => t.states && t.states.length ? t.states : lanes.filter(Boolean))));
    const meta = (all0.length ? plural(all0.length, 'task') : 'No tasks yet') + (lanes.length > 1 && sts.length && !sel ? ' · ' + (sts.length <= 2 ? andList(sts) : sts.length === lanes.length ? 'all ' + placeWord(g, sts.length) : placeWord(g, sts.length)) : '');
    const head = '<span class="gh-c">' + circ(G1.k, G1.lk.look, G1.lk.tone) + '</span><b>' + esc(G1.x.m.title) + '</b>';
    const uk = g.id + ':' + G1.k, folded = G1.lk.look === 'done' && !G0.unf[uk] && ss !== G1.k && !ed;
    if (folded) {
      h += '<div class="tg10 fold' + flash10(G1.k) + '" id="sg-' + G1.k + '">' + (all0.length ? '<button class="gh" type="button" data-unf="' + G1.k + '" aria-expanded="false">' + head + '<span class="m">Done · ' + esc(meta) + '</span><span class="gfo">Show</span></button>' : '<div class="gh">' + head + '<span class="m">Done</span></div>') + '</div>';
      return;
    }
    const dk = g.id + ':d' + G1.k, showDone = G0.unf[dk] || !open.length;
    h += '<div class="tg10' + flash10(G1.k) + '" id="sg-' + G1.k + '"><div class="gh">' + head + '<span class="m">' + esc(meta) + '</span>' + (G1.lk.look === 'done' && !ed && ss !== G1.k ? '<button class="lk" type="button" data-unf="' + G1.k + '" aria-expanded="true">Fold</button>' : '') + '</div>' + (ed ? edRow(G1.x.m, G1.k) : '') +
      open.map(t => trow10(g, t, { noState: !!sel })).join('') +
      (all0.length > open.length ? (showDone ? all0.filter(t => t.done).map(t => trow10(g, t, { noState: !!sel })).join('') + (open.length ? '<button class="lk gdl" type="button" data-unfd="' + G1.k + '">Hide done tasks</button>' : '') : '<button class="lk gdl" type="button" data-unfd="' + G1.k + '">' + plural(all0.length - open.length, 'done task') + ' · show</button>') : '') +
      (!all0.length && G1.x.tasks.length ? '<p class="clear">Nothing here for ' + esc(placeName(sel)) + '.</p>' : '') + '</div>';
  });
  const loose = p.all.filter(t => !t.milestone && keep(t)).sort(sev);
  if ((loose.length || (ed && !p.info.length)) && ss == null) h += '<div class="tg10" id="sg-x"><div class="gh"><span class="gh-c"><span class="sc up" aria-hidden="true">–</span></span><b>Not under a step</b><span class="m">' + plural(loose.length, 'task') + '</span></div>' + (ed ? '<div class="ed"><button type="button" data-act="addtask" data-goal="' + esc(g.id) + '">+ Task</button></div>' : '') + loose.map(t => trow10(g, t, { noState: !!sel })).join('') + '</div>';
  const filt = sel || ss != null ? '<div class="tf"><span>Showing ' + [sel ? esc(placeName(sel)) : '', ss != null ? 'step ' + (ss + 1) + ', ' + esc(p.info[ss].m.title) : ''].filter(Boolean).join(' · ') + '</span><button class="clr" type="button" data-sclear="1">Show all</button></div>' : '';
  return '<section class="card g-tasks" id="gtasks" aria-label="Tasks under their steps">' + filt + (h || '<p class="clear">' + (p.all.length ? 'Nothing here.' : 'No tasks yet. Use + Add to add the first task.') + '</p>') + '</section>';
}

// ---- the head: back, name, health, where it stands, the tabs and the tools
function addMenu(g) {
  const it = (a, l, extra) => '<button type="button" role="menuitem" data-act="' + a + '" data-goal="' + esc(g.id) + '"' + (extra || '') + '>' + l + '</button>';
  return '<div class="am" role="menu">' + it('addtask', 'Task') + it('addtask', 'Approval', ' data-type="Approval"') + it('addchain', 'Approval chain') + it('addms', 'Step') + it('postupdate', 'Update') + '</div>';
}
const FROM = { home: 'Home', goals: 'Goals', work: 'Work', people: 'People', you: 'You', install: 'Home' };
function goalHead10(g, p, tab) {
  const N = NS(p), lanes = p.lanes, d = g.target ? dn(g.target) : null, G0 = S.g, from = FROM[G0.from] ? G0.from : 'home';
  const tabs = '<div class="rng" role="tablist" aria-label="Views of this goal">' + [['steps', 'Steps'], ['timeline', 'Timeline'], ['story', 'Story']].map(x => '<button type="button" role="tab" data-tab="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  const addm = '<div class="amw"><button class="btn sm" type="button" data-gmenu="1" aria-haspopup="menu" aria-expanded="' + !!G0.menu + '">+ Add</button>' + (G0.menu ? addMenu(g) : '') + '</div>';
  const edit = tab === 'steps' ? '<button class="btn sm sw2' + (G0.edit ? ' on' : '') + '" type="button" data-edit="1" aria-pressed="' + !!G0.edit + '">' + (G0.edit ? 'Done editing' : 'Edit plan') + '</button>' : '';
  const where = lanes.length > 1 ? placeWord(g, lanes.length) : lanes[0] ? esc(lanes[0]) : '';
  const meta = [N ? 'Step ' + stepNo(p) + ' of ' + N : 'No steps yet', g.target ? 'target ' + fds(g.target) : 'no target date', g.state !== 'Active' ? '' : d === null ? '' : d < 0 ? '<span class="bad">' + plural(-d, 'day') + ' over target</span>' : plural(d, 'day') + ' left', where, g.owner ? 'owner ' + esc(g.owner) : ''].filter(Boolean).join(' · ');
  return '<div class="gph g10h"><div><a class="back" href="#' + from + '">' + BACK + FROM[from] + '</a><h1><span class="g10n">' + nmL(g) + '</span>' + gpill(g, p) + '</h1><p class="meta num">' + meta + '</p></div><div class="gtl">' + tabs + '<div class="gtools">' + edit + addm + '</div></div></div>';
}
function lockedGoal(id) {
  const raw = S.base.goals.find(x => x.id === id);
  if (raw && L.yes(raw.confidential)) return '<section class="card"><div class="lockd">' + LOCK.replace('width="13" height="13"', 'width="28" height="28"') + '<h2>This goal is confidential</h2><p>Confidential goals are hidden on this screen. Show them to open this goal.</p><div class="acts left"><button class="btn pri" type="button" data-act="conf">Show confidential goals</button><a class="btn" href="#home">Back to Home</a></div></div></section>';
  return '<section class="card fr"><h2>This goal is not here</h2><p>It may have been deleted, or the link is from an older copy.</p><div class="acts left"><a class="btn pri" href="#goals">See all goals</a></div></section>';
}
function viewGoal() {
  const g = M.g[S.route.id]; if (!g) return lockedGoal(S.route.id);
  const p = PI(g), G0 = S.g, tab = G0.tab || 'steps', ph = narrow();
  if (G0.sel && p.lanes.indexOf(G0.sel) < 0) G0.sel = null;
  if (G0.sstep != null && G0.sstep >= NS(p)) G0.sstep = null;
  let body = '';
  if (tab === 'steps') {
    body = (ph || !gridFits(p) ? gridPhone10(g, p) : grid10(g, p)) +
      (G0.edit ? '<div class="card edbar"><button class="btn sm" type="button" data-act="addms" data-goal="' + esc(g.id) + '">+ Add step</button><button class="btn sm" type="button" data-act="addchain" data-goal="' + esc(g.id) + '">+ Approval chain</button><button class="btn sm" type="button" data-act="editgoal" data-id="' + esc(g.id) + '">Edit goal, targets and status</button><span class="edn">Steps run in date order. Change a step\'s date to move it.</span></div>' : '') +
      tasks10(g, p);
  } else if (tab === 'timeline') {
    const s = G0.sel && p.lanes.indexOf(G0.sel) >= 0 ? G0.sel : stOrd(g, p)[0];
    body = NS(p) || p.all.length ? goalCanvas(g, mainW(), { sel: s }) + tray10(g, p, s) : '<section class="card g10"><p class="clear pad">Nothing to draw yet. Add the steps and their tasks first.</p></section>';
  } else body = storyTab(g, p);
  return goalHead10(g, p, tab) + body;
}
function storyTab(g, p) {
  const ups = D.updates.filter(u => u.goal === g.id);
  const lanes = p.lanes.filter(Boolean);
  const kv = [['Done means', g.doneMeans ? esc(g.doneMeans) : '<span class="m">not written yet</span>'], ['Owner', g.owner ? esc(g.owner) : '–'], ['Status', esc(g.state)], ['Started', g.start ? fmtL(g.start) : '–'], ['Target', g.target ? fmtL(g.target) : '–'],
    g.area ? ['Area', esc(g.area)] : null, g.priority ? ['Priority', esc(g.priority)] : null,
    lanes.length ? [lanes.length > 1 ? placeWord(g, lanes.length).replace(/^\d+ /, '').replace(/^./, c => c.toUpperCase()) + ' and targets' : 'State', lanes.map(s => esc(s) + (lanes.length > 1 ? ' <span class="m num">' + fds(laneTarget(g, s)) + '</span>' : '')).join('<br>')] : null,
    g.link ? ['File', fileLink(g.link)] : null].filter(Boolean);
  return '<div class="g-two"><section class="card panel"><div class="ph"><h2>Story</h2><span>' + (ups.length ? plural(ups.length, 'update') : '') + '</span></div>' +
    '<form class="post" data-form="update" data-goal="' + esc(g.id) + '"><textarea id="upd" name="text" rows="2" aria-label="Write an update" placeholder="Share an update on this goal"></textarea><button class="nud" type="submit">Post</button></form>' +
    '<div class="ups">' + feed(ups, false) + '</div></section>' +
    '<section class="card g-about"><div class="ph"><h2>About this goal</h2>' + lockTag(g) + '</div><dl class="ab">' + kv.map(x => '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>').join('') + '</dl>' +
    '<div class="acts left"><button class="btn sm" type="button" data-act="editgoal" data-id="' + esc(g.id) + '">Edit goal, targets and status</button></div></section></div>';
}

// ================================================================ the Timeline tab: the goal from start to target, one line per state
const _cv = document.createElement('canvas').getContext('2d');
const tw = (s, px, wt) => { _cv.font = (wt || 500) + ' ' + (px || 13) + 'px Inter, system-ui, sans-serif'; return _cv.measureText(s).width + 8; };
const msOf0 = d => { const q = P(d); return Date.UTC(q.y, q.m - 1, q.d); };
const X = (w, d) => (msOf0(d) - w.ws) / (w.we - w.ws) * w.U;
const lateBar = (w, dates, top) => { if (!dates.length) return ''; dates.sort(); const tx = X(w, S.today), a = Math.max(0, X(w, dates[0])), wd = Math.max(8, tx - a); return '<i class="h-late" style="left:' + Math.min(a, tx - wd).toFixed(1) + 'px;width:' + wd.toFixed(1) + 'px;top:' + top + 'px"></i>'; };
// a state's own bars: each step ends on that state's own last due date; a finished step ends when its work finished
function stateSegs(g, p, s) {
  let prev = g.start || (p.info[0] && p.info[0].start) || S.today; const out = [], stt = s && g.stateTargets && g.stateTargets[s];
  p.info.forEach((x, k) => {
    const mine = x.tasks.filter(t => inLane(t, s));
    let kind;
    if (!p.applies(x, s) || (x.tasks.length && !mine.length)) kind = 'skip';
    else if (x.done || (mine.length && mine.every(t => t.done))) kind = 'done';
    else if (k === p.pos[s]) kind = 'cur';
    else if (!mine.length) kind = 'empty';
    else kind = 'up';
    let a = prev, b;
    if (kind === 'done') { const f = mine.map(t => t.doneOn || t.currentDeadline).filter(Boolean).sort().pop(); b = f || x.end; if (b > S.today) b = S.today; }
    else if (kind === 'skip') { a = x.start; b = x.end; }
    else { const ends = mine.map(t => t.currentDeadline).filter(Boolean).sort(); b = ends.length ? ends[ends.length - 1] : x.end; }
    if (b < a) b = a;
    if (kind === 'cur' && a > S.today) kind = 'up';
    if (stt && (kind === 'empty' || kind === 'up') && b > stt && !mine.some(t => t.currentDeadline > stt)) b = stt;
    if (b < a) b = a;
    out.push({ k, a, b, kind, mine }); prev = b;
  });
  return out;
}
function stateLines(g, p, w, o) {
  const lh = o.lh, h = o.h, mid = Math.round(lh / 2);
  return stOrd(g, p).map(s => {
    const segs = stateSegs(g, p, s), sh = p.sh[s] || 'ok'; let tr = '', end = 0;
    segs.forEach(x => {
      let a = X(w, x.a), b = X(w, x.b);
      if (a >= w.U) return; a = Math.max(0, a); b = Math.min(b, w.U - 4);
      if (x.kind === 'skip') { if (b - a >= 18) tr += '<span class="h-na" style="left:' + ((a + b) / 2).toFixed(1) + 'px;top:' + mid + 'px" title="' + esc(p.info[x.k].m.title) + ': not needed in ' + esc(placeName(s)) + '">–</span>'; return; }
      if (x.kind === 'cur') b = Math.max(b, a + 10);
      const wd = b - a - 2; if (wd < 2) return; end = Math.max(end, b);
      tr += '<i class="h-bar ' + x.kind + (x.kind === 'cur' ? ' ' + sh : '') + '" style="left:' + a.toFixed(1) + 'px;width:' + wd.toFixed(1) + 'px;top:' + (mid - h / 2) + 'px;height:' + h + 'px;border-radius:' + (h / 2) + 'px" title="Step ' + (x.k + 1) + ', ' + esc(p.info[x.k].m.title) + '"></i>';
    });
    const late = [];
    p.all.forEach(t => {
      if (!inLane(t, s) || t.done || !t.currentDeadline) return;
      const st = ts(t), x = X(w, t.currentDeadline); if (t.overdueBy > 0) late.push(t.currentDeadline);
      if (x < 0 || x > w.U) return;
      const tn = st.tone === 'bad' ? 'bad' : st.tone === 'warn' ? 'warn' : '';
      if (isAppr(t)) tr += '<span class="h-mk" style="left:' + x.toFixed(1) + 'px;top:' + (mid - h / 2 - 13) + 'px" title="' + esc(t.title + ' · ' + st.txt) + '"><i class="h-dia ' + tn + '"></i></span>';
      else if (tn) tr += '<span class="h-mk" style="left:' + x.toFixed(1) + 'px;top:' + (mid - h / 2 - 13) + 'px" title="' + esc(t.title + ' · ' + st.txt) + '"><i class="h-tick ' + tn + '"></i></span>';
    });
    tr += lateBar(w, late, mid + h / 2 + 3);
    const tg = s && g.stateTargets && g.stateTargets[s];
    if (tg && tg !== g.target) {
      // the state's own target: after its line; near the right edge the label sits above the line, ending at the flag
      const x = X(w, tg), lb = fmt(tg), fw = tw(lb, 12, 400) + 16, l = Math.max(x, end) + 6;
      if (x <= w.U) tr += l + fw <= w.W - 6 ? '<span class="h-flag num" style="left:' + l.toFixed(1) + 'px;top:' + (mid - 6) + 'px">' + FLAG + lb + '</span>'
        : '<span class="h-flag num" style="left:' + Math.min(x + 8, w.W - 6).toFixed(1) + 'px;top:' + Math.max(0, mid - h / 2 - 15) + 'px;transform:translate(-100%,-1px)">' + lb + FLAG + '</span>';
    }
    const lab = o.label === 'code' ? (s ? code(s) : 'Goal') : placeName(s), multi = p.lanes.length > 1;
    const attrs = o.rv || !multi ? '' : ' data-sl="' + esc(s) + '" role="button" tabindex="0" aria-label="' + esc(placeName(s) + ', ' + HL[sh][0]) + '" aria-pressed="' + (o.sel === s) + '"';
    return '<div class="h-sl' + (multi && o.sel === s ? ' sel' : '') + '" style="--lh:' + lh + 'px"' + attrs + '><div class="h-sn" title="' + esc(placeName(s)) + '">' + SHP(sh, 9) + '<span>' + esc(lab) + '</span></div><div class="h-tr">' + tr + '</div></div>';
  }).join('');
}
function goalCanvas(g, cw, o) {
  o = o || {}; const p = PI(g), ph = cw < 640;
  // the name column fits the longest place name (up to 40 px more than the base width), then wraps to two lines
  const lw0 = ph ? 64 : cw < 800 ? 150 : cw < 1100 ? 190 : 220, nmW = ph ? 0 : Math.max.apply(null, p.lanes.map(s => tw(placeName(s), cw < 860 ? 14 : 15, 500)).concat(0));
  const lw = ph ? lw0 : Math.max(lw0, Math.min(lw0 + 40, Math.ceil(nmW + 46))), W = cw - lw - 2, n = p.lanes.length, lh = ph ? 52 : (n > 6 ? 52 : 68);
  const tgt = g.target || p.info.map(x => x.end).sort().pop() || L.addDays(S.today, 30);
  const g0 = [g.start, p.info[0] && p.info[0].start].filter(Boolean).sort()[0] || S.today;
  let wsI = L.addDays(g0, -4), weI = L.addDays(tgt, 6);
  const last = p.all.filter(t => !t.done && t.currentDeadline).map(t => t.currentDeadline).concat(p.info.map(x => x.end)).reduce((a, b) => b > a ? b : a, tgt);
  if (last > tgt) weI = L.addDays(last, 6);
  if (S.today < wsI) wsI = L.addDays(S.today, -4); if (S.today > weI) weI = L.addDays(S.today, 6);
  if (L.diff(weI, wsI) < 21) weI = L.addDays(wsI, 21);
  const w = { ws: msOf0(wsI), we: msOf0(weI), U: W - 24, W, range: L.diff(weI, wsI) }, xs = d => X(w, d);
  // the current step's name: on the phone a long one takes two lines and the head grows; on wider screens it slides left to stay whole
  const cx = p.info[p.cur] && !p.info[p.cur].done ? p.info[p.cur] : null, ext = ph && cx && tw((p.cur + 1) + ' · ' + cx.m.title, 14, 600) > W - 12 ? 19 : 0;
  const HH = (ph ? 100 : 112) + ext;
  let cols = '', heads = '';
  const roomOf = (x, k) => (k === p.info.length - 1 ? W - xs(x.start) - 8 : xs(x.end) - xs(x.start)) - 12;
  // if any step's name can't fit its column, number every step (names stay where they fit)
  const numd = !ph && p.info.some((x, k) => !(x.done && xs(x.end) - xs(x.start) < 8) && !(k === p.cur && !x.done) && roomOf(x, k) <= tw(x.m.title, 14, 600));
  p.info.forEach((x, k) => {
    const a = xs(x.start), b = xs(x.end), cur = k === p.cur && !x.done;
    if (x.done && b - a < 8) { heads += '<span class="g-mh dn" style="left:' + (a - 14).toFixed(1) + 'px;top:' + (ph ? 48 + ext : 52) + 'px" title="' + esc(x.m.title) + ': done" aria-label="' + esc(x.m.title) + ', done">' + TICK + '</span>'; return; }
    cols += (cur ? '<i class="g-colh" style="left:' + a.toFixed(1) + 'px;width:' + Math.max(2, b - a).toFixed(1) + 'px"></i>' : '') + '<i class="g-colb" style="left:' + a.toFixed(1) + 'px"></i>';
    const nm = x.m.title, dts = fmt(x.start) + ' – ' + fmt(x.end);
    if (ph) {
      heads += '<span class="g-mh' + (cur ? ' cur' : '') + '" style="left:' + (a + 6).toFixed(1) + 'px;top:' + (48 + ext) + 'px" title="' + esc(nm) + '"><b class="num">' + (x.done ? '✓' : k + 1) + '</b></span>';
      if (cur) heads += '<span class="g-mh cur' + (ext ? ' w2' : '') + '" style="left:0;top:10px;max-width:' + (W - 8).toFixed(0) + 'px" title="' + esc(nm) + '"><b>' + (k + 1) + ' · ' + esc(nm) + '</b><span class="num">' + dts + ' · <span class="nwk">now</span></span></span>';
    } else if (cur) {
      const lab = (numd ? (k + 1) + ' · ' : '') + nm, wd = Math.max(tw(lab, 14, 600), tw(dts + ' · now', 12, 400)), l = Math.max(0, Math.min(a + 8, W - 8 - wd));
      heads += '<span class="g-mh cur" style="left:' + l.toFixed(1) + 'px;top:8px;max-width:' + (W - 8).toFixed(0) + 'px" title="' + esc(nm) + '"><b>' + esc(lab) + '</b><span class="num">' + dts + ' · <span class="nwk">now</span></span></span>';
    }
    else {
      const room = roomOf(x, k), lab = (numd ? (x.done ? '✓' : k + 1) + ' · ' : '') + nm;
      if (room > tw(lab, 14, 600)) heads += '<span class="g-mh" style="left:' + (a + 8).toFixed(1) + 'px;top:46px"><b>' + esc(lab) + '</b><span class="num">' + (x.done ? 'Done' : dts) + '</span></span>';
      else if (room > 8) heads += '<span class="g-mh" style="left:' + (a + 8).toFixed(1) + 'px;top:46px" title="' + esc(nm) + ': ' + (x.done ? 'done' : dts) + '" aria-label="' + esc(nm) + ', ' + (x.done ? 'done' : dts) + '"><b class="num">' + (x.done ? '✓' : k + 1) + '</b></span>';
    }
  });
  const tx = xs(S.today), gx = xs(tgt), every = w.range > 60 ? 2 : 1, fw = tw(fmt(tgt), 12, 400) + 14;
  let ax = '', k2 = 0, lastM = -1, lastR = -99;
  const bx = p.info.filter(x => !(x.done && xs(x.end) - xs(x.start) < 8)).map(x => xs(x.start));
  for (let d = wsI; d < weI; d = L.addDays(d, 1)) {
    if (dow(d) !== 1) continue; if (k2++ % every) continue;
    const x = xs(d); if (ph && P(d).d > 7) continue;
    if (Math.abs(x - tx) < 40 || (x > gx - fw - 24 && x < gx + fw + 24) || x < 18 || x > W - 24) continue;
    const lb = P(d).m !== lastM ? fmt(d) : String(P(d).d), hw = tw(lb, 12, 400) / 2 + 6;
    if (bx.some(v => Math.abs(v - x) < hw) || x - hw < lastR) continue; lastR = x + hw;
    ax += '<span class="h-tk num" style="left:' + x.toFixed(1) + 'px">' + lb + '</span>'; lastM = P(d).m;
  }
  ax += '<span class="h-today" style="left:' + tx.toFixed(1) + 'px">Today</span>';
  const right = gx + 80 > W;
  ax += '<span class="h-flag num" style="left:' + (right ? gx - 6 : gx + 6).toFixed(1) + 'px;bottom:10px;top:auto' + (right ? ';transform:translateX(-100%)' : '') + '">' + FLAG + (g.target ? fmt(tgt) : 'Last step') + '</span>';
  const lines = stateLines(g, p, w, { lh, h: ph ? 10 : 12, label: ph ? 'code' : 'name', sel: o.rv ? undefined : o.sel, rv: o.rv });
  const key = ph ? '' : '<div class="g-key" aria-label="Key"><span><i class="ks done"></i>Done</span><span><i class="ks up"></i>Not started</span><span><i class="ks empty"></i>No tasks yet</span><span>– Not needed</span><span><i class="ks late"></i>Late</span><span><i class="h-dia warn"></i>Approval</span><span><i class="h-tick warn"></i>Task due soon</span></div>';
  return '<section class="card g-cv" style="--lw:' + lw + 'px" aria-label="Timeline of ' + esc(g.title) + '"><div class="g-cols">' + cols + '<i class="g-tgl" style="left:' + gx.toFixed(1) + 'px"></i><i class="h-now" style="left:' + tx.toFixed(1) + 'px;top:' + (HH - 30) + 'px"></i></div><div class="g-hd" style="height:' + HH + 'px">' + heads + '<div class="g-axr">' + ax + '</div></div><div class="g-lines">' + lines + '</div>' + key + '</section>';
}
// under the timeline: the chosen state's tasks
function tray10(g, p, s) {
  const sh = p.sh[s] || 'ok', pos = p.pos[s], multi = p.lanes.length > 1, tg = laneTarget(g, s);
  const mine = p.all.filter(t => inLane(t, s));
  const open = mine.filter(t => !t.done).map(t => ({ t, s: ts(t) })).sort((a, b) => RANK[b.s.tone] - RANK[a.s.tone] || (a.s.wait || 0) - (b.s.wait || 0) || ((a.t.currentDeadline || '9') < (b.t.currentDeadline || '9') ? -1 : 1));
  const done = mine.filter(t => t.done).sort((a, b) => (b.doneOn || '').localeCompare(a.doneOn || ''));
  return '<section class="card g-tray" aria-label="Tasks' + (multi ? ' in ' + esc(s) : '') + '"><div class="g-trh"><b>' + (multi ? SHP(sh, 9) + esc(s) : 'Tasks') + '</b>' + (multi ? pill(sh) : '') + '<span class="m">' + esc((pos < p.info.length ? 'Step ' + (pos + 1) + ', ' + p.info[pos].m.title : p.info.length ? 'Finished every step' : 'No steps yet') + (tg ? ' · target ' + fds(tg) : '') + ' · ' + plural(open.length, 'open task')) + '</span><button class="lk" type="button" data-tab="steps">See every state on Steps ›</button></div>' +
    (open.length ? open.map(x => trow10(g, x.t, { step: 1, noState: multi })).join('') : '<p class="clear">Nothing open' + (multi ? ' in ' + esc(s) : '') + '.</p>') +
    (done.length ? '<p class="g-sub">Done</p>' + done.slice(0, 4).map(t => trow10(g, t, { step: 1, noState: multi })).join('') : '') + '</section>';
}

// ================================================================ Goals: every goal, by status
function pageHead(label, parts, right) {
  return '<div class="pgh"><div><p class="date">' + label + '</p><h1 class="hrow">' + parts.map(x => { const n = x[0], l = x[1], t = x[2], k = x[3];
    return n ? (k ? '<button class="hk ' + (t || '') + '" type="button" ' + k + '>' + n + ' ' + l + '</button>' : '<span class="' + (t || '') + '">' + n + ' ' + l + '</span>') : '<span class="z">' + (x[4] || '0 ' + l) + '</span>'; }).join('<i aria-hidden="true">·</i>') + '</h1></div>' + (right || '') + '</div>';
}
const selectF = (id, label, opts, val) => '<label class="tbf"><span>' + label + '</span><select id="' + id + '">' + opts.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (v === val ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select></label>';
function miniPath(g, p) {
  return '<span class="gpath" aria-hidden="true">' + p.info.map((x, k) => { const lk = g.state === 'Achieved' ? { look: 'done' } : look10(g, p, k); return (k ? '<i class="b-ln' + (lk.look === 'done' ? ' dk' : '') + '"></i>' : '') + circ(k, lk.look, lk.tone); }).join('') + '</span>';
}
function viewGoals() {
  const all = D.goals, by = s => all.filter(g => g.state === s), F = S.gf || 'Active';
  const list = (F === 'All' ? all : by(F)).filter(g => !S.gown || g.owner === S.gown).slice().sort((a, b) => a.state !== b.state ? ['Active', 'On hold', 'Achieved', 'Dropped'].indexOf(a.state) - ['Active', 'On hold', 'Achieved', 'Dropped'].indexOf(b.state) : a.state === 'Active' ? RANK[PI(b).tone] - RANK[PI(a).tone] || ((a.target || '9') < (b.target || '9') ? -1 : 1) : (a.target || '') < (b.target || '') ? 1 : -1);
  const segs = ['Active', 'Achieved', 'On hold', 'Dropped', 'All'].map(s => '<button class="seg' + (F === s ? ' on' : '') + '" type="button" data-gf="' + s + '" aria-pressed="' + (F === s) + '">' + s + ' <small class="num">' + (s === 'All' ? all.length : by(s).length) + '</small></button>').join('');
  const owners = uniq(all.map(g => g.owner)).sort();
  const hidden = S.showConf ? 0 : S.base.goals.filter(g => L.yes(g.confidential)).length;
  const head = pageHead('Goals', [[by('Active').length, 'active'], [by('Achieved').length, 'achieved'], [by('On hold').length, 'on hold']], '<button class="btn pri sm" type="button" data-act="plan">Plan a goal</button>');
  if (!all.length) return head + firstRun();
  return head + '<section class="card"><div class="tb"><div class="segs" role="group" aria-label="Status">' + segs + '</div>' + (owners.length > 1 ? selectF('gown', 'Owner', [['', 'Everyone']].concat(owners), S.gown || '') : '') + '</div>' +
    (list.length ? list.map(g => {
      const p = PI(g), N = NS(p), st = g.state, cn = p.info[Math.min(p.cur, N - 1)], d = g.target ? dn(g.target) : null;
      const where = st === 'Achieved' ? 'All steps done' : !N ? 'No steps yet' : p.cur >= N ? 'Every step done' : 'Step ' + stepNo(p) + ' of ' + N + ' · ' + esc(cn.m.title);
      return '<div class="gr" data-grow="' + esc(g.id) + '"><div class="gc1"><div class="l1"><a class="gn" href="#goal-' + esc(g.id) + '">' + nmL(g) + '</a></div><div class="gm">' + gpill(g, p) + '</div></div>' +
        '<div class="gs num"><span>' + where + '</span>' + (N ? miniPath(g, p) : '') + '</div>' +
        '<div class="gt2 num"><b>' + (g.target ? fmt(g.target) : '–') + '</b><small' + (st === 'Active' && d !== null && d < 0 ? ' class="bad"' : '') + '>' + (st === 'Active' && d !== null ? (d < 0 ? plural(-d, 'day') + ' over' : plural(d, 'day') + ' left') : 'target') + '</small></div>' +
        '<div class="go2">' + (g.owner ? avatar(g.owner, 30) : '') + '<span>' + esc(g.owner || 'No owner') + '<small>' + esc(p.lanes.filter(Boolean).map(code).join(' ')) + '</small></span></div></div>';
    }).join('') : '<p class="clear pad">No ' + esc(F === 'All' ? '' : F.toLowerCase() + ' ') + 'goals' + (S.gown ? ' owned by ' + esc(S.gown) : '') + '.</p>') + '</section>' +
    (hidden ? '<p class="hnote">' + plural(hidden, 'confidential goal') + ' hidden. <button class="lk" type="button" data-act="conftoggle">Show</button></p>' : '');
}
