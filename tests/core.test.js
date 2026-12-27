// Unit tests for js/core.js (prayer times + Umm al-Qura conversion). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ Intl, Date, Math, Object, String, Number, isNaN });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8') +
  ';this.api={Pray,gregToHijri,dayUTC,firstGregOfHijri,buildMonth,arNum};', ctx);
const { Pray, gregToHijri, dayUTC, firstGregOfHijri, buildMonth, arNum } = ctx.api;

const hm = (h) => { const m = Math.round(h * 60); return Math.floor(m / 60) * 60 + (m % 60); };
const toMin = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };

test('Umm al-Qura conversion on known dates', () => {
  assert.deepEqual({ ...gregToHijri(dayUTC(2026, 5, 16)) }, { d: 1, m: 1, y: 1448 });   // 1 Muharram 1448
  assert.deepEqual({ ...gregToHijri(dayUTC(2026, 11, 19)) }, { d: 10, m: 7, y: 1448 }); // 10 Rajab 1448
});

test('first day of every month 1447–1450 is day 1, and the day before is the previous month', () => {
  for (let y = 1447; y <= 1450; y++) for (let m = 1; m <= 12; m++) {
    const g = firstGregOfHijri(y, m);
    const h = gregToHijri(g);
    assert.equal(h.d, 1, `${y}/${m}`); assert.equal(h.m, m); assert.equal(h.y, y);
    const prev = gregToHijri(new Date(g.getTime() - 86400000));
    assert.notEqual(prev.m, m);
  }
});

test('every Hijri month has 29 or 30 days', () => {
  for (let y = 1447; y <= 1450; y++) for (let m = 1; m <= 12; m++) {
    const n = buildMonth(y, m).days.length;
    assert.ok(n === 29 || n === 30, `${y}/${m} has ${n} days`);
  }
});

// reference: adhan.js Umm al-Qura method, Asia/Riyadh (UTC+3); allow ±1 minute for rounding
const REF = [
  ['abha', [2026, 12, 19], '05:16 06:36 12:07 15:16 17:38 19:08'],
  ['riyadh', [2027, 6, 21], '03:33 05:05 11:55 15:16 18:45 20:15'],
  ['dammam', [2027, 3, 1], '04:45 06:04 11:52 15:12 17:41 19:11'],
  ['jazan', [2027, 9, 15], '04:44 05:58 12:05 15:26 18:12 19:42'],
];
test('prayer times match the Umm al-Qura reference within a minute', () => {
  for (const [city, [y, m, d], want] of REF) {
    const c = Pray.CITIES[city];
    const t = Pray.times(y, m, d, c.lat, c.lng, 3, 'umalqura', 'standard', false);
    const keys = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
    want.split(' ').forEach((w, i) => {
      const diff = Math.abs(hm(t[keys[i]]) - toMin(w));
      assert.ok(diff <= 1, `${city} ${keys[i]}: got ${hm(t[keys[i]])} min, want ${w}`);
    });
  }
});

test('Ramadan: Isha is two hours after Maghrib (Umm al-Qura)', () => {
  const c = Pray.CITIES.abha;
  const t = Pray.times(2027, 2, 20, c.lat, c.lng, 3, 'umalqura', 'standard', true);
  assert.equal(hm(t.isha) - hm(t.maghrib), 120);
  const n = Pray.times(2027, 2, 20, c.lat, c.lng, 3, 'umalqura', 'standard', false);
  assert.equal(hm(n.isha) - hm(n.maghrib), 90);
});

test('Hanafi Asr is later than standard Asr', () => {
  const c = Pray.CITIES.riyadh;
  const s = Pray.times(2027, 1, 10, c.lat, c.lng, 3, 'umalqura', 'standard', false);
  const h = Pray.times(2027, 1, 10, c.lat, c.lng, 3, 'umalqura', 'hanafi', false);
  assert.ok(h.asr > s.asr);
});

test('Arabic-Indic digits', () => {
  assert.equal(arNum('12:05'), '١٢:٠٥');
});

const ctx2 = vm.createContext({ Intl, Date, Math, Object, String, Number, isNaN });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8') +
  ';this.api={qiblaBearing,kaabaDistanceKm,specialDayNotice};', ctx2);
