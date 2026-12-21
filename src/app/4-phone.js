// ================================================================ phone, installing, the installed app
// The phone shows the same pages. Where a page needs another shape on a small screen, its view asks phone();
// the rest is CSS (the "phone" part of pace.css). Desktop and tablet layouts do not change.
const phoneMQ = matchMedia('(max-width: 679px)');
const phone = () => phoneMQ.matches;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const UA = navigator.userAgent || '';
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/i.test(UA);
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const device = () => IOS ? 'iphone' : ANDROID ? 'android' : 'computer';
const browserName = () => /SamsungBrowser/.test(UA) ? 'Samsung Internet' : /EdgA?\/|EdgiOS/.test(UA) ? 'Edge' : /Firefox|FxiOS/.test(UA) ? 'Firefox' : /CriOS|Chrome\//.test(UA) ? 'Chrome' : /Safari/.test(UA) ? 'Safari' : 'this browser';
const INST = { later: 'gt.installLater', added: 'gt.installAdded' };
const userSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/></svg>';
const appIcon = '<span class="appic" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 26 26"><circle cx="13" cy="13" r="11" fill="none" stroke="var(--track)" stroke-width="2.4"/><path d="M13 2a11 11 0 0 1 10.6 8" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/><circle cx="13" cy="13" r="6.2" fill="none" stroke="var(--ok)" stroke-width="3.4" stroke-dasharray="26 40" stroke-linecap="round" transform="rotate(-90 13 13)"/></svg></span>';
phoneMQ.addEventListener && phoneMQ.addEventListener('change', () => { if (D) refresh(); });

