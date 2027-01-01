/* تقويمي — Service Worker (offline-first for the app shell)
   - يخزّن كل ملفات التطبيق عند التثبيت، فيفتح التطبيق ويحسب المواقيت بدون إنترنت.
   - الصفحة نفسها: يحاول الشبكة 3 ثوانٍ فقط، وإن تأخرت أو انقطعت يعرض النسخة المخزّنة فورًا
     (فلا تظهر شاشة فاضية مع نت ضعيف أو توقّف الموقع)، ويحدّث المخزّن في الخلفية.
   - ملفات الكود والتنسيق: مثل الصفحة (شبكة 3 ثوانٍ ثم المخزّن).
   - الصور والأصوات والخطوط: من المخزّن أولًا ثم تحديث في الخلفية.
   - version.json: من الشبكة دائمًا (لتنبيه التحديث)، والمخزّن احتياطًا.
   - الموقع والنسخة التجريبية (/staging/) على نفس الأصل: لكل نطاق مخزنه الخاص باسم يبدأ بمساره،
     ولا يحذف أي منهما مخزن الآخر. */
const VERSION = 'v5.2';                                       // raise on every release
const SCOPE_PATH = new URL(self.registration.scope).pathname; // e.g. /Hijri_cal/ or /Hijri_cal/staging/
const PREFIX = 'taqweemi:' + SCOPE_PATH + ':';
const CACHE = PREFIX + VERSION;
const LEGACY = /^hijri-v/;                                    // unscoped names used up to v4.x
const SHELL = './index.html';
const CORE = ['./', './index.html', './manifest.json', './notify.js', './version.json',
  './css/app.css', './css/fonts.css',
  './js/core.js', './js/data.js', './js/icons.js', './js/app.js', './privacy.html',
  './fonts/plex-arabic-400.woff2', './fonts/plex-arabic-500.woff2', './fonts/plex-arabic-600.woff2', './fonts/plex-arabic-700.woff2',
  './fonts/plex-latin-400.woff2', './fonts/plex-latin-500.woff2', './fonts/plex-latin-600.woff2', './fonts/plex-latin-700.woff2',
  './fonts/amiri-arabic-400.woff2', './fonts/amiri-arabic-700.woff2',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const NET_TIMEOUT = 3000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // one by one: a single missing file can't block the whole install
    await Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // only this scope's old caches (and the old unscoped ones); never the other scope's
    await Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || LEGACY.test(k))
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((r) => { clearTimeout(t); resolve(r); }, (err) => { clearTimeout(t); reject(err); });
  });
}
async function putIfOk(key, res) {
  if (res && res.ok && res.type !== 'opaque' && !res.redirected) {
    const c = await caches.open(CACHE);
    await c.put(key, res.clone()).catch(() => {});
  }
  return res;
}
async function fromCache(key, opts) {
  const c = await caches.open(CACHE);                         // this scope's cache only
  return c.match(key, opts);
}
// the app shell is only the scope root or its index.html; any other page (privacy.html, the old
// single-file address, /staging/ before its own worker takes over) must never replace it
function isShell(url) {
  return url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + 'index.html';
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // leave other sites alone

  // update check: always ask the network; fall back to the cached copy offline
  if (url.pathname === SCOPE_PATH + 'version.json') {
    e.respondWith(fetch(req).catch(() => fromCache('./version.json', { ignoreSearch: true })));
    return;
  }

  // pages: network for up to 3 s, then the cached copy; keep the cache fresh in the background
  if (req.mode === 'navigate') {
    const shell = isShell(url);
    const net = fetch(req).then((r) => putIfOk(shell ? SHELL : req, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      try { return await withTimeout(net, NET_TIMEOUT); }
      catch (err) {
        const cached = (shell ? null : await fromCache(req, { ignoreSearch: true }))
          || await fromCache(SHELL) || await fromCache('./');
        if (cached) return cached;
        return net;                                           // nothing cached yet: wait for the network
      }
    })());
    return;
  }

  // code and styles: same as pages (network up to 3 s, then cache), so a new index rarely runs with old scripts
  if (!/\.(png|jpe?g|svg|webp|ico|wav|mp3|woff2?)$/i.test(url.pathname)) {
    const net = fetch(req).then((r) => putIfOk(req, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      try { return await withTimeout(net, NET_TIMEOUT); }
      catch (err) { return (await fromCache(req, { ignoreSearch: true })) || net; }
    })());
    return;
  }

  // images, sounds and fonts (file names never change): cache first, refresh in the background
  e.respondWith((async () => {
    const cached = await fromCache(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => putIfOk(req, r));
    if (cached) { e.waitUntil(net.catch(() => {})); return cached; }
    return net;
  })());
});
