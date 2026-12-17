
// ================================================================ nudge: a ready message, sent by the person themselves
function nudgeItems(name) {
  const mine = D.tasks.filter(t => t.owner === name && !t.done && !t.cancelled && isActive(t.goal));
  const att = mine.filter(t => t.attention).sort((a, b) => a.attention.rank - b.attention.rank);
  return att.length ? att : mine.filter(t => t.currentDeadline && L.diff(t.currentDeadline, S.today) <= 7).sort(byKey(t => t.currentDeadline));
}
function nudgeText(name) {
  const items = nudgeItems(name), n = items.length, first = firstName(name) || 'there';
  if (!n) return 'Hi ' + first + ', a quick check-in from the strategy team. Is there anything holding up your work on our goals that we can help with? Thank you.';
  const why = t => String(t.attention ? t.attention.why || t.attention.badge : 'due ' + fmtL(t.currentDeadline)).replace(/\.$/, '');
  const goal = t => M.g[t.goal] && !M.g[t.goal].confidential ? ' (' + M.g[t.goal].title + ')' : '';
  return 'Hi ' + first + ', a quick check-in from the strategy team on ' + (n > 1 ? 'these' : 'this') + ':\n' +
    items.map(t => '- ' + t.title + goal(t) + ': ' + why(t)).join('\n') +
    '\nCan you share where ' + (n > 1 ? 'they stand' : 'it stands') + ', or tell us what you need to close ' + (n > 1 ? 'them' : 'it') + '? Thank you.';
}
function copyText(text, area) {
  const old = () => { if (!area) return false; area.focus(); area.select(); try { return document.execCommand('copy'); } catch (e) { return false; } };
  try { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, old); } catch (e) {}
  return Promise.resolve(old());
}
function nudge(name) {
  const first = firstName(name);
  openDialog({ title: 'Nudge ' + name, intro: 'Nothing is sent from here. Copy the message, or open it in WhatsApp or your email, check it, and send it yourself.',
    body: F('Message', '<textarea id="nudgeMsg" name="msg" rows="8">' + esc(nudgeText(name)) + '</textarea>', 'you can edit it'),
    left: '<div class="r"><a class="btn" data-share="wa" href="https://wa.me/" target="_blank" rel="noopener">' + icon('chat', 15) + 'WhatsApp</a><a class="btn" data-share="mail" href="mailto:">' + icon('mail', 15) + 'Email</a></div>',
    ok: 'Copy message',
    onSubmit: () => {
      const area = $('#nudgeMsg');
      return copyText(area.value, area).then(ok => {
        if (ok) return 'Copied. Paste it in WhatsApp or email to ' + first + '.';
        showErr('This browser did not allow copying. Select the message and copy it yourself.'); area.focus(); area.select(); return false;
      });
    } });
}
// plain links (popup blockers leave them alone): the address is filled in with the message as it is when tapped
function share(kind, el) {
  const text = ($('#nudgeMsg') || {}).value || '';
  el.href = kind === 'wa' ? 'https://wa.me/?text=' + encodeURIComponent(text) : 'mailto:?subject=' + encodeURIComponent('Quick check-in from the strategy team') + '&body=' + encodeURIComponent(text);
}

// ================================================================ effects
let toastT;
function toast(msg, opts) {
  opts = opts || {};
  const el = $('#toast');
  el.classList.toggle('err', !!opts.error);
  el.setAttribute('role', opts.error ? 'alert' : 'status');
  el.innerHTML = (opts.error ? icon('alert', 16) : '') + '<span>' + esc(msg) + '</span>' + (opts.more ? '<button type="button" class="mo">' + esc(opts.more.label) + '</button>' : '') + (opts.undo ? '<button type="button" class="un">Undo</button>' : '') + '<button type="button" class="tx" aria-label="Dismiss">' + icon('x', 14) + '</button>';
  const b = el.querySelector('.un'); if (b) b.onclick = () => { el.classList.remove('on'); opts.undo(); };
  const mo = el.querySelector('.mo'); if (mo) mo.onclick = () => { el.classList.remove('on'); opts.more.fn(); };
  el.querySelector('.tx').onclick = () => el.classList.remove('on');
  el.classList.add('on'); clearTimeout(toastT);
  if (!opts.stay) toastT = setTimeout(() => el.classList.remove('on'), opts.error ? 9000 : opts.more ? 8000 : opts.undo ? 6500 : 4200);
}
function spark(x, y) {
  if (reduced) return;
  const fx = $('#fx'), cs = ['var(--ok)', 'var(--accent)', 'var(--warn)'];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, r = 26 + Math.random() * 18, s = document.createElement('i');
    s.className = 'spark'; s.style.cssText = 'left:' + (x - 3) + 'px;top:' + (y - 3) + 'px;--c:' + cs[i % 3] + ';--dx:' + (Math.cos(a) * r).toFixed(1) + 'px;--dy:' + (Math.sin(a) * r).toFixed(1) + 'px';
    fx.appendChild(s); setTimeout(() => s.remove(), 800);
  }
}
function confetti(n) {
  if (reduced) return;
  const fx = $('#fx'), cs = ['#2E47F0', '#11A267', '#F0A30A', '#E5484D', '#7C8CFF', '#141519'], w = innerWidth;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'conf'; s.style.cssText = 'left:' + (w / 2 + (Math.random() - .5) * 120) + 'px;top:' + (innerHeight * .35) + 'px;--c:' + cs[i % cs.length] + ';--dx:' + ((Math.random() - .5) * w * .9).toFixed(0) + 'px;--dy:' + (Math.random() * innerHeight * .7 - innerHeight * .25).toFixed(0) + 'px;--rot:' + (Math.random() * 720 - 360).toFixed(0) + 'deg;animation-delay:' + (Math.random() * 120).toFixed(0) + 'ms';
    fx.appendChild(s); setTimeout(() => s.remove(), 2100);
  }
}