const { qiblaBearing, kaabaDistanceKm, specialDayNotice } = ctx2.api;

test('Qibla bearing and distance', () => {
  const riyadh = qiblaBearing(24.7136, 46.6753);
  assert.ok(Math.abs(riyadh - 244.5) < 1.5, `Riyadh qibla ${riyadh}`);       // ≈ 244–245° (WSW)
  const abha = qiblaBearing(18.2164, 42.5053);
  assert.ok(abha > 300 && abha < 325, `Abha qibla ${abha}`);                 // north-west
  const d = kaabaDistanceKm(24.7136, 46.6753);
  assert.ok(d > 780 && d < 810, `Riyadh–Kaaba ${d} km`);
});

test('special days get a reminder text, ordinary days do not', () => {
  assert.equal(specialDayNotice({ d: 1, m: 9, y: 1448 }).key, 'ramadan');
  assert.equal(specialDayNotice({ d: 9, m: 12, y: 1448 }).key, 'arafah');
  assert.equal(specialDayNotice({ d: 10, m: 1, y: 1449 }).key, 'ashura');
  assert.equal(specialDayNotice({ d: 13, m: 7, y: 1448 }).key, 'white');
  assert.equal(specialDayNotice({ d: 13, m: 9, y: 1448 }), null);           // no white-days reminder in Ramadan
  assert.equal(specialDayNotice({ d: 13, m: 12, y: 1448 }), null);          // 13 Dhul-Hijjah is a day of Tashreeq
  assert.equal(specialDayNotice({ d: 5, m: 3, y: 1448 }), null);
});

const { load } = require('./helpers');

test('Hijri engine self-check passes here, and Umm al-Qura holds over 1300–1600 AH', () => {
  const { get } = load({ coreOnly: true });
  assert.equal(get('HIJRI_OK'), true);
  const firstGregOfHijri = get('firstGregOfHijri'), buildMonth = get('buildMonth'), gregToHijri = get('gregToHijri');
  for (let y = 1300; y <= 1600; y += 1) for (let m = 1; m <= 12; m++) {
    const g = firstGregOfHijri(y, m), h = gregToHijri(g);
    assert.ok(h.y === y && h.m === m && h.d === 1, `${y}/${m}`);
    const n = buildMonth(y, m).days.length;
    assert.ok(n === 29 || n === 30, `${y}/${m} has ${n} days`);
  }
});

test('day-by-day Gregorian → Hijri has no gaps or repeats (1937–2077)', () => {
  const { get } = load({ coreOnly: true });
  const gregToHijri = get('gregToHijri'), hijriToGreg = (y, m, d) => new Date(get('firstGregOfHijri')(y, m).getTime() + (d - 1) * 86400000);
  let prev = gregToHijri(new Date(Date.UTC(1937, 2, 14)));
  for (let t = Date.UTC(1937, 2, 15); t < Date.UTC(2077, 10, 17); t += 86400000) {
    const h = gregToHijri(new Date(t));
    const next = h.y === prev.y && h.m === prev.m && h.d === prev.d + 1;
    const roll = h.d === 1 && (prev.d === 29 || prev.d === 30) && ((h.y === prev.y && h.m === prev.m + 1) || (h.y === prev.y + 1 && h.m === 1 && prev.m === 12));
    assert.ok(next || roll, `${new Date(t).toISOString().slice(0, 10)}: ${JSON.stringify(prev)} → ${JSON.stringify(h)}`);
    if (h.d === 15) assert.equal(hijriToGreg(h.y, h.m, h.d).getTime(), t);          // round trip, sampled
    prev = h;
  }
});

test('an engine without the Umm al-Qura calendar is detected and months never come back empty', () => {
  const fakeIntl = { DateTimeFormat: function (loc, o) { return new Intl.DateTimeFormat('en-US', o); } };   // ignores -u-ca-
  const ctx = vm.createContext({ Intl: fakeIntl, Date, Math, Object, String, Number, isNaN, isFinite, Error, Set, Array });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8') + ';this.api={HIJRI_OK,buildMonth};', ctx);
  assert.equal(ctx.api.HIJRI_OK, false);
  assert.ok(ctx.api.buildMonth(1448, 1).days.length >= 29);
});
