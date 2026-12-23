/* Pace goal tracker. Reads the records from the Apps Script service (or the sample data), works everything out with
   GoalLogic, and saves changes with GoalActions: first on screen, straight away, then in the Google Sheet.
   Speed: the last copy is kept on this device and shown at once; the Sheet is then asked only "anything new?". */
const store = (function () {
  // localStorage can be missing or refused (private windows, embedded previews): fall back to memory.
  const mem = {};
  const ls = () => { try { return window.localStorage; } catch (e) { return null; } };
  return {
    get(k) { try { const l = ls(); if (l) return l.getItem(k); } catch (e) {} return k in mem ? mem[k] : null; },
    set(k, v) { mem[k] = String(v); try { const l = ls(); if (l) l.setItem(k, v); } catch (e) {} },
    del(k) { delete mem[k]; try { const l = ls(); if (l) l.removeItem(k); } catch (e) {} }
  };
})();

(function () {
'use strict';
const CFG = window.GOAL_TRACKER_CONFIG || {};
const API = (CFG.API_URL || '').trim();
const DEMO = !API;
const LS = { view: 'gt.viewCode', pass: 'gt.passcode', who: 'gt.who', full: 'gt.data.full', part: 'gt.data.view' };
const L = GoalLogic;
const sess = (k, v) => { try { if (v === undefined) return window.sessionStorage.getItem(k); if (v === null) window.sessionStorage.removeItem(k); else window.sessionStorage.setItem(k, v); } catch (e) {} return null; };
const S = {
  base: null, today: '', v: '', passcode: store.get(LS.pass) || '', who: store.get(LS.who) || '',
  showConf: sess('gt.showConf') === '1', // confidential goals stay hidden unless someone asks to see them, until the tab closes
  route: { name: 'home' }, sheet: '', sheetMode: '', work: { seg: 'na', person: '', q: '', state: '', all: false },
  g: null, kind: '', ltab: 'na', gf: 'Active', gown: '', jump: null, sideOver: false, flashK: null, flashT: 0,
  prev: null, lastGoal: '', saving: 0, loadedAt: null, offline: false, storyAll: {}, lastLocal: 0
};
let D = null, M = { t: {}, g: {}, m: {} };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = d => { const p = String(d).split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; };
const dow = d => { const p = P(d); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); };
const fmt = d => { if (!d) return ''; const p = P(d); return p.d + ' ' + MON[p.m - 1] + (p.y === P(S.today).y ? '' : ' ' + p.y); };
const fmtL = d => { if (!d) return ''; const p = P(d); return p.d + ' ' + MON[p.m - 1] + ' ' + p.y; };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dueWords = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? 'in ' + plural(n, 'day') : plural(-n, 'day') + ' ago';
const word = (n, lower) => { const w = n <= 10 ? WORDS[n] : String(n); return lower && n <= 10 ? w.toLowerCase() : w; };
const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i);
const byKey = f => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; };
const clone = o => JSON.parse(JSON.stringify(o));
const initials = n => { const p = String(n || '?').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
// people are neutral grey discs: colour is kept for health
const avatar = (n, s) => '<span class="av" style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.max(11, Math.round(s * .4)) + 'px" aria-hidden="true">' + esc(initials(n)) + '</span>';
const who = (n, s) => n ? '<span class="who">' + avatar(n, s || 24) + '<span>' + esc(n) + '</span></span>' : '<span class="who faint">No owner</span>';
const firstName = n => String(n || '').split(' ')[0];

const IC = {
  home: '<path d="M2.5 8 9 2.5 15.5 8v7.5h-13Z"/><path d="M7 15.5V11h4v4.5"/>',
  cal: '<rect x="2.5" y="3.5" width="13" height="12" rx="2"/><path d="M2.5 7.5h13M6 2v3M12 2v3"/>',
  alert: '<circle cx="9" cy="9" r="7"/><path d="M9 5.5v4.2M9 12.4v.1"/>', check: '<path d="M4.5 9.5l3 3 6-7"/>', clock: '<circle cx="9" cy="9" r="7"/><path d="M9 5v4l2.6 1.6"/>',
  back: '<path d="M11 4L6 9l5 5"/>', plus: '<path d="M9 4v10M4 9h10"/>', lock: '<rect x="4" y="8" width="10" height="7" rx="2"/><path d="M6.5 8V6a2.5 2.5 0 0 1 5 0v2"/>',
  eye: '<path d="M1.8 9S4.5 4 9 4s7.2 5 7.2 5-2.7 5-7.2 5-7.2-5-7.2-5z"/><circle cx="9" cy="9" r="2.2"/>', flag: '<path d="M4 16V2.5M4 3h9l-2 3 2 3H4"/>', link: '<path d="M7.5 10.5l3-3M6 8.5L4.5 10a2.5 2.5 0 0 0 3.5 3.5L9.5 12M12 9.5l1.5-1.5A2.5 2.5 0 0 0 10 4.5L8.5 6"/>',
  note: '<path d="M4 3h7l3 3v9H4z"/><path d="M7 9h4M7 12h3"/>', bell: '<path d="M5 12V8a4 4 0 0 1 8 0v4l1.5 2h-11z"/><path d="M7.5 15.5a1.5 1.5 0 0 0 3 0"/>', x: '<path d="M4.5 4.5l9 9M13.5 4.5l-9 9"/>',
  arrow: '<path d="M4 9h10M10 5l4 4-4 4"/>', spark: '<path d="M9 2v4M9 12v4M2 9h4M12 9h4M4.5 4.5l2 2M11.5 11.5l2 2M13.5 4.5l-2 2M6.5 11.5l-2 2"/>', edit: '<path d="M11.5 3.5l3 3L7 14H4v-3z"/>', up: '<path d="M9 14V4M5 8l4-4 4 4"/>',
  trash: '<path d="M3.5 5h11M7 5V3h4v2M5 5l.8 10h6.4L13 5"/>', file: '<path d="M10.5 2.5H5a1.5 1.5 0 00-1.5 1.5v10A1.5 1.5 0 005 15.5h8a1.5 1.5 0 001.5-1.5V6.5z"/><path d="M10.5 2.5v4h4M6.5 10h5M6.5 12.5h5"/>',
  refresh: '<path d="M15 8.5a6 6 0 10-1.8 4.3"/><path d="M15 3v5.5H9.5"/>', copy: '<rect x="6" y="6" width="9" height="9" rx="2"/><path d="M12 6V4.5A1.5 1.5 0 0010.5 3h-6A1.5 1.5 0 003 4.5v6A1.5 1.5 0 004.5 12H6"/>',
  chat: '<path d="M3 14.5l1-3A6 6 0 1 1 6.6 14z"/>', mail: '<rect x="2.5" y="4" width="13" height="10" rx="2"/><path d="M3 5l6 5 6-5"/>', ms: '<path d="M9 2.5l6.5 6.5L9 15.5 2.5 9z"/>', approve: '<path d="M3 9.5l3 3 3-3M9 12.5l6-7"/>',
  Tech: '<rect x="4.5" y="4.5" width="9" height="9" rx="1.5"/><path d="M7 2v2.5M11 2v2.5M7 13.5V16M11 13.5V16M2 7h2.5M2 11h2.5M13.5 7H16M13.5 11H16"/>',
  Operations: '<path d="M2 15.5V8l4 2.5V8l4 2.5V5h5v10.5z"/><path d="M12 8h1M12 11h1"/>', Maintenance: '<path d="M11.5 2.5a3.5 3.5 0 0 0-3.2 4.8L3 12.6 5.4 15l5.3-5.3a3.5 3.5 0 0 0 4.8-3.2l-2 2-2.3-.4-.4-2.3z"/>',
  Compliance: '<path d="M9 2l5.5 2v4.5c0 3.5-2.4 6-5.5 7.5-3.1-1.5-5.5-4-5.5-7.5V4z"/><path d="M6.5 9l2 2 3.2-3.6"/>', HR: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="12.5" cy="7.5" r="2"/><path d="M2 15c.4-2.6 2.2-4 4.5-4s4.1 1.4 4.5 4M11 11.3c2.3-.4 4.3.8 5 3.7"/>',
  Finance: '<ellipse cx="9" cy="5" rx="5.5" ry="2.5"/><path d="M3.5 5v8c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V5M3.5 9c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5"/>', Marketing: '<path d="M3 7v4h2.5l6 3.5V3.5l-6 3.5z"/><path d="M14 7a2.5 2.5 0 0 1 0 4M5.5 11l1 4"/>'
};
const icon = (n, s, extra) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + (IC[n] || IC.flag) + '</svg>';
const flagSvg = '<svg width="22" height="48" viewBox="0 0 22 48" aria-hidden="true"><path d="M2 2v46" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3 3h15l-3.5 5L18 13H3z" fill="currentColor"/></svg>';

// ================================================================ data
function recompute() {
  D = L.compute(S.base, S.today);
  if (!S.showConf) {
    const hide = {}; D.goals.forEach(g => { if (g.confidential) hide[g.id] = 1; });
    const keep = x => !hide[x.goal];
    D.goals = D.goals.filter(g => !hide[g.id]); D.milestones = D.milestones.filter(keep); D.tasks = D.tasks.filter(keep); D.updates = D.updates.filter(keep);
  }
  M = { t: {}, g: {}, m: {} };
  D.tasks.forEach(t => { M.t[t.id] = t; }); D.goals.forEach(g => { M.g[g.id] = g; }); D.milestones.forEach(m => { M.m[m.id] = m; });
  buildModel();
}
function fromServer(d, v) {
  S.base = { goals: d.goals || [], goalStates: d.goalStates || [], milestones: d.milestones || [], tasks: d.tasks || [], people: d.people || [], updates: d.updates || [], settings: d.settings || {},
    seasons: d.seasons || [], seasonStates: d.seasonStates || [], seasonSteps: d.seasonSteps || [], osmCounts: d.osmCounts || [], planChanges: d.planChanges || [], calItems: d.calItems || [] }; // the operations calendar's tabs
  S.today = d.today; S.v = v || ''; S.loadedAt = new Date(); S.offline = false;
}
// The copy kept on this device: shown at once on the next visit, then checked against the Sheet
function cacheKey() { return S.passcode ? LS.full : LS.part; }
function keepCopy(d, v) { if (!DEMO && v) { try { store.set(cacheKey(), JSON.stringify({ v, at: Date.now(), data: d })); } catch (e) {} } }
function readCopy() { try { const c = JSON.parse(store.get(cacheKey()) || 'null'); return c && c.data && c.data.goals ? c : null; } catch (e) { return null; } }
function rawData() { return Object.assign({}, S.base, { today: S.today }); }

function getView(code, v, fresh) { return fetch(API + '?code=' + encodeURIComponent(code) + (v ? '&v=' + encodeURIComponent(v) : '') + (fresh ? '&fresh=1' : '')).then(r => r.json()); }
function post(action, data, passcode, extra) {
  return fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ passcode: passcode || S.passcode, who: S.who, action, data }, extra || {})) }).then(r => r.json());
}
const errText = e => e === 'locked' ? 'Too many wrong codes were tried in the last hour, so the tracker is locked for now. Try again in an hour.' : e;
function nowStamp() { const d = new Date(), p = n => (n < 10 ? '0' : '') + n; return S.today + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }

