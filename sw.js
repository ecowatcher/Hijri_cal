/* التقويم الهجري — Service Worker (offline-first for the app shell)
   - يخزّن كل ملفات التطبيق عند التثبيت، فيفتح التطبيق ويحسب المواقيت بدون إنترنت.
   - الصفحة نفسها: يحاول الشبكة 3 ثوانٍ فقط، وإن تأخرت أو انقطعت يعرض النسخة المخزّنة فورًا
     (فلا تظهر شاشة فاضية مع نت ضعيف أو توقّف الموقع)، ويحدّث المخزّن في الخلفية.
   - ملفات الكود والتنسيق: مثل الصفحة (شبكة 3 ثوانٍ ثم المخزّن).
   - الصور والأصوات: من المخزّن أولًا ثم تحديث في الخلفية.
   - version.json: من الشبكة دائمًا (لتنبيه التحديث)، والمخزّن احتياطًا. */
const VERSION = 'hijri-v4.11';
const CORE = ['./', './index.html', './manifest.json', './notify.js', './version.json',
  './css/app.css', './js/core.js', './js/data.js', './js/app.js', './privacy.html',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const NET_TIMEOUT = 3000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // add one by one so a single missing file can't block the whole install
    await Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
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
  if (res && res.ok && res.type !== 'opaque') {
    const c = await caches.open(VERSION);
    await c.put(key, res.clone()).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // leave other sites alone

  // update check: always ask the network; fall back to the cached copy offline
  if (url.pathname.endsWith('/version.json')) {
    e.respondWith(fetch(req).catch(() => caches.match('./version.json', { ignoreSearch: true })));
    return;
  }

  // pages: network for up to 3 s, then the cached shell; keep the cache fresh in the background
  if (req.mode === 'navigate') {
    const net = fetch(req).then((r) => putIfOk('./index.html', r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      try { return await withTimeout(net, NET_TIMEOUT); }
      catch (err) {
        const cached = await caches.match('./index.html') || await caches.match('./');
        if (cached) return cached;
        return net;                                           // nothing cached yet: wait for the network
      }
    })());
    return;
  }

  // code and styles: same as pages (network up to 3 s, then cache), so a new index never runs with old scripts
  if (!/\.(png|jpe?g|svg|webp|ico|wav|mp3)$/i.test(url.pathname)) {
    const net = fetch(req).then((r) => putIfOk(req, r));
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      try { return await withTimeout(net, NET_TIMEOUT); }
      catch (err) { return (await caches.match(req, { ignoreSearch: true })) || net; }
    })());
    return;
  }

  // images and sounds: cache first, refresh in the background
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    const net = fetch(req).then((r) => putIfOk(req, r));
    if (cached) { e.waitUntil(net.catch(() => {})); return cached; }
    return net;
  })());
});
