// Shared test helpers (not a test file): load the browser scripts into a Node vm with a fake localStorage.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function memStorage(init) {
  const m = new Map(Object.entries(init || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

// Runs core.js (and data.js unless coreOnly) in a fresh context. Returns get(name) for any global, incl. const/let.
function load(opts) {
  opts = opts || {};
  const localStorage = opts.localStorage || memStorage(opts.store);
  const ctx = vm.createContext({
    Intl, Date, Math, Object, String, Number, Array, JSON, RegExp, Error, TypeError, Map, Set, Symbol, Promise,
    isNaN, isFinite, parseInt, parseFloat, console, localStorage, setTimeout, clearTimeout,
  });
  let src = read('js/core.js');
  if (!opts.coreOnly) src += '\n;\n' + read('js/data.js');
  vm.runInContext(src + '\n;globalThis.__get=(n)=>eval(n);', ctx);
  return { get: (n) => ctx.__get(n), ctx, localStorage };
}

module.exports = { ROOT, read, load, memStorage };
