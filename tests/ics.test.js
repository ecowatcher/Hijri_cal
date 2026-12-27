// iCalendar export (core.js): RFC 5545 basics. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers');

const { get } = load();
const icsCalendar = get('icsCalendar'), icsPrayerCalendar = get('icsPrayerCalendar'), dayUTC = get('dayUTC');
const NOW = Date.UTC(2026, 11, 28, 9, 0, 0);
const unfold = (s) => s.replace(/\r\n /g, '');
const events = (s) => unfold(s).split('BEGIN:VEVENT').slice(1).map((v) => v.split('END:VEVENT')[0]);

function checkWellFormed(s) {
  assert.ok(s.endsWith('\r\n'));
  assert.ok(!/[^\r]\n/.test(s), 'bare LF');
  for (const line of s.split('\r\n')) assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `line over 75 octets: ${line}`);
  assert.ok(!unfold(s).includes('\uFFFD'));
  for (const ev of events(s)) {
    assert.equal((ev.match(/\r\nDTSTAMP:\d{8}T\d{6}Z\r\n/g) || []).length, 1, 'DTSTAMP');
    assert.equal((ev.match(/\r\nUID:[^\r]+\r\n/g) || []).length, 1, 'UID');
  }
}

test('all-day events: CRLF, ≤75-octet folded lines, one DTSTAMP and UID each, escaping', () => {
  const long = 'مناسبة عائلية طويلة جدًا جدًا، مع فاصلة; وفاصلة منقوطة \\ وشرطة';
  const s = icsCalendar([
    { greg: dayUTC(2026, 11, 19), summary: long, desc: '١٩ رجب ١٤٤٨ هـ' },
    { greg: dayUTC(2027, 0, 3), end: dayUTC(2027, 0, 9), summary: 'إجازة سنوية', desc: 'إجازة' },
  ], { trigger: '-PT4H', nowMs: NOW });
  checkWellFormed(s);
  const u = unfold(s);
  assert.ok(u.includes('SUMMARY:مناسبة عائلية طويلة جدًا جدًا\\، مع فاصلة\\; وفاصلة منقوطة \\\\ وشرطة') ||
    u.includes('SUMMARY:' + long.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')));
  assert.ok(u.includes('DTSTART;VALUE=DATE:20270103\r\nDTEND;VALUE=DATE:20270110'), 'leave end is exclusive next day');
  assert.ok(u.includes('TRIGGER:-PT4H'));
  assert.ok(u.includes('DTSTAMP:20261228T090000Z'));
  assert.equal(icsCalendar([{ greg: dayUTC(2026, 0, 1), summary: 'a\nb' }], { nowMs: NOW }).includes('SUMMARY:a\\nb'), true);
});

test('UIDs are unique in a file and stable across exports (order and other events do not change them)', () => {
  const a = { greg: dayUTC(2027, 1, 1), summary: 'موعد' }, b = { greg: dayUTC(2027, 1, 1), summary: 'موعد آخر' };
  const c = { greg: dayUTC(2027, 2, 5), summary: 'زيارة' };
  const uids = (s) => events(s).map((e) => /UID:([^\r]+)/.exec(e)[1]);
  const one = uids(icsCalendar([a, b, c], { nowMs: NOW })), two = uids(icsCalendar([c, b, a, a], { nowMs: NOW }));
  assert.equal(new Set(one).size, 3);
  assert.equal(new Set(two).size, 4);
  for (const u of one) assert.ok(two.includes(u), `UID ${u} changed between exports`);
});

test('prayer export: UTC times equal the adhan alarm instants, whatever the phone time zone', () => {
  const S = Object.assign({}, get('S'));
  const plan = get('buildAdhanPlan')(S, NOW);
  const start = dayUTC(2026, 11, 29);
  const saved = process.env.TZ;
  let s1, s2;
  try {
    process.env.TZ = 'America/Los_Angeles'; s1 = icsPrayerCalendar(S, start, 7, NOW);
    process.env.TZ = 'Asia/Riyadh'; s2 = icsPrayerCalendar(S, start, 7, NOW);
  } finally { if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved; }
  assert.equal(s1, s2);
  checkWellFormed(s1);
  const starts = events(s1).map((e) => /DTSTART:(\d{8}T\d{6}Z)/.exec(e)[1]);
  assert.equal(starts.length, 7 * 5 + 1);                                         // 5 prayers a day, plus the Friday first adhan
  const iso = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const alarms = new Set(plan.events.map((x) => iso(x.at.getTime())));
  for (const st of starts) assert.ok(alarms.has(st), `${st} is not an adhan instant`);
  assert.ok(!/🕌/u.test(s1));
});
