/*
 * Gerçek CaYaGame SDK ile çevrim içi deneme: SDK'nın tek başına kipi iki "sekme" arasında
 * BroadcastChannel ile oda kurar. İki SDK örneği ayrı vm bağlamlarında çalışır.
 * SDK dosyası: CAYAGAME_SDK ortam değişkeni ya da yandaki GameCaYaDev-System klonu. Yoksa test atlanır.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { OnlineMatch } from '../game/js/net.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [process.env.CAYAGAME_SDK, path.join(here, '..', 'game', 'vendor', 'cayagame.js'), ...['GameCaYaDev-System', 'gamecayadev-system'].map((d) => path.join(here, '..', '..', d, 'public', 'sdk', 'v1', 'cayagame.js'))].filter(Boolean);
const SDK = candidates.find((p) => fs.existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sdkInstance(code) {
  const sandbox = {
    module: { exports: {} }, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Intl, URLSearchParams,
    BroadcastChannel, fetch, navigator: { languages: ['tr'], language: 'tr' }, Date, Math, JSON, Object, Array, String, Number, Error,
  };
  vm.runInNewContext(code, sandbox, { filename: 'cayagame.js' });
  return sandbox.module.exports;
}

test('iki oyuncu odada tam bir el oynar (gerçek SDK, tek başına kip)', { skip: !SDK && 'SDK dosyası bulunamadı (CAYAGAME_SDK)', timeout: 20000 }, async (t) => {
  const code = fs.readFileSync(SDK, 'utf8');
  const A = sdkInstance(code); const B = sdkInstance(code);
  t.after(async () => { await A.rooms.leave().catch(() => {}); await B.rooms.leave().catch(() => {}); });
  const opts = { languages: { default: 'tr', supported: ['tr'] }, manifest: false };
  await A.init(opts); await B.init(opts);
  const ma = new OnlineMatch(A, { variant: 'big', rating: 1100 });
  const mb = new OnlineMatch(B, { variant: 'big', rating: 900 });
  await A.rooms.create({ mode: 'big' }); ma.start();
  await sleep(30);
  await B.rooms.join('LOCAL'); mb.start();
  await sleep(1300);
  assert.equal(A.rooms.isHost, true); assert.equal(B.rooms.isHost, false);
  const m0 = ma.match;
  assert.ok(m0 && m0.g, 'host eli başlattı');
  assert.equal(m0.g.v, 'big');
  assert.deepEqual(mb.match && mb.match.round, m0.round, 'misafir aynı durumu görüyor');
  // X kimse o oynar: dört taşı dizer
  const xm = m0.x === A.rooms.me ? ma : mb; const om = xm === ma ? mb : ma;
  const seq = [[xm, 0], [om, 40], [xm, 1], [om, 41], [xm, 2], [om, 30], [xm, 3]];
  for (const [who, idx] of seq) { assert.ok(who.move(idx) !== false); await sleep(60); }
  const fin = ma.match;
  assert.equal(fin.g.result.winner, 'X');
  assert.equal(mb.match.g.result.winner, 'X');
  assert.equal(fin.series[m0.x], 1);
  // rakibin puanı oda durumundan okunur
  assert.equal(ma.ratingOf(B.rooms.me), 900);
  // kuralsız istek (sırası olmayan) durumu değiştirmez
  om.move(10); await sleep(60);
  assert.equal(ma.match.g.moves.length, fin.g.moves.length);
  // rövanş: iki istekle yeni el, X değişir
  ma.rematch(); await sleep(60); mb.rematch(); await sleep(120);
  assert.equal(ma.match.round, m0.round + 1);
  assert.equal(ma.match.x, m0.o);
  ma.dispose(); mb.dispose();
});

test('SDK 1.0.3: rooms.report ve bildirim çağrısı çalışır', { skip: !SDK && 'SDK dosyası bulunamadı (CAYAGAME_SDK)' }, async () => {
  const code = fs.readFileSync(SDK, 'utf8');
  const A = sdkInstance(code);
  await A.init({ languages: { default: 'tr', supported: ['tr'] }, manifest: false });
  assert.equal(A.version, '1.0.3');
  const res = await A.rooms.report('other-player');
  assert.equal(res.ok, true);
});
