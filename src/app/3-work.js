
// ================================================================ Work: every open task across the active goals
function workRows() {
  const all = D.tasks.filter(t => !t.cancelled && actGoal(M.g[t.goal])).map(t => ({ t, s: ts(t), d: t.daysLeft === null ? 999 : t.daysLeft }));
  const open = all.filter(x => !x.t.done), na = {}; actionItems().forEach(x => { na[x.t.id] = 1; });
  return { all, open, na: open.filter(x => na[x.t.id]), week: open.filter(x => x.d <= 7), done: all.filter(x => x.t.done) };
}
function viewWork() {
  const w = S.work, R = workRows(), seg = R[w.seg] ? w.seg : 'na';
  const SEG = [['na', 'Needs action'], ['week', 'Due this week'], ['open', 'All open'], ['done', 'Done']];
  const inSt = x => !w.state || (x.t.statesEff || []).indexOf(w.state) >= 0;
  let rows = R[seg].filter(x => (!w.person || x.t.owner === w.person) && inSt(x));
  if (w.q) { const q = w.q.toLowerCase(); rows = rows.filter(x => (x.t.title + ' ' + x.t.owner + ' ' + (M.g[x.t.goal] || {}).title + ' ' + x.t.team + ' ' + (x.t.states || []).join(' ')).toLowerCase().indexOf(q) >= 0); }
  rows.sort(seg === 'done' ? (a, b) => (b.t.doneOn || '').localeCompare(a.t.doneOn || '') : (a, b) => RANK[b.s.tone] - RANK[a.s.tone] || a.d - b.d);
  const who = uniq(R.open.map(x => x.t.owner).concat(w.person ? [w.person] : [])).sort();
  const used = uniq([].concat.apply([], D.goals.filter(g => g.state === 'Active').map(g => (g.states || []).concat(g.otherStates || [])))), states = allStates().filter(x => used.indexOf(x) >= 0);
  const head = pageHead('Work', [[R.na.length, 'need action', '', 'data-wseg="na"', 'Nothing needs action'], [R.week.length, 'due this week', 'warn', 'data-wseg="week"', 'Nothing due this week'], [R.open.length, 'open', '', 'data-wseg="open"']],
    '<div class="acts"><button class="btn sm" type="button" data-act="addchain">+ Approval chain</button><button class="btn pri sm" type="button" data-act="addtask">+ Add task</button></div>');
  if (!R.all.length) return head + '<section class="card fr"><h2>Nothing to do yet</h2><p>Work shows every open task across your goals once a goal has tasks.</p><div class="acts left"><button class="btn pri" type="button" data-act="plan">Plan a goal</button><a class="btn" href="#goals">Open a goal</a></div></section>';
  const CAP = 150, shown = rows.slice(0, w.all ? rows.length : CAP);
  return head + '<section class="card"><div class="tb"><div class="segs" role="group" aria-label="Show">' + SEG.map(x => '<button class="seg' + (seg === x[0] ? ' on' : '') + '" type="button" data-wseg="' + x[0] + '" aria-pressed="' + (seg === x[0]) + '">' + x[1] + ' <small class="num">' + R[x[0]].length + '</small></button>').join('') + '</div>' +
    '<div class="tbr">' + selectF('wwho', 'Person', [['', 'Everyone']].concat(who), w.person || '') + (states.length > 1 ? selectF('wstate', 'State', [['', 'All states']].concat(states), w.state || '') : '') +
    '<label class="search"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input id="wq" type="search" placeholder="Search" value="' + esc(w.q) + '" aria-label="Search tasks, people and goals"></label></div></div>' +
    (shown.length ? shown.map(x => {
      const t = x.t, g = M.g[t.goal], st = x.s.txt === 'Not started' ? '' : x.s.txt, done = t.done;
      return '<div class="wr" data-row="' + esc(t.id) + '"><div class="wt">' + (st ? '<span class="s ' + x.s.tone + '">' + esc(st) + '</span>' : '') + '<button class="wn" type="button" data-open="' + esc(t.id) + '">' + esc(t.title) + '</button><span class="m">' + esc(where(t, true)) + stagM(t) + '</span>' + waitsNote(t) + '</div>' +
        '<div class="wo">' + (t.owner ? avatar(t.owner, 30) : '') + '<span>' + esc(t.owner || 'No owner') + '<small>' + esc(t.team || '') + '</small></span></div><div class="wd num">' + (done ? 'done ' + fmt(t.doneOn) : t.currentDeadline ? fmt(t.currentDeadline) : '–') + '</div>' +
        (done ? '<span></span>' : '<span class="wb">' + (x.s.wait || cantStart(t) ? '' : doneBtn(t)) + (t.owner && !cantStart(t) ? nudgeBtn(t.owner, 'Nudge ' + t.owner + ' about ' + t.title) : '') + '</span>') + '</div>';
    }).join('') + (rows.length > shown.length ? '<div class="seeall pad"><span class="m">' + (rows.length - shown.length) + ' more</span><button class="btn sm" type="button" data-act="workall">Show all ' + rows.length + '</button></div>' : '')
      : '<p class="clear pad">Nothing here' + (w.person ? ' for ' + esc(w.person) : '') + (w.state ? ' in ' + esc(w.state) : '') + (w.q ? ' matching "' + esc(w.q) + '"' : '') + '.</p>') + '</section>';
}

