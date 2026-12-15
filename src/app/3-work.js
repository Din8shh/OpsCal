
// ================================================================ Work
function viewWork() {
  const w = S.work, inSt = t => !w.state || (t.statesEff || []).indexOf(w.state) >= 0;
  const open = D.tasks.filter(t => isActive(t.goal) && !t.done && inSt(t)), att = attention().filter(inSt), doneL = D.tasks.filter(t => t.done && !t.cancelled && isActive(t.goal) && inSt(t));
  const soon = open.filter(t => t.daysLeft !== null && t.daysLeft <= 7);
  const segs = [['nudge', 'Needs a nudge', att.length], ['week', 'Due this week', soon.length], ['open', 'All open', open.length], ['done', 'Done', doneL.length]];
  let list = w.seg === 'nudge' ? att : w.seg === 'week' ? soon : w.seg === 'done' ? doneL : open;
  if (w.person) list = list.filter(t => t.owner === w.person);
  if (w.q) { const q = w.q.toLowerCase(); list = list.filter(t => (t.title + ' ' + t.owner + ' ' + (M.g[t.goal] || {}).title + ' ' + t.team).toLowerCase().indexOf(q) >= 0); }
  if (w.seg === 'done') list = list.slice().sort(byKey(t => t.doneOn || '')).reverse();
  else if (w.seg !== 'nudge') list = list.slice().sort(byKey(t => t.currentDeadline || '9'));
  const owners = uniq(open.map(t => t.owner).concat(w.person ? [w.person] : [])).sort();
  const late = t => t.lateText || t.status === 'Blocked' || t.overdueBy > 0;
  const groups = w.seg === 'done' ? [['Done', list]] : w.seg === 'nudge' ? [['Waiting on someone', list]] : [['Late or stuck', list.filter(late)], ['This week', list.filter(t => !late(t) && t.daysLeft !== null && t.daysLeft <= 7)], ['Later', list.filter(t => !late(t) && (t.daysLeft === null || t.daysLeft > 7))]];
  const used = uniq([].concat.apply([], active().map(g => g.states || [])));
  const states = allStates().filter(x => used.indexOf(x) >= 0);
  return '<section class="hero"><div class="eyebrow">Every task across every goal</div><h1>' + (att.length ? word(att.length) + (att.length === 1 ? ' thing is' : ' things are') + ' waiting on someone.' : 'Nothing is waiting on anyone.') + '</h1>' +
    '<div class="gacts"><button class="btn primary sm" type="button" data-act="addtask">' + icon('plus', 15) + 'Add task</button><button class="btn sm" type="button" data-act="addchain">' + icon('approve', 15) + 'Approval chain</button></div></section>' +
    '<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:22px;align-items:center"><div class="seg" role="tablist" aria-label="Which tasks">' + segs.map(s => '<button type="button" role="tab" aria-selected="' + (w.seg === s[0]) + '" class="' + (w.seg === s[0] ? 'on' : '') + '" data-seg="' + s[0] + '">' + s[1] + '<span class="c num">' + s[2] + '</span></button>').join('') + '</div>' +
    '<div class="wfilters">' + (states.length > 1 ? '<select class="select" id="wstate" aria-label="State"><option value="">All states</option>' + states.map(x => '<option' + (w.state === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' : '') +
    '<label class="search"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input id="wq" type="search" placeholder="Search tasks, people, goals" value="' + esc(w.q) + '" aria-label="Search tasks"></label></div></div>' +
    (owners.length ? '<div class="faces" role="group" aria-label="Filter by person"><button class="face' + (!w.person ? ' on' : '') + '" type="button" data-person="" title="Everyone" aria-pressed="' + !w.person + '" style="width:36px;height:36px;display:grid;place-items:center;background:var(--soft);font-size:12px;font-weight:600">All</button>' + owners.map(n => '<button class="face' + (w.person === n ? ' on' : '') + '" type="button" data-person="' + esc(n) + '" title="' + esc(n) + '" aria-label="' + esc(n) + '" aria-pressed="' + (w.person === n) + '">' + avatar(n, 32) + '</button>').join('') + '</div>' : '') +
    (phone() && list.length && w.seg !== 'done' && !store.get('gt.swiped') ? '<p class="swhint">' + icon('arrow', 14) + 'Swipe a task right to finish it, or left to nudge its owner.</p>' : '') +
    (w.person ? '<p style="margin-top:10px" class="muted">Showing work owned by <b style="color:var(--ink)">' + esc(w.person) + '</b>. <button class="linkb" type="button" data-person="">Show everyone</button></p>' : '') +
    '<div class="card" style="margin-top:18px;overflow:hidden">' + (list.length ? groups.filter(gr => gr[1].length).map(gr => '<div class="wgroup"><h3>' + gr[0] + ' · ' + gr[1].length + '</h3>' + gr[1].map(t => row(t, true)).join('') + '</div>').join('')
      : '<p style="padding:40px;text-align:center" class="muted">' + (D.tasks.length ? 'Nothing here. Try another filter.' : 'No tasks yet. Open a goal and add the work behind each milestone.') + '</p>') + '</div>';
}

// ================================================================ Horizon (calendar)
// Open approvals and overdue work, at their current deadline. Tap one to open it.
// Used on the Horizon bars and on a goal's journey line.
function markList(list) {
  return list.filter(t => !t.done && !t.cancelled && t.currentDeadline && (t.type === 'Approval' || t.overdueBy > 0));
}
function markTip(t) {
  const ap = t.type === 'Approval', od = t.overdueBy > 0;
  return (ap ? 'Approval: ' : '') + t.title + (ap ? (t.owner ? ', with ' + t.owner : ', no approver yet') + ' (' + t.status.toLowerCase() + ')' : t.owner ? ', ' + t.owner : '') +
    (od ? ', ' + plural(t.overdueBy, 'day') + ' late' : ', due ' + fmt(t.currentDeadline));
}
function mark1(t, left, extra) {
  const ap = t.type === 'Approval', od = t.overdueBy > 0, tip = markTip(t);
  return '<button class="hm' + (ap ? ' ap' : '') + (od ? ' od' : '') + '" type="button" data-open="' + esc(t.id) + '" style="left:' + left.toFixed(2) + '%' + (extra || '') + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + (od ? '<span class="d">+' + t.overdueBy + 'd</span>' : '') + '</button>';
}
function marks(g, x) {
  return markList(D.tasks.filter(t => t.goal === g.id)).map(t => mark1(t, x(t.currentDeadline))).join('');
}
// On the journey line: a marker that would sit on a milestone or the Today dot moves just beside
// it, on the line; markers closer than 14px become one marker with a count, which lists them when
// tapped. A days-late label sits
// on the left (the past side) when there is room, else on the right, else only in the tooltip.
function journeyMarks(list, x, stations) {
  const vw = window.innerWidth || 1280, small = vw <= 600;
  const w = Math.max(200, Math.min(vw, 1280) - 2 * Math.max(16, vw * 0.03) - (small ? 68 : 124));
  const groups = [], spx = stations.map(s => s / 100 * w);
  markList(list).sort(byKey(t => t.currentDeadline)).forEach(t => {
    const p = x(t.currentDeadline), at = p / 100 * w;
    const near = spx.filter(s => Math.abs(s - at) < 18).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0];
    const side = near === undefined ? 0 : at <= near ? -1 : 1, px = at + side * 19, last = groups[groups.length - 1];
    if (last && px - last.px < 14) last.ts.push(t); else groups.push({ p: p, px: px, side: side, ts: [t] });
  });
  const edge = small ? -30 : -58, room = 46, clear = (a, b) => !spx.some(s => s > a - 9 && s < b + 9);
  return groups.map((gr, i) => {
    const ts = gr.ts, late = Math.max.apply(null, ts.map(t => t.overdueBy || 0)), prev = groups[i - 1], next = groups[i + 1];
    const leftOk = gr.side <= 0 && gr.px - room > edge && (!prev || gr.px - prev.px > room) && clear(gr.px - room, gr.px - 8);
    const rightOk = (!next || next.px - gr.px > room) && clear(gr.px + 8, gr.px + room);
    const lab = late > 0 && (leftOk || rightOk) ? '<span class="d">+' + late + 'd</span>' : '';
    const cls = 'hm' + (ts.length > 1 ? ' many' : '') + (lab && !leftOk ? ' r' : '') + (ts.some(t => t.type === 'Approval') ? ' ap' : '') + (late > 0 ? ' od' : '');
    const style = 'left:' + gr.p.toFixed(2) + '%' + (gr.side ? ';margin-left:' + gr.side * 19 + 'px' : '');
    if (ts.length === 1) { const tip = markTip(ts[0]); return '<button class="' + cls + '" type="button" data-open="' + esc(ts[0].id) + '" style="' + style + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + lab + '</button>'; }
    const tip = ts.length + ' items: ' + ts.map(markTip).join('; ');
    return '<button class="' + cls + '" type="button" data-marks="' + esc(ts.map(t => t.id).join(',')) + '" aria-haspopup="menu" style="' + style + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + ts.length + lab + '</button>';
  }).join('');
}
const APL = '<span class="apl">' + icon('approve', 13) + 'Approval</span> ';
function viewHorizon() {
  const goals = active();
  const head = '<section class="hero"><div class="eyebrow">The horizon</div><h1>Every goal on one line of time.</h1><p class="lede">Each bar runs from a goal\'s start to its flag. The coloured part is work done; if it trails the Today line, the goal is behind pace.</p>' +
    '<div class="hzkey"><span><i class="k s"></i>Milestone</span><span><i class="k hm ap"></i>Approval</span><span><i class="k hm od"></i>Overdue, with days late</span></div></section>';
  if (!goals.length) return head + '<div class="card empty" style="margin-top:26px"><h3>No goals in motion</h3><p>Plan a goal and it shows here as a bar from its start to its target date.</p><div class="acts"><button class="btn primary" type="button" data-act="plan">' + icon('plus', 15) + 'Plan a new goal</button></div></div>';
  const s0 = goals.reduce((m, g) => g.start && g.start < m ? g.start : m, S.today), e0 = goals.reduce((m, g) => g.target > m ? g.target : m, S.today);
  const a = P(s0), b = P(e0), months = [];
  let y = a.y, mo = a.m;
  while ((y < b.y || (y === b.y && mo <= b.m)) && months.length < 48) { months.push([y, mo]); mo++; if (mo > 12) { mo = 1; y++; } }
  const first = months[0][0] + '-' + String(months[0][1]).padStart(2, '0') + '-01';
  const lm = months[months.length - 1], last = (lm[1] === 12 ? lm[0] + 1 : lm[0]) + '-' + String(lm[1] === 12 ? 1 : lm[1] + 1).padStart(2, '0') + '-01';
  const span = Math.max(1, L.diff(last, first)), x = d => clamp(L.diff(d, first) / span * 100, 0, 100);
  const lanes = goals.map((g, i) => {
    const ms = D.milestones.filter(m => m.goal === g.id), st = g.start || S.today, w = Math.max(.5, x(g.target) - x(st));
    return '<div class="lane"><a class="lt" href="#goal-' + esc(g.id) + '">' + ring(g, 34, { center: false, now: false }) + '<span>' + esc(g.title) + '<small>' + esc(say(g).t) + '</small></span></a><div class="lb">' +
      '<div class="bar2 tone-' + tone(g.health) + '" style="left:' + x(st).toFixed(2) + '%;width:' + w.toFixed(2) + '%;--w:' + (g.pct || 0) + '%;--i:' + i + '"><i></i></div>' +
      ms.map(m => '<a class="s' + (m.done ? ' done' : '') + '" href="#goal-' + esc(g.id) + '" style="left:' + x(m.due).toFixed(2) + '%" title="' + esc(m.title + ', ' + (m.done ? 'done' : 'by ' + fmt(m.due))) + '" aria-label="' + esc(m.title) + '"></a>').join('') +
      marks(g, x) +
      '<span class="tg" style="left:' + x(g.target).toFixed(2) + '%" title="Target ' + fmt(g.target) + '"><svg width="14" height="30" viewBox="0 0 22 48" aria-hidden="true"><path d="M2 2v46" stroke="currentColor" stroke-width="3"/><path d="M3 3h15l-3.5 5L18 13H3z" fill="currentColor"/></svg></span></div></div>';
  }).join('');
  const items = [];
  for (let i = 0; i < 35; i++) { const d = L.addDays(S.today, i); eventsOn(d).forEach(e => items.push(Object.assign({ d }, e))); }
  const overdue = D.tasks.filter(t => !t.done && t.overdueBy > 0 && isActive(t.goal)).sort(byKey(t => t.currentDeadline));
  const wk = d => { const n = L.diff(d, S.today); return n < 7 ? 'This week' : n < 14 ? 'Next week' : 'In ' + Math.floor(n / 7) + ' weeks'; };
  let lastW = '', ag = '';
  if (overdue.length) ag += '<div class="wk" style="color:var(--bad-ink)">Overdue</div>' + overdue.map(t => '<button class="ag" type="button" data-open="' + esc(t.id) + '"><span class="dt">' + DAYN[dow(t.currentDeadline)] + ' ' + fmt(t.currentDeadline) + '</span><span>' + (t.type === 'Approval' ? APL : '') + esc(t.title) + '<span class="faint" style="display:block;font-size:13px">' + esc(M.g[t.goal].title) + (t.owner ? ' · ' + (t.type === 'Approval' ? 'with ' : '') + esc(t.owner) : '') + '</span></span><span class="st tone-bad">' + esc(t.lateText || 'Overdue') + '</span></button>').join('');
  items.forEach(e => {
    const w = wk(e.d); if (w !== lastW) { ag += '<div class="wk">' + w + '</div>'; lastW = w; }
    const inner = '<span class="dt">' + DAYN[dow(e.d)] + ' ' + fmt(e.d) + '</span><span>' + (e.k === 'goal' ? '<b>⚑ ' + esc(e.t) + '</b>' : e.k === 'ms' ? '<b>◆ ' + esc(e.t) + '</b>' : (e.a ? APL : '') + esc(e.t)) + '<span class="faint" style="display:block;font-size:13px">' + esc(M.g[e.g].title) + (e.id && M.t[e.id].owner ? ' · ' + (e.a ? 'with ' : '') + esc(M.t[e.id].owner) : '') + '</span></span>' + (e.id ? '<span class="st tone-' + stTone(M.t[e.id].status) + '">' + esc(M.t[e.id].status) + '</span>' : '<span></span>');
    ag += e.id ? '<button class="ag" type="button" data-open="' + esc(e.id) + '">' + inner + '</button>' : '<a href="#goal-' + esc(e.g) + '">' + inner + '</a>';
  });
  return head + '<div class="card hz" style="margin-top:26px"><div class="in"><div class="months" style="grid-template-columns:repeat(' + months.length + ',minmax(0,1fr))">' + months.map((m, i) => '<div' + (phone() ? ' title="' + MONTH[m[1] - 1] + ' ' + m[0] + '"' : '') + '>' + (phone() ? MON[m[1] - 1].slice(0, months.length > 8 ? 1 : 3) : MON[m[1] - 1] + (m[1] === 1 || i === 0 ? ' ' + m[0] : '')) + '</div>').join('') + '</div>' +
    '<div style="position:relative">' + lanes + '<div class="hzl"><div class="todayl" style="left:' + x(S.today).toFixed(2) + '%"><span>Today</span></div></div></div></div></div>' +
    '<div class="sec"><h2>Coming up in the next five weeks</h2></div><div class="card agenda">' + (ag || '<p class="muted" style="padding:20px 0">Nothing due.</p>') + '</div>';
}

// ================================================================ People
function viewPeople() {
  const teams = teamOrder();
  const open = D.tasks.filter(t => isActive(t.goal) && !t.done);
  const heads = allStates().filter(x => x !== 'Head office');
  return '<section class="hero"><div class="eyebrow">People</div><h1>Who is carrying what.</h1><p class="lede">Each bar is one open task. Red ones are late or blocked. Tap a person to see their work, role and states.</p>' +
    '<div class="gacts"><button class="btn primary sm" type="button" data-addperson="">' + icon('plus', 15) + 'Add person</button><button class="btn sm" type="button" data-addteam="1">' + icon('HR', 15) + 'Add a team</button></div></section>' +
    '<div class="teams" style="margin-top:26px">' + teams.map((tm, i) => {
      const ppl = S.base.people.filter(p => p.team === tm).sort((a, b) => (a.active === false) - (b.active === false) || (a.person < b.person ? -1 : 1));
      const live = ppl.filter(p => p.active !== false).length;
      return '<section class="card team rise" style="--i:' + i + '"><h3>' + esc(tm) + '<span class="faint" style="font-weight:500">' + live + '</span></h3>' + (ppl.length ? '' : '<p class="faint" style="font-size:14px;margin:4px 0 8px">Nobody in this team yet.</p>') + ppl.map(p => {
        const mine = open.filter(t => t.owner === p.person), bad = mine.filter(t => t.lateText || t.status === 'Blocked').length;
        return '<button class="pp' + (p.active === false ? ' off' : '') + '" type="button" data-personcard="' + esc(p.person) + '">' + avatar(p.person, 36) + '<span><span class="nm">' + esc(p.person) + '</span><span class="rl" style="display:block">' + (p.active === false ? 'No longer active' : p.state ? 'Head of ' + esc(p.state) : esc(p.role || '')) + '</span></span>' +
          '<span class="load" role="img" aria-label="' + plural(mine.length, 'open task') + (bad ? ', ' + bad + ' late or blocked' : '') + '">' + mine.slice(0, 8).map((t, k) => '<i class="' + (k < bad ? 'bad' : 'on') + '"></i>').join('') + (mine.length > 8 ? '<span class="faint" style="font-size:12px">+' + (mine.length - 8) + '</span>' : '') + (mine.length ? '' : '<span class="faint" style="font-size:12.5px">Free</span>') + '</span></button>';
      }).join('') + '<button class="addp" type="button" data-addperson="' + esc(tm) + '">' + icon('plus', 15) + 'Add to ' + esc(tm) + '</button></section>';
    }).join('') + '</div>' +
    '<div class="sec"><h2>State heads</h2><span class="aside">Suggested as owner when a task is repeated in each state</span></div><div class="card" style="padding:10px"><div class="heads">' +
    heads.map(x => { const h = stateHead(x); return '<button type="button" data-act="sethead" data-s="' + esc(x) + '">' + (h ? avatar(h.person, 32) : '<span class="av" style="width:32px;height:32px;background:var(--soft);color:var(--faint);font-size:12px">' + esc(L.stateCode(x)) + '</span>') + '<span><b>' + esc(x) + '</b><span class="s">' + (h ? esc(h.person + (h.team ? ' · ' + h.team : '')) : 'No head yet') + '</span></span></button>'; }).join('') + '</div></div>';
}

// ================================================================ the side sheet: task, person, team
function openSheet(id, mode) {
  const was = S.sheet; S.sheet = id; S.sheetMode = mode || '';
  if (was !== id) $('#sheet').innerHTML = '';
  renderSheet();
  const sh = $('#sheet');
  if (!sh.classList.contains('on')) { S.sheetFrom = document.activeElement; setTimeout(() => { const f = $('#sheet h2') || $('#sheet .x'); if (f) { f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); } }, 60); }
  sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
}
function closeSheet() {
  if (!S.sheet) return;
  S.sheet = ''; S.sheetMode = ''; $('#sheet').classList.remove('on'); $('#sheet').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on');
  if (S.sheetFrom && document.contains(S.sheetFrom)) try { S.sheetFrom.focus({ preventScroll: true }); } catch (e) {}
}
function renderSheet() {
  if (!S.sheet || !D) return;
  const el = $('#sheet');
  keepInputs(el, () => {
    if (S.sheet === 'new') newSheet();
    else if (S.sheet === 'install') installSheet();
    else if (S.sheet === 'team:new') teamSheet();
    else if (S.sheet.indexOf('person:') === 0) personSheet();
    else taskSheet();
  });
}
const NEEDS_DETAIL = { Delayed: 1, Blocked: 1, 'Sent back': 1 };
function taskSheet() {
  const t = M.t[S.sheet]; if (!t) { closeSheet(); return; }
  const g = M.g[t.goal], m = M.m[t.milestone], list = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES, mode = S.sheetMode;
  const lateTone = t.done ? 'mute' : t.status === 'Blocked' || t.status === 'Sent back' || t.overdueBy ? 'red' : 'amber';
  let b = '<div class="tags"><span class="faint" style="font-size:13px;font-weight:600">' + (t.type === 'Approval' ? 'Approval' : 'Task') + '</span>' + (t.critical && !t.done ? '<span class="crit" title="If this slips, the goal date slips">On the critical path</span>' : '') + (g && g.confidential ? lockTag(g) : '') + '</div>' +
    '<h2>' + esc(t.title) + '</h2>' + (t.lateText ? '<p class="late ' + lateTone + '">' + esc(t.lateText) + '</p>' : '') +
    '<div class="stpick" role="group" aria-label="Status">' + list.map(s => '<button type="button" class="tone-' + stTone(s) + (t.status === s ? ' on' : '') + '" data-set="' + esc(t.id) + '" data-to="' + esc(s) + '" aria-pressed="' + (t.status === s) + '">' + esc(s) + '</button>').join('') + '</div>';
  if (NEEDS_DETAIL[mode]) b += statusModeForm(t, mode);
  else if (mode === 'unblock') b += '<form class="card mode" data-form="unblock"><b class="q">Unblock: what changed?</b><label class="f" style="margin-top:10px"><span class="fl">Note <span class="hint">optional</span></span><input id="ubnote" name="note" placeholder="e.g. Inspector visited, licence on its way"></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn sm" type="button" data-cancelmode="1">Cancel</button><button class="btn sm primary" type="submit">Unblock</button></div></form>';
  if (t.status === 'Blocked' && !mode) {
    const bl = [['Kind', t.blockerType], ['Who has to clear it', t.clearBy], ['Expected to clear', t.clearDate ? fmtL(t.clearDate) + (t.clearOverdueBy ? ', ' + plural(t.clearOverdueBy, 'day') + ' ago' : '') : ''], ['Blocked for', plural(t.statusDays || 0, 'day')]].filter(x => x[1]);
    b += '<div class="blk" style="margin-top:16px"><b>' + esc(t.delayReason || 'Blocked') + '</b><div class="bf">' + bl.map(x => '<div><span>' + esc(x[0]) + '</span>' + esc(x[1]) + '</div>').join('') + '</div>' +
      (t.escalatedTo ? '<div class="esc">' + icon('alert', 14) + 'Escalated to ' + esc(t.escalatedTo) + (t.escalationLevel === 2 ? ' (Business Head)' : ' (goal owner)') + '</div>' : '') +
      '<button class="btn sm" type="button" data-act="unblock" data-id="' + esc(t.id) + '">' + icon('check', 14) + 'Unblock</button></div>';
  } else if (!mode && !t.done && t.delayReason && /^Sent back by /.test(t.delayReason)) b += '<div class="blk" style="margin-top:16px"><b>Sent back for changes</b>' + esc(t.delayReason.replace(/^Sent back by /, '')) + '<div style="margin-top:6px;font-size:13px">Mark it done when it is fixed, and it goes back to the approver.</div></div>';
  else if (!mode && !t.done && t.delayReason && (t.status === 'Sent back' || t.status === 'Delayed')) b += '<div class="blk' + (t.status === 'Delayed' ? ' warn' : '') + '" style="margin-top:16px"><b>' + (t.status === 'Sent back' ? 'Why it was sent back' : 'Why it moved') + '</b>' + esc(t.delayReason) + '</div>';
  const copies = t.group ? D.tasks.filter(x => x.group === t.group && x.id !== t.id) : [];
  b += '<dl class="kv"><div><dt>' + (t.type === 'Approval' ? 'Approver' : 'Owner') + '</dt><dd>' + who(t.owner, 22) + '</dd></div><div><dt>Team</dt><dd>' + esc(t.team || '—') + '</dd></div>' +
    '<div><dt>Due</dt><dd>' + esc(fmtL(t.currentDeadline)) + (t.revisedDue ? ' <s class="faint" title="First planned date">' + esc(fmt(t.due)) + '</s>' : '') + '</dd></div>' + (t.done && !t.cancelled ? '<div><dt><label for="doneOnIn">' + (t.type === 'Approval' ? 'Approved on' : 'Finished on') + '</label></dt><dd><input type="date" id="doneOnIn" class="dinp" value="' + esc(t.doneOn || S.today) + '" max="' + esc(S.today) + '" data-id="' + esc(t.id) + '"><span class="faint" style="display:block;font-size:12px;margin-top:3px">' + (t.delayedBy > 0 ? plural(t.delayedBy, 'day') + ' after its ' + (t.revisedDue ? 'first planned' : 'due') + ' date. ' : 'On time. ') + 'Change it if it was finished earlier.</span></dd></div>' : '<div><dt>Starts</dt><dd>' + esc(t.start ? fmtL(t.start) : '—') + '</dd></div>') +
    (g && (g.states || []).length ? '<div><dt>States</dt><dd>' + esc(t.states.length ? t.states.join(', ') : g.states.length > 1 ? 'All ' + g.states.length + ' of the goal\'s states' : g.states[0]) + '</dd></div>' : '') +
    '<div><dt>Supporting teams</dt><dd>' + esc((t.supportingTeams || []).join(', ') || '—') + '</dd></div><div><dt>In this status</dt><dd>' + (t.statusSince ? esc(fmt(t.statusSince)) + (t.statusDays ? ' · ' + plural(t.statusDays, 'day') : '') : '—') + '</dd></div></dl>';
  if (t.link || (m && m.link) || (g && g.link)) b += '<div class="lbl">Files</div><div class="files">' + (t.link ? fileLink(t.link, 'This ' + (t.type === 'Approval' ? 'approval' : 'task') + '\'s ' + linkKind(t.link).replace('Link', 'file')) : '') + (m && m.link ? fileLink(m.link, 'Milestone: ' + m.title) : '') + (g && g.link ? fileLink(g.link, 'Goal: ' + g.title) : '') + '</div>';
  if (t.remarks) b += '<div class="lbl">Notes</div><div class="note">' + esc(t.remarks) + '</div>';
  if (copies.length) b += '<div class="lbl">Same task in other states</div>' + copies.map(x => '<button class="dep" type="button" data-open="' + esc(x.id) + '"><span>' + esc(x.states.join(', ')) + '<span class="s2">' + esc(x.owner) + ' · due ' + fmt(x.currentDeadline) + '</span></span><span class="tag tone-' + stTone(x.status) + '">' + esc(x.status) + '</span></button>').join('');
  const deps = (t.dependsOn || []).map(id => M.t[id]).filter(Boolean), hiddenDeps = (t.dependsOn || []).filter(id => !M.t[id]).length, after = (t.dependents || []).map(id => M.t[id]).filter(Boolean);
  if (deps.length || hiddenDeps) b += '<div class="lbl">Can\'t start until these are done</div>' + deps.map(x => '<button class="dep" type="button" data-open="' + esc(x.id) + '"><span>' + esc(x.title) + '</span><span class="tag tone-' + stTone(x.status) + '">' + esc(x.status) + '</span></button>').join('') +
    (hiddenDeps ? '<div class="dep"><span>' + icon('lock', 13) + ' ' + (hiddenDeps === 1 ? 'A confidential task' : hiddenDeps + ' confidential tasks') + '</span><span class="faint" style="font-size:13px">' + (t.waitingOn.some(id => !M.t[id]) ? 'not done yet' : 'done') + '</span></div>' : '');
  if (after.length) b += '<div class="lbl">Unlocks ' + plural(t.unblocks || after.length, 'task') + '</div>' + after.map(x => '<button class="dep" type="button" data-open="' + esc(x.id) + '"><span>' + esc(x.title) + '</span><span class="faint" style="font-size:13px">' + esc(x.owner) + '</span></button>').join('');
  const ups = D.updates.filter(u => u.item === t.id);
  b += '<div class="lbl">Updates</div><form data-form="update" data-item="' + esc(t.id) + '"><textarea id="sheetNote" name="text" aria-label="Add an update" placeholder="Add an update for the team" style="width:100%;min-height:64px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)"></textarea><div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn sm" type="submit">Post update</button></div></form>' +
    (ups.length ? '<div>' + feed(ups, false) + '</div>' : '');
  const canDelete = t.status === 'Not started' || (t.type === 'Approval' && t.status === 'Waiting');
  $('#sheet').innerHTML = '<div class="sh"><span>' + (g ? '<a href="#goal-' + esc(g.id) + '" data-close="sheet">' + esc(g.title) + '</a>' : '') + (m ? ' / ' + esc(m.title) : '') + '</span><button class="x" type="button" data-close="sheet" aria-label="Close">' + icon('x', 18) + '</button></div><div class="sb">' + b + '</div>' +
    '<div class="sf">' + (canDelete ? '<button class="btn sm ghost danger" type="button" data-act="deltask" data-id="' + esc(t.id) + '">' + icon('trash', 15) + 'Delete</button>' : '') + '<div class="r"><button class="btn sm" type="button" data-act="taskbefore" data-id="' + esc(t.id) + '">Add a step before</button><button class="btn sm primary" type="button" data-act="edittask" data-id="' + esc(t.id) + '">' + icon('edit', 15) + 'Edit details</button></div></div>';
}
function statusModeForm(t, mode) {
  const copy = {
    Delayed: { q: 'Why is it late, and when will it be done?', intro: 'The first planned date (' + fmtL(t.due) + ') is kept, so the delay stays visible.', ph: 'e.g. Vendor moved the delivery by two weeks', ok: 'Mark as delayed' },
    Blocked: { q: 'What is in the way?', intro: 'It goes to the top of "Who to nudge" so someone can help clear it.', ph: 'e.g. Waiting for the state inspector\'s visit', ok: 'Mark as blocked' },
    'Sent back': { q: 'Why was it sent back?', intro: 'Say what needs to change before it can be approved.', ph: 'e.g. Needs a third vendor quote', ok: 'Send back' }
  }[mode];
  const esc1 = (D.settings.escalateDays || [1, 3]);
  const req = mode === 'Sent back' ? chainRequest(t) : null;
  return '<form class="card mode" data-form="reason"><b class="q">' + copy.q + '</b><p class="muted" style="font-size:14px;margin-top:4px">' + esc(copy.intro) + '</p>' +
    (mode === 'Delayed' ? '<label class="f" style="margin-top:12px"><span class="fl">New date</span><input id="mRev" type="date" name="revisedDue" value="' + esc(t.revisedDue || L.addDays(t.currentDeadline || S.today, 7)) + '" required></label>' : '') +
    '<label class="f" style="margin-top:12px"><span class="fl">Reason</span><textarea id="mReason" name="reason" required placeholder="' + esc(copy.ph) + '">' + esc(t.status === mode ? t.delayReason : '') + '</textarea></label>' +
    (mode === 'Blocked' ? '<div class="f" style="margin-top:12px"><span class="fl">What kind of blocker?</span><div class="pickchips">' + L.BLOCKER_TYPES.map(x => '<label><input type="radio" name="blockerType" value="' + esc(x) + '"' + ((t.blockerType || L.BLOCKER_TYPES[0]) === x ? ' checked' : '') + '>' + esc(x) + '</label>').join('') + '</div></div>' +
      '<div class="row2" style="margin-top:12px"><label class="f"><span class="fl">Who has to clear it?</span><input id="mClear" name="clearBy" list="dl-sheet" autocomplete="off" value="' + esc(t.clearBy || '') + '" placeholder="A person, team or outside party">' + peopleList('dl-sheet') + '</label><label class="f"><span class="fl">Expected to clear by</span><input id="mClearD" type="date" name="clearDate" value="' + esc(t.clearDate || '') + '"></label></div>' +
      '<div class="msg info" style="margin-top:12px">If it is still blocked after ' + plural(Number(esc1[0]) || 1, 'day') + ', the goal owner is flagged. After ' + plural(Number(esc1[1]) || 3, 'day') + ', the Business Head is.</div>' +
      '<label class="f" style="margin-top:12px"><span class="fl">New due date <span class="hint">optional, if the date moves</span></span><input id="mRev2" type="date" name="revisedDue" value="' + esc(t.revisedDue || '') + '"></label>' : '') +
    (req ? '<div class="msg info" style="margin-top:12px"><b>' + esc(req.title) + '</b> reopens for ' + esc(req.owner) + ' with your reason. When they mark it done again, the approvals start again from the first step.</div>' : '') +
    '<div class="out"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn sm" type="button" data-cancelmode="1">Cancel</button><button class="btn sm primary" type="submit">' + copy.ok + '</button></div></form>';
}
// One tap: done, approved, back to in progress. A reason or a date is asked only where it is needed.
function quickStatus(id, to, el) {
  const t = M.t[id]; if (!t || t.status === to) return;
  if (NEEDS_DETAIL[to]) { openSheet(id, to); setTimeout(() => { const f = $('#mRev') || $('#mReason'); if (f) f.focus(); }, 80); return; }
  const raw = S.base.tasks.find(x => x.id === t.id) || t;
  const before = { id: t.id, status: t.status, _undo: true };
  ['revisedDue', 'delayReason', 'doneOn', 'blockerType', 'clearBy', 'clearDate', 'statusSince'].forEach(k => { before[k] = raw[k] || ''; });
  const waits = (to === 'Done' || to === 'Approved') ? t.waitingOn.map(x => M.t[x] ? '"' + M.t[x].title + '"' : 'a confidential task') : [];
  const rect = el && el.getBoundingClientRect && el.getBoundingClientRect();
  const msBefore = t.milestone && M.m[t.milestone] ? M.m[t.milestone].done : false, gBefore = M.g[t.goal] ? M.g[t.goal].doneCount : 0;
  snapPrev();
  save('updateStatus', { id: t.id, status: to }).then(() => {
    const row = $('[data-row="' + CSS.escape(id) + '"]'); if (row) row.classList.add('flash');
    const nt = M.t[id], g = M.g[t.goal];
    if (nt && nt.done && !nt.cancelled && rect && rect.width) spark(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const undo = () => { snapPrev(); save('updateStatus', before).then(() => toast('Undone'), fail); };
    const msNow = nt && nt.milestone && M.m[nt.milestone];
    const note = waits.length ? ' It was still waiting on ' + waits.join(', ') + '.' : '';
    if (msNow && msNow.done && !msBefore) {
      const st = $('.stn[data-ms="' + CSS.escape(nt.milestone) + '"]'); if (st) st.classList.add('ripple');
      confetti(60); toast('Milestone reached: ' + msNow.title + note, { undo });
    } else if (g && g.state === 'Active' && g.total && g.doneCount === g.total && g.doneCount > gBefore) { confetti(140); toast('Every task in ' + g.title + ' is done. Mark the goal achieved from Edit goal.' + note, { undo }); }
    else toast(nt && nt.done && !nt.cancelled ? (nt.type === 'Approval' ? 'Approved. ' : 'Done. ') + (g ? g.doneCount + ' of ' + g.total + ' tasks in this goal.' : '') + note : '"' + t.title + '" is now ' + to.toLowerCase() + '.', { undo, more: nt && nt.done && !nt.cancelled ? finishedEarlier(id) : null });
  }, e => { S.prev = null; fail(e); });
}
// After a quick tick, the toast offers to set the real finish date (it defaults to today).
const finishedEarlier = id => ({ label: 'Finished earlier?', fn: () => { openSheet(id); setTimeout(() => { const f = $('#doneOnIn'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); } }, 150); } });
function saveDoneOn(el) {
  const t = M.t[el.dataset.id]; if (!t || !t.done || t.cancelled) return;
  const d = el.value;
  if (!d || d === t.doneOn) { el.value = t.doneOn || ''; return; }
  if (d > S.today) { el.value = t.doneOn || ''; toast('The finish date can\'t be in the future.', { error: true }); return; }
  snapPrev();
  save('updateStatus', { id: t.id, status: t.status, doneOn: d, note: (t.type === 'Approval' ? 'Approval date' : 'Finish date') + ' changed to ' + fmtL(d) })
    .then(() => { const nt = M.t[t.id]; if (S.sheet === t.id) renderSheet(); toast((nt && nt.type === 'Approval' ? 'Approval date' : 'Finish date') + ' set to ' + fmtL(d) + (nt && nt.delayedBy > 0 ? '. That is ' + plural(nt.delayedBy, 'day') + ' after its ' + (nt.revisedDue ? 'first planned' : 'due') + ' date.' : '. That is on time.')); },
      e => { S.prev = null; el.value = t.doneOn || ''; fail(e); });
}
function submitReason(f) {
  const t = M.t[S.sheet], mode = S.sheetMode; if (!t) return;
  const out = $('.out', f), reason = f.elements.reason.value.trim();
  const d = { id: t.id, status: mode, delayReason: reason };
  if (mode === 'Delayed') d.revisedDue = f.elements.revisedDue.value;
  if (mode === 'Blocked') { d.blockerType = (f.querySelector('[name=blockerType]:checked') || {}).value || ''; d.clearBy = f.elements.clearBy.value.trim(); d.clearDate = f.elements.clearDate.value; d.revisedDue = $('#mRev2', f).value; }
  snapPrev();
  save('updateStatus', d).then(() => { S.sheetMode = ''; renderSheet(); toast(mode === 'Sent back' ? 'Sent back. The request reopens with your reason.' : 'Saved. The team can see why.'); },
    e => { S.prev = null; if (e && e.cancelled) return; out.innerHTML = '<div class="msg err" role="alert" style="margin-top:12px">' + esc(e.message || e) + '</div>'; });
}

// ---- person and team sheets (they write to Teams & People, and the Teams setting)
function personSheet() {
  const key = S.sheet.slice(7), isNew = key === '' || key.indexOf('new:') === 0, p = isNew ? { person: '', team: key.slice(4), role: '', states: [], state: '', active: true } : S.base.people.find(x => x.person === key);
  if (!p) { closeSheet(); return; }
  const states = allStates(), teams = teamOrder(), editing = isNew || S.sheetMode === 'edit';
  const heads = {}; S.base.people.forEach(x => { if (x.state && x.person !== p.person && x.active !== false) heads[x.state] = x.person; });
  let b = '';
  if (!isNew) {
    const open = D.tasks.filter(t => t.owner === p.person && isActive(t.goal) && !t.done).sort(byKey(t => t.currentDeadline));
    const owns = active().filter(g => g.owner === p.person);
    b += '<div style="display:flex;gap:14px;align-items:center;margin:6px 0 14px">' + avatar(p.person, 56) + '<div><h2 style="margin:0">' + esc(p.person) + '</h2><div class="muted">' + esc([p.role, p.team].filter(Boolean).join(' · ')) + (p.active === false ? ' · no longer active' : '') + '</div></div></div>' +
      '<dl class="kv" style="margin-top:6px"><div><dt>Works in</dt><dd>' + esc(L.list(p.states).join(', ') || 'All states') + '</dd></div><div><dt>State head of</dt><dd>' + esc(p.state || '—') + '</dd></div></dl>';
    if (owns.length) b += '<div class="lbl">Owns ' + plural(owns.length, 'goal') + '</div>' + owns.map(g => '<a class="dep" href="#goal-' + esc(g.id) + '"><span style="display:flex;gap:8px;align-items:center">' + ring(g, 20, { center: false, now: false }) + esc(g.title) + '</span><span class="faint" style="font-size:13px">' + esc(say(g).t) + '</span></a>').join('');
    b += '<div class="lbl">' + (open.length ? plural(open.length, 'open task') : 'No open tasks') + '</div>' + open.map(t => '<button class="dep" type="button" data-open="' + esc(t.id) + '"><span>' + esc(t.title) + '<span class="s2">' + esc(M.g[t.goal].title) + ' · due ' + fmt(t.currentDeadline) + '</span></span><span class="tag tone-' + stTone(t.status) + '">' + esc(t.status) + '</span></button>').join('');
  }
  if (editing) {
    b += '<form data-form="person" data-orig="' + esc(isNew ? '' : p.person) + '" class="' + (isNew ? '' : 'card') + '" style="' + (isNew ? '' : 'padding:16px;margin-top:18px;box-shadow:none') + '">' + (isNew ? '<h2>Add a person</h2><p class="muted" style="margin:-8px 0 8px">They will show in every owner and approver list, grouped by team.</p>' : '<b>Edit ' + esc(p.person) + '</b>') +
      '<label class="field"><span>Name</span><input id="pName" name="person" required autocomplete="off" value="' + esc(p.person) + '" placeholder="e.g. Rahul S."></label>' +
      '<label class="field"><span>Team</span><select name="team" id="pteam">' + teams.map(t => '<option' + (t === p.team ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '<option value="__new"' + (S.newTeam ? ' selected' : '') + '>New team…</option></select></label>' +
      '<label class="field" id="pnewteam"' + (S.newTeam ? '' : ' hidden') + '><span>New team name</span><input id="pNewTeam" name="newteam" placeholder="e.g. Legal"></label>' +
      '<label class="field"><span>Role <span class="faint" style="font-weight:400">pick one or type a new one</span></span><input id="pRole" name="role" list="roles" value="' + esc(p.role || '') + '" placeholder="e.g. Plant manager"><datalist id="roles">' + roleList().map(r => '<option value="' + esc(r) + '">').join('') + '</datalist></label>' +
      '<div class="lbl">Works in these states <span class="faint">leave empty for all</span></div><div class="chips2">' + states.map(st => '<label><input type="checkbox" name="states" value="' + esc(st) + '"' + (L.list(p.states).indexOf(st) >= 0 ? ' checked' : '') + '>' + esc(st) + '</label>').join('') + '</div>' +
      '<label class="field"><span>State head of</span><select name="state" id="pHead"><option value="">Not a state head</option>' + states.filter(st => st !== 'Head office').map(st => '<option value="' + esc(st) + '"' + (p.state === st ? ' selected' : '') + '>' + esc(st) + (heads[st] ? ' (replaces ' + esc(heads[st]) + ')' : '') + '</option>').join('') + '</select></label>' +
      '<p class="faint" style="font-size:13px;margin-top:8px">A state head is filled in as owner when a task is repeated for each state.</p>' +
      (isNew ? '' : '<label class="tick" style="margin-top:12px"><input type="checkbox" name="active"' + (p.active !== false ? ' checked' : '') + '><span><b>Active</b><small>Untick when someone leaves. Their past work stays on record.</small></span></label>') +
      '<div class="out"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">' + (isNew ? '' : '<button class="btn sm" type="button" data-cancelmode="1">Cancel</button>') + '<button class="btn sm primary" type="submit">' + (isNew ? 'Add person' : 'Save') + '</button></div></form>';
  }
  $('#sheet').innerHTML = '<div class="sh"><span>People' + (p.team ? ' / ' + esc(p.team) : '') + '</span><button class="x" type="button" data-close="sheet" aria-label="Close">' + icon('x', 18) + '</button></div><div class="sb">' + b + '</div>' +
    (isNew ? '' : '<div class="sf"><div class="r">' + (editing ? '' : '<button class="btn sm" type="button" data-editperson="1">' + icon('edit', 15) + 'Edit</button>') + '<button class="btn sm primary" type="button" data-personwork="' + esc(p.person) + '">See all their work</button></div></div>');
}
function savePerson(f) {
  const orig = f.dataset.orig, out = $('.out', f), name = (f.elements.person.value || '').trim();
  const err = m => { out.innerHTML = '<div class="msg err" role="alert" style="margin-top:12px">' + esc(m) + '</div>'; };
  if (!name) { f.elements.person.focus(); return err('Type their name.'); }
  let team = f.elements.team.value;
  if (team === '__new') { team = (f.elements.newteam.value || '').trim(); if (!team) { f.elements.newteam.focus(); return err('Type the new team\'s name.'); } }
  const d = { original: orig, person: name, team, role: f.elements.role.value.trim(), states: Array.from(f.querySelectorAll('input[name=states]:checked')).map(x => x.value), headOf: f.elements.state.value };
  if (d.headOf && !d.role) d.role = 'State head';
  const p = orig && S.base.people.find(x => x.person === orig);
  if (orig) {
    d.active = !!f.elements.active.checked;
    if (p && p.active !== false && !d.active && !f.dataset.ok) {
      const owns = D.tasks.filter(t => t.owner === p.person && !t.done).length, goals = D.goals.filter(g => g.owner === p.person && g.state === 'Active').length;
      if (owns || goals) { f.dataset.ok = '1'; return err(p.person + ' still owns ' + [owns ? plural(owns, 'open task') : '', goals ? plural(goals, 'active goal') : ''].filter(Boolean).join(' and ') + '. Give them to someone else first, or save again to mark ' + p.person + ' inactive anyway.'); }
    }
  }
  const was = d.headOf ? S.base.people.find(x => x.state === d.headOf && x.person !== orig && x.active !== false) : null;
  const run = () => save('savePerson', d).then(n => {
    S.newTeam = false; S.sheet = 'person:' + n; S.sheetMode = ''; renderSheet();
    toast((orig ? name + ' saved.' : name + ' added to ' + team + '. They now show in every owner list.') + (was ? ' ' + was.person + ' is no longer head of ' + d.headOf + '.' : ''));
  }, e => { if (!e || !e.cancelled) err(e.message || e); });
  // a brand-new team is also kept in Settings, so it stays even if this person moves later
  if (team !== '__new' && settings().teams.indexOf(team) < 0) save('addTeam', { team }).then(run, e => { if (!e || !e.cancelled) err(e.message || e); });
  else run();
}
function teamSheet() {
  $('#sheet').innerHTML = '<div class="sh"><span>People</span><button class="x" type="button" data-close="sheet" aria-label="Close">' + icon('x', 18) + '</button></div><div class="sb"><form data-form="team"><h2>Add a team</h2><p class="muted" style="margin:-8px 0 8px">A team is a group people belong to, such as Legal or Projects. It shows as its own card on People and as a group in every owner list. Add its people after.</p>' +
    '<label class="field"><span>Team name</span><input id="tName" name="team" required autocomplete="off" placeholder="e.g. Legal"></label>' +
    '<div class="lbl">Teams you have</div><p style="font-size:14px">' + esc(teamOrder().join(', ')) + '</p><div class="out"></div>' +
    '<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn sm primary" type="submit">Add team</button></div></form></div>';
}
function saveTeam(f) {
  const n = (f.elements.team.value || '').trim(), out = $('.out', f); if (!n) { f.elements.team.focus(); return; }
  save('addTeam', { team: n }).then(() => {
    closeSheet(); toast(n + ' added. Use "Add to ' + n + '" on its card to add people.');
    const last = $$('.team'); if (last.length) last[last.length - 1].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  }, e => { if (!e || !e.cancelled) out.innerHTML = '<div class="msg err" role="alert" style="margin-top:12px">' + esc(e.message || e) + '</div>'; });
}
