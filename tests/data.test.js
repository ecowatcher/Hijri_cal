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

const { load } = require('./helpers');

test('user lists: garbage is hidden from the UI but written back untouched on the next save', () => {
  const stored = [{ d: '2026-12-1', t: 'a', c: 'v' }, null, 5, 'x', { d: 3, t: 'bad' }, { t: 'no date' }, { d: '2027-1-2', t: 'b' }];
  const { get, localStorage } = load({ store: { userEvents: stored } });
  const readUserList = get('readUserList'), saveUserList = get('saveUserList'), validUserEvent = get('validUserEvent');
  const list = readUserList('userEvents', validUserEvent);
  assert.deepEqual([...list.map((u) => u.t)], ['a', 'b']);
  list.push({ d: '2027-3-3', t: 'new', c: 'v' });
  assert.equal(saveUserList('userEvents', list), true);
  const back = JSON.parse(localStorage.getItem('userEvents'));
  for (const x of stored) assert.ok(back.some((y) => JSON.stringify(y) === JSON.stringify(x)), `lost ${JSON.stringify(x)}`);
  assert.ok(back.some((y) => y && y.t === 'new'));
});

test('user lists: valid data from older versions round-trips byte for byte', () => {
  const ev = '[{"d":"2026-12-19","t":"زواج أخي","c":"o"},{"d":"2027-2-1","t":"موعد","c":"v"}]';
  const lv = '[{"s":"2027-01-03","e":"2027-01-09","t":"إجازة سنوية","c":"g"}]';
  const { get, localStorage } = load({ store: { userEvents: ev, userLeaves: lv } });
  const r = get('readUserList'), w = get('saveUserList');
  w('userEvents', r('userEvents', get('validUserEvent')));
  w('userLeaves', r('userLeaves', get('validUserLeave')));
  assert.equal(localStorage.getItem('userEvents'), ev);
  assert.equal(localStorage.getItem('userLeaves'), lv);
});

test('user data that is not even a list or object loads as empty instead of crashing', () => {
  for (const bad of ['null', '5', '"text"', '{"a":1}', 'not json']) {
    const { get } = load({ store: { userEvents: bad, userLeaves: bad, dayNotes: bad === '{"a":1}' ? '[1,2]' : bad } });
    assert.deepEqual([...get('readUserList')('userEvents', get('validUserEvent'))], []);
    assert.deepEqual([...get('readUserList')('userLeaves', get('validUserLeave'))], []);
    assert.deepEqual({ ...get('readDayNotes')() }, {});
  }
});

test('day notes: only text notes are shown; anything else is kept on save', () => {
  const { get, localStorage } = load({ store: { dayNotes: { '2026-12-1': 'hi', '2026-12-2': { x: 1 }, '2026-12-3': 7 } } });
  const notes = get('readDayNotes')();
  assert.deepEqual({ ...notes }, { '2026-12-1': 'hi' });
  notes['2026-12-4'] = 'new';
  get('saveDayNotes')(notes);
  assert.deepEqual(JSON.parse(localStorage.getItem('dayNotes')), { '2026-12-2': { x: 1 }, '2026-12-3': 7, '2026-12-1': 'hi', '2026-12-4': 'new' });
});

test('settings: nonsense values fall back to defaults in memory; sensible ones are kept exactly', () => {
  const junk = { theme: 'neon', fest: 'yes', salaryDay: 'abc', reminder: 'd9', prOn: 1, prCity: 42, prLat: 999, prLng: 'x',
    prMethod: 'toString', prAsr: 'x', firstAdhanMin: -5, preAdhanMin: 1e9, prSound: 'loud', prDays: null };
  const json = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
  const S1 = { ...load({ store: json(junk) }).get('S') };
  assert.deepEqual(S1, { theme: 'auto', fest: true, pay: true, nat: true, greg: true, school: true, salaryDay: 25, salaryShift: true,
    reminder: 'd1', prOn: true, prCity: 'abha', prLat: 18.2164, prLng: 42.5053, prMethod: 'umalqura', prAsr: 'standard',
    firstAdhanMin: 30, preAdhanMin: 0, prSound: 'adhan', prDays: true });
  const good = { theme: 'dark', fest: false, salaryDay: 27, reminder: 'none', prOn: false, prCity: 'custom', prLat: -33.86, prLng: 151.2,
    prMethod: 'mwl', prAsr: 'hanafi', firstAdhanMin: 25, preAdhanMin: 10, prSound: 'silent', prDays: false };
  const S2 = load({ store: json(good) }).get('S');
  for (const k of Object.keys(good)) assert.equal(S2[k], good[k], k);
});

test('store.set reports a refused write (quota / private mode) instead of failing silently', () => {
  const ls = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
  const { get } = load({ localStorage: ls });
  const store = get('store');
  let failed = null;
  store.onFail = (k) => { failed = k; };
  assert.equal(store.set('userEvents', []), false);
  assert.equal(failed, 'userEvents');
  const ok = load().get('store');
  assert.equal(ok.set('x', 1), true);
});
