/* ===== تنبيهات الصلاة الأصلية (Capacitor Local Notifications) =====
   تُجدول الصلوات الخمس (ومعالجة الجمعة) لـ ١٤ يومًا قادمة وتنطلق والتطبيق مغلق، بصوت أذان.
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

    var DAYS = 14, MAX = 100;   // 14 days × 6 alerts (+ Friday extra) fits; Android allows far more pending alarms

    // absolute instant of a prayer: city calendar day (UTC date) + decimal hours in the city's time zone
    function instant(dtU, hoursDec, tz) {
      return new Date(dtU.getTime() + Math.round((hoursDec - tz) * 60) * 60000);
    }
    // all prayer instants for the next DAYS days (absolute times in the city's zone)
    function prayerEvents() {
      var out = [], off = (S.firstAdhanMin || 30) / 60, c = prayCoords();
      var cn = cityNow(), day0 = dayUTC(cn.getUTCFullYear(), cn.getUTCMonth(), cn.getUTCDate());
      for (var i = 0; i < DAYS; i++) {
        var dtU = new Date(day0.getTime() + i * 86400000);
        var y = dtU.getUTCFullYear(), m = dtU.getUTCMonth(), d = dtU.getUTCDate();
        var tz = tzFor(y, m, d);
        var h = gregToHijri(dtU), t = prayerTimesFor(h, dtU), fri = dtU.getUTCDay() === 5;
        var rows = [];
        rows.push([t.fajr, 'الفجر', 'fajr']);
        if (fri) { rows.push([t.dhuhr - off, 'الأذان الأول · الجمعة', 'first']); rows.push([t.dhuhr, 'الجمعة · الخطبة', 'dhuhr']); }
        else rows.push([t.dhuhr, 'الظهر', 'dhuhr']);
        rows.push([t.asr, 'العصر', 'asr']); rows.push([t.maghrib, 'المغرب', 'maghrib']); rows.push([t.isha, 'العشاء', 'isha']);
        for (var r = 0; r < rows.length; r++) out.push({ at: instant(dtU, rows[r][0], tz), name: rows[r][1], key: rows[r][2], city: c.n, h: h, dtU: dtU, tz: tz });
      }
      out.sort(function (a, b) { return a.at - b.at; });
      return out;
    }
    var SOUND_CH = { adhan: 'prayer', tone: 'prayer_tone', silent: 'prayer_silent' };
    function buildList(events) {
      var now = Date.now(), list = [], ch = SOUND_CH[S.prSound] || 'prayer';
      // 1..100: adhan alerts
      events.filter(function (x) { return x.at.getTime() > now + 60000; }).slice(0, MAX).forEach(function (x, idx) {
        var n = { id: idx + 1, title: '🕌 ' + x.name, body: 'حان الآن وقت ' + x.name + ' — ' + x.city,
          schedule: { at: x.at, allowWhileIdle: true }, channelId: ch, smallIcon: 'ic_stat_name' };
        if (ch === 'prayer') n.sound = 'adhan.wav';
        list.push(n);
      });
      // 101..200: reminder N minutes before (not for the Friday first adhan)
      var pre = S.preAdhanMin || 0;
      if (pre > 0) {
        events.filter(function (x) { return x.key !== 'first' && x.at.getTime() - pre * 60000 > now + 60000; }).slice(0, 100).forEach(function (x, idx) {
          list.push({ id: 101 + idx, title: '⏳ ' + x.name + ' بعد ' + arNum(pre) + (pre <= 10 ? ' دقائق' : ' دقيقة'), body: 'استعد للصلاة — ' + x.city,
            schedule: { at: new Date(x.at.getTime() - pre * 60000), allowWhileIdle: true }, channelId: 'prayer_pre', smallIcon: 'ic_stat_name' });
        });
      }
      // 201..260: special days, 8 PM city time the evening before
      if (S.prDays) {
        var cn = cityNow(), day0 = dayUTC(cn.getUTCFullYear(), cn.getUTCMonth(), cn.getUTCDate()), k = 0;
        for (var i = 1; i <= 120 && k < 60; i++) {
          var dtU = new Date(day0.getTime() + i * 86400000), h = gregToHijri(dtU), sd = specialDayNotice(h);
          if (!sd) continue;
          var prev = new Date(dtU.getTime() - 86400000), tz = tzFor(prev.getUTCFullYear(), prev.getUTCMonth(), prev.getUTCDate());
          var at = instant(prev, 20, tz);
          if (at.getTime() <= now + 60000) continue;
          list.push({ id: 201 + k, title: sd.title, body: sd.body, schedule: { at: at, allowWhileIdle: true }, channelId: 'days', smallIcon: 'ic_stat_name' });
          k++;
        }
      }
      return list;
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
        await Widget.update({ data: JSON.stringify({ city: prayCoords().n, prayers: items, days: days }) });
      } catch (e) {}
    }
    async function ensurePerm() {
      try {
        var p = await LN.checkPermissions();
        if (p.display !== 'granted') p = await LN.requestPermissions();
        return p.display === 'granted';
      } catch (e) { return false; }
    }
    async function cancelAll() {
      try {
        var pend = await LN.getPending();
        if (pend && pend.notifications && pend.notifications.length)
          await LN.cancel({ notifications: pend.notifications.map(function (n) { return { id: n.id }; }) });
      } catch (e) {}
    }
    var running = false, again = false;
    async function reschedule() {
      if (running) { again = true; return; }          // avoid overlapping cancel/schedule runs
      running = true;
      try {
        if (typeof S === 'undefined') return;
        await cancelAll();                             // always clear first, so turning prayers off really stops alerts
        if (!S.prOn) return;
        var events = prayerEvents();
        pushWidget(events);
        if (!(await ensurePerm())) return;
        if (LN.createChannel) {
          // a channel's sound can't change after creation, so each sound choice has its own channel
          var chans = [
            { id: 'prayer', name: 'أوقات الصلاة (أذان)', description: 'تنبيهات أوقات الصلاة بصوت الأذان', importance: 5, sound: 'adhan.wav', visibility: 1, vibration: true },
            { id: 'prayer_tone', name: 'أوقات الصلاة (نغمة)', description: 'تنبيهات أوقات الصلاة بنغمة الجوال', importance: 4, visibility: 1, vibration: true },
            { id: 'prayer_silent', name: 'أوقات الصلاة (بدون صوت)', description: 'تنبيهات أوقات الصلاة بدون صوت', importance: 2, visibility: 1, vibration: false },
            { id: 'prayer_pre', name: 'تذكير قبل الأذان', description: 'تذكير قبل الصلاة بوقت تختاره', importance: 4, visibility: 1, vibration: true },
            { id: 'days', name: 'الأيام الفاضلة', description: 'الأيام البيض وعرفة وعاشوراء ورمضان والعيد', importance: 3, visibility: 1, vibration: false }];
          for (var ci = 0; ci < chans.length; ci++) { try { await LN.createChannel(chans[ci]); } catch (e) {} }
        }
        var list = buildList(events);
        if (list.length) await LN.schedule({ notifications: list });
      } catch (e) {
      } finally {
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
    var sheet = null;
    function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
    function row(title, desc, ok, label, act) {
      var r = el('div', 'display:flex;align-items:center;gap:12px;padding:14px 0;border-top:1px solid var(--line);');
      var t = el('div', 'flex:1;');
      t.appendChild(el('div', 'font-size:16px;font-weight:700;color:var(--ink);', title));
      t.appendChild(el('div', 'font-size:14px;color:var(--ink2);margin-top:3px;line-height:1.5;', desc));
      r.appendChild(t);
      if (ok) r.appendChild(el('span', 'font-size:15px;font-weight:700;color:var(--fest);white-space:nowrap;', '✓ مفعّل'));
      else {
        var b = el('button', 'min-height:42px;padding:0 16px;border:0;border-radius:12px;background:var(--accent);color:#fff;font:inherit;font-size:15px;font-weight:700;white-space:nowrap;cursor:pointer;', label);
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
      closeSheet();
      sheet = el('div', 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;direction:rtl;');
      var card = el('div', 'width:100%;max-width:560px;background:var(--surface);color:var(--ink);border-radius:26px 26px 0 0;padding:22px 20px calc(18px + var(--safe-b,0px));box-shadow:var(--shadow);font-family:var(--ff);');
      card.appendChild(el('div', 'font-size:20px;font-weight:800;margin-bottom:6px;', '🕌 جهّز الأذان ليصل في وقته'));
      card.appendChild(el('div', 'font-size:15px;color:var(--ink2);line-height:1.6;margin-bottom:6px;', 'بدون هذي الإعدادات ممكن يتأخر الأذان أو ما ينطلق.'));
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
        var tipRow = el('div', 'padding:14px 0;border-top:1px solid var(--line);');
        tipRow.appendChild(el('div', 'font-size:14.5px;color:var(--ink);line-height:1.6;', tip));
        var ab = el('button', 'margin-top:10px;min-height:42px;padding:0 16px;border:1px solid var(--line);border-radius:12px;background:var(--surface2);color:var(--accent-ink);font:inherit;font-size:15px;font-weight:700;cursor:pointer;', 'فتح إعدادات التطبيق');
        ab.addEventListener('click', function () { if (Power) Power.openAppSettings(); });
        tipRow.appendChild(ab); card.appendChild(tipRow);
      }
      var later = el('button', 'width:100%;margin-top:8px;min-height:44px;border:0;background:none;color:var(--ink2);font:inherit;font-size:15px;font-weight:600;cursor:pointer;', 'لاحقًا');
      later.addEventListener('click', function () { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 3 * 86400000)); closeSheet(); });
      card.appendChild(later);
      sheet.appendChild(card);
      sheet.addEventListener('click', function (e) { if (e.target === sheet) later.click(); });
      document.body.appendChild(sheet);
    }
    window.__alarmSetup = function () { showSetup(true); };   // can be wired to a settings row

    /* ---------- in-app APK update ----------
       Each push to main publishes a GitHub Release (tag v<version>.<build>, asset taqweemi.apk).
       On launch and on resume (at most every 6 h) compare the latest release's build number with this
       APK's build.json; if newer, show a bar; "تحديث الآن" downloads the APK and opens Android's installer. */
    var Updater = (C.registerPlugin ? C.registerPlugin('Updater') : (C.Plugins && C.Plugins.Updater)) || null;
    var RELEASES = 'https://api.github.com/repos/ecowatcher/Taqweemi/releases/latest';
    var lastUpdCheck = 0, updBar = null;
    function arDigits(s) { return String(s).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
    async function myBuild() {
      try { var r = await fetch('build.json', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) {}
      return null;
    }
    // returns 'update' (bar shown), 'latest', 'error' or 'skip'
    async function checkApkUpdate(force) {
      if (!Updater) return 'skip';
      if (updBar) return 'update';
      if (!navigator.onLine) return 'error';
      if (!force && Date.now() - lastUpdCheck < 6 * 3600000) return 'skip';
      lastUpdCheck = Date.now();
      var me = await myBuild(); if (!me || !me.build) return 'skip';  // local/dev build: nothing to compare
      try {
        var r = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
        if (!r.ok) return 'error';
        var j = await r.json();
        var m = /^v[\d.]*?\.(\d+)$/.exec(j.tag_name || ''); if (!m) return 'error';
        var build = parseInt(m[1], 10);
        var asset = (j.assets || []).filter(function (a) { return /\.apk$/i.test(a.name); })[0];
        if (build > me.build && asset) { showApkBar(j.tag_name.slice(1), asset.browser_download_url); return 'update'; }
        return 'latest';
      } catch (e) { return 'error'; }
    }
    window.__checkApkUpdate = function () { return checkApkUpdate(true); };   // the «البحث عن تحديث» row in Settings
    function showApkBar(ver, url) {
      updBar = el('div'); updBar.className = 'upd-bar'; updBar.setAttribute('role', 'status');
      var t = el('div'); t.className = 'upd-t'; t.textContent = '🔔 تحديث جديد للتطبيق · الإصدار ' + arDigits(ver);
      var go = el('button'); go.className = 'upd-go'; go.textContent = 'تحديث الآن';
      var x = el('button'); x.className = 'upd-x'; x.setAttribute('aria-label', 'لاحقًا'); x.textContent = '✕';
      x.addEventListener('click', function () { clearInterval(timer); updBar.remove(); updBar = null; });
      var state = 'idle', timer = null;
      function viaBrowser() {                       // the phone's browser downloads it with its own downloader
        if (Updater.openInBrowser) Updater.openInBrowser({ url: url }).catch(function () { window.open(url, '_system'); });
        else window.open(url, '_system');
      }
      function stalled(msg) {
        clearInterval(timer); state = 'browser'; go.disabled = false; go.textContent = msg || 'نزّل من المتصفح';
      }
      go.addEventListener('click', async function () {
        if (state === 'ready') { Updater.install(); return; }
        if (state === 'browser') { viaBrowser(); return; }
        if (state !== 'idle') return;
        state = 'busy'; go.disabled = true; go.textContent = 'جاري التنزيل…';
        try {
          var d = await Updater.download({ url: url });
          var lastDone = 0, lastMove = Date.now();
          timer = setInterval(async function () {
            try {
              var p = await Updater.progress({ id: d.id });
              var done = p.done || 0;
              if (done > lastDone) { lastDone = done; lastMove = Date.now(); }
              if (p.status === 'done') {
                clearInterval(timer); state = 'ready'; go.textContent = 'تثبيت'; go.disabled = false; Updater.install();
              } else if (p.status === 'failed' || p.status === 'unknown') {
                stalled('تعذّر التنزيل · نزّل من المتصفح');
              } else if (Date.now() - lastMove > 20000) {
                // nothing arrived for 20 s (queued, paused or waiting for a network): stop and offer the browser
                if (Updater.cancel) Updater.cancel({ id: d.id }).catch(function () {});
                stalled('التنزيل متوقف · نزّل من المتصفح');
              } else if (p.total > 0) {
                go.textContent = 'جاري التنزيل ' + arDigits(Math.round(done * 100 / p.total)) + '٪';
              } else if (done > 0) {
                go.textContent = 'جاري التنزيل ' + arDigits((done / 1048576).toFixed(1)) + ' م.ب';
              } else {
                go.textContent = 'بانتظار بدء التنزيل…';
              }
            } catch (e) { stalled('نزّل من المتصفح'); }
          }, 700);
        } catch (e) { stalled('نزّل من المتصفح'); }
      });
      updBar.append(t, go, x); document.body.appendChild(updBar);
    }

    var doneBtn = document.getElementById('prayDone');
    if (doneBtn) doneBtn.addEventListener('click', function () { setTimeout(reschedule, 400); });
    ['prPre', 'prSound', 'prDays', 'prCity', 'prMethod', 'prAsr'].forEach(function (id) {
      var e2 = document.getElementById(id); if (e2) e2.addEventListener('change', function () { setTimeout(reschedule, 300); });
    });
    var onSw = document.getElementById('prOn');
    if (onSw) onSw.addEventListener('change', function () { setTimeout(reschedule, 200); });
    // reschedule on launch and whenever app returns to foreground
    reschedule();
    setTimeout(function () { showSetup(false); checkApkUpdate(false); }, 1500);
    if (APP && APP.addListener) APP.addListener('resume', function () {
      reschedule();
      if (sheet) showSetup(true); else showSetup(false);   // refresh ticks after returning from Android settings
      checkApkUpdate(false);
    });
    window.__rescheduleAdhan = reschedule; // allow manual trigger after settings change
  });
})();