// ================================================================ People: who is carrying what
function viewPeople() {
  const teams = teamOrder(), ppl = S.base.people;
  const openOf = n => D.tasks.filter(t => t.owner === n && !t.done && !t.cancelled && actGoal(M.g[t.goal])).map(t => { const s = ts(t); return { t, s: folded(t) && s.tone === 'bad' ? Object.assign({}, s, { tone: 'warn' }) : s }; }); // late work folded under a listed item is not its owner's lateness
  const live = ppl.filter(p => p.active !== false), lateTeams = uniq(live.filter(p => openOf(p.person).some(x => x.s.tone === 'bad')).map(p => p.team));
  const head = pageHead('People', [[live.length, live.length === 1 ? 'person' : 'people'], [lateTeams.length, lateTeams.length === 1 ? 'team has late work' : 'teams have late work', 'bad', '', 'No late work']],
    '<div class="acts"><button class="btn sm" type="button" data-addteam="1">Add a team</button><button class="btn pri sm" type="button" data-addperson="">Add person</button></div>');
  if (!ppl.length) return head + '<section class="card fr"><h2>Add your people</h2><p>Add the people who own tasks and approvals, with their team and the states they work in. They then show up in every owner and approver list.</p><div class="acts left"><button class="btn pri" type="button" data-addperson="">Add your people</button></div></section>';
  const heads = allStates().filter(x => x !== 'Head office');
  return head + '<p class="bkey"><span>Each bar is one open task:</span><span><span class="bars" aria-hidden="true"><i class="bad"></i></span>late</span><span><span class="bars" aria-hidden="true"><i class="warn"></i></span>due in 3 days or waiting too long</span><span><span class="bars" aria-hidden="true"><i></i></span>on time</span></p>' +
    teams.map(tm => {
      const list = ppl.filter(p => p.team === tm).sort((a, b) => (a.active === false) - (b.active === false) || (a.person < b.person ? -1 : 1));
      return '<section class="tm"><h2>' + esc(tm) + ' <small class="num">' + list.filter(p => p.active !== false).length + '</small></h2><div class="pc">' +
        list.map(p => { const o = openOf(p.person), late = o.filter(x => x.s.tone === 'bad').length;
          return '<button class="pcard' + (p.active === false ? ' off' : '') + '" type="button" data-personcard="' + esc(p.person) + '">' + avatar(p.person, 30) + '<span class="pn"><b>' + esc(p.person) + '</b><small>' + esc(p.active === false ? 'No longer active' : p.state ? 'Head of ' + p.state + (p.role ? ' · ' + p.role : '') : p.role || '') + '</small>' + (L.list(p.states).length ? '<small>' + esc(L.list(p.states).join(', ')) + '</small>' : '') + '</span>' +
            '<span class="ld">' + (o.length ? '<span class="bars" aria-hidden="true">' + o.slice(0, 24).map(x => '<i class="' + (x.s.tone === 'bad' ? 'bad' : x.s.tone === 'warn' ? 'warn' : '') + '"></i>').join('') + '</span><small>' + plural(o.length, 'open task') + (late ? ' · <em class="bad">' + late + ' late</em>' : '') + '</small>' : '<small>Free: nothing open</small>') + '</span></button>'; }).join('') +
        '<button class="pcard addp" type="button" data-addperson="' + esc(tm) + '">+ Add to ' + esc(tm) + '</button></div></section>';
    }).join('') +
    '<section class="tm"><h2>State heads <small>suggested as owner when a task is repeated in each state</small></h2><div class="card heads">' +
    heads.map(x => { const h = stateHead(x); return '<button type="button" data-act="sethead" data-s="' + esc(x) + '">' + (h ? avatar(h.person, 30) : '<span class="av av0">' + esc(L.stateCode(x)) + '</span>') + '<span><b>' + esc(x) + '</b><span class="s">' + (h ? esc(h.person + (h.team ? ' · ' + h.team : '')) : 'No head yet') + '</span></span></button>'; }).join('') + '</div></section>';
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
  if (t.link || (m && m.link) || (g && g.link)) b += '<div class="lbl">Files</div><div class="files">' + (t.link ? fileLink(t.link, 'This ' + (t.type === 'Approval' ? 'approval' : 'task') + '\'s ' + linkKind(t.link).replace('Link', 'file')) : '') + (m && m.link ? fileLink(m.link, 'Step: ' + m.title) : '') + (g && g.link ? fileLink(g.link, 'Goal: ' + g.title) : '') + '</div>';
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
    '<div class="sf">' + (canDelete ? '<button class="btn sm ghost danger" type="button" data-act="deltask" data-id="' + esc(t.id) + '">' + icon('trash', 15) + 'Delete</button>' : '') + '<div class="r"><button class="btn sm" type="button" data-act="taskbefore" data-id="' + esc(t.id) + '">Add a task before</button><button class="btn sm primary" type="button" data-act="edittask" data-id="' + esc(t.id) + '">' + icon('edit', 15) + 'Edit details</button></div></div>';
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
      confetti(60); toast('Step done: ' + msNow.title + note, { undo });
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
    if (owns.length) b += '<div class="lbl">Owns ' + plural(owns.length, 'goal') + '</div>' + owns.map(g => { const pg = PI(g); return '<a class="dep" href="#goal-' + esc(g.id) + '" data-close="sheet"><span>' + esc(g.title) + '<span class="s2">' + (NS(pg) ? 'Step ' + stepNo(pg) + ' of ' + NS(pg) + ', ' + esc(pg.info[stepNo(pg) - 1].m.title) : 'No steps yet') + '</span></span>' + pill(pg.tone) + '</a>'; }).join('');
    b += '<div class="lbl">' + (open.length ? plural(open.length, 'open task') : 'No open tasks') + '</div>' + open.map(t => { const x = ts(t); return '<button class="dep" type="button" data-open="' + esc(t.id) + '"><span>' + esc(t.title) + '<span class="s2">' + esc(where(t, true)) + stagM(t) + '</span>' + waitsNote(t) + '</span><span class="s ' + x.tone + '">' + esc(x.txt) + '</span></button>'; }).join('') + (open.length ? '<div class="acts left" style="margin-top:10px"><button class="btn sm" type="button" data-personwork="' + esc(p.person) + '">See in Work</button>' + nudgeBtn(p.person, 'Nudge ' + p.person) + '</div>' : '');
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
    const last = $$('.tm'); if (last.length > 1) last[last.length - 2].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  }, e => { if (!e || !e.cancelled) out.innerHTML = '<div class="msg err" role="alert" style="margin-top:12px">' + esc(e.message || e) + '</div>'; });
}
