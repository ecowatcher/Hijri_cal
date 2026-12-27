// Prayer-time invariants, Saudi cities and high latitudes. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers');

const { get } = load();
const Pray = get('Pray');
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ordered = (t) => KEYS.every((k, i) => i === 0 || t[k] > t[KEYS[i - 1]]);

test('Saudi cities, every day of 2027: ordered, Isha = Maghrib + 90 min, Dhuhr near noon, smooth day to day', () => {
  for (const city of Pray.CITY_ORDER) {
    const c = Pray.CITIES[city];
    let prev = null;
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 86400000) {
      const d = new Date(t);
      const x = Pray.times(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), c.lat, c.lng, 3, 'umalqura', 'standard', false);
      assert.ok(ordered(x), `${city} ${d.toISOString().slice(0, 10)}`);
      assert.equal(Math.round(x.isha * 60) - Math.round(x.maghrib * 60), 90);
      assert.ok(x.dhuhr > 11.2 && x.dhuhr < 13, `${city} dhuhr ${x.dhuhr}`);   // KSA spans 34.5°E–55.7°E
      if (prev) for (const k of KEYS) assert.ok(Math.abs(x[k] - prev[k]) * 60 < 3, `${city} ${k} jumps on ${d.toISOString().slice(0, 10)}`);
      prev = x;
    }
  }
});

test('high latitudes: every prayer has a time (no NaN) and stays in order, up to the poles’ edge', () => {
  for (let lat = -80; lat <= 80; lat += 5) for (const method of Pray.METHOD_ORDER) {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 7 * 86400000) {
      const d = new Date(t);
      const x = Pray.times(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), lat, 10, 1, method, 'standard', false);
      for (const k of KEYS) assert.ok(Number.isFinite(x[k]), `lat ${lat} ${method} ${d.toISOString().slice(0, 10)} ${k} is ${x[k]}`);
      assert.ok(ordered(x), `lat ${lat} ${method} ${d.toISOString().slice(0, 10)}: ${KEYS.map((k) => x[k].toFixed(2)).join(' ')}`);
    }
  }
});

test('65° N in June: alarms fall on the right day and the countdown does not skip Maghrib after midnight', () => {
  const saved = process.env.TZ;
  process.env.TZ = 'Europe/Helsinki';
  try {
    const s = Object.assign({}, get('S'), { prCity: 'custom', prLat: 65.01, prLng: 25.47 });     // Oulu
    const plan = get('buildAdhanPlan')(s, Date.UTC(2027, 5, 18, 9, 0));
    const byDay = new Map();
    for (const e of plan.events) { if (!byDay.has(e.eday)) byDay.set(e.eday, {}); byDay.get(e.eday)[e.key] = e.at.getTime(); }
    for (const [, d] of byDay) {
      if (d.fajr && d.dhuhr) assert.ok(d.fajr < d.dhuhr);
      if (d.maghrib && d.isha) assert.ok(d.isha > d.maghrib && d.isha - d.maghrib < 3 * 3600000);
    }
    const t = get('prayerTimesOf')(s, { m: 1 }, new Date(Date.UTC(2027, 5, 21)));
    // Oulu's midsummer sunset is ~00:21 local: Maghrib and Isha belong to the evening of the 21st, after midnight
    assert.ok(t.maghrib > 24 && t.isha > t.maghrib, `maghrib ${t.maghrib}, isha ${t.isha}`);
    // 23:45 local (20:45 UTC): Maghrib is still ahead tonight (v4.11 wrapped it to 00:21 the same morning and said "Fajr tomorrow")
    const np = get('nextPrayerOf')(s, Date.UTC(2027, 5, 21, 20, 45));
    assert.equal(np.key, 'maghrib');
    assert.ok(np.mins > 0 && np.mins < 60);
  } finally { if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved; }
});