// ================================================================ status popover
let popFrom = null;
function statusMenu(btn) {
  const t = M.t[btn.dataset.menu]; if (!t) return;
  const list = t.type === 'Approval' ? L.APPROVAL_STATUSES : L.TASK_STATUSES, pop = $('#pop'), r = btn.getBoundingClientRect();
  pop.innerHTML = list.map(s => '<button type="button" role="menuitem" class="tone-' + stTone(s) + '" data-set="' + esc(t.id) + '" data-to="' + esc(s) + '"' + (s === t.status ? ' aria-current="true" style="font-weight:650"' : '') + '>' + esc(s) + (NEEDS_DETAIL[s] ? '<span class="faint" style="margin-left:auto;font-size:12px">asks why</span>' : '') + '</button>').join('');
  pop.setAttribute('role', 'menu'); pop.hidden = false; popFrom = btn;
  pop.style.top = Math.max(10, Math.min(r.bottom + 6, innerHeight - pop.offsetHeight - 10)) + 'px';
  pop.style.left = clamp(r.right - pop.offsetWidth, 10, innerWidth - pop.offsetWidth - 10) + 'px';
  const f = pop.querySelector('[aria-current]') || pop.querySelector('button'); if (f) f.focus();
}
// a grouped marker on the journey line: list what it holds, tap one to open it
function marksMenu(btn) {
  const ts = btn.dataset.marks.split(',').map(id => M.t[id]).filter(Boolean), pop = $('#pop'), r = btn.getBoundingClientRect();
  if (!ts.length) return;
  pop.innerHTML = ts.map(t => '<button type="button" role="menuitem" class="mk tone-' + (t.overdueBy > 0 ? 'bad' : 'done') + '" data-open="' + esc(t.id) + '"><span class="t">' + (t.type === 'Approval' ? APL : '') + esc(t.title) +
    '<span class="s">' + esc((t.owner ? firstName(t.owner) + ' · ' : '') + ((t.statesEff || []).length === 1 ? t.statesEff[0] + ' · ' : '') + (t.overdueBy > 0 ? plural(t.overdueBy, 'day') + ' late' : 'due ' + fmt(t.currentDeadline))) + '</span></span></button>').join('');
  pop.setAttribute('role', 'menu'); pop.hidden = false; popFrom = btn;
  pop.style.top = Math.max(10, Math.min(r.bottom + 8, innerHeight - pop.offsetHeight - 10)) + 'px';
  pop.style.left = clamp(r.left + r.width / 2 - pop.offsetWidth / 2, 10, innerWidth - pop.offsetWidth - 10) + 'px';
  const f = pop.querySelector('button'); if (f) f.focus();
}
function closePop(back) { const p = $('#pop'); if (p.hidden) return; p.hidden = true; p.classList.remove('peekp'); p.removeAttribute('aria-label'); if (back && popFrom && document.contains(popFrom)) popFrom.focus(); popFrom = null; }

// ================================================================ Jump to (Ctrl or Cmd K)
let palSel = 0, palItems = [], palFrom = null;
function openPalette() {
  const el = $('#palette'); palFrom = document.activeElement; el.hidden = false;
  el.innerHTML = '<div class="pal" role="dialog" aria-modal="true" aria-label="Jump to"><div class="q"><svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
    '<input id="palq" placeholder="Jump to a goal, task or person, or type what to do" autocomplete="off" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="palres"><kbd>esc</kbd><button type="button" class="palx" data-palx="1">Cancel</button></div><div class="res" id="palres" role="listbox"></div></div>';
  palSel = 0; palDraw(''); $('#palq').focus();
}
function palDraw(q) {
  q = q.toLowerCase().trim();
  const words = q.split(/\s+/).filter(Boolean), hit = s => words.every(w => String(s).toLowerCase().indexOf(w) >= 0);
  const dot = tn => '<span style="width:28px;display:grid;place-items:center"><span class="tag tone-' + tn + '" style="padding:0;width:10px;height:10px;border-radius:50%;background:var(--tone)"></span></span>';
  const ic = n => '<span style="width:28px;display:grid;place-items:center">' + icon(n, 16) + '</span>';
  const goals = active().concat(D.goals.filter(g => g.state !== 'Active')).filter(g => hit(g.title + ' ' + g.owner + ' ' + g.id)).slice(0, q ? 8 : 9)
    .map(g => ({ grp: 'Goals', html: ring(g, 28, { center: false, now: false }) + '<span>' + esc(g.title) + (g.confidential ? ' ' + icon('lock', 12) : '') + '</span><span class="s">' + esc(say(g).t) + '</span>', go: () => { location.hash = 'goal-' + g.id; } }));
  const tasks = q ? D.tasks.filter(t => hit(t.title + ' ' + t.owner + ' ' + t.id)).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0)).slice(0, 7)
    .map(t => ({ grp: 'Tasks and approvals', html: dot(stTone(t.status)) + '<span>' + esc(t.title) + '</span><span class="s">' + esc((t.owner ? firstName(t.owner) + ' · ' : '') + (M.g[t.goal] ? M.g[t.goal].title : '')) + '</span>', go: () => openSheet(t.id) })) : [];
  const ms = q ? D.milestones.filter(m => hit(m.title)).slice(0, 4)
    .map(m => ({ grp: 'Milestones', html: ic('ms') + '<span>' + esc(m.title) + '</span><span class="s">' + esc(M.g[m.goal] ? M.g[m.goal].title : '') + '</span>', go: () => { location.hash = 'goal-' + m.goal; setTimeout(() => { const el = document.getElementById('ms-' + m.id); if (el) el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }); }, 250); } })) : [];
  const ppl = q ? S.base.people.filter(p => hit(p.person + ' ' + p.team + ' ' + (p.role || ''))).slice(0, 5)
    .map(p => ({ grp: 'People', html: avatar(p.person, 28) + '<span>' + esc(p.person) + '</span><span class="s">' + esc(p.role || p.team) + '</span>', go: () => openSheet('person:' + p.person) })) : [];
  const nConf = S.base.goals.filter(g => L.yes(g.confidential)).length;
  const acts = [['Plan a new goal', 'flag', () => openPlan()], ['Add a task', 'plus', () => taskForm({})], ['Add an approval chain', 'approve', () => chainForm({})], ['Add a milestone', 'ms', () => msForm({})],
    ['Start the weekly review', 'eye', () => openReview()], ['See who to nudge', 'bell', () => { S.work.seg = 'nudge'; go('work'); }], ['Show the whole plan', 'clock', () => { S.home = 'tl'; sess('gt.home', 'tl'); S.zoom = 'all'; sess('gt.zoom', 'all'); go('today'); }],
    ['Add a person', 'HR', () => { S.newTeam = false; openSheet('person:new:'); }], ['Add a team', 'HR', () => openSheet('team:new')]]
    .concat(nConf ? [[S.showConf ? 'Hide confidential goals' : 'Show confidential goals', 'lock', () => setConf(!S.showConf)]] : [])
    .concat(DEMO ? [['Reset the sample data', 'refresh', resetDemo]] : [['Refresh from the Google Sheet', 'refresh', () => refreshNow()]])
    .concat(!DEMO && S.passcode ? [['Lock editing on this device', 'lock', lockEditing]] : [])
    .filter(a => hit(a[0])).map(a => ({ grp: 'Do', html: ic(a[1]) + '<span>' + a[0] + '</span>', go: a[2] }));
  palItems = goals.concat(tasks, ms, ppl, acts); palSel = clamp(palSel, 0, Math.max(0, palItems.length - 1));
  let last = '';
  $('#palres').innerHTML = palItems.length ? palItems.map((it, i) => (it.grp !== last ? '<div class="grp">' + (last = it.grp) + '</div>' : '') + '<div class="it' + (i === palSel ? ' on' : '') + '" id="pi' + i + '" data-pi="' + i + '" role="option" aria-selected="' + (i === palSel) + '">' + it.html + '</div>').join('') : '<p class="muted" style="padding:16px">Nothing matches "' + esc(q) + '".</p>';
  const inp = $('#palq'); if (inp) inp.setAttribute('aria-activedescendant', palItems.length ? 'pi' + palSel : '');
}
function closePalette(keepFocus) { const el = $('#palette'); if (el.hidden) return; el.hidden = true; el.innerHTML = ''; if (!keepFocus && palFrom && document.contains(palFrom)) palFrom.focus(); palFrom = null; }
function palGo(i) { const it = palItems[i]; closePalette(true); if (it) it.go(); }
function go(route) { if (parse().name === route && location.hash) render(true); else location.hash = route; }

