
// ================================================================ dialogs and forms (slide in as sheets)
const dlg = $('#dlg'), form = $('#dlgForm');
function openDialog(o) {
  form.innerHTML = '<div class="dlg-h"><div><h2 id="dlgTitle">' + esc(o.title) + '</h2>' + (o.intro ? '<p>' + o.intro + '</p>' : '') + '</div><button class="x" type="button" data-cancel aria-label="Close">' + icon('x', 18) + '</button></div>' +
    '<div class="dlg-b">' + o.body + '<div class="out"></div></div>' +
    '<div class="dlg-f">' + (o.left || '<span></span>') + '<div class="r"><button type="button" class="btn" data-cancel>' + esc(o.cancel || 'Cancel') + '</button><button type="submit" class="btn ' + (o.danger ? 'danger solid' : 'primary') + '" data-ok>' + esc(o.ok || 'Save') + '</button></div></div>';
  $$('[data-cancel]', form).forEach(b => { b.onclick = () => dlg.close(); });
  form.onsubmit = e => {
    e.preventDefault(); showErr('');
    let res;
    try { res = o.onSubmit(); } catch (err) { showErr(err.message || String(err)); return; }
    const ok = $('[data-ok]', form); if (ok) ok.disabled = true;
    Promise.resolve(res).then(msg => { if (ok) ok.disabled = false; if (msg === false) return; dlg.close(); if (msg) toast(typeof msg === 'string' ? msg : msg.text, msg.undo ? msg : null); })
      .catch(err => { if (ok) ok.disabled = false; if (err && err.cancelled) return; showErr(err && err.message || String(err)); });
  };
  form.oninput = form.onchange = o.onInput || null;
  if (!dlg.open) dlg.showModal();
  if (o.onOpen) o.onOpen();
  if (o.onInput) o.onInput();
  const first = form.querySelector('.dlg-b input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([style*="display:none"]),.dlg-b textarea'); if (first) first.focus();
}
function showErr(msg) { const o = $('.out', form); if (o) { o.innerHTML = msg ? '<div class="msg err" role="alert">' + esc(msg) + '</div>' : ''; if (msg) o.scrollIntoView({ block: 'nearest' }); } }
function v(name, root) { const el = (root || form).elements ? (root || form).elements[name] : (root || form).querySelector('[name="' + name + '"]'); if (!el) return undefined; if (el.length !== undefined && el.tagName !== 'SELECT') { const c = Array.prototype.filter.call(el, x => x.checked)[0]; return c ? c.value : ''; } return el.type === 'checkbox' ? el.checked : String(el.value || '').trim(); }
const checked = name => $$('input[name="' + name + '"]:checked', form).map(c => c.value);
const F = (label, input, hint) => '<label class="f"><span class="fl">' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + '</span>' + input + '</label>';
const inText = (name, value, ph, extra) => '<input type="text" name="' + name + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"' + (extra || '') + '>';
const inDate = (name, value) => '<input type="date" name="' + name + '" value="' + esc(value || '') + '">';
const inSelect = (name, opts, value, blank) => '<select name="' + name + '">' + (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + opts.map(o => { const val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(val) + '"' + (val === value ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>';
const knownPerson = n => { const k = String(n || '').trim().toLowerCase(); return !k || S.base.people.some(p => p.person.toLowerCase() === k); };
const linkField = (val, what) => F('File link', inText('link', val || '', 'Paste a Google Sheet or Excel link', ' inputmode="url" autocomplete="off"'), 'optional, the ' + what + '\'s working file');
// Pick a person from the team directory, grouped by team (people in the state first), or type someone new
function pick(name, value, o) {
  o = o || {};
  const ppl = S.base.people.filter(p => p.active !== false);
  const known = ppl.some(p => p.person === value), isNew = !!value && !known;
  const opt = p => '<option value="' + esc(p.person) + '"' + (p.person === value ? ' selected' : '') + '>' + esc(p.person + (p.role ? ' · ' + p.role : '')) + '</option>';
  let groups = '';
  if (o.state) { const inSt = ppl.filter(p => p.state === o.state || L.list(p.states).indexOf(o.state) >= 0).sort((a, b) => (a.state === o.state ? 0 : 1) - (b.state === o.state ? 0 : 1)); if (inSt.length) groups += '<optgroup label="Work in ' + esc(o.state) + '">' + inSt.map(opt).join('') + '</optgroup>'; }
  teamOrder().forEach(tm => { const l = ppl.filter(p => p.team === tm); if (l.length) groups += '<optgroup label="' + esc(tm) + '">' + l.map(opt).join('') + '</optgroup>'; });
  return '<select class="pp-in" data-pp aria-label="' + esc(o.label || 'Person') + '"><option value="">' + esc(o.blank || 'Pick a person') + '</option>' + groups + '<option value="__new"' + (isNew ? ' selected' : '') + '>+ Someone new…</option></select>' +
    '<input type="text" class="pp-in" name="' + name + '" value="' + esc(value || '') + '" placeholder="Their name" autocomplete="off" data-owner aria-label="' + esc((o.label || 'Person') + ' name') + '"' + (isNew ? '' : ' style="display:none"') + '>';
}
function ownerBlock(label, value, nameAttr, teamAttr) {
  nameAttr = nameAttr || 'owner'; teamAttr = teamAttr || 'ownerTeam';
  return '<div class="ownerb">' + '<div class="f"><span class="fl">' + label + '</span>' + pick(nameAttr, value, { label }) + '</div>' +
    '<label class="f new-team" style="display:none"><span class="fl">Their team <span class="hint">new here, so we will save them</span></span>' + inSelect(teamAttr, teamOrder(), '', 'Pick a team') + '</label></div>';
}
function watchOwners() { $$('[data-owner]', form).forEach(inp => { const box = inp.closest('.ownerb, .cell'); const t = box && box.querySelector('.new-team'); if (t) t.style.display = knownPerson(inp.value.trim()) ? 'none' : ''; }); }
const statePicker = (name, opts, selected) => '<div class="pickchips" data-picker="' + name + '">' + opts.map(x => '<label><input type="checkbox" name="' + name + '" value="' + esc(x) + '"' + (selected.indexOf(x) >= 0 ? ' checked' : '') + '>' + esc(x) + '</label>').join('') + '</div>';
const goalStatesBlock = g => F('States', statePicker('states', allStates(), g ? g.states : []), 'every state this goal covers') + '<div id="stTargets"></div>' +
  '<label class="tick"><input type="checkbox" name="confidential"' + (g && g.confidential ? ' checked' : '') + '><span><b>Keep this goal confidential</b><small>Only people with the edit passcode see it. Even then it stays hidden until someone turns on "Show confidential", so it never appears by accident on a call.</small></span></label>';
let stKey = null;
function syncStateTargets(g) {
  const box = $('#stTargets', form); if (!box) return;
  const ss = checked('states'), key = ss.join('|'); if (key === stKey) return; stKey = key;
  const cur = {}; $$('[data-st]', box).forEach(el => { cur[el.dataset.st] = el.value; });
  if (ss.length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="f"><span class="fl">A different date for a state? <span class="hint">leave blank to use the target date</span></span><div class="st-dates">' + ss.map(x => {
    const val = cur[x] !== undefined ? cur[x] : g && g.stateTargets && g.stateTargets[x] && g.stateTargets[x] !== g.target ? g.stateTargets[x] : '';
    return '<label><span>' + esc(x) + '</span><input type="date" data-st="' + esc(x) + '" value="' + esc(val) + '"></label>'; }).join('') + '</div></div>';
}
function readStateTargets() { const o = {}, t = v('target'); checked('states').forEach(x => { const el = $('[data-st="' + CSS.escape(x) + '"]', form); o[x] = (el && el.value) || t; }); return o; }
function warn(msgs) { const o = $('.warns', form); if (o) o.innerHTML = msgs.length ? '<div class="msg warn">' + msgs.map(esc).join('<br>') + '</div>' : ''; }
// Send only what this person changed, with what they saw before, so two people editing at once don't undo each other
function changes(rec, d, extra) {
  const out = { id: rec.id }, was = {}, txt = x => Array.isArray(x) ? x.join(', ') : x === undefined || x === null ? '' : String(x);
  for (const k in d) {
    if (d[k] === undefined) continue;
    if (rec[k] !== undefined && txt(rec[k]) === txt(d[k])) continue;
    out[k] = d[k]; if (rec[k] !== undefined) was[k] = rec[k];
  }
  for (const e in (extra || {})) if (out[e.split('>')[0]] !== undefined) out[e.split('>')[1]] = extra[e];
  out._was = was;
  return out;
}
const flash = id => setTimeout(() => { const el = $('[data-row="' + CSS.escape(id) + '"]'); if (el) { el.classList.add('flash'); el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); } }, 120);
const goalOptions = () => active().map(x => [x.id, x.title]);
const msOf = gid => D.milestones.filter(m => m.goal === gid).sort(byKey(m => m.due || '9'));
const tasksOf = gid => D.tasks.filter(t => t.goal === gid);

function editGoal(id) {
  const g = M.g[id], s = settings(); if (!g) return;
  stKey = null; delete form.dataset.ok2;
  const raw = S.base.goals.find(x => x.id === id) || {};
  openDialog({ title: 'Edit goal', body: F('Goal', inText('title', g.title)) + F('Done means', inText('doneMeans', g.doneMeans), 'one line everyone can agree on') + linkField(g.link, 'goal') +
    '<div class="row2">' + F('Start date', inDate('start', raw.start || ''), 'the outer ring counts time from here') + F('Target date', inDate('target', g.target)) + '</div>' +
    '<div class="row2">' + ownerBlock('Goal owner', g.owner) + F('Area', inSelect('area', s.areas, g.area, 'No area')) + '</div>' +
    '<div class="row2">' + F('Priority', inSelect('priority', L.PRIORITIES, g.priority)) + F('Status', inSelect('state', [['Active', 'Active'], ['Achieved', 'Achieved'], ['On hold', 'On hold'], ['Dropped', 'Dropped']], g.state)) + '</div>' +
    goalStatesBlock(g) + '<div class="warns"></div>',
    left: '<button type="button" class="btn ghost danger" data-act="delgoal" data-id="' + esc(g.id) + '">' + icon('trash', 15) + 'Delete goal</button>',
    onInput: () => { watchOwners(); syncStateTargets(g); const w = []; if (v('start') && v('target') && v('start') > v('target')) w.push('The start date is after the target date.'); warn(w); },
    onSubmit: () => {
      const gone = g.states.filter(x => checked('states').indexOf(x) < 0);
      if (gone.length && !form.dataset.ok2) { form.dataset.ok2 = '1'; throw new Error('Taking ' + gone.join(', ') + ' off this goal also takes it off the goal\'s milestones and tasks. Tasks only for ' + gone.join(', ') + ' that have not started are deleted, and started ones are marked Cancelled. Save again to confirm.'); }
      const ch = changes(Object.assign({}, g, { start: raw.start || '' }), { title: v('title'), doneMeans: v('doneMeans'), link: v('link'), start: v('start'), target: v('target'), priority: v('priority'), owner: v('owner'), area: v('area'), state: v('state'),
        states: checked('states'), confidential: !!v('confidential') }, { 'owner>ownerTeam': v('ownerTeam') });
      const tg = readStateTargets(), was = {}; (g.states || []).forEach(x => { was[x] = (S.base.goalStates || []).filter(r => r.goal === g.id && r.state === x).map(r => r.target)[0] || ''; });
      if (Object.keys(tg).some(x => tg[x] !== was[x])) ch.stateTargets = tg;
      if (ch.stateTargets && ch.states === undefined) ch.states = checked('states');
      if (ch.stateTargets && ch.target !== undefined && g.states.length) delete ch.target;
      if (Object.keys(ch).filter(k => k !== 'id' && k !== '_was').length === 0) return 'Nothing changed';
      if (ch.confidential && !S.showConf) setConf(true, true);
      return save('updateGoal', ch).then(() => {
        if (v('state') === 'Achieved' && g.state !== 'Achieved') { setTimeout(() => confetti(160), 200); return 'Goal achieved. Well done, everyone.'; }
        return v('state') !== 'Active' && g.state === 'Active' ? 'Goal marked ' + v('state').toLowerCase() + '. It moves to the list at the bottom of Today.' : 'Goal saved';
      });
    } });
}
// which of the goal's states a milestone or task is for (only when the goal has more than one)
const itemStates = (g, sel) => !g || (g.states || []).length < 2 ? '' : F('States', statePicker('states', g.states, sel || g.states), 'untick the states this does not apply to');
function msForm(o) {
  const g = M.g[o.goal], m = o.id ? M.m[o.id] : null;
  const goalPick = !o.goal ? F('Goal', inSelect('goal', goalOptions(), '', 'Pick a goal')) : '';
  openDialog({ title: m ? 'Edit milestone' : o.before ? 'Add a milestone before' : 'Add a milestone', intro: o.before ? 'This checkpoint has to land before <b>' + esc(o.before.title) + '</b> (' + esc(fmtL(o.before.due)) + ').' : m ? '' : 'A checkpoint on the way to ' + (g ? '<b>' + esc(g.title) + '</b>' : 'a goal') + '.',
    body: goalPick + F('Milestone', inText('title', m ? m.title : '', 'e.g. Equipment ordered')) + F('Date', inDate('due', m ? m.due : o.due || ''), 'when it has to be reached') + linkField(m ? m.link : '', 'milestone') + '<div id="stBox">' + itemStates(g, m ? m.statesEff : null) + '</div><div class="warns"></div>',
    ok: m ? 'Save' : 'Add milestone',
    left: m ? '<button type="button" class="btn ghost danger" data-act="delms" data-ms="' + esc(m.id) + '">' + icon('trash', 15) + 'Delete</button>' : '',
    onInput: () => {
      const gg = M.g[o.goal || v('goal')], d = v('due'), w = [];
      if (!o.goal && gg && $('#stBox', form).dataset.g !== gg.id) { $('#stBox', form).dataset.g = gg.id; $('#stBox', form).innerHTML = itemStates(gg, null); }
      if (gg && d && d > gg.target) w.push('This is after the goal\'s target date, ' + fmtL(gg.target) + '.'); if (o.before && d && d > o.before.due) w.push('This is after "' + o.before.title + '".'); warn(w);
    },
    onSubmit: () => {
      let sts = $('[data-picker=states]', form) ? checked('states') : undefined;
      if (sts && !sts.length) throw new Error('Pick at least one state.');
      if (m) {
        if (sts && m.states.length === 0 && sts.length === (g.states || []).length) sts = [];
        return save('updateMilestone', changes(m, { title: v('title'), due: v('due'), link: v('link'), states: sts })).then(() => 'Milestone saved');
      }
      const gid = o.goal || v('goal'); if (!gid) throw new Error('Pick the goal this milestone belongs to.');
      return save('addMilestone', { goal: gid, title: v('title'), due: v('due'), link: v('link'), states: sts || [] }).then(id => {
        if (location.hash !== '#goal-' + gid) location.hash = 'goal-' + gid;
        setTimeout(() => { const el = document.getElementById('ms-' + id); if (el) el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); }, 200);
        return 'Milestone added. Add the tasks behind it.';
      });
    } });
}
function taskForm(o) {
  const t = o.id ? M.t[o.id] : null;
  const type = t ? t.type : o.type || 'Task';
  const gid = t ? t.goal : o.goal || '';
  const s = settings();
  function depOptions(g) {
    const ex = {}; if (t) { let st = [t.id]; while (st.length) { const x = M.t[st.pop()]; if (!x || ex[x.id]) continue; ex[x.id] = 1; st = st.concat(x.dependents); } }
    return tasksOf(g).filter(x => !ex[x.id] && (!o.before || x.id !== o.before.id) && !(t && t.group && x.group === t.group)).sort(byKey(x => x.currentDeadline || '9'));
  }
  function depsHtml(g) {
    const list = depOptions(g), sel = t ? t.dependsOn : [];
    return list.length ? '<div class="checks">' + list.map(x => '<label><input type="checkbox" name="dependsOn" value="' + esc(x.id) + '"' + (sel.indexOf(x.id) >= 0 ? ' checked' : '') + '> <span>' + esc(x.title) + ' <span class="faint">· ' + esc(fmt(x.currentDeadline)) + '</span></span></label>').join('') + '</div>' : '<span class="faint" style="font-weight:400;font-size:14px">No other tasks in this goal yet.</span>';
  }
  function taskStates(g) {
    const gg = M.g[g]; if (!gg || (gg.states || []).length < 2) return '';
    if (t && t.group) {
      const sib = D.tasks.filter(x => x.group === t.group);
      return '<div class="msg info">One of a set repeated for each state: ' + esc(sib.map(x => x.states.join(', ')).join(', ')) + '. This copy is for <b>' + esc(t.states.join(', ')) + '</b>.</div>' +
        '<label class="tick"><input type="checkbox" name="renameGroup" checked><span><b>Use the same name in every state</b><small>If you rename it, the other states\' copies are renamed too.</small></span></label>';
    }
    return itemStates(gg, t ? t.statesEff : (M.m[o.milestone] ? M.m[o.milestone].statesEff : null)) + (t ? '' : '<div id="repBox"></div>');
  }
  let repKey = null;
  function syncRepeat() {
    const box = $('#repBox', form); if (!box) return;
    const ss = checked('states'), how = v('how') || 'repeat', key = ss.join('|') + '/' + how; if (key === repKey) return; repKey = key;
    const cur = {}; $$('#psRows .reprow', form).forEach(r => { cur[r.dataset.state] = { o: r.querySelector('[name=psOwner]').value, tm: r.querySelector('[name=psTeam]').value, d: r.querySelector('[name=psDue]').value }; });
    if (ss.length < 2) { box.innerHTML = ''; const ob0 = $('.ownerb', form); if (ob0) ob0.style.display = ''; return; }
    box.innerHTML = '<div class="f"><span class="fl">For ' + word(ss.length, true) + ' states, is this</span><div class="howseg">' +
      '<label><input type="radio" name="how" value="once"' + (how === 'once' ? ' checked' : '') + '><span><b>Done once for all of them</b><small>One task, one owner. When it is done, it counts for every state.</small></span></label>' +
      '<label><input type="radio" name="how" value="repeat"' + (how === 'repeat' ? ' checked' : '') + '><span><b>Repeated in each state</b><small>A linked copy per state, each with its own owner, date and status.</small></span></label></div></div>' +
      (how === 'repeat' ? '<div class="reprow ps3 rephead"><span>State</span><span>Owner</span><span>Due</span></div><div id="psRows" style="display:flex;flex-direction:column;gap:8px">' + ss.map(x => {
        const c = cur[x] || {}, hd = stateHead(x), ov = c.o !== undefined ? c.o : hd ? hd.person : '';
        return '<div class="reprow ps3" data-state="' + esc(x) + '"><span class="psl">' + esc(x) + (hd ? '<small>Head: ' + esc(hd.person) + '</small>' : '') + '</span><div class="cell">' + pick('psOwner', ov, { state: x, label: x + ' owner' }) + '<label class="f new-team" style="display:none;margin-top:6px">' + inSelect('psTeam', teamOrder(), c.tm || '', 'Their team') + '</label></div><div class="cell"><input type="date" name="psDue" aria-label="' + esc(x) + ' due date" value="' + esc(c.d || '') + '"></div></div>';
      }).join('') + '</div><p class="faint" style="margin:0;font-size:12.5px">Each state\'s head is suggested. Pick anyone for any state, or add someone new. A blank date uses the due date above. Set state heads on the People page.</p>' : '');
    const ob = $('.ownerb', form); if (ob) ob.style.display = how === 'repeat' ? 'none' : '';
    watchOwners();
  }
  const msSelect = (g, val) => inSelect('milestone', msOf(g).map(m => [m.id, m.title + ' · ' + fmt(m.due)]), val, 'Not in a milestone');
  const body = (t ? '' : '<div class="typeseg" role="radiogroup" aria-label="Type"><label><input type="radio" name="type" value="Task"' + (type === 'Task' ? ' checked' : '') + '>Task</label><label><input type="radio" name="type" value="Approval"' + (type === 'Approval' ? ' checked' : '') + '>Approval</label></div>') +
    '<div class="typeHint msg info" style="display:none">An approval is a sign-off someone has to give. The owner is the approver, and the tracker flags it when it waits too long.</div>' +
    '<label class="f"><span class="fl lblTitle">' + (type === 'Approval' ? 'What needs approving?' : 'Task') + '</span>' + inText('title', t ? t.title : '', type === 'Approval' ? 'e.g. Business Head approval for parts budget' : 'e.g. Place parts order') + '</label>' +
    '<label class="f"><span class="fl">Steps <span class="hint">optional, one per line, in order</span></span><textarea name="steps" class="stin" rows="3" placeholder="' + (type === 'Approval' ? 'e.g. Share the note\nAnswer questions' : 'e.g. Get three quotes\nPick the vendor\nRaise the PO') + '">' + esc(t ? (t.steps || []).map(x => x.title).join('\n') : '') + '</textarea></label>' +
    (o.goal || t ? '' : F('Goal', inSelect('goal', goalOptions(), gid, 'Pick a goal'))) +
    '<div class="row2"><div id="msBox">' + F('Milestone', msSelect(gid, t ? t.milestone : o.milestone || '')) + '</div>' + ownerBlock(type === 'Approval' ? 'Approver' : 'Owner', t ? t.owner : '') + '</div>' +
    '<div class="row2">' + F('Start date', inDate('start', t ? t.start : ''), 'optional') + F(t && t.revisedDue ? 'Planned due date' : 'Due date', inDate('due', t ? t.due : o.due || ''), t && t.revisedDue ? 'now expected ' + fmt(t.revisedDue) : '') + '</div>' +
    '<div id="stBox">' + taskStates(gid) + '</div>' +
    '<div class="f"><span class="fl">Can\'t start until <span class="hint">tasks that must be done first</span></span><div id="depBox">' + (gid ? depsHtml(gid) : '<span class="faint" style="font-size:14px">Pick a goal first.</span>') + '</div></div>' +
    '<div class="f"><span class="fl">Supporting teams <span class="hint">optional</span></span><div class="pickchips">' + s.teams.map(tm => '<label><input type="checkbox" name="supportingTeams" value="' + esc(tm) + '"' + (t && t.supportingTeams.indexOf(tm) >= 0 ? ' checked' : '') + '>' + esc(tm) + '</label>').join('') + '</div></div>' +
    linkField(t ? t.link : '', type === 'Approval' ? 'approval' : 'task') +
    F('Notes', '<textarea name="remarks" placeholder="Anything the owner should know">' + esc(t ? t.remarks : '') + '</textarea>', 'optional') + '<div class="warns"></div>';
  let lastGoal = gid; repKey = null;
  openDialog({ title: t ? 'Edit ' + (type === 'Approval' ? 'approval' : 'task') : o.before ? 'Add a task before' : type === 'Approval' ? 'Add an approval' : 'Add a task',
    intro: o.before ? '<b>' + esc(o.before.title) + '</b> will wait for this task. Its due date is set just before that one starts.' : t ? (t.revisedDue ? 'To move the date, set the status to Delayed. The first planned date is kept so delays stay visible.' : '') : 'One piece of work, one owner, one due date.',
    body, ok: t ? 'Save changes' : o.before ? 'Add task' : type === 'Approval' ? 'Add approval' : 'Add task',
    onInput: () => {
      watchOwners();
      const ty = v('type') || type, g = o.goal || (t && t.goal) || v('goal');
      $('.lblTitle', form).textContent = ty === 'Approval' ? 'What needs approving?' : 'Task';
      $('.typeHint', form).style.display = ty === 'Approval' && !t ? '' : 'none';
      const ob = $('.ownerb .fl', form); if (ob) ob.textContent = ty === 'Approval' ? 'Approver' : 'Owner';
      if (!t) $('[data-ok]', form).textContent = o.before ? 'Add task' : ty === 'Approval' ? 'Add approval' : 'Add task';
      if (g !== lastGoal) { lastGoal = g; $('#msBox', form).innerHTML = F('Milestone', msSelect(g, '')); $('#depBox', form).innerHTML = g ? depsHtml(g) : ''; $('#stBox', form).innerHTML = taskStates(g); repKey = null; }
      syncRepeat();
      const w = [], due = v('due'), gg = M.g[g], mm = M.m[v('milestone')];
      if (due && due < S.today && !t) w.push('This due date is already in the past.');
      if (due && mm && due > mm.due) w.push('This is due after its milestone, ' + mm.title + ' (' + fmtL(mm.due) + ').');
      else if (due && gg && due > gg.target) w.push('This is due after the goal\'s target date, ' + fmtL(gg.target) + '.');
      warn(w);
    },
    onSubmit: () => {
      const steps = readSteps(v('steps'), t);
      const d = { steps, title: v('title'), owner: v('owner'), ownerTeam: v('ownerTeam'), milestone: v('milestone') || '', start: v('start'), due: v('due'), dependsOn: checked('dependsOn'), supportingTeams: checked('supportingTeams'), remarks: v('remarks'), link: v('link') };
      if ($('[data-picker=states]', form)) { d.states = checked('states'); if (!d.states.length) throw new Error('Pick at least one state.'); }
      if (v('how') === 'repeat' && d.states && d.states.length > 1) {
        d.repeat = true;
        d.perState = $$('#psRows .reprow', form).map(r => {
          const ow = r.querySelector('[name=psOwner]').value.trim(), du = r.querySelector('[name=psDue]').value;
          if (!ow) throw new Error('Add an owner for ' + r.dataset.state + '.');
          if (!(du || d.due)) throw new Error('Add a due date for ' + r.dataset.state + ', or one above for every state.');
          return { state: r.dataset.state, owner: ow, ownerTeam: r.querySelector('[name=psTeam]').value, due: du || d.due };
        });
      }
      if (t && t.group) d.renameGroup = !!v('renameGroup');
      if (t) {
        d.dependsOn = d.dependsOn.concat(t.dependsOn.filter(id => !M.t[id])); // keep links to tasks this person can't see
        if (d.states && t.states.length === 0 && d.states.length === (M.g[t.goal].states || []).length) d.states = [];
        const ch = changes(t, { title: d.title, owner: d.owner, milestone: d.milestone, start: d.start, due: d.due, dependsOn: d.dependsOn, supportingTeams: d.supportingTeams, remarks: d.remarks, link: d.link, states: d.states }, { 'owner>ownerTeam': d.ownerTeam });
        if (L.formatSteps(steps) !== L.formatSteps(t.steps || [])) ch.steps = steps;
        if (t.group) ch.renameGroup = d.renameGroup;
        if (!Object.keys(ch).some(k => ['id', '_was', 'renameGroup'].indexOf(k) < 0)) return 'Nothing changed';
        return save('updateTask', ch).then(() => 'Changes saved');
      }
      d.goal = o.goal || v('goal'); d.type = v('type') || type;
      if (!d.goal) throw new Error('Pick the goal this belongs to.');
      if (o.before) d.beforeTaskId = o.before.id;
      return save('addTask', d).then(id => { if (S.route.name !== 'work' && location.hash !== '#goal-' + d.goal) location.hash = 'goal-' + d.goal; flash(id); return d.repeat ? 'Added for ' + plural(d.perState.length, 'state') : (d.type === 'Approval' ? 'Approval' : 'Task') + ' added'; });
    } });
}
// Steps typed one per line. A step keeps its tick when its words are kept.
function readSteps(text, t) {
  const was = {}; ((t && t.steps) || []).forEach(x => { const k = String(x.title).toLowerCase(); if (!was[k]) was[k] = x; });
  return String(text || '').split(/\r?\n/).map(x => x.replace(/^\s*(?:[-\u2022*]|\d+[.)])\s+/, '').replace(/^\s*\[[^\]]*\]\s*/, '').trim()).filter(Boolean)
    .map(title => { const w = was[title.toLowerCase()]; return { title, done: !!(w && w.done), on: w && w.done ? w.on : '' }; });
}
// ---- Approval chain: Head office, then Business Head, then Finance. Untick any step that is not needed.
function chainForm(o) {
  const gid = o.goal || ''; let steps = L.list((S.base.settings || {}).approvalChain); if (!steps.length) steps = ['Head office', 'Business Head', 'Finance'];
  const firstOf = team => { const p = S.base.people.find(x => x.team === team && x.active !== false); return p ? p.person : ''; };
  const reqOptions = g => tasksOf(g).filter(x => x.type !== 'Approval').sort(byKey(x => x.currentDeadline || '9')).map(x => [x.id, x.title + (x.done ? ' (done)' : ' · due ' + fmt(x.currentDeadline))]);
  const goalBits = g => '<div class="row2">' + F('Milestone', inSelect('milestone', msOf(g).map(m => [m.id, m.title + ' · ' + fmt(m.due)]), o.milestone || '', 'Not in a milestone')) +
    F('Starts when this is done', inSelect('requestId', reqOptions(g), '', 'Nothing, send it now'), 'optional') + '</div>' + itemStates(M.g[g], M.m[o.milestone] ? M.m[o.milestone].statesEff : null);
  const body = F('What needs approving?', inText('subject', '', 'e.g. Warehouse lease')) +
    (o.goal ? '' : F('Goal', inSelect('goal', goalOptions(), '', 'Pick a goal'))) +
    '<div id="chainGoal">' + (gid ? goalBits(gid) : '') + '</div>' +
    '<div class="f"><span class="fl">Who approves, in this order <span class="hint">untick any step that is not needed</span></span><div class="chainf">' + steps.map((lab, i) =>
      '<div class="cs" data-label="' + esc(lab) + '"><label class="inc"><input type="checkbox" name="inc" checked><span class="n">' + (i + 1) + '</span><b>' + esc(lab) + '</b></label>' +
      '<div class="cell">' + pick('cOwner', firstOf(lab), { blank: 'Approver', label: lab + ' approver' }) + '<label class="f new-team" style="display:none;margin-top:6px">' + inSelect('cTeam', teamOrder(), teamOrder().indexOf(lab) >= 0 ? lab : '', 'Their team') + '</label></div>' +
      '<div class="cell"><input type="date" name="cDue" aria-label="' + esc(lab) + ' approval due"></div></div>').join('') + '</div></div><div class="warns"></div>';
  let lastGoal = gid;
  openDialog({ title: 'Add an approval chain', intro: 'Each sign-off waits for the one before it. If one is sent back, the request reopens with the reason, and the approvals start again once it is fixed.',
    body, ok: 'Add approval chain',
    onInput: () => {
      watchOwners();
      $$('.cs', form).forEach(r => { r.classList.toggle('off', !r.querySelector('[name=inc]').checked); });
      const g = o.goal || v('goal');
      if (g !== lastGoal) { lastGoal = g; $('#chainGoal', form).innerHTML = g ? goalBits(g) : ''; }
      const w = []; let prev = '';
      $$('.cs:not(.off)', form).forEach(r => { const d = r.querySelector('[name=cDue]').value; if (d && prev && d < prev) w.push(r.dataset.label + ' is due before the step before it.'); if (d) prev = d; });
      warn(w);
    },
    onSubmit: () => {
      const g = o.goal || v('goal'); if (!g) throw new Error('Pick the goal this belongs to.');
      const sts = $('[data-picker=states]', form) ? checked('states') : [];
      if ($('[data-picker=states]', form) && !sts.length) throw new Error('Pick at least one state.');
      const d = { goal: g, subject: v('subject'), milestone: v('milestone') || '', requestId: v('requestId') || '', states: sts,
        steps: $$('.cs', form).map(r => ({ label: r.dataset.label, include: r.querySelector('[name=inc]').checked, owner: r.querySelector('[name=cOwner]').value.trim(), ownerTeam: r.querySelector('[name=cTeam]').value, due: r.querySelector('[name=cDue]').value })) };
      return save('addApprovalChain', d).then(id => { if (S.route.name !== 'work' && location.hash !== '#goal-' + g) location.hash = 'goal-' + g; flash(id); return 'Approval chain added'; });
    } });
}
function setHeadForm(st) {
  const h = stateHead(st);
  openDialog({ title: st + ' state head', intro: 'Filled in as the owner when a task is repeated in each state. You can still change it on any task.',
    body: ownerBlock('State head', h ? h.person : '') + '<div class="warns"></div>', ok: 'Save',
    onInput: () => watchOwners(),
    onSubmit: () => save('setStateHead', { state: st, person: v('owner'), team: v('ownerTeam') }).then(() => v('owner') ? v('owner') + ' is the ' + st + ' state head' : 'State head removed') });
}
function confirmDelete(kind, rec) {
  const copy = {
    task: { t: 'Delete this ' + (rec.type === 'Approval' ? 'approval' : 'task') + '?', i: '<b>' + esc(rec.title) + '</b> will be removed. Any task waiting on it stops waiting. This cannot be undone.', a: 'removeTask', done: 'Deleted' },
    ms: { t: 'Delete this milestone?', i: '<b>' + esc(rec.title) + '</b> will be removed. Its tasks are kept and move to "Not in a milestone".', a: 'removeMilestone', done: 'Milestone deleted' },
    goal: { t: 'Delete this goal?', i: '<b>' + esc(rec.title) + '</b> and all its milestones and tasks will be removed. If work has started, mark it as Dropped instead so the record is kept.', a: 'removeGoal', done: 'Goal deleted' }
  }[kind];
  openDialog({ title: copy.t, intro: copy.i, body: '', ok: copy.t.replace('?', '').replace('this ', ''), danger: true,
    onSubmit: () => save(copy.a, { id: rec.id }).then(() => { if (kind === 'task') closeSheet(); if (kind === 'goal') location.hash = 'today'; return copy.done; }) });
}
function setConf(on, quiet) {
  snapPrev(); S.showConf = on; sess('gt.showConf', on ? '1' : null); recompute();
  if (S.sheet && S.sheet.indexOf(':') < 0 && !M.t[S.sheet]) closeSheet();
  render(false);
  if (!quiet) toast(on ? 'Showing confidential goals until you close this tab. Turn it off before sharing your screen.' : 'Confidential goals hidden');
}