// Ask the Sheet for the latest. Answers "same" when nothing changed (a few bytes), so this is cheap to do often.
// Returns true when the data on screen changed.
function load(opts) {
  opts = opts || {};
  if (DEMO) {
    if (!S.base) { S.base = clone(SAMPLE_DATA); S.today = SAMPLE_TODAY; S.loadedAt = new Date(); recompute(); }
    return Promise.resolve(false);
  }
  const code = store.get(LS.view);
  if (!code && !S.passcode) return Promise.reject({ gate: true });
  const have = S.base ? S.v : '';
  let req;
  if (opts.boot && window.GT_BOOT && window.GT_BOOT.pass === !!S.passcode && window.GT_BOOT.v === have) req = window.GT_BOOT.req;
  else if (S.passcode) req = post('load', {}, null, { v: have, fresh: !!opts.fresh });
  else req = getView(code, have, opts.fresh);
  window.GT_BOOT = null;
  return req.then(j => {
    if (!j.ok && j.error === 'wrong-passcode' && S.passcode) { // the passcode was changed: carry on with the view code
      S.passcode = ''; store.del(LS.pass); S.v = '';
      if (!code) throw { gate: true };
      return load();
    }
    if (!j.ok) { if (j.error === 'wrong-view-code') { store.del(LS.view); store.del(LS.part); throw { gate: true, wrong: true }; } throw new Error(errText(j.error)); }
    if (j.same) { S.loadedAt = new Date(); S.offline = false; return false; }
    const before = S.base ? JSON.stringify(S.base) + S.today : '';
    fromServer(j.data, j.v); keepCopy(j.data, j.v); replayPending();
    const changed = JSON.stringify(S.base) + S.today !== before;
    if (changed) recompute();
    return changed;
  }, e => { if (e && e.gate) throw e; S.offline = true; throw new Error('Could not reach the Google Sheet. Check your internet connection.'); });
}