// ================================================================ Plan a goal: one question at a time, planned backwards
let PL = null;
function openPlan() {
  const me = S.base.people.find(p => p.person === S.who && p.active !== false);
  PL = { step: 0, title: '', means: '', link: '', target: L.addDays(S.today, 90), start: '', owner: me ? me.person : '', ownerTeam: '', area: '', priority: 'Medium', states: [], stT: {}, conf: false, ms: [], err: '', busy: false, from: document.activeElement };
  $('#plan').hidden = false; document.body.style.overflow = 'hidden'; drawPlan();
}
function closePlan() {
  if (!PL) return; const back = PL.from; PL = null;
  $('#plan').hidden = true; $('#plan').innerHTML = ''; document.body.style.overflow = '';
  if (back && document.contains(back)) back.focus();
}
// what is on screen into PL
function plRead() {
  const root = $('#plan'); if (!PL || !root) return;
  $$('[data-pl]', root).forEach(el => { PL[el.dataset.pl] = el.type === 'checkbox' ? el.checked : el.value; });
  const ow = $('[name=plOwner]', root); if (ow) PL.owner = ow.value.trim();
  const ot = $('[name=plOwnerTeam]', root); if (ot) PL.ownerTeam = ot.value;
  if ($('[data-plstate]', root)) PL.states = $$('[data-plstate]', root).filter(c => c.checked).map(c => c.dataset.plstate);
  $$('[data-plst]', root).forEach(el => { PL.stT[el.dataset.plst] = el.value; });
  const nt = $('.new-team', root); if (nt) nt.style.display = PL.owner && !knownPerson(PL.owner) ? '' : 'none';
}
function plCheck(step) {
  if (step === 0 && !PL.title.trim()) return 'Name the goal first. For example "Open the Punjab warehouse".';
  if (step === 1) {
    if (!PL.target) return 'Pick the target date.';
    if (PL.start && PL.start > PL.target) return 'The start date is after the target date.';
    if (!PL.owner) return 'Pick who owns this goal.';
    if (!knownPerson(PL.owner) && !PL.ownerTeam) return PL.owner + ' is new here. Pick their team so we can save them.';
    const late = PL.states.filter(s => PL.stT[s] && PL.stT[s] > PL.target);
    if (late.length) return 'The date for ' + late.join(', ') + ' is after the target date. Move the target date or the state\'s date.';
  }
  return '';
}
function drawPlan() {
  const st = PL.step, s = settings(), states = allStates();
  const big = (id, key, ph, type) => '<input class="big" id="' + id + '" data-pl="' + key + '" value="' + esc(PL[key]) + '" placeholder="' + esc(ph || '') + '"' + (type ? ' type="' + type + '"' : '') + ' autocomplete="off">';
  const fld = (label, inner) => '<label class="field" style="margin:0"><span>' + label + '</span>' + inner + '</label>';
  const sel = (key, opts, val, blank) => '<select data-pl="' + key + '">' + (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + opts.map(o => '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
  let ask = '';
  if (st === 0) ask = '<h2>What do you want to achieve?</h2><p>Name the outcome, not the activity. Everything else is planned backwards from it.</p>' +
    '<label class="lbl" for="p-title" style="margin-top:0">The goal</label>' + big('p-title', 'title', 'e.g. Open the Punjab warehouse') +
    '<label class="lbl" for="p-means" style="margin-top:28px">How will everyone know it is done?</label>' + big('p-means', 'means', 'e.g. First truck dispatched from the warehouse') +
    '<details' + (PL.link ? ' open' : '') + '><summary>Add a working file (optional)</summary><div style="margin-top:10px">' + fld('File link', '<input id="p-link" data-pl="link" value="' + esc(PL.link) + '" placeholder="Paste a Google Sheet or Excel link" inputmode="url" autocomplete="off">') + '</div></details>';
  if (st === 1) {
    const many = PL.states.length > 1;
    ask = '<h2>Where is the finish line?</h2><p>Pick the date the goal must be met, and who answers for it. The flag in the preview moves as you choose.</p>' +
      '<label class="lbl" for="p-target" style="margin-top:0">Target date</label>' + big('p-target', 'target', '', 'date') +
      '<div class="grid2"><div class="ownerb" style="display:grid;gap:8px"><div class="field" style="margin:0"><span>Goal owner</span>' + pick('plOwner', PL.owner, { label: 'Goal owner', blank: 'Pick the owner' }) + '</div>' +
      '<label class="field new-team" style="margin:0;' + (PL.owner && !knownPerson(PL.owner) ? '' : 'display:none') + '"><span>Their team (new here, so we will save them)</span><select name="plOwnerTeam"><option value="">Pick a team</option>' + teamOrder().map(t => '<option' + (t === PL.ownerTeam ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label></div>' +
      fld('Area', sel('area', s.areas, PL.area, 'No area')) + '</div>' +
      '<div class="grid2">' + fld('Priority', sel('priority', L.PRIORITIES, PL.priority)) + fld('Time counts from <span class="faint">(optional)</span>', '<input type="date" id="p-start" data-pl="start" value="' + esc(PL.start) + '" placeholder="Today">') + '</div>' +
      '<div class="lbl">States this goal covers</div><div class="chips">' + states.map(x => '<label><input type="checkbox" data-plstate="' + esc(x) + '"' + (PL.states.indexOf(x) >= 0 ? ' checked' : '') + '>' + esc(x) + '</label>').join('') + '</div>' +
      (many ? '<details' + (PL.states.some(x => PL.stT[x]) ? ' open' : '') + '><summary>A different date for some states?</summary><div class="grid2" style="margin-top:10px">' + PL.states.map(x => fld(esc(x), '<input type="date" data-plst="' + esc(x) + '" value="' + esc(PL.stT[x] || '') + '">')).join('') + '</div><p class="faint" style="font-size:13px;margin-top:6px">Blank means the target date. The goal\'s finish line is the latest state date.</p></details>' : '') +
      '<div class="chips" style="margin-top:16px"><label><input type="checkbox" data-pl="conf"' + (PL.conf ? ' checked' : '') + '>' + icon('lock', 14) + ' Keep it confidential</label></div>' +
      (PL.conf ? '<p class="faint" style="font-size:13px;margin-top:6px">Only people with the edit passcode can see it, and even then only after they turn on "Show confidential".</p>' : '');
  }
  if (st === 2) {
    const earliest = PL.ms.reduce((a, m) => m.due < a ? m.due : a, PL.target);
    const nextDate = PL.ms.length ? L.addDays(earliest, -21) : L.addDays(PL.target, -7);
    ask = '<h2>' + (PL.ms.length ? 'And what must be true before that?' : 'What must be true just before the finish?') + '</h2><p>Work backwards from the flag. Each answer becomes a milestone on the journey. You can add tasks under each one from the goal page.</p>' +
      '<form data-form="plms" class="plms" style="display:grid;grid-template-columns:minmax(0,1fr) 170px auto;gap:10px;align-items:end"><label class="field" style="margin:0"><span>Milestone</span><input id="p-ms" name="t" placeholder="' + (PL.ms.length ? 'e.g. Licence in hand' : 'e.g. Team hired and trained') + '" autocomplete="off"></label><label class="field" style="margin:0"><span>By</span><input type="date" name="d" value="' + esc(nextDate < S.today ? S.today : nextDate) + '"></label><button class="btn" type="submit" style="min-height:44px">' + icon('plus', 15) + 'Add</button></form>' +
      '<div class="mlist">' + PL.ms.map((m, i) => ({ m, i })).sort((a, b) => a.m.due < b.m.due ? -1 : 1).map(x => '<div><span><b>' + esc(x.m.title) + '</b></span><span class="muted" style="margin-left:auto">by ' + fmt(x.m.due) + '</span><button type="button" class="icob" data-plrm="' + x.i + '" aria-label="Remove ' + esc(x.m.title) + '">' + icon('x', 15) + '</button></div>').join('') + '</div>' +
      (PL.ms.length ? '' : '<p class="faint" style="font-size:14px">You can skip this and add milestones later.</p>');
  }
  const last = st === 2;
  $('#plan').innerHTML = '<div class="pl" role="dialog" aria-modal="true" aria-label="Plan a new goal"><div class="ask"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px"><b>Plan a new goal</b><button class="x" type="button" data-close="plan" aria-label="Close the planner">' + icon('x', 18) + '</button></div>' +
    '<div class="steps" aria-label="Step ' + (st + 1) + ' of 3">' + [0, 1, 2].map(i => '<i class="' + (i <= st ? 'on' : '') + '"></i>').join('') + '</div>' + ask +
    '<div class="err" role="alert">' + (PL.err ? '<div class="msg err">' + esc(PL.err) + '</div>' : '') + '</div>' +
    '<div class="nav2">' + (st ? '<button class="btn" type="button" data-plnav="-1">' + icon('back', 15) + 'Back</button>' : '') + '<span style="flex:1"></span>' +
    (!last ? '<button class="btn primary" type="button" data-plnav="1">Next' + icon('arrow', 15) + '</button>' : '<button class="btn primary" type="button" data-act="create"' + (PL.busy ? ' disabled' : '') + '>' + icon('flag', 15) + (PL.busy ? 'Creating…' : 'Create goal') + '</button>') + '</div></div>' +
    '<div class="stage" id="plstage" aria-hidden="true"></div></div>';
  drawStage(true);
  const f = st === 2 ? $('#p-ms') : $('#plan .ask input:not([type=checkbox])'); if (f) f.focus();
}
function drawStage(intro) {
  const el = $('#plstage'); if (!el || !PL) return;
  const tgt = PL.target || L.addDays(S.today, 90), s0 = PL.start && PL.start < S.today ? PL.start : S.today;
  const pts = [s0, tgt].concat(PL.ms.map(m => m.due)), e0 = pts.reduce((a, b) => a > b ? a : b), span = Math.max(1, L.diff(e0, s0));
  const x = d => clamp(L.diff(d, s0) / span * 100, 0, 100), ms = PL.ms.slice().sort((a, b) => a.due < b.due ? -1 : 1);
  const days = L.diff(tgt, S.today);
  const fake = { id: 'plan-new', title: PL.title || 'New goal', state: 'Active', start: PL.start || S.today, target: tgt, pct: 0, daysLeft: days, health: 'On track' };
  const owner = PL.owner || 'No owner yet';
  el.innerHTML = '<div class="faint" style="font-weight:600;font-size:13px">Live preview</div><div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">' + ring(fake, 128) + '<div style="flex:1;min-width:200px"><div class="ttl' + (PL.title ? '' : ' ph') + '">' + esc(PL.title || 'Your goal appears here') + '</div>' +
    '<div class="muted" style="margin-top:8px">' + (PL.means ? 'Done means <b style="color:var(--ink)">' + esc(PL.means) + '</b>' : 'Done means …') + '</div><div class="faint" style="margin-top:6px;font-size:14px">' + esc(owner) + (PL.states.length ? ' · ' + esc(PL.states.join(', ')) : '') + (PL.conf ? ' · Confidential' : '') + '</div></div></div>' +
    '<div class="card' + (intro ? ' intro2' : '') + '" style="padding:20px 10px 10px;box-shadow:none"><div class="track"><div class="base"></div>' +
    ms.map((m, i) => '<span class="stn ' + (i % 2 || Math.abs(x(m.due) - x(tgt)) < 12 ? 'dn' : 'up') + '" style="left:' + x(m.due).toFixed(2) + '%;--i:' + i + '"><span class="o"></span><span class="l"><b>' + esc(m.title) + '</b><span>by ' + fmt(m.due) + '</span></span></span>').join('') +
    '<div class="mark" style="left:' + x(S.today).toFixed(2) + '%"><span class="ml" style="transform:none">Today</span><span class="me"></span></div><div class="flag' + (x(tgt) > 85 ? ' right' : '') + '" style="left:' + x(tgt).toFixed(2) + '%">' + flagSvg + '<span class="fl">Target ' + fmt(tgt) + '</span></div></div></div>' +
    '<p class="hint">' + (days >= 0 ? plural(days, 'day') + ' from today to the flag. ' : 'This date has already passed. ') + (ms.length ? plural(ms.length, 'milestone') + ' planned backwards so far.' : 'Milestones you add will drop onto this line.') + '</p>';
}
function plNav(dir) {
  plRead();
  if (dir > 0) { const e = plCheck(PL.step); if (e) { PL.err = e; drawPlan(); return; } }
  PL.err = ''; PL.step = clamp(PL.step + dir, 0, 2); drawPlan();
}
function plAddMs(f) {
  const t = f.elements.t.value.trim(), d = f.elements.d.value;
  if (!t) { f.elements.t.focus(); return; }
  if (!d) { PL.err = 'Pick a date for "' + t + '".'; drawPlan(); return; }
  if (PL.target && d > PL.target) { PL.err = '"' + t + '" is after the target date (' + fmtL(PL.target) + '). Pick an earlier date, or move the target date.'; drawPlan(); return; }
  PL.err = ''; PL.ms.push({ title: t, due: d }); drawPlan();
}
function createGoal() {
  if (!PL || PL.busy) return;
  plRead();
  for (let i = 0; i < 2; i++) { const e = plCheck(i); if (e) { PL.err = e; PL.step = i; drawPlan(); return; } }
  const pending = $('#p-ms'); if (pending && pending.value.trim()) { plAddMs(pending.closest('form')); if (PL.err) return; }
  const stateTargets = {}; if (PL.states.length > 1) PL.states.forEach(x => { stateTargets[x] = PL.stT[x] || PL.target; });
  const d = { title: PL.title.trim(), doneMeans: PL.means.trim(), link: PL.link.trim(), target: PL.target, owner: PL.owner, ownerTeam: PL.ownerTeam, area: PL.area, priority: PL.priority || 'Medium',
    states: PL.states.slice(), stateTargets, confidential: PL.conf, milestones: PL.ms.slice().sort((a, b) => a.due < b.due ? -1 : 1) };
  if (PL.start) d.start = PL.start;
  PL.busy = true; PL.err = ''; drawPlan();
  const conf = PL.conf, nMs = PL.ms.length;
  save('addGoal', d).then(id => {
    closePlan();
    if (conf && !S.showConf) setConf(true, true); // you are working on it, so show it until the tab closes
    location.hash = 'goal-' + id;
    setTimeout(() => { confetti(120); toast(nMs ? 'Goal created. Add the first tasks under each milestone.' : 'Goal created. Add its milestones and first tasks next.'); }, 350);
  }, e => {
    if (!PL) return; PL.busy = false;
    if (!(e && e.cancelled)) PL.err = e && e.message || String(e);
    drawPlan();
  });
}

// ================================================================ Review: full-screen slides for the weekly meeting
function openReview() {
  const goals = D.goals.filter(g => g.state === 'Active' && !L.yes(g.confidential)).sort((a, b) => a.target < b.target ? -1 : 1);
  const att = attention().filter(t => M.g[t.goal] && !L.yes(M.g[t.goal].confidential));
  const p = P(S.today), el = $('#review');
  const cover = '<section class="slide" aria-label="Cover"><div><svg width="220" height="220" viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">' + goals.slice(0, 5).map((g, i) => '<circle cx="60" cy="60" r="' + (55 - i * 9) + '" fill="none" stroke="#2A2C33" stroke-width="6"/><circle class="tone-' + tone(g.health) + '" cx="60" cy="60" r="' + (55 - i * 9) + '" fill="none" stroke="var(--tone)" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="' + (g.pct || 0) + ' 100" style="animation:draw 1.4s var(--spring) ' + (i * 120) + 'ms both"/>').join('') + '</g></svg></div>' +
    '<div><div class="muted" style="font-size:18px">Weekly review · ' + DAYF[dow(S.today)] + ' ' + p.d + ' ' + MONTH[p.m - 1] + '</div><h2 style="margin-top:10px">' + (goals.length ? word(goals.length) + ' goal' + (goals.length === 1 ? '' : 's') + ' in motion.' : 'No active goals yet.') + '</h2><div class="facts">' +
    ['On track', 'At risk', 'Off track'].map(h => '<div class="tone-' + tone(h) + '"><b style="color:var(--tone-ink)">' + goals.filter(g => g.health === h).length + '</b>' + h + '</div>').join('') + '<div><b>' + att.length + '</b>waiting on someone</div></div>' +
    '<p class="muted" style="margin-top:28px">Confidential goals are always left out of the review. ' + (phone() ? 'Swipe, or use the arrows below, to move.' : 'Use the arrow keys to move.') + '</p></div></section>';
  const slides = [cover].concat(goals.map(g => {
    const s = say(g), hold = g.holdupId && M.t[g.holdupId], nm = g.nextMilestoneId && M.m[g.nextMilestoneId];
    const holdWhy = hold ? String(hold.status === 'Blocked' ? hold.delayReason || 'Blocked' : hold.attention ? hold.attention.why || hold.attention.badge : hold.lateText || '').replace(/\.$/, '') : '';
    return '<section class="slide tone-' + tone(g.health) + '" aria-label="' + esc(g.title) + '"><div>' + ring(g, Math.min(320, Math.round(innerWidth * .6))) + '</div><div><div class="muted" style="font-size:16px">' + esc([g.owner, g.area].filter(Boolean).join(' · ')) + '</div><h2>' + esc(g.title) + '</h2><div class="say2">' + esc(s.t) + '</div>' +
      '<div class="facts"><div><b>' + Math.max(0, g.daysLeft || 0) + '</b>days to the flag</div><div><b>' + g.doneCount + '/' + g.total + '</b>tasks done</div><div><b>' + Math.round(timePct(g)) + '%</b>of the time used</div>' + (nm ? '<div><b style="font-size:20px">' + esc(nm.title) + '</b>next milestone, ' + fmt(nm.due) + '</div>' : '') + '</div>' +
      (hold ? '<div class="hold"><b>In the way: ' + esc(hold.title) + '</b><br>' + esc(holdWhy) + (holdWhy ? '. ' : '') + (hold.owner ? 'Owner: ' + esc(hold.owner.replace(/\.$/, '')) + '.' : '') + '</div>' : '') + '</div></section>';
  }), ['<section class="slide" aria-label="Who to nudge"><div style="color:var(--accent)">' + icon('bell', 140, ' stroke-width="1.2"') + '</div><div><h2>Who to nudge this week</h2><div style="margin-top:24px;display:grid;gap:14px">' +
    (att.length ? att.slice(0, 8).map(t => '<div style="display:flex;gap:14px;align-items:center">' + avatar(t.owner || '?', 40) + '<div><b style="font-size:18px">' + esc(t.owner || 'No owner') + '</b> · ' + esc(t.title) + '<div class="muted">' + esc(t.attention.why || t.attention.badge) + '</div></div></div>').join('') + (att.length > 8 ? '<div class="muted">and ' + (att.length - 8) + ' more on the Work page</div>' : '')
      : '<div class="muted" style="font-size:20px">Nobody to chase this week. Everything open is on time.</div>') + '</div></div></section>']);
  el.innerHTML = '<div class="rt"><b>Review</b><button class="btn" type="button" data-close="review">' + icon('x', 16) + 'End review</button></div><div class="slides" id="slides" tabindex="0" aria-label="Review slides">' + slides.join('') + '</div>' +
    '<div class="rb"><button class="btn" type="button" data-rv="-1" aria-label="Previous slide">' + icon('back', 16) + '</button><div class="dots">' + slides.map((x, i) => '<i class="' + (i ? '' : 'on') + '"></i>').join('') + '</div><button class="btn" type="button" data-rv="1" aria-label="Next slide">' + icon('arrow', 16) + '</button></div>';
  el.hidden = false; S.rv = 0; S.rvFrom = document.activeElement; document.body.style.overflow = 'hidden';
  const sl = $('#slides'); sl.focus();
  sl.addEventListener('scroll', () => { const i = Math.round(sl.scrollLeft / sl.clientWidth); if (i !== S.rv) { S.rv = i; $$('#review .dots i').forEach((d, k) => d.classList.toggle('on', k === i)); } }, { passive: true });
}
function closeReview() { const el = $('#review'); if (el.hidden) return; el.hidden = true; el.innerHTML = ''; document.body.style.overflow = ''; if (S.rvFrom && document.contains(S.rvFrom)) S.rvFrom.focus(); }
function rv(d) { const sl = $('#slides'), n = sl.children.length; S.rv = clamp(S.rv + d, 0, n - 1); sl.children[S.rv].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); }

// ================================================================ refresh, lock, demo reset
function refreshNow(quiet) {
  if (DEMO) return Promise.resolve();
  snapPrev();
  return load({ fresh: !quiet }).then(changed => {
    if (changed) refresh(); else { S.prev = null; footer(); syncPill(); }
    if (!quiet) toast(changed ? 'Updated with the latest from the Sheet' : 'Already up to date');
  }, e => { S.prev = null; syncPill(); footer(); if (e && e.gate) return gate(e.wrong); if (!quiet) toast(e.message || String(e), { error: true }); });
}
function lockEditing() {
  store.del(LS.pass); store.del(LS.full); S.passcode = ''; S.v = '';
  if (S.showConf) { S.showConf = false; sess('gt.showConf', null); }
  syncPill(); footer();
  load().then(() => { recompute(); render(false); toast('Editing is locked on this device. You will be asked for the passcode on the next change.'); },
    e => { if (e && e.gate) gate(); else toast(e.message || String(e), { error: true }); });
}
function resetDemo() { snapPrev(); S.base = clone(SAMPLE_DATA); S.today = SAMPLE_TODAY; recompute(); refresh(); toast('Sample data reset'); }

// ================================================================ events
document.addEventListener('click', e => {
  const c = e.target.closest('button, a, [data-pi]');
  if (!c) { closePop(); return; }
  const d = c.dataset;
  if (!c.closest('#pop') && !d.menu && !d.marks && !d.cell && !d.crunch) closePop();
  if (d.cell) { e.preventDefault(); if (!$('#pop').hidden && popFrom === c) closePop(); else { closePop(); peek(c); } return; }
  if (d.pkclose !== undefined) { closePop(true); return; }
  if (d.lens) { setLens(d.lens); return; }
  if (d.focus !== undefined) { e.preventDefault(); closePop(); if (S.route.name === 'today') setFocus(d.focus); else { S.focus = d.focus; sess('gt.focus', d.focus || null); go('today'); } return; }
  if (d.gostate) { e.preventDefault(); closePop(); const p = d.gostate.split('|'); snapPrev(); if (p[1] && p[1] !== COMMON) S.stateSel[p[0]] = p[1]; else delete S.stateSel[p[0]]; S.lastGoal = p[0]; go('goal-' + p[0]); return; }
  if (d.hzg) { e.preventDefault(); hzToggle(d.hzg, c); return; }
  if (d.hzall) { e.preventDefault(); hzKeep(d.hzall, () => { S.hzAll[d.hzall] = !S.hzAll[d.hzall]; }); return; }
  if (d.zoom) { setZoom(d.zoom); return; }
  if (d.home) { setHome(d.home); return; }
  if (d.crunch) { e.preventDefault(); if (!$('#pop').hidden && popFrom === c) closePop(); else { closePop(); crunchMenu(c); } return; }
  if (d.pi !== undefined) { palGo(+d.pi); return; }
  if (d.palx) { closePalette(); return; }
  if (d.set) { e.preventDefault(); closePop(); quickStatus(d.set, d.to, popFrom && document.contains(popFrom) ? popFrom : c); return; }
  if (d.menu) { e.preventDefault(); if (!$('#pop').hidden && popFrom === c) closePop(); else statusMenu(c); return; }
  if (d.marks) { e.preventDefault(); if (!$('#pop').hidden && popFrom === c) closePop(); else marksMenu(c); return; }
  if (d.open) { e.preventDefault(); if (c.closest('#pop')) closePop(); openSheet(d.open); return; }
  if (d.nudge) { nudge(d.nudge); return; }
  if (d.share) { share(d.share, c); return; }
  if (d.close === 'sheet') { closeSheet(); return; }
  if (d.close === 'plan') { closePlan(); return; }
  if (d.close === 'review') { closeReview(); return; }
  if (d.cancelmode !== undefined) { S.sheetMode = ''; renderSheet(); return; }
  if (d.state !== undefined && S.route.name === 'goal') { snapPrev(); if (d.state) S.stateSel[S.route.id] = d.state; else delete S.stateSel[S.route.id]; render(false); return; }
  if (d.jump) { const el = document.getElementById(d.jump); if (el) { el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); if (el.animate && !reduced) el.animate([{ boxShadow: '0 0 0 3px var(--accent)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1400, delay: 300 }); } return; }
  if (d.seg) { S.work.seg = d.seg; render(false); return; }
  if (d.person !== undefined) { S.work.person = d.person; render(false); return; }
  if (d.personwork) { S.work.person = d.personwork; S.work.seg = 'open'; closeSheet(); go('work'); return; }
  if (d.personcard) { openSheet('person:' + d.personcard); return; }
  if (d.addperson !== undefined) { S.newTeam = false; openSheet('person:new:' + d.addperson); setTimeout(() => { const f = $('#pName'); if (f) f.focus(); }, 80); return; }
  if (d.addteam !== undefined) { openSheet('team:new'); setTimeout(() => { const f = $('#tName'); if (f) f.focus(); }, 80); return; }
  if (d.editperson !== undefined) { S.sheetMode = 'edit'; renderSheet(); setTimeout(() => { const f = $('#pName'); if (f) f.focus(); }, 60); return; }
  if (d.gtab) { S.gtab = d.gtab; render(false); return; }
  if (d.gotoms !== undefined) { S.gtab = 'tasks'; render(false); const el = document.getElementById('ms-' + d.gotoms); if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); return; }
  if (d.look) { setLook(d.look); return; }
  if (d.itab) { S.itab = d.itab; render(false); return; }
  if (d.plnav) { plNav(+d.plnav); return; }
  if (d.plrm !== undefined) { plRead(); PL.ms.splice(+d.plrm, 1); drawPlan(); return; }
  if (d.rv) { rv(+d.rv); return; }
  if (d.act) { e.preventDefault(); if (S.sheet === 'new' && c.closest('#sheet')) closeSheet(); act(d.act, d, c); return; }
  if (c.id === 'installChip') { openSheet('install'); return; }
  if (c.id === 'newBtn') { openPlan(); return; }
  if (c.id === 'jumpBtn') { openPalette(); return; }
  if (c.id === 'reviewBtn') { openReview(); return; }
  if (c.id === 'confBtn') { setConf(!S.showConf); return; }
});
function act(a, d, c) {
  const t = d.id && M.t[d.id], m = d.ms && M.m[d.ms];
  switch (a) {
    case 'plan': return openPlan();
    case 'create': return createGoal();
    case 'editgoal': return editGoal(d.id);
    case 'addms': return msForm({ goal: d.goal });
    case 'msbefore': return m && msForm({ goal: m.goal, before: m, due: L.addDays(m.due, -14) < S.today ? S.today : L.addDays(m.due, -14) });
    case 'editms': return m && msForm({ goal: m.goal, id: m.id });
    case 'delms': return m && confirmDelete('ms', m);
    case 'addtask': return taskForm({ goal: d.goal || (S.route.name === 'goal' ? S.route.id : ''), milestone: d.ms || '', type: d.type || 'Task' });
    case 'addchain': return chainForm({ goal: d.goal || (S.route.name === 'goal' ? S.route.id : ''), milestone: d.ms || '' });
    case 'taskbefore': { if (!t) return; const due = L.addDays(t.start || t.currentDeadline || t.due, -1); return taskForm({ goal: t.goal, milestone: t.milestone, before: t, due: due < S.today ? S.today : due }); }
    case 'edittask': return t && taskForm({ id: t.id });
    case 'deltask': return t && confirmDelete('task', t);
    case 'delgoal': { const g = M.g[d.id]; if (g) confirmDelete('goal', g); return; }
    case 'unblock': { if (!t) return; openSheet(t.id, 'unblock'); setTimeout(() => { const f = $('#ubnote'); if (f) f.focus(); }, 80); return; }
    case 'sethead': return setHeadForm(d.s);
    case 'story': { const gid = d.goal; S.storyAll[gid] = !S.storyAll[gid]; render(false); return; }
    case 'conf': return setConf(true);
    case 'refresh': return refreshNow();
    case 'lock': return lockEditing();
    case 'reset': return resetDemo();
    case 'new': return openSheet('new');
    case 'review': return openReview();
    case 'conftoggle': return setConf(!S.showConf);
    case 'install': return openSheet('install');
    case 'installnow': return promptInstall();
    case 'installlater': store.set(INST.later, String(Date.now())); closeSheet(); return toast('You can install Pace any time from You, at the top right.');
    case 'installadded': store.set(INST.added, '1'); closeSheet(); phoneChrome(); return toast('Open Pace from your Home Screen from now on.');
    case 'postupdate': { S.gtab = 'story'; if (d.goal && location.hash !== '#goal-' + d.goal) { location.hash = 'goal-' + d.goal; } else render(false); setTimeout(() => { const t = $('#upd'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }, 120); return; }
  }
}
$('#scrim').addEventListener('click', () => closeSheet());
$('#palette').addEventListener('click', e => { if (e.target.id === 'palette') closePalette(); });
dlg.addEventListener('close', () => { form.innerHTML = ''; });

document.addEventListener('submit', e => {
  const f = e.target, k = f.dataset && f.dataset.form; if (!k) return; e.preventDefault();
  if (k === 'update') {
    const box = f.elements.text, text = box.value.trim(), boxId = box.id; if (!text) { box.focus(); return; }
    const item = f.dataset.item || '', goal = f.dataset.goal || (item && M.t[item] ? M.t[item].goal : '');
    const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    save('addNote', { goal, item, text }).then(() => { const b = document.getElementById(boxId); if (b) b.value = ''; toast('Update posted'); }, fail)
      .then(() => { const b2 = document.querySelector('[data-form="update"] [type=submit]'); if (b2) b2.disabled = false; if (btn) btn.disabled = false; });
    return;
  }
  if (k === 'reason') { submitReason(f); return; }
  if (k === 'unblock') {
    const t = M.t[S.sheet]; if (!t) return;
    const note = (f.elements.note.value || '').trim();
    snapPrev();
    save('updateStatus', { id: t.id, status: 'In progress' })
      .then(() => note ? save('addNote', { goal: t.goal, item: t.id, text: 'Unblocked: ' + note }) : null)
      .then(() => { S.sheetMode = ''; renderSheet(); toast('Unblocked. "' + t.title + '" is back in progress.'); }, e2 => { S.prev = null; fail(e2); });
    return;
  }
  if (k === 'person') { savePerson(f); return; }
  if (k === 'who') { saveWho(f); return; }
  if (k === 'team') { saveTeam(f); return; }
  if (k === 'plms') { plRead(); plAddMs(f); return; }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'wq') { S.work.q = el.value; render(false); return; }
  if (el.id === 'palq') { palSel = 0; palDraw(el.value); return; }
  if (PL && el.closest('#plan')) {
    plRead(); drawStage(false);
    if (PL.err) { PL.err = ''; const er = $('#plan .err'); if (er) er.innerHTML = ''; }
  }
});
// The person picker: choosing a name copies it into the field the form reads; "Someone new" opens the name box
document.addEventListener('change', e => {
  const el = e.target;
  if (!el.matches || !el.matches('select[data-pp]')) return;
  const inp = el.nextElementSibling; if (!inp || !inp.matches('input[data-owner], input.pp-in')) return;
  if (el.value === '__new') { inp.style.display = ''; inp.value = ''; inp.focus(); }
  else { inp.style.display = 'none'; inp.value = el.value; }
  const box = inp.closest('.ownerb, .cell'), nt = box && box.querySelector('.new-team');
  if (nt) nt.style.display = inp.value.trim() && !knownPerson(inp.value.trim()) ? '' : 'none';
}, true);
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'wstate') { S.work.state = el.value; render(false); return; }
  if (el.matches && el.matches('[data-focussel]')) { setFocus(el.value); return; }
  if (el.id === 'doneOnIn') { saveDoneOn(el); return; }
  if (el.id === 'pteam') { S.newTeam = el.value === '__new'; const b = $('#pnewteam'); if (b) { b.hidden = !S.newTeam; if (S.newTeam) { const i = b.querySelector('input'); if (i) i.focus(); } } return; }
  if (PL && el.closest('#plan')) {
    plRead();
    if (el.dataset.plstate !== undefined || el.dataset.pl === 'conf') { const y = $('#plan .ask').scrollTop; drawPlan(); $('#plan .ask').scrollTop = y; return; }
    drawStage(false);
  }
});
document.addEventListener('keydown', e => {
  const ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
  if (dlg.open || $('#unlock').open) return; // the dialog handles its own keys
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#palette').hidden) { if ($('#plan').hidden && $('#review').hidden) openPalette(); } else closePalette(); return; }
  if (!$('#palette').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palSel = clamp(palSel + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, palItems.length - 1)); palDraw($('#palq').value); const on = $('#palres .it.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); palGo(palSel); }
    else if (e.key === 'Tab') e.preventDefault();
    return;
  }
  if (!$('#pop').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closePop(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const bs = $$('#pop button'), i = bs.indexOf(document.activeElement); const n = bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); return; }
    if (e.key === 'Tab') { closePop(); return; }
  }
  if (!$('#review').hidden) {
    if (e.key === 'Escape') closeReview();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !typing)) { e.preventDefault(); rv(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); rv(-1); }
    return;
  }
  if (!$('#plan').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closePlan(); return; }
    if (e.key === 'Enter' && ae && ae.matches('#plan .ask input.big, #plan .ask input[type=date]:not([name=d])')) { e.preventDefault(); if (PL.step < 2) plNav(1); return; }
    return;
  }
  if (e.key === 'Escape') { if (S.sheet) { e.preventDefault(); if (S.sheetMode && S.sheet.indexOf(':') < 0) { S.sheetMode = ''; renderSheet(); } else closeSheet(); } return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); openPalette(); return; }
  if (/^[1-9]$/.test(e.key)) { const g = active()[+e.key - 1]; if (g) location.hash = 'goal-' + g.id; }
});
addEventListener('hashchange', () => { closePop(); if (S.sheet) closeSheet(); closePalette(true); if (D) navigate(); });

