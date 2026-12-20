/*
 * Depodaki CaYaGame SDK 1.0.3: sürüm, rooms.report ve localStorage kapalıyken yedek depo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SDK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game', 'vendor', 'cayagame.js');

function loadSdk(extra = {}) {
  const sandbox = {
    module: { exports: {} }, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Intl, URLSearchParams,
    BroadcastChannel, fetch, navigator: { languages: ['tr'], language: 'tr' }, Date, Math, JSON, Object, Array, String, Number, Error,
    ...extra,
  };
  vm.runInNewContext(fs.readFileSync(SDK, 'utf8'), sandbox, { filename: 'cayagame.js' });
  return sandbox.module.exports;
}

test('depodaki SDK 1.0.3 ve rooms.report var', async () => {
  assert.ok(fs.existsSync(SDK), 'game/vendor/cayagame.js');
  const src = fs.readFileSync(SDK, 'utf8');
  assert.match(src, /VERSION = '1\.0\.3'/);
  assert.match(src, /report: function \(playerId, note\)/);
  const G = loadSdk();
  await G.init({ languages: { default: 'tr', supported: ['tr'] }, manifest: false });
  assert.equal(G.version, '1.0.3');
  assert.equal(typeof G.rooms.report, 'function');
  const r = await G.rooms.report('someone');
  assert.equal(r.ok, true);
});

test('SDK 1.0.3 localStorage kapalıyken yedek depoyu kurar', async () => {
  const store = {};
  const storage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const win = {
    localStorage: { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } },
    sessionStorage: storage,
  };
  const G = loadSdk({ window: win });
  await G.init({ languages: { default: 'tr', supported: ['tr'] }, manifest: false });
  assert.equal(G.version, '1.0.3');
  win.localStorage.setItem('xox-probe', 'ok');
  assert.equal(win.localStorage.getItem('xox-probe'), 'ok');
  win.localStorage.removeItem('xox-probe');
  assert.equal(win.localStorage.getItem('xox-probe'), null);
});