// ---- installing. Chrome offers the install with an event (kept by index.html if it comes early); Safari never does.
let bip = window.GT_BIP || null, offered = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; window.GT_BIP = e; phoneChrome(); if (S.sheet === 'install') renderSheet(); if (S.route.name === 'install') render(false); });
addEventListener('appinstalled', () => {
  bip = null; window.GT_BIP = null; store.set(INST.added, '1');
  if (S.sheet === 'install') closeSheet();
  phoneChrome(); if (S.route.name === 'install' || S.route.name === 'you') render(false);
  toast('Pace is installed. Open it from your home screen.');
});
const canPrompt = () => !!(bip || window.GT_BIP) && !standalone();
const canOfferInstall = () => !inFrame && !standalone() && (ANDROID || IOS) && !store.get(INST.added);
function promptInstall() {
  const p = bip || window.GT_BIP;
  if (!p) { closeSheet(); location.hash = 'install'; return; }
  bip = null; window.GT_BIP = null; // Chrome lets each offer be used once
  try {
    p.prompt();
    (p.userChoice || Promise.resolve({})).then(c => {
      if (c && c.outcome === 'accepted') { store.set(INST.added, '1'); closeSheet(); }
      phoneChrome(); if (S.sheet === 'install') renderSheet(); if (S.route.name === 'install') render(false);
    }, () => {});
  } catch (e) { location.hash = 'install'; }
}
// Shown by itself on Android and iPhone, a moment after the goals appear; "Not now" waits a week
function offerInstall() {
  if (!D || !phone() || !canOfferInstall() || S.route.name === 'install') return;
  if (Date.now() - (+store.get(INST.later) || 0) < 7 * 864e5) return;
  if (S.sheet || dlg.open || $('#unlock').open || !$('#plan').hidden || !$('#review').hidden || !$('#palette').hidden) { setTimeout(offerInstall, 20000); return; }
  store.set(INST.later, String(Date.now())); // once a week at most, however it is closed
  openSheet('install');
}
const STEPS = {
  android: { label: 'Android', steps: ['Open this site in Chrome and tap the ⋮ menu at the top right.', 'Tap Install app. Some phones call it Add to home screen.', 'Tap Install. Pace appears on your home screen and in your app list.'],
    other: 'Samsung Internet: tap the ☰ menu, then Add page to, then Home screen. Firefox: tap the ⋮ menu, then Install. If Pace is already installed, the menu says Open app instead.' },
  iphone: { label: 'iPhone', steps: ['Open this site in Safari.', 'Tap Share. On iOS 26 it is inside the ••• button next to the address bar.', 'Scroll down and tap Add to Home Screen.', 'Keep Open as Web App on, then tap Add.'],
    other: 'Chrome on iPhone: tap Share in the address bar, then Add to Home Screen. iPad works the same way as iPhone.' },
  computer: { label: 'Computer', steps: ['In Chrome or Edge, click the install icon at the right end of the address bar. In Chrome it is also in the ⋮ menu, under Cast, save and share.', 'Click Install. Pace opens in its own window.', 'Find it in your Start menu, Dock or app list from now on.'],
    other: 'Safari on a Mac: choose File, then Add to Dock.' }
};
const stepList = list => '<ol class="isteps">' + list.map((t, i) => '<li><b>' + (i + 1) + '</b><span>' + esc(t) + '</span></li>').join('') + '</ol>';
function installSheet() {
  const dev = device(), can = canPrompt();
  let b, f;
  if (dev === 'iphone') {
    b = '<div class="ihead">' + appIcon + '<div><h2>Put Pace on your Home Screen</h2><span>Three taps in Safari. It then opens like an app.</span></div></div>' + stepList(STEPS.iphone.steps.slice(1)) +
      '<p class="faint inote">The Home Screen app keeps its own copy, apart from Safari, so it asks for the view code once more. <a href="#install">Using Chrome, or another phone?</a></p>';
    f = '<button class="btn sm" type="button" data-act="installlater">Later</button><div class="r"><button class="btn sm primary" type="button" data-act="installadded">I\'ve added it</button></div>';
  } else {
    b = '<div class="ihead">' + appIcon + '<div><h2>Install Pace</h2><span>Free · uses this same site</span></div></div>' +
      '<ul class="ibens"><li>' + icon('arrow', 16) + '<span>On your home screen. Opens full screen, without the browser bars.</span></li><li>' + icon('clock', 16) + '<span>Opens in a second and shows your last copy at once, even on a weak signal.</span></li><li>' + icon('check', 16) + '<span>No app store and no sign-up. Same view code, same data.</span></li></ul>' +
      (dev === 'android' ? '<div class="lbl">' + (can ? 'Or do it yourself in Chrome' : 'Install it from Chrome\'s menu') + '</div>' + stepList(['Tap the ⋮ menu at the top right of Chrome.', STEPS.android.steps[1]]) : '') +
      '<p class="faint inote">' + (dev === 'android' ? 'If Pace is already installed, the menu says Open app instead. ' : '') + '<a href="#install">Other phones and browsers</a></p>';
    f = '<button class="btn sm" type="button" data-act="installlater">Not now</button><div class="r">' + (can ? '<button class="btn sm primary" type="button" data-act="installnow">' + icon('up', 15) + 'Install</button>' : '<a class="btn sm" href="#install">Show me how</a>') + '</div>';
  }
  $('#sheet').innerHTML = '<div class="sh"><span>Install</span><button class="x" type="button" data-close="sheet" aria-label="Close">' + icon('x', 18) + '</button></div><div class="sb">' + b + '</div><div class="sf">' + f + '</div>';
}
function viewInstall() {
  const here = device(), dev = S.itab || here, cur = STEPS[dev], what = here === 'computer' ? 'computer' : 'phone';
  const status = standalone() ? 'You are using the installed app on this ' + what + '.' : 'This ' + what + ': ' + STEPS[here].label + ', ' + browserName() + '. ' + (store.get(INST.added) ? 'Pace is already installed here.' : 'Not installed yet.');
  return '<a class="back" href="#you">' + BACK + 'You</a>' +
    '<div class="pgh"><div><p class="date">Install</p><h1>Install Pace</h1><p class="lede">Pace works in any browser. Installed, it sits on your home screen or in your app list and opens in a second, even on a weak signal.</p></div></div>' +
    '<div class="card istat">' + appIcon + '<span>' + esc(status) + '</span>' + (canPrompt() ? '<button class="btn primary sm" type="button" data-act="installnow">' + icon('up', 15) + 'Install</button>' : '') + '</div>' +
    '<div class="tabs3" role="tablist" aria-label="Device">' + ['android', 'iphone', 'computer'].map(k => '<button type="button" role="tab" data-itab="' + k + '" aria-selected="' + (dev === k) + '"' + (dev === k ? ' class="on"' : '') + '>' + STEPS[k].label + '</button>').join('') + '</div>' +
    '<div class="card isteps-card">' + stepList(cur.steps) + '<p class="muted inote">' + esc(cur.other) + '</p></div>' +
    '<p class="faint inote" style="margin-top:14px">' + (dev === 'iphone' ? 'On iPhone the Home Screen app keeps its own copy, apart from Safari: it asks for the view code once more, and for your name and the edit passcode on your first change.' : 'The installed app uses the same view code and the same data as the browser.') + '</p>';
}

