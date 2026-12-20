/*
 * Çevrim içi oyuncu listesi: Bildir / Report, kendisi hariç herkese (oda sahibi dahil).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDocument } from './helpers/mini-dom.js';

const GAME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeSdk({ lang = 'tr' } = {}) {
  const listeners = {};
  const reports = [];
  const players = [
    { id: 'host', name: 'Ayşe', connected: true },
    { id: 'guest', name: 'Can', connected: true },
    { id: 'spec', name: 'Ece', connected: true, spectator: true },
  ];
  const rooms = {
    inRoom: true, me: 'guest', hostId: 'host', isHost: false, code: 'ABC123',
    players, state: { match: null }, info: { mode: 'classic', started: false },
    setMyState: async () => ({ ok: true }),
    setState: async () => ({ ok: true }),
    send: async () => ({ delivered: 1 }),
    leave: async () => true,
    report: async (id) => { reports.push(id); return { ok: true }; },
  };
  const messages = {};
  const i18n = {
    lang, languages: ['tr', 'en'],
    name: (l) => l, number: (n) => String(n),
    t(key, vars) {
      const m = messages[i18n.lang] || {};
      let s = m[key] || key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', String(v));
      return s;
    },
    async set(l) { i18n.lang = l; (listeners.lang || []).forEach((f) => f(l)); return l; },
    apply(root = globalThis.document) {
      root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = i18n.t(el.getAttribute('data-i18n')); });
      root.querySelectorAll('[data-i18n-attr]').forEach((el) => el.getAttribute('data-i18n-attr').split(';').forEach((p) => {
        const [a, k] = p.split(':'); if (a && k) el.setAttribute(a.trim(), i18n.t(k.trim()));
      }));
    },
  };
  const flatten = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o || {})) { const key = p ? p + '.' + k : k; if (typeof v === 'string') out[key] = v; else if (v && typeof v === 'object') flatten(v, key, out); } return out; };
  return {
    reports, rooms, i18n, messages, flatten,
    api: {
      version: '1.0.3', env: 'hub',
      async init() {
        for (const l of ['tr', 'en']) messages[l] = flatten(JSON.parse(fs.readFileSync(path.join(GAME, 'locales', l + '.json'), 'utf8')));
        return { env: 'hub' };
      },
      ready: async () => true,
      on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return () => {}; },
      emit(ev, d) { (listeners[ev] || []).forEach((f) => f(d)); },
      get context() { return { env: 'hub' }; },
      t: (k, v) => i18n.t(k, v), i18n,
      player: { id: 'guest', name: 'Can', avatar: null, guest: true, signedIn: false, avatarOr: (f) => f, setName: async () => ({}) },
      save: { load: async () => ({ data: null }), store: async () => ({ ok: true }) },
      scores: { submit: async () => ({}), top: async () => ({ top: [], local: true }) },
      achievements: { unlock: async () => ({}) },
      ui: { signIn: async () => false, fullscreen: async () => true },
      rooms,
    },
  };
}

async function boot(fake) {
  const doc = createDocument(fs.readFileSync(path.join(GAME, 'index.html'), 'utf8'));
  const store = new Map();
  const win = {
    CaYaGame: fake.api, document: doc, location: { search: '' },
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
  await import(pathToFileURL(path.join(GAME, 'js', 'main.js')).href + '?t=' + Date.now());
  for (let i = 0; i < 50 && doc.getElementById('app').hidden; i++) await sleep(20);
  return doc;
}

test('oda listesinde kendisi hariç herkese Bildir düğmesi vardır', { timeout: 20000 }, async () => {
  const fake = fakeSdk();
  const doc = await boot(fake);
  fake.api.emit('room', fake.rooms);
  await sleep(40);
  const $ = (id) => doc.getElementById(id);
  assert.equal($('screen-game').hidden, false, 'oyun / bekleme ekranı');
  assert.equal($('online-bar').hidden, false);
  const list = $('room-players');
  assert.equal(list.hidden, false);
  const reports = list.querySelectorAll('[data-report]');
  assert.deepEqual(reports.map((b) => b.dataset.report).sort(), ['host', 'spec']);
  assert.equal(reports.find((b) => b.dataset.report === 'host').textContent, 'Bildir');
  assert.equal(list.querySelector('[data-report="guest"]'), null, 'kendini bildirmez');
  reports.find((b) => b.dataset.report === 'host').click();
  await sleep(20);
  assert.deepEqual(fake.reports, ['host']);
});

test('Report düğmesi İngilizce ve hata olursa çökmez', { timeout: 20000 }, async () => {
  const fake = fakeSdk({ lang: 'en' });
  fake.rooms.me = 'host'; fake.rooms.isHost = true;
  fake.api.player.id = 'host'; fake.api.player.name = 'Ayşe';
  fake.rooms.report = async () => { throw Object.assign(new Error('NO_PLAYER'), { code: 'NO_PLAYER' }); };
  const doc = await boot(fake);
  fake.api.emit('room', fake.rooms);
  await sleep(40);
  const btn = doc.getElementById('room-players').querySelector('[data-report="guest"]');
  assert.ok(btn);
  assert.equal(btn.textContent, 'Report');
  btn.click();
  await sleep(30);
  const toasts = doc.getElementById('toasts').textContent;
  assert.match(toasts, /Couldn't send the report/);
});
