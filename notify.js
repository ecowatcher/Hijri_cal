/* ===== تنبيهات الصلاة الأصلية (Capacitor Local Notifications) =====
   تُجدول الصلوات الخمس (ومعالجة الجمعة) لـ ٣٠ يومًا قادمة وتنطلق والتطبيق مغلق، بصوت أذان.
   - الخطة كاملة تُبنى في core.js ‏(buildAdhanPlan) وتُفحص قبل لمس أي تنبيه مجدول؛ لو فشل بناؤها تبقى التنبيهات القديمة.
   - الأوقات تُحسب بتوقيت المدينة المختارة (مدن المملكة = UTC+3) وتُحوَّل إلى لحظة مطلقة،
     فلا تتأثر بمنطقة الجوال الزمنية.
   - إيقاف «أوقات الصلاة» يلغي كل التنبيهات المجدولة فورًا. */
(function () {
  function ready(fn){ if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var C = window.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;          // native only
    var LN = C.Plugins && C.Plugins.LocalNotifications;
    var APP = C.Plugins && C.Plugins.App;
    if (!LN) return;

    var SOUND_CH = { adhan: 'prayer', qatami: 'prayer_qatami', tone: 'prayer_tone', silent: 'prayer_silent' };
    var SOUND_FILE = { prayer: 'adhan.wav', prayer_qatami: 'adhan_qatami.ogg' };   // res/raw names (the plugin drops the extension)
    // a plan record (core.js) → the plugin's notification object
    function toNative(n) {
      var o = { id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true }, smallIcon: 'ic_stat_name' };
      if (n.kind === 'adhan') { o.channelId = SOUND_CH[S.prSound] || 'prayer'; if (SOUND_FILE[o.channelId]) o.sound = SOUND_FILE[o.channelId]; }
      else if (n.kind === 'pre') o.channelId = 'prayer_pre';
      else if (n.kind === 'days') o.channelId = 'days';
      else o.channelId = 'app';
      return o;
    }
    // home-screen widget: hand the next prayers and Hijri labels to the native widget (if this APK has it)
    var Widget = (C.registerPlugin ? C.registerPlugin('Widget') : (C.Plugins && C.Plugins.Widget)) || null;
    async function pushWidget(events) {
      if (!Widget) return;
      try {
        var now = Date.now(), seen = {}, days = [];
        var items = events.filter(function (x) { return x.at.getTime() > now - 6 * 3600000 && x.key !== 'first'; }).slice(0, 40).map(function (x) {
          var dk = x.dtU.toISOString().slice(0, 10);
          if (!seen[dk]) { seen[dk] = 1; days.push({ date: dk, tz: x.tz, hijri: arNum(x.h.d) + ' ' + HMONTHS[x.h.m - 1] + ' ' + arNum(x.h.y) + ' هـ', ramadan: x.h.m === 9 }); }
          return { at: x.at.getTime(), name: x.name.split(' ·')[0], time: fmtPray(x.at.getUTCHours() + x.tz + x.at.getUTCMinutes() / 60) };
        });
        await Widget.update({ data: JSON.stringify({ city: S.prOn ? prayCoords().n : '', prayers: items, days: days }) });
      } catch (e) {}
    }
    async function ensurePerm() {
      try {
        var p = await LN.checkPermissions();
        if (p.display !== 'granted') p = await LN.requestPermissions();
        return p.display === 'granted';
      } catch (e) { return false; }
    }
    async function ensureChannels() {
      if (!LN.createChannel) return;
      // a channel's sound can't change after creation, so each sound choice has its own channel
      var chans = [
        { id: 'prayer', name: 'أوقات الصلاة (أذان)', description: 'تنبيهات أوقات الصلاة بصوت الأذان', importance: 5, sound: 'adhan.wav', visibility: 1, vibration: true },
        { id: 'prayer_qatami', name: 'أوقات الصلاة (أذان القطامي)', description: 'تنبيهات أوقات الصلاة بتكبيرتين بصوت ناصر القطامي', importance: 5, sound: 'adhan_qatami.ogg', visibility: 1, vibration: true },
        { id: 'prayer_tone', name: 'أوقات الصلاة (نغمة)', description: 'تنبيهات أوقات الصلاة بنغمة الجوال', importance: 4, visibility: 1, vibration: true },
        { id: 'prayer_silent', name: 'أوقات الصلاة (بدون صوت)', description: 'تنبيهات أوقات الصلاة بدون صوت', importance: 2, visibility: 1, vibration: false },
        { id: 'prayer_pre', name: 'تذكير قبل الأذان', description: 'تذكير قبل الصلاة بوقت تختاره', importance: 4, visibility: 1, vibration: true },
        { id: 'days', name: 'الأيام الفاضلة', description: 'الأيام البيض وعرفة وعاشوراء ورمضان والعيد', importance: 3, visibility: 1, vibration: false },
        { id: 'app', name: 'تنبيهات التطبيق', description: 'تذكير بفتح التطبيق لتجديد مواعيد الأذان', importance: 3, visibility: 1, vibration: false }];
      for (var ci = 0; ci < chans.length; ci++) { try { await LN.createChannel(chans[ci]); } catch (e) {} }
    }
    // every id any version may have used (4.x: 1–260; now 1000–3900), for when the pending list can't be read
    function knownIds() {
      var a = [], i;
      for (i = 1; i <= 260; i++) a.push(i);
      for (i = 1000; i < 1400; i++) a.push(i);
      for (i = 2000; i < 2400; i++) a.push(i);
      for (i = 3000; i < 3200; i++) a.push(i);
      a.push(3900);
      return a;
    }
    // cancel every pending notification of this app, whatever id scheme scheduled it, so nothing doubles up
    async function cancelAll() {
      var ids;
      try { var pend = await LN.getPending(); ids = ((pend && pend.notifications) || []).map(function (n) { return n.id; }); }
      catch (e) { ids = knownIds(); }
      if (!ids.length) return;
      try { await LN.cancel({ notifications: ids.map(function (id) { return { id: id }; }) }); } catch (e) {}
    }
    var running = false, again = false;
    window.__adhanStatus = { at: 0, scheduled: 0, note: 'not run yet' };   // for debugging from the console
    async function reschedule() {
      if (running) { again = true; return; }          // avoid overlapping cancel/schedule runs
      running = true;
      var st = { at: Date.now(), scheduled: 0, note: 'ok' };
      try {
        if (typeof S === 'undefined' || typeof buildAdhanPlan !== 'function') { st.note = 'app scripts missing'; return; }
        // 1) build and check the whole plan first; if that fails, the alarms already scheduled stay as they are
        var plan;
        try { plan = buildAdhanPlan(S, Date.now()); } catch (e) { st.note = 'plan failed: ' + (e && e.message); return; }
        pushWidget(plan.events);
        if (!S.prOn) { await cancelAll(); st.note = 'prayer times off'; return; }   // turning prayers off really stops alerts
        if (!(await ensurePerm())) { await cancelAll(); st.note = 'no notification permission'; return; }
        await ensureChannels();
        // the permission dialog can stay open for minutes: rebuild so no alarm is planned in the past or lost
        // between the first build and the cancel below (keep the first plan if the rebuild fails)
        try { var fresh = buildAdhanPlan(S, Date.now()); if (fresh && fresh.list) plan = fresh; } catch (e) {}
        var list = plan.list.map(toNative);
        // 2) replace: cancel everything pending, then schedule the new plan
        await cancelAll();
        try {
          if (list.length) await LN.schedule({ notifications: list });
          st.scheduled = list.length;
        } catch (e) {
          // 3) the full list was refused: keep at least the adhan itself
          st.note = 'full schedule failed: ' + (e && e.message);
          try {
            var a = plan.adhan.map(toNative);
            if (a.length) await LN.schedule({ notifications: a });
            st.scheduled = a.length; st.note += ' · adhan only';
          } catch (e2) { st.note += ' · adhan-only failed: ' + (e2 && e2.message); }
        }
      } catch (e) {
        st.note = 'error: ' + (e && e.message);
      } finally {
        window.__adhanStatus = st;
        running = false;
        if (again) { again = false; reschedule(); }
      }
    }
    /* ---------- alarm readiness: notifications, exact alarms, battery ----------
       Android (Samsung/Xiaomi especially) can delay or drop alarms to save battery. On launch and on return
       from settings, check the three settings; if one is off, show a sheet with one button per fix.
       "لاحقًا" hides it for 3 days. */
    var Power = (C.registerPlugin ? C.registerPlugin('Power') : (C.Plugins && C.Plugins.Power)) || null;
    var SNOOZE_KEY = 'alarmSetupSnooze';
    async function readiness() {
      var r = { notif: true, exact: true, battery: true, maker: '' };
      try { var p = await LN.checkPermissions(); r.notif = p.display === 'granted'; } catch (e) {}
      try { if (LN.checkExactNotificationSetting) { var x = await LN.checkExactNotificationSetting(); r.exact = x.exact_alarm === 'granted'; } } catch (e) {}
      try { if (Power) { var st = await Power.status(); r.battery = !!st.ignoringBattery; r.exact = r.exact && st.exactAlarm !== false; r.maker = st.manufacturer || ''; } } catch (e) {}
      return r;
    }
    function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
    function elc(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function tqi(name) { try { return window.TQIcons ? window.TQIcons.svg(name, { size: 22 }) : ''; } catch (e) { return ''; } }
    var sheet = null;
    // window.TQLayer (app.js): focus in and back out, inert page behind, Escape and Android back act like «لاحقًا»
    function closeSheet() { if (sheet) { sheet.remove(); sheet = null; if (window.TQLayer) window.TQLayer.close(); } }
    function row(title, desc, ok, label, act) {
      var r = elc('div', 'as-row');
      var t = elc('div', 'as-txt');
      t.appendChild(elc('div', 'as-t', title));
      t.appendChild(elc('div', 'as-d', desc));
      r.appendChild(t);
      if (ok) { var okEl = elc('span', 'as-ok'); okEl.innerHTML = tqi('check'); okEl.appendChild(document.createTextNode('مفعّل')); r.appendChild(okEl); }
      else {
        var b = elc('button', 'as-btn', label);
        b.addEventListener('click', act); r.appendChild(b);
      }
      return r;
    }
    async function showSetup(force) {
      if (typeof S === 'undefined' || !S.prOn) { closeSheet(); return; }
      var r = await readiness();
      var allOk = r.notif && r.exact && r.battery;
      if (allOk) { if (sheet) { closeSheet(); reschedule(); } return; }
      if (!force && !sheet && Date.now() < (Number(localStorage.getItem(SNOOZE_KEY)) || 0)) return;
      var old = sheet;                                   // a redraw (e.g. back from Android settings) replaces it in place
      sheet = elc('div', 'as-scrim');
      var card = elc('div', 'as-card');
      card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'asTitle');
      var ttl = elc('h2', 'as-title'); ttl.id = 'asTitle'; ttl.innerHTML = tqi('mosque'); ttl.appendChild(document.createTextNode('جهّز الأذان ليصل في وقته')); card.appendChild(ttl);
      card.appendChild(elc('div', 'as-lead', 'بدون هذي الإعدادات ممكن يتأخر الأذان أو ما ينطلق.'));
      card.appendChild(row('الإشعارات', 'عشان يظهر التنبيه ويشتغل صوت الأذان.', r.notif, 'سماح', async function () {
        try { await LN.requestPermissions(); } catch (e) {} showSetup(true);
      }));
      card.appendChild(row('التنبيه في الوقت بالضبط', 'عشان ما يأخّر أندرويد الأذان دقائق.', r.exact, 'سماح', async function () {
        try { if (LN.changeExactNotificationSetting) await LN.changeExactNotificationSetting(); } catch (e) {} showSetup(true);
      }));
      card.appendChild(row('توفير البطارية', 'استثنِ التطبيق عشان ما يوقف تنبيهاته.', r.battery, 'استثناء', function () {
        if (Power) Power.requestIgnoreBattery();          // result is read again on resume
      }));
      if (/samsung|xiaomi|redmi|poco|oppo|realme|vivo|huawei|honor/.test(r.maker)) {
        var tip = r.maker.indexOf('samsung') >= 0
          ? 'في سامسونج: الإعدادات ← البطارية ← حدود استخدام الخلفية ← أضف التطبيق إلى «التطبيقات التي لا تدخل في وضع السكون أبدًا».'
          : 'في جوالك: من إعدادات التطبيق خلّ البطارية «بدون قيود» وفعّل «التشغيل التلقائي».';
        var tipRow = elc('div', 'as-tip');
        tipRow.appendChild(elc('div', 'as-tip-t', tip));
        var ab = elc('button', 'as-tip-btn', 'فتح إعدادات التطبيق');
        ab.addEventListener('click', function () { if (Power) Power.openAppSettings(); });
        tipRow.appendChild(ab); card.appendChild(tipRow);
      }
      var later = elc('button', 'as-later', 'لاحقًا');
      later.addEventListener('click', function () { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 3 * 86400000)); closeSheet(); });
      card.appendChild(later);
      sheet.appendChild(card);
      sheet.addEventListener('click', function (e) { if (e.target === sheet) later.click(); });
      if (old) old.remove();
      document.body.appendChild(sheet);
      if (window.TQLayer) window.TQLayer.open(card, function () { later.click(); });
    }
    window.__alarmSetup = function () { showSetup(true); };   // can be wired to a settings row

    /* ---------- in-app APK update ----------
       Each push to main publishes a GitHub Release (tag v<version>.<build>, asset taqweemi.apk).
       On launch and on resume (at most every 6 h, remembered across launches) compare the latest release's build
       number with this APK's build.json; if newer, show a bar; "تحديث الآن" downloads the APK and opens Android's
       installer. The download is followed by a controller that outlives the bar: closing the bar hides it, and a
       second download is never started while one is running. */
    var Updater = (C.registerPlugin ? C.registerPlugin('Updater') : (C.Plugins && C.Plugins.Updater)) || null;
    var RELEASES = 'https://api.github.com/repos/ecowatcher/Taqweemi/releases/latest';
    var CHECK_KEY = 'apkUpdCheckAt';
    var updBar = null;
    function arDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
    function lastCheck() { try { return Number(localStorage.getItem(CHECK_KEY)) || 0; } catch (e) { return 0; } }
    function noteCheck() { try { localStorage.setItem(CHECK_KEY, String(Date.now())); } catch (e) {} }
    async function myBuild() {
      try { var r = await fetch('build.json', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) {}
      return null;
    }
    // returns 'update' (bar shown), 'latest', 'error', 'ratelimited' or 'skip'
    async function checkApkUpdate(force) {
      if (!Updater) return 'skip';
      if (updBar) { updBar.hidden = false; return 'update'; }
      if (!navigator.onLine) return 'error';
      if (!force && Date.now() - lastCheck() < 6 * 3600000) return 'skip';
      noteCheck();
      var me = await myBuild(); if (!me || !me.build) return 'skip';  // local/dev build: nothing to compare
      var tag = null, url = null, limited = false;
      try {
        var r = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
        limited = r.status === 403 || r.status === 429;                  // GitHub's limit for anonymous API calls (shared mobile IPs)
        if (r.ok) { var j = await r.json(); tag = j.tag_name; url = pickApkAsset(j.assets); }   // only an .apk from this repo's releases
      } catch (e) {}
      if (!tag) {                                   // API refused or failed: read the tag that releases/latest redirects to
        tag = await latestTagViaPage();
        url = tag ? 'https://github.com/ecowatcher/Taqweemi/releases/download/' + tag + '/taqweemi.apk' : null;
      }
      var build = parseReleaseBuild(tag);
      if (build == null) return limited ? 'ratelimited' : 'error';
      if (build > Number(me.build) && url) { showApkBar(String(tag).slice(1), url); return 'update'; }
      return 'latest';
    }
    // github.com/…/releases/latest answers 302 to …/releases/tag/<tag>; the web page has no API limit. Native HTTP, since
    // github.com pages send no CORS headers; the response url is the page after the redirect.
    var NativeHttp = (C.registerPlugin ? C.registerPlugin('CapacitorHttp') : (C.Plugins && C.Plugins.CapacitorHttp)) || null;
    async function latestTagViaPage() {
      if (!NativeHttp || !NativeHttp.request) return null;
      try {
        var r = await NativeHttp.request({ url: 'https://github.com/ecowatcher/Taqweemi/releases/latest', method: 'GET', responseType: 'text' });
        var h = r && r.headers || {}, loc = h.Location || h.location || '';
        return tagFromReleaseUrl(r && r.url) || tagFromReleaseUrl(loc);
      } catch (e) { return null; }
    }
    window.__checkApkUpdate = function () { return checkApkUpdate(true); };   // the «البحث عن تحديث» row in Settings
    function showApkBar(ver, url) {
      updBar = el('div'); updBar.className = 'upd-bar'; updBar.setAttribute('role', 'status');
      var t = el('div'); t.className = 'upd-t'; t.textContent = 'تحديث جديد للتطبيق · الإصدار ' + arDigits(ver);
      var go = el('button'); go.className = 'upd-go'; go.textContent = 'تحديث الآن';
      go.setAttribute('aria-live', 'off');               // the bar is a status region: say it once, not every progress percent
      var x = el('button'); x.className = 'upd-x'; x.setAttribute('aria-label', 'لاحقًا'); var xi = tqi('close'); if (xi) x.innerHTML = xi; else x.textContent = '✕';
      var state = 'idle', timer = null;          // idle → busy → ready | browser
      x.addEventListener('click', function () {
        if (state === 'busy') { updBar.hidden = true; return; }      // keep following the download; the bar comes back when it's ready
        clearInterval(timer); updBar.remove(); updBar = null;
      });
      function viaBrowser() {                       // the phone's browser downloads it with its own downloader
        if (Updater.openInBrowser) Updater.openInBrowser({ url: url }).catch(function () { window.open(url, '_system'); });
        else window.open(url, '_system');
      }
      function stalled(msg) {
        clearInterval(timer); state = 'browser'; go.disabled = false; go.textContent = msg || 'نزّل من المتصفح';
        if (updBar) updBar.hidden = false;
      }
      function install() {
        var p; try { p = Updater.install(); } catch (e) { p = Promise.reject(e); }
        Promise.resolve(p).catch(function () {
          stalled('نزّل من المتصفح');
          if (typeof toast === 'function') toast('تعذّر فتح المثبّت. اسمح لتقويمي بتثبيت التطبيقات من إعدادات الجوال، أو نزّل من المتصفح');
        });
      }
      function ready() { clearInterval(timer); state = 'ready'; go.textContent = 'تثبيت'; go.disabled = false; if (updBar) updBar.hidden = false; install(); }
      function watch(id) {
        var lastDone = 0, lastMove = Date.now();
        clearInterval(timer);
        timer = setInterval(async function () {
          try {
            var p = await Updater.progress({ id: id });
            var done = p.done || 0;
            if (done > lastDone) { lastDone = done; lastMove = Date.now(); }
            if (p.status === 'done') ready();
            else if (p.status === 'failed' || p.status === 'unknown' || p.status === 'idle') stalled('تعذّر التنزيل · نزّل من المتصفح');
            else if (Date.now() - lastMove > 20000) {
              // nothing arrived for 20 s (queued, paused or waiting for a network): stop and offer the browser
              if (Updater.cancel) Updater.cancel({ id: id }).catch(function () {});
              stalled('التنزيل متوقف · نزّل من المتصفح');
            } else if (p.total > 0) go.textContent = 'جاري التنزيل ' + arDigits(Math.round(done * 100 / p.total)) + '٪';
            else if (done > 0) go.textContent = 'جاري التنزيل ' + arDigits((done / 1048576).toFixed(1)) + ' م.ب';
            else go.textContent = 'بانتظار بدء التنزيل…';
          } catch (e) { stalled('نزّل من المتصفح'); }
        }, 700);
      }
      go.addEventListener('click', async function () {
        if (state === 'ready') { install(); return; }
        if (state === 'browser') { viaBrowser(); return; }
        if (state !== 'idle') return;                // double taps
        state = 'busy'; go.disabled = true; go.textContent = 'جاري التنزيل…';
        try {
          // a download from earlier in this app session may still be running natively: follow it, never start a second
          var now = null; try { now = await Updater.progress({ id: 1 }); } catch (e) {}
          if (now && now.status === 'running') { watch(1); return; }
          var d = await Updater.download({ url: url });
          watch(d && d.id != null ? d.id : 1);
        } catch (e) { stalled('نزّل من المتصفح'); }
      });
      updBar.append(t, go, x); document.body.appendChild(updBar);
    }

    // reschedule on launch, whenever the app returns to the foreground, and on every prayer-setting change
    // (app.js calls prayerSettingsChanged() → window.__rescheduleAdhan)
    reschedule();
    setTimeout(function () { showSetup(false); checkApkUpdate(false); }, 1500);
    if (APP && APP.addListener) APP.addListener('resume', function () {
      reschedule();
      if (sheet) showSetup(true); else showSetup(false);   // refresh ticks after returning from Android settings
      checkApkUpdate(false);
    });
    window.__rescheduleAdhan = reschedule;
  });
})();