// ---- You: name, look, refresh, install and the switches that live in the header and footer on a computer
function viewYou() {
  const n = S.base.goals.filter(g => L.yes(g.confidential) && (g.state || 'Active') === 'Active').length;
  const look = document.documentElement.getAttribute('data-theme') || 'auto';
  const ago = S.loadedAt ? Math.floor((new Date() - S.loadedAt) / 60000) : 0;
  // a row is a link, a button, or (with no attributes) plain text
  const row = (attrs, ic, t, s, end) => { const tag = !attrs ? 'div' : attrs.indexOf('href=') === 0 ? 'a' : 'button';
    return '<' + tag + (tag === 'button' ? ' type="button"' : '') + ' class="yrow" ' + attrs + '><i>' + ic + '</i><span><b>' + t + '</b>' + (s ? '<span>' + s + '</span>' : '') + '</span>' + (end !== undefined ? end : '<span class="chev" aria-hidden="true">›</span>') + '</' + tag + '>'; };
  let h = '<div class="pgh"><div><p class="date">You</p><h1>' + (S.who ? esc(S.who) : 'You and this device') + '</h1><p class="lede">Settings for this ' + (phone() ? 'phone' : 'device') + '. Nothing here changes the Google Sheet.</p></div></div>';
  h += '<form class="card yname" data-form="who">' + (S.who ? avatar(S.who, 40) : '<span class="av" style="width:40px;height:40px;background:var(--soft);color:var(--faint)">' + userSvg + '</span>') +
    '<label class="f"><span class="fl">Your name <span class="hint">shown next to your updates and changes</span></span><input id="youName" name="who" value="' + esc(S.who) + '" list="dl-you" autocomplete="name" placeholder="Your name">' + peopleList('dl-you') + '</label><button class="btn sm" type="submit">Save</button></form>';
  h += '<div class="card ylist">' +
    (standalone() ? row('', icon('check', 18), 'Pace is installed', 'You are using the app from your ' + (IOS ? 'Home Screen' : 'home screen or app list'), '') : row('href="#install"', icon('up', 18), 'Install Pace on this ' + (phone() ? 'phone' : 'device'), 'Steps for Android, iPhone and computers')) +
    (n || S.showConf ? row('data-act="conftoggle" role="switch" aria-checked="' + S.showConf + '"', icon(S.showConf ? 'eye' : 'lock', 18), 'Show confidential goals', S.showConf ? 'Showing now. Turn it off before sharing your screen.' : plural(n, 'goal') + ' hidden. Turns off when you close Pace.', '<span class="sw' + (S.showConf ? ' on' : '') + '" aria-hidden="true"></span>') : '') +
    '<div class="yrow"><i>' + icon('eye', 18) + '</i><span><b>Look</b><span>Auto follows your ' + (phone() ? 'phone' : 'device') + '</span></span><span class="tabs3 sm" role="group" aria-label="Look">' + [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(x => '<button type="button" data-look="' + x[0] + '" aria-pressed="' + (look === x[0]) + '"' + (look === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</span></div>' +
    (DEMO ? row('data-act="reset"', icon('refresh', 18), 'Reset the sample data', 'Changes here stay in this tab') : row('data-act="refresh"', icon('refresh', 18), 'Refresh now', 'Checked with the Sheet ' + (ago < 1 ? 'just now' : ago < 60 ? plural(ago, 'minute') + ' ago' : 'over an hour ago'))) +
    row('data-act="review"', icon('spark', 18), 'Review mode', 'Every goal full screen, one at a time, for the weekly meeting. Confidential goals stay out.') +
    (DEMO ? '' : S.passcode ? '<div class="yrow"><i>' + icon('lock', 18) + '</i><span><b>Edit passcode</b><span>Saved on this ' + (phone() ? 'phone' : 'device') + '</span></span><button class="btn sm" type="button" data-act="lock">Forget</button></div>'
      : '<div class="yrow"><i>' + icon('lock', 18) + '</i><span><b>Edit passcode</b><span>Not entered yet. You are asked on your first change.</span></span></div>') +
    '</div><p class="faint" style="margin:14px 4px 0;font-size:13px">Pace · ' + fyLabel(S.today) + ' · ' + (DEMO ? 'sample data' : 'data from the team\'s Google Sheet') + '</p>';
  return h;
}
function saveWho(f) {
  const n = f.elements.who.value.trim();
  if (!n) { toast('Add your name so the team knows who made each change.', { error: true }); return; }
  S.who = n; store.set(LS.who, n); render(false); toast('Saved. Your changes now show ' + n + (/[.!?]$/.test(n) ? '' : '.'));
}
function metaTheme() {
  const t = document.documentElement.getAttribute('data-theme');
  $$('meta[name="theme-color"]').forEach(m => { const dark = /dark/.test(m.getAttribute('media') || ''); m.setAttribute('content', t === 'dark' || (!t && dark) ? '#0B0C0F' : '#F5F5F3'); });
}
function setLook(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') { store.set('gt.theme', t); root.setAttribute('data-theme', t); } else { store.del('gt.theme'); root.removeAttribute('data-theme'); }
  metaTheme(); render(false);
}

// ---- the phone's own chrome: tab bar, You button, Install button, offline line
function phoneChrome() {
  const ic = $('#installChip'); if (ic) ic.hidden = !canOfferInstall();
  if (!offered && D) { offered = true; setTimeout(offerInstall, 2500); }
}
function netbar() {
  const el = $('#netbar'); if (!el) return;
  const off = !DEMO && !!S.base && (S.offline || navigator.onLine === false);
  el.hidden = !off;
  if (!off) { el.innerHTML = ''; return; }
  const at = S.loadedAt, p = n => (n < 10 ? '0' : '') + n, hm = at ? p(at.getHours()) + ':' + p(at.getMinutes()) : '';
  const when = !at ? '' : at.toDateString() === new Date().toDateString() ? hm + ' today' : at.getDate() + ' ' + MON[at.getMonth()] + ', ' + hm;
  el.innerHTML = icon('alert', 16) + '<span>' + (navigator.onLine === false ? 'No signal.' : 'Can\'t reach the Google Sheet.') + ' You are seeing the copy saved on this device' + (when ? ' at ' + esc(when) : '') + '. Changes can be saved again once you are back online.</span><button type="button" data-act="refresh">Try again</button>';
}
addEventListener('offline', () => { netbar(); syncPill(); });
addEventListener('online', () => netbar());

// ---- the + button: everything that can be added, in one list
function newSheet() {
  const g = S.route.name === 'goal' && M.g[S.route.id], ga = g ? ' data-goal="' + esc(g.id) + '"' : '';
  const it = (attrs, ic, t, s) => '<button class="nw" type="button" ' + attrs + '><i>' + icon(ic, 20) + '</i><span><b>' + t + '</b><span>' + s + '</span></span></button>';
  $('#sheet').innerHTML = '<div class="sh"><span>' + (g ? 'Add to ' + esc(g.title) : 'Add something') + '</span><button class="x" type="button" data-close="sheet" aria-label="Close">' + icon('x', 18) + '</button></div><div class="sb"><div class="nwl">' +
    it('data-act="plan"', 'flag', 'Plan a new goal', 'Start at the finish line and work back') +
    it('data-act="addtask"' + ga, 'plus', 'Add a task', 'Who does what, by when') +
    it('data-act="addchain"' + ga, 'approve', 'Add an approval chain', 'Head office, Business Head, Finance') +
    it('data-act="addms"' + ga, 'ms', 'Add a step', 'The next numbered step on the way to a goal') +
    (g ? it('data-act="postupdate"' + ga, 'note', 'Post an update', 'Tell the team what changed') : '') +
    it('data-addperson=""', 'HR', 'Add a person or team', 'So they show up in every picker') + '</div></div>';
}

// ---- pull the bottom sheet down by its top bar to close it
let sd = null;
$('#sheet').addEventListener('pointerdown', e => {
  if (!phone() || e.button > 0 || !e.target.closest('.sh') || e.target.closest('button, a')) return;
  sd = { y: e.clientY, pid: e.pointerId, dy: 0 }; $('#sheet').style.transition = 'none';
  try { $('#sheet').setPointerCapture(e.pointerId); } catch (x) {}
});
$('#sheet').addEventListener('pointermove', e => { if (!sd || e.pointerId !== sd.pid) return; sd.dy = Math.max(0, e.clientY - sd.y); $('#sheet').style.transform = 'translateY(' + sd.dy + 'px)'; });
const sheetUp = e => {
  if (!sd || e.pointerId !== sd.pid) return;
  const far = sd.dy > 90; sd = null;
  const el = $('#sheet'); el.style.transition = ''; el.style.transform = '';
  if (far) closeSheet();
};
$('#sheet').addEventListener('pointerup', sheetUp);
$('#sheet').addEventListener('pointercancel', sheetUp);

// ---- the installed app's files: kept on the device by sw.js, checked for a newer version after each start
let swOn = false, lastShellCheck = 0, updShown = false;
function registerSW() {
  metaTheme();
  if (swOn || !('serviceWorker' in navigator) || !/^(https:|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(location.href)) return;
  swOn = true;
  const sc = navigator.serviceWorker, had = !!sc.controller;
  sc.addEventListener('message', e => { if (e.data && e.data.type === 'updated') newVersion(); });
  sc.addEventListener('controllerchange', () => { if (had) newVersion(); });
  const go = () => sc.register('sw.js').then(() => checkShell(), () => {});
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
}
// Ask sw.js to compare its files with the site. Only after the page has loaded, so a page never mixes versions.
function checkShell() {
  const c = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!c || (lastShellCheck && Date.now() - lastShellCheck < 30 * 60 * 1000)) return;
  lastShellCheck = Date.now(); c.postMessage('check');
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && swOn) checkShell(); });
function newVersion() {
  if (updShown) return; updShown = true;
  toast('A newer Pace is ready. It takes a second.', { stay: true, more: { label: 'Reload', fn: () => {
    if (S.saving || pending.length) { updShown = false; toast('Saving your change first. Reload in a moment.'); setTimeout(newVersion, 4000); return; }
    location.reload();
  } } });
}
