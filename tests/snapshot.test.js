// Every preset city must keep exactly the prayer times of v4.11 (bit for bit) for every day of a year,
// whatever the method, Asr school or Ramadan flag. Changes for high latitudes must never touch them.
const test = require('node:test');
const assert = require('node:assert/strict');
const OLD = require('./fixtures/pray-v411.js');
const { load } = require('./helpers');

const Pray = load({ coreOnly: true }).get('Pray');
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

test('preset cities: identical times to v4.11 for all of 2027, all methods and Asr schools, Ramadan on and off', () => {
  let n = 0;
  for (const city of Pray.CITY_ORDER) {
    const c = Pray.CITIES[city];
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 86400000) {
      const d = new Date(t), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate();
      for (const method of Pray.METHOD_ORDER) for (const asr of ['standard', 'hanafi']) for (const ram of [false, true]) {
        if (ram && method !== 'umalqura') continue;            // the Ramadan flag only changes Umm al-Qura
        const a = Pray.times(y, m, dd, c.lat, c.lng, 3, method, asr, ram), b = OLD.times(y, m, dd, c.lat, c.lng, 3, method, asr, ram);
        for (const k of KEYS) if (!Object.is(a[k], b[k])) assert.fail(`${city} ${y}-${m}-${dd} ${method}/${asr}/${ram} ${k}: ${a[k]} vs ${b[k]}`);
        n++;
      }
    }
  }
  assert.ok(n > 15 * 365 * 10);
});