// Save a change: check who is saving, show it at once, then write it to the Sheet in order.
// New records get a guessed ID at once. The Sheet gives out the real one (someone else may have taken the guess),
// so every change still waiting to be sent, the open sheet and the address are switched to the real IDs.
let queue = Promise.resolve(), pending = [], idMap = {};
function remap(x) {
  if (typeof x === 'string') return idMap[x] || x;
  if (Array.isArray(x)) return x.map(remap);
  if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = remap(x[k]); return o; }
  return x;
}
function learnIds(mine, theirs) {
  if (!mine || !theirs) return;
  const fresh = {};
  ['goals', 'milestones', 'tasks', 'groups', 'planChanges', 'calItems'].forEach(k => { (mine[k] || []).forEach((id, i) => { const real = (theirs[k] || [])[i]; if (real && real !== id) fresh[id] = real; }); });
  if (!Object.keys(fresh).length) return;
  for (const k in idMap) if (fresh[idMap[k]]) idMap[k] = fresh[idMap[k]];
  for (const f in fresh) idMap[f] = fresh[f];
  if (S.sheet && fresh[S.sheet]) S.sheet = fresh[S.sheet];
  const h = location.hash, h2 = h.replace(/[GMT]-\d+/g, id => fresh[id] || id);
  if (h2 !== h) history.replaceState(null, '', h2);
}
// Changes not yet confirmed by the Sheet are shown on top of what it last sent
function replayPending() { pending.forEach(p => { try { GoalActions.run(S.base, p.action, remap(p.data), p.ctx); } catch (e) {} }); }
function save(action, data) {
  // With no signal nothing can reach the Sheet, so say so at once instead of showing a change that would be undone
  if (!DEMO && navigator.onLine === false) return Promise.reject(new Error('No signal, so nothing was changed. Try again when you are back online.'));
  return unlock().then(() => {
    const prev = S.base, next = clone(S.base), ctx = { today: S.today, now: nowStamp(), who: S.who || (DEMO ? 'You' : '') };
    const snap = GoalActions.snapshot(next);
    const result = GoalActions.run(next, action, data, ctx); // throws on bad input, before anything changes
    const mine = GoalActions.created(snap, next);
    S.base = next; S.lastLocal = Date.now(); recompute(); refresh();
    if (DEMO) return result;
    const item = { action, data, ctx };
    pending.push(item); S.saving++; syncPill();
    queue = queue.then(() => post(action, remap(data))).then(j => {
      pending.splice(pending.indexOf(item), 1);
      if (!j.ok) {
        if (j.error === 'wrong-passcode') { S.passcode = ''; store.del(LS.pass); throw new Error('The edit passcode has changed. Save again and enter the new one.'); }
        throw new Error(errText(j.error));
      }
      learnIds(mine, j.created);
      const shown = JSON.stringify(S.base);
      fromServer(j.data, j.v); keepCopy(j.data, j.v); replayPending();
      if (JSON.stringify(S.base) !== shown) {
        recompute();
        // let the tick animation finish before drawing the Sheet's copy
        setTimeout(refresh, Math.max(0, 1000 - (Date.now() - S.lastLocal)));
      }
    }).catch(e => {
      if (pending.indexOf(item) >= 0) pending.splice(pending.indexOf(item), 1);
      toast('Not saved. ' + (e && e.message ? e.message : 'Check your connection and try again.'), { error: true });
      return load().then(refresh, () => { S.base = prev; recompute(); refresh(); });
    }).then(() => { S.saving--; syncPill(); });
    return result;
  });
}
function unlock() {
  if (DEMO || S.passcode) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const d = $('#unlock'), f = $('#unlockForm');
    f.innerHTML = '<div class="dlg-h"><div><h2 id="unlockTitle">Unlock editing</h2><p>Changes are saved to the shared Google Sheet, so editing needs the team passcode. You only enter it once on this device.</p></div></div>' +
      '<div class="dlg-b"><label class="f"><span class="fl">Edit passcode</span><input type="password" name="pass" autocomplete="current-password" required></label>' +
      '<label class="f"><span class="fl">Your name <span class="hint">shown next to your updates</span></span><input type="text" name="who" list="dl-who" value="' + esc(S.who) + '" autocomplete="name">' + peopleList('dl-who') + '</label><div class="out"></div></div>' +
      '<div class="dlg-f"><div class="r"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary" type="submit">Unlock and save</button></div></div>';
    let done = false;
    $('[data-x]', f).onclick = () => d.close();
    d.onclose = () => { if (!done) reject({ cancelled: true }); };
    f.onsubmit = e => {
      e.preventDefault();
      const pass = f.elements.pass.value.trim(), name = f.elements.who.value.trim(), out = $('.out', f), btn = $('[type=submit]', f);
      if (!pass) { out.innerHTML = '<div class="msg err">Enter the passcode.</div>'; return; }
      if (!name) { out.innerHTML = '<div class="msg err">Add your name so the team knows who made each change.</div>'; return; }
      btn.disabled = true; btn.textContent = 'Checking…';
      post('checkPasscode', {}, pass).then(j => {
        if (!j.ok) throw new Error(j.error === 'wrong-passcode' ? 'That passcode did not work. Check with the strategy team.' : errText(j.error));
        S.passcode = pass; S.who = name; store.set(LS.pass, pass); store.set(LS.who, name);
        done = true; d.close(); syncPill(); footer(); resolve();
        S.v = ''; load().then(changed => { if (changed) refresh(); }, () => {}); // confidential goals come in now
      }).catch(err => { btn.disabled = false; btn.textContent = 'Unlock and save'; out.innerHTML = '<div class="msg err">' + esc(err.message || 'Could not reach the Sheet. Try again.') + '</div>'; });
    };
    d.showModal(); f.elements.pass.focus();
  });
}
function peopleList(id) {
  return '<datalist id="' + id + '">' + (S.base ? S.base.people : []).filter(p => p.active !== false).map(p => '<option value="' + esc(p.person) + '">' + esc(p.team) + '</option>').join('') + '</datalist>';
}
function fail(e) { if (e && e.cancelled) return; toast(e && e.message || String(e), { error: true }); }