// ================================================================ start
function gate(wrong) {
  $('#dock').innerHTML = ''; $('#foot').innerHTML = ''; syncPill(); document.body.classList.add('gated');
  $('#app').innerHTML = '<form class="card gate" id="gateForm"><h1>Welcome to Pace</h1><p class="muted" style="margin:0">Enter the view code your team shared with you. You only need to do this once on this device.</p>' +
    (standalone() && IOS ? '<p class="msg info" style="margin:0">The app on your Home Screen keeps its own copy, apart from Safari, so it asks for the code once more.</p>' : '') +
    (wrong ? '<div class="msg err" role="alert">That code did not work. Check it and try again.</div>' : '') +
    '<label class="f"><span class="fl">View code</span><input type="password" name="code" autocomplete="current-password" required></label><button class="btn primary" type="submit" style="justify-content:center">Open the tracker</button>' +
    '<p class="faint" style="margin:0;font-size:13px">Have the edit passcode? The view code still opens the tracker, and you are asked for the passcode on your first change.</p></form>';
  const f = $('#gateForm'); f.elements.code.focus();
  f.onsubmit = ev => { ev.preventDefault(); const c = f.elements.code.value.trim(); if (!c) return; store.set(LS.view, c); start(); };
}
function localToday() { const d = new Date(), p = n => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function start() {
  registerSW();
  const kb = $('#kbdK'); if (kb && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) kb.textContent = '⌘K';
  if (DEMO) { load().then(() => render(true)); return; }
  // 1. the copy kept on this device, drawn at once
  const c = readCopy();
  if (c) {
    fromServer(c.data, c.v); S.loadedAt = new Date(c.at || Date.now());
    const lt = localToday(); if (lt > S.today) S.today = lt; // a copy from yesterday still counts days from today
    recompute(); render(true);
  }
  // 2. then ask the Sheet if anything changed (the request already started in index.html)
  snapPrev(); if (!c) S.prev = null;
  load({ boot: true }).then(changed => {
    if (changed || !c) render(!c); else { S.prev = null; footer(); syncPill(); }
  }, e => {
    S.prev = null;
    if (e && e.gate) return gate(e.wrong);
    // with no connection the line above the page already says so; other problems get a message
    if (c) { syncPill(); footer(); if (!S.offline) toast((e && e.message || 'Could not reach the Sheet.') + ' Showing the copy saved on this device.', { error: true }); return; }
    $('#app').innerHTML = '<div class="card empty"><h3>We could not load the tracker</h3><p>' + esc(e && e.message || 'Check your internet connection, then try again.') + '</p><div class="acts"><button class="btn primary" type="button" id="retry">Try again</button></div></div>';
    $('#retry').onclick = () => { $('#app').innerHTML = ''; start(); };
  });
}
// Keep the picture fresh without anyone pressing anything: a cheap "anything new?" check every few minutes
// while the tab is in view, and when someone comes back to it. Never while a change is being saved or typed.
function busy() { return S.saving || pending.length || dlg.open || $('#unlock').open || !$('#plan').hidden || !$('#review').hidden || (S.sheet && S.sheetMode); }
function quietCheck(maxAge) {
  if (DEMO || document.hidden || !S.base || busy()) return;
  if (S.loadedAt && new Date() - S.loadedAt < maxAge) return;
  refreshNow(true);
}
document.addEventListener('visibilitychange', () => quietCheck(30 * 1000));
addEventListener('online', () => quietCheck(0));
setInterval(() => { if (S.base && !DEMO) footer(); quietCheck(3 * 60 * 1000); }, 60 * 1000);
start();
})();
