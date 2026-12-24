/* Pace service worker. It keeps Pace's own files on the device, so the app opens at once, even with no signal.
   The data does not pass through here: it comes from the Google Sheet, and the app keeps its own copy of it.
   After a page has loaded, it asks for a check: the files are compared with the site in the background. When any
   has changed, the new set is saved together and the open pages are told, so they can offer "Reload". Pages keep
   running the files they loaded with, so a page never mixes old and new files. */
const SHELL = 'pace-shell-v3', FONTS = 'pace-fonts-v1';
const FILES = ['./', 'pace.css', 'config.js', 'logic.js', 'season.js', 'actions.js', 'sample-data.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const full = f => new URL(f, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL)
    .then(c => Promise.all(FILES.map(f => fetch(full(f), { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return c.put(full(f), r); }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => /^pace-/.test(k) && k !== SHELL && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url), scope = self.registration.scope;
  if (u.origin === self.location.origin) {
    const path = u.origin + u.pathname;
    if (r.mode === 'navigate') {
      if (path === scope || path === scope + 'index.html') e.respondWith(fromShell(full('./'), r));
      return;
    }
    if (FILES.map(full).indexOf(path) >= 0) e.respondWith(fromShell(path, r));
    return;
  }
  // The Geist font: the files never change, so keep them; the small stylesheet is refreshed in the background
  if (u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') e.respondWith(font(r, u.hostname === 'fonts.googleapis.com'));
  // Everything else, including the Google Sheet service, goes straight to the network
});

function fromShell(key, r) {
  return caches.open(SHELL).then(c => c.match(key)).then(hit => hit || fetch(r)).catch(() => fetch(r));
}
function font(r, refresh) {
  return caches.open(FONTS).then(c => c.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; });
    if (hit) { if (refresh) net.catch(() => {}); return hit; }
    return net;
  }));
}

self.addEventListener('message', e => {
  if (e.data === 'check') e.waitUntil(check());
});

let checking = null, lastCheck = 0;
function check() {
  if (checking) return checking;
  if (Date.now() - lastCheck < 60 * 1000) return Promise.resolve();
  lastCheck = Date.now();
  checking = (async () => {
    const c = await caches.open(SHELL);
    const fresh = await Promise.all(FILES.map(f => fetch(full(f), { cache: 'no-cache' })));
    if (fresh.some(r => !r.ok)) return; // a deploy may be half done: try again next time
    const now = await Promise.all(fresh.map(r => r.clone().arrayBuffer()));
    const before = await Promise.all(FILES.map(f => c.match(full(f)).then(r => r ? r.arrayBuffer() : null)));
    const changed = FILES.filter((f, i) => !before[i] || !same(before[i], now[i]));
    if (!changed.length) return;
    await Promise.all(FILES.map((f, i) => c.put(full(f), fresh[i])));
    const pages = await self.clients.matchAll({ type: 'window' });
    pages.forEach(p => p.postMessage({ type: 'updated', files: changed }));
  })().catch(() => {}).then(() => { checking = null; });
  return checking;
}
function same(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}
