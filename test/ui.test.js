/*
 * Arayüz duman testi (tarayıcısız): oyunu küçük bir DOM'da açar, menüden oyun başlatır,
 * birkaç kipte bilgisayara ve aynı cihazda oynar, tekrar ve panelleri açar. Çalışma zamanı hatası olmamalı.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDocument, makeEvent } from './helpers/mini-dom.js';

const GAME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('menü, bilgisayara karşı oyun, aynı cihaz, tekrar ve paneller hatasız çalışır', { timeout: 60000 }, async () => {
  const errors = [];
  const doc = createDocument(fs.readFileSync(path.join(GAME, 'index.html'), 'utf8'));
  const store = new Map();
  const win = {
    XOX_SDK: 'offline', document: doc, location: { search: '' },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    matchMedia: () => ({ matches: true }), devicePixelRatio: 1, addEventListener() {}, scrollTo() {},
    requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 16),
  };
  Object.assign(globalThis, {
    window: win, document: doc, localStorage: win.localStorage, matchMedia: win.matchMedia,
    requestAnimationFrame: win.requestAnimationFrame, getComputedStyle: () => ({ getPropertyValue: () => '#ff0000' }),
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  Object.defineProperty(globalThis, 'navigator', { value: { languages: ['tr-TR'], language: 'tr-TR', vibrate: () => true }, configurable: true });
  globalThis.location = win.location;
  globalThis.fetch = async (url) => { const f = path.join(GAME, String(url)); return fs.existsSync(f) ? { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) } : { ok: false, json: async () => ({}) }; };
  const onErr = (e) => errors.push(e);
  process.on('unhandledRejection', onErr);
  const origError = console.error; console.error = (...a) => { errors.push(a.join(' ')); };
  try {
    await import(pathToFileURL(path.join(GAME, 'js', 'main.js')).href);
    for (let i = 0; i < 50 && doc.getElementById('app').hidden; i++) await sleep(20);
    const $ = (id) => doc.getElementById(id);
    assert.equal($('app').hidden, false, 'uygulama açıldı');
    assert.equal($('btn-start').textContent, 'Oyna', 'Türkçe metinler yüklendi');
    assert.equal($('modes').children.length, 5);

    // kip ve rakip seçimi
    $('modes').querySelector('[data-v="big"]').click();
    assert.match($('mode-rules').textContent, /7×7/);
    $('opp').querySelector('[data-v="ai"]').click();
    $('level').querySelector('[data-v="expert"]').click();
    $('btn-start').click();
    assert.equal($('screen-game').hidden, false, 'oyun ekranı açıldı');
    assert.equal($('board').children.filter((c) => c.classList.contains('cell')).length, 49);
    assert.equal($('status').textContent, 'Sıra sende');

    // bilgisayara karşı birkaç hamle: hep oynanabilir ilk kare
    for (let k = 0; k < 30; k++) {
      const legal = $('board').querySelectorAll('.cell.legal');
      if (!legal.length) { await sleep(200); if ($('board').classList.contains('done')) break; continue; }
      legal[Math.floor(legal.length / 2)].click();
      await sleep(80);
      for (let w = 0; w < 30 && !$('board').querySelectorAll('.cell.legal').length && !$('board').classList.contains('done'); w++) await sleep(50);
      if ($('board').classList.contains('done')) break;
    }
    assert.ok($('board').classList.contains('done'), 'oyun bitti');
    await sleep(1300);
    assert.equal($('result').hidden, false, 'sonuç paneli');
    assert.ok($('result-title').textContent.length > 0);

    // tekrar izleme
    $('btn-watch').click();
    assert.equal($('replay-bar').hidden, false);
    $('rp-next').click(); $('rp-last').click(); $('rp-first').click();
    assert.match($('rp-step').textContent, /Hamle 0\//);
    $('btn-menu').click(); // tekrardan sonuca dön

    // aynı cihazda süper XOX
    $('btn-result-menu').click();
    $('modes').querySelector('[data-v="ultimate"]').click();
    $('opp').querySelector('[data-v="local"]').click();
    $('btn-start').click();
    assert.equal($('board').querySelectorAll('.mini').length, 9);
    assert.equal($('status').textContent, 'Sıra X oyuncusunda');
    $('board').querySelectorAll('.cell')[40].click();
    assert.equal($('status').textContent, 'Sıra O oyuncusunda');
    assert.equal($('board').querySelectorAll('.cell.legal').length, 8, 'rakip ortadaki tahtaya gönderildi (bir karesi dolu)');
    $('btn-undo').click();
    assert.equal($('status').textContent, 'Sıra X oyuncusunda');
    $('btn-hint').click();
    assert.equal($('board').querySelectorAll('.cell.hint').length, 1, 'ipucu gösterildi');

    // klavye
    const cell = $('board').querySelectorAll('.cell')[40];
    cell.focus();
    cell.dispatchEvent(makeEvent('keydown', { key: 'ArrowRight' }));
    cell.dispatchEvent(makeEvent('keydown', { key: 'Enter' }));

    // kaybolan kipte yerel oyun: kaybolma
    $('btn-menu').click();
    $('modes').querySelector('[data-v="fading"]').click();
    $('btn-start').click();
    const cells = () => $('board').querySelectorAll('.cell');
    for (const i of [0, 3, 1, 4, 8, 6]) cells()[i].click();
    assert.ok(cells()[0].classList.contains('vanish'), 'X oyuncusunun en eski taşı soluk');
    cells()[7].click();
    await sleep(400);
    assert.equal(cells()[0].querySelector('.mark').innerHTML, '', 'en eski taş kayboldu');

    // paneller
    for (const k of ['howto', 'replays', 'leaderboard', 'achievements']) {
      doc.querySelector(`[data-sheet="${k}"]`).click(); await sleep(30);
      assert.equal($('sheet').hidden, false, k);
      assert.ok($('sheet-body').children.length > 0, k + ' içerik');
      $('sheet-close').click();
    }
    $('btn-settings').click();
    $('sheet-body').querySelector('[data-theme-pick="paper"]').click();
    assert.equal(doc.documentElement.dataset.theme, 'paper');
    $('sheet-body').querySelector('[data-toggle="sound"]').click();
    $('sheet-close').click();

    // dil değişimi
    $('lang').value = 'en';
    $('lang').dispatchEvent(makeEvent('change'));
    await sleep(100);
    assert.equal($('btn-start').textContent, 'Play');
    assert.equal(doc.title, 'Tic-Tac-Toe · CaYaGame');

    // kayıt: profil ve tekrarlar saklandı
    await sleep(400);
    const saved = JSON.parse(store.get('xox:offline'));
    assert.ok(saved['save:profile'] && saved['save:profile'].stats.played >= 1, 'profil kaydı');
    assert.ok(Array.isArray(saved['save:replays']) && saved['save:replays'].length >= 1, 'tekrar kaydı');
  } finally {
    process.off('unhandledRejection', onErr); console.error = origError;
  }
  assert.deepEqual(errors.map(String), []);
});
