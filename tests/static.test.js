// Static guards for the four classic scripts that share one global scope. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, read, load } = require('./helpers');

const SCRIPTS = ['js/core.js', 'js/data.js', 'js/icons.js', 'js/app.js', 'notify.js'];   // load order; missing files are skipped

test('the scripts declare no global twice (a second const/let of a name is a SyntaxError that kills the later file)', () => {
  const all = SCRIPTS.filter((f) => fs.existsSync(path.join(ROOT, f))).map(read).join('\n;\n');
  assert.doesNotThrow(() => new vm.Script(all, { filename: 'all-scripts.js' }));
});

// notify.js runs native-only and reaches these through the shared global scope; if one goes missing,
// rescheduling throws and no adhan is scheduled. They must come from core.js / data.js (no DOM needed).
const NOTIFY_NEEDS = ['S', 'buildAdhanPlan', 'HMONTHS', 'arNum', 'fmtPray', 'prayCoords', 'parseReleaseBuild', 'pickApkAsset'];
test('every global notify.js depends on is defined by core.js + data.js', () => {
  const src = read('notify.js');
  const { get } = load();
  for (const n of NOTIFY_NEEDS) {
    assert.ok(new RegExp('\\b' + n + '\\b').test(src), `${n} is listed but notify.js no longer uses it; update NOTIFY_NEEDS`);
    assert.notEqual(get(`typeof ${n}`), 'undefined', `${n} is not defined by core.js/data.js`);
  }
});

test('every element app.js uses without a null check exists in index.html', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const app = read('js/app.js');
  const dynamic = new Set(['toast']);                                   // created by app.js itself
  const used = new Set([
    ...[...app.matchAll(/\$\('([^']+)'\)\./g)].map((m) => m[1]),
    ...[...app.matchAll(/getElementById\('([^']+)'\)\./g)].map((m) => m[1]),
  ]);
  const missing = [...used].filter((id) => !ids.has(id) && !dynamic.has(id));
  assert.deepEqual(missing, [], 'used as $(id). but missing from index.html');
});

test('version.json matches APP_VERSION in app.js', () => {
  const v = JSON.parse(read('version.json')).version;
  const m = /const APP_VERSION='([^']+)'/.exec(read('js/app.js'));
  assert.ok(m, 'APP_VERSION not found');
  assert.equal(v, m[1]);
});

test('sw.js cache VERSION carries APP_VERSION (so each release refreshes the offline copy)', () => {
  const sw = read('sw.js');
  const m = /const VERSION\s*=\s*'([^']+)'/.exec(sw);
  const app = /const APP_VERSION='([^']+)'/.exec(read('js/app.js'));
  assert.ok(m && app);
  assert.ok(m[1].includes(app[1]), `sw VERSION '${m[1]}' does not contain APP_VERSION '${app[1]}'`);
});

test('every file sw.js precaches exists', () => {
  const sw = read('sw.js');
  const core = /const CORE\s*=\s*\[([\s\S]*?)\];/.exec(sw);
  assert.ok(core, 'CORE list not found');
  const files = [...core[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((u) => u !== './');
  const missing = files.filter((u) => !fs.existsSync(path.join(ROOT, u)));
  assert.deepEqual(missing, []);
});

test('every writer of a prayer setting in app.js re-plans the alarms (prayerSettingsChanged)', () => {
  const app = read('js/app.js');
  const keys = 'prOn|prCity|prMethod|prAsr|prLat|prLng|firstAdhanMin|preAdhanMin|prSound|prDays';
  const re = new RegExp(`store\\.set\\('(${keys})'`, 'g');
  let m, n = 0;
  while ((m = re.exec(app))) {
    n++;
    const after = app.slice(m.index, m.index + 400);
    assert.ok(/prayerSettingsChanged\(\)/.test(after), `store.set('${m[1]}') at offset ${m.index} is not followed by prayerSettingsChanged()`);
  }
  assert.ok(n >= 10, `only ${n} writers found`);
});
