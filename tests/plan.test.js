// The adhan plan (core.js buildAdhanPlan): what notify.js schedules. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers');

const { get } = load();
const buildAdhanPlan = get('buildAdhanPlan');
const base = () => Object.assign({}, get('S'));                  // defaults: Abha, Umm al-Qura, prayers on
const NOW = Date.UTC(2026, 11, 28, 9, 0);                        // Mon 28 Dec 2026, 12:00 in KSA
const MIN = 60000;

test('a full plan: unique ids in their ranges, all in the future, under the alarm cap', () => {
  const s = Object.assign(base(), { preAdhanMin: 10, prDays: true });
  const p = buildAdhanPlan(s, NOW);
  const ids = p.list.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
  assert.ok(p.list.length <= 400, `${p.list.length} notifications`);
  for (const n of p.list) {
    assert.ok(n.at instanceof Date && Number.isFinite(n.at.getTime()) && n.at.getTime() > NOW + 2000, `id ${n.id}`);
    const ok = { adhan: [1000, 1399], pre: [2000, 2399], days: [3000, 3199], renew: [3900, 3900] }[n.kind];
    assert.ok(n.id >= ok[0] && n.id <= ok[1], `${n.kind} id ${n.id}`);
  }
  // 30 days of prayers: today's afternoon ones onward, about 6 a day
  assert.ok(p.adhan.length >= 29 * 5 + 3 && p.adhan.length <= 30 * 6 + 5, `${p.adhan.length} adhan`);
  const lastDay = Math.max(...p.adhan.map((n) => n.at.getTime()));
  assert.ok(lastDay > NOW + 29 * 86400000, 'window shorter than 30 days');
  assert.equal(p.pre.length, p.adhan.filter((n) => n.key !== 'first').length);
});

test('opening the app 30 s before an adhan keeps that adhan (regression: 60 s window dropped it)', () => {
  const s = base();
  const p0 = buildAdhanPlan(s, NOW);
  const maghrib = p0.adhan.find((n) => n.key === 'maghrib');
  const p = buildAdhanPlan(s, maghrib.at.getTime() - 30000);
  const again = p.adhan.find((n) => n.id === maghrib.id);
  assert.ok(again, 'maghrib dropped');
  assert.equal(again.at.getTime(), maghrib.at.getTime());
});

test('ids are stable: rebuilding later gives the same id for the same prayer', () => {
  const s = base();
  const a = buildAdhanPlan(s, NOW), b = buildAdhanPlan(s, NOW + 3 * 86400000);
  const byTime = new Map(a.adhan.map((n) => [n.at.getTime(), n.id]));
  let shared = 0;
  for (const n of b.adhan) if (byTime.has(n.at.getTime())) { shared++; assert.equal(n.id, byTime.get(n.at.getTime())); }
  assert.ok(shared > 100);
});

test('Friday: first adhan N minutes before the khutbah, no pre-adhan reminder for it', () => {
  const s = Object.assign(base(), { firstAdhanMin: 25, preAdhanMin: 15 });
  const p = buildAdhanPlan(s, NOW);
  const first = p.adhan.find((n) => n.key === 'first');
  assert.ok(first, 'no Friday first adhan');
  assert.equal(new Date(first.at.getTime() + 3 * 3600000).getUTCDay(), 5);
  const khutbah = p.adhan.find((n) => n.key === 'dhuhr' && Math.abs(n.at - first.at) < 3 * 3600000);
  assert.equal(khutbah.title, 'الجمعة · الخطبة');
  assert.equal(khutbah.at - first.at, 25 * MIN);
  assert.ok(!p.pre.some((n) => n.key === 'first'));
  const preDhuhr = p.pre.find((n) => n.id === khutbah.id + 1000);
  assert.equal(khutbah.at - preDhuhr.at, 15 * MIN);
  assert.equal(first.title, 'الأذان الأول · الجمعة');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(first.title + first.body), 'emoji in adhan text');
});

test('special-day reminders: 8 PM Saudi time the evening before', () => {
  const p = buildAdhanPlan(Object.assign(base(), { prDays: true }), NOW);
  assert.ok(p.days.length >= 2);
  const gregToHijri = get('gregToHijri'), specialDayNotice = get('specialDayNotice');
  for (const n of p.days) {
    assert.equal(n.at.getUTCHours(), 17); assert.equal(n.at.getUTCMinutes(), 0);   // 20:00 UTC+3
    const next = new Date(Date.UTC(n.at.getUTCFullYear(), n.at.getUTCMonth(), n.at.getUTCDate() + 1));
    assert.equal(specialDayNotice(gregToHijri(next)).key, n.key);
  }
  assert.equal(buildAdhanPlan(Object.assign(base(), { prDays: false }), NOW).days.length, 0);
});

test('renewal notice on the last day of the window at 9 AM', () => {
  const p = buildAdhanPlan(base(), NOW);
  assert.ok(p.renew);
  assert.equal(p.renew.id, 3900);
  assert.equal(p.renew.at.getTime(), Date.UTC(2026, 11, 28 + 29, 6, 0));          // 09:00 UTC+3
});

test('Ramadan: Isha alarm two hours after Maghrib', () => {
  const p = buildAdhanPlan(base(), Date.UTC(2027, 1, 15, 9, 0));                   // Ramadan 1448
  const day = p.adhan.filter((n) => n.at.getTime() > Date.UTC(2027, 1, 16, 0) && n.at.getTime() < Date.UTC(2027, 1, 16, 21));
  const m = day.find((n) => n.key === 'maghrib'), i = day.find((n) => n.key === 'isha');
  assert.equal(i.at - m.at, 120 * MIN);
});

test('preset cities: the plan does not depend on the phone time zone', () => {
  const saved = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York'; const a = buildAdhanPlan(base(), NOW).list.map((n) => n.id + '@' + n.at.getTime());
    process.env.TZ = 'Asia/Riyadh'; const b = buildAdhanPlan(base(), NOW).list.map((n) => n.id + '@' + n.at.getTime());
    assert.deepEqual(a, b);
  } finally { if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved; }
});

test('GPS / custom coordinates drive the times; nonsense coordinates never throw or give bad dates', () => {
  const abha = buildAdhanPlan(base(), NOW).adhan[0];
  const riyadh = buildAdhanPlan(Object.assign(base(), { prCity: 'custom', prLat: 24.7136, prLng: 46.6753 }), NOW).adhan;
  assert.ok(riyadh.length && riyadh.every((n) => Number.isFinite(n.at.getTime())));
  assert.notEqual(riyadh.find((n) => n.key === abha.key).at.getTime(), abha.at.getTime());
  const junk = buildAdhanPlan(Object.assign(base(), { prCity: 'custom', prLat: 999, prLng: 'x' }), NOW);
  assert.ok(junk.list.every((n) => Number.isFinite(n.at.getTime())));
});

test('prayers off: nothing is scheduled', () => {
  assert.equal(buildAdhanPlan(Object.assign(base(), { prOn: false }), NOW).list.length, 0);
});

test('the cap trims pre-adhan reminders first and never the adhan', () => {
  const s = Object.assign(base(), { preAdhanMin: 10, prDays: true });
  const p = buildAdhanPlan(s, NOW, { days: 40, cap: 300 });
  assert.equal(p.list.length, 300);
  assert.ok(p.adhan.length > 200);
  assert.ok(p.renew);
  assert.equal(p.list.length, p.adhan.length + p.pre.length + p.days.length + 1);
});
