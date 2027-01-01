// notify.js scheduling against a fake Capacitor LocalNotifications plugin. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { read, memStorage } = require('./helpers');

const tick = () => new Promise((r) => setImmediate(r));
async function settle() { for (let i = 0; i < 30; i++) await tick(); }

// pending: ids already scheduled (e.g. by an older version). opts.failSchedule(list) → true to reject that call.
function boot(opts) {
  opts = opts || {};
  const log = { cancelled: [], scheduled: [], widget: [] };
  let pending = (opts.pending || []).map((id) => ({ id }));
  const LN = {
    checkPermissions: async () => ({ display: opts.denied ? 'denied' : 'granted' }),
    requestPermissions: async () => ({ display: opts.denied ? 'denied' : 'granted' }),
    createChannel: async () => {},
    getPending: async () => { if (opts.noPending) throw new Error('nope'); return { notifications: pending.slice() }; },
    cancel: async ({ notifications }) => { const ids = notifications.map((n) => n.id); log.cancelled.push(ids); pending = pending.filter((p) => !ids.includes(p.id)); },
    schedule: async ({ notifications }) => {
      if (opts.failSchedule && opts.failSchedule(notifications)) throw new Error('refused');
      log.scheduled.push(notifications); pending = pending.concat(notifications.map((n) => ({ id: n.id })));
      return { notifications: notifications.map((n) => ({ id: n.id })) };
    },
  };
  const Widget = { update: async (d) => { log.widget.push(JSON.parse(d.data)); } };
  const ctx = vm.createContext({
    Intl, Date, Math, Object, String, Number, Array, JSON, RegExp, Error, TypeError, Map, Set, Symbol, Promise,
    isNaN, isFinite, parseInt, parseFloat, console,
    localStorage: memStorage(opts.store),
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    navigator: { onLine: false },
    document: { readyState: 'complete', getElementById: () => null, addEventListener: () => {}, body: { appendChild: () => {} } },
  });
  ctx.window = ctx;
  ctx.Capacitor = {
    isNativePlatform: () => true,
    Plugins: { LocalNotifications: LN, App: { addListener: () => {} } },
    registerPlugin: (n) => (n === 'Widget' ? Widget : null),
  };
  let src = read('js/core.js') + '\n;\n' + read('js/data.js');
  if (opts.breakPlan) src += '\n;buildAdhanPlan=function(){throw new Error("boom")};';
  vm.runInContext(src + '\n;globalThis.__get=(n)=>eval(n);', ctx);
  vm.runInContext(read('notify.js'), ctx);
  return { ctx, log, get: (n) => ctx.__get(n), pending: () => pending };
}

test('launch: cancels whatever an older version left pending, then schedules the new plan', async () => {
  const old = Array.from({ length: 50 }, (_, i) => i + 1).concat([101, 102, 201]);
  const b = boot({ pending: old, store: { preAdhanMin: 10 } });
  await settle();
  assert.ok(b.log.cancelled.flat().includes(1) && b.log.cancelled.flat().includes(201), 'old-scheme ids not cancelled');
  assert.equal(b.log.scheduled.length, 1);
  const list = b.log.scheduled[0];
  assert.ok(list.length > 300);
  assert.ok(b.pending().every((p) => p.id >= 1000), 'an old-scheme alarm survived');
  const adhan = list.find((n) => n.id >= 1000 && n.id < 1400);
  assert.equal(adhan.channelId, 'prayer'); assert.equal(adhan.sound, 'adhan.wav');
  assert.equal(adhan.schedule.allowWhileIdle, true);
  assert.ok(list.find((n) => n.id >= 2000 && n.id < 2400).channelId === 'prayer_pre');
  assert.ok(list.find((n) => n.id === 3900).channelId === 'app');
  assert.ok(b.log.widget.length && b.log.widget[0].prayers.length > 0);
  assert.match(b.ctx.__adhanStatus.note, /^ok/);
});

test('the Al-Qatami choice sends the adhan alarms to their own channel and sound', async () => {
  const b = boot({ store: { prSound: '"qatami"' } });
  await settle();
  const adhan = b.log.scheduled[0].find((n) => n.id >= 1000 && n.id < 1400);
  assert.equal(adhan.channelId, 'prayer_qatami'); assert.equal(adhan.sound, 'adhan_qatami.ogg');
});

test('if the plan cannot be built, the alarms already scheduled are left alone', async () => {
  const b = boot({ pending: [1001, 1002, 1003], breakPlan: true });
  await settle();
  assert.equal(b.log.cancelled.length, 0, 'cancelled alarms without a replacement');
  assert.equal(b.log.scheduled.length, 0);
  assert.deepEqual(b.pending().map((p) => p.id), [1001, 1002, 1003]);
  assert.match(b.ctx.__adhanStatus.note, /plan failed/);
});

test('if the full list is refused, the adhan alone is scheduled', async () => {
  const b = boot({ store: { preAdhanMin: 10 }, failSchedule: (l) => l.some((n) => n.id >= 2000) });
  await settle();
  assert.equal(b.log.scheduled.length, 1);
  assert.ok(b.log.scheduled[0].every((n) => n.id >= 1000 && n.id < 1400));
  assert.match(b.ctx.__adhanStatus.note, /adhan only/);
});

test('when the pending list cannot be read, every known id is cancelled before scheduling', async () => {
  const b = boot({ noPending: true });
  await settle();
  const ids = b.log.cancelled.flat();
  assert.ok(ids.includes(1) && ids.includes(260) && ids.includes(1399) && ids.includes(3900));
  assert.equal(b.log.scheduled.length, 1);
});

test('prayer times off or no permission: everything is cancelled and nothing scheduled', async () => {
  const off = boot({ pending: [1001], store: { prOn: false } });
  await settle();
  assert.equal(off.log.scheduled.length, 0); assert.deepEqual(off.pending(), []);
  const denied = boot({ pending: [1001], denied: true });
  await settle();
  assert.equal(denied.log.scheduled.length, 0); assert.deepEqual(denied.pending(), []);
});

test('a reschedule while one is running runs again afterwards, never overlapping', async () => {
  const b = boot();
  b.ctx.__rescheduleAdhan(); b.ctx.__rescheduleAdhan();
  await settle();
  assert.equal(b.log.scheduled.length, 2);
});
