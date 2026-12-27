// data.js: settings, storage and the prayer-settings hook. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { read, memStorage } = require('./helpers');

test('prayerSettingsChanged: several quick changes re-plan the alarms once', async () => {
  let calls = 0;
  const ctx = vm.createContext({ Intl, Date, Math, Object, String, Number, Array, JSON, RegExp, Error, Map, Set, Promise,
    isNaN, isFinite, parseInt, parseFloat, console, setTimeout, clearTimeout, localStorage: memStorage() });
  ctx.window = ctx;
  ctx.__rescheduleAdhan = () => { calls++; };
  vm.runInContext(read('js/core.js') + '\n;\n' + read('js/data.js'), ctx);
  vm.runInContext('prayerSettingsChanged();prayerSettingsChanged();prayerSettingsChanged();', ctx);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(calls, 1);
});
