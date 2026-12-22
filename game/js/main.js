/*
 * XOX · CaYaGame: ekranlar ve oyun akışı.
 * Bilgisayara karşı, aynı cihazda iki kişi ve çevrim içi (CaYaGame SDK odaları) oyun; tekrar izleme.
 */
import { loadSdk } from './sdk.js';
import { VARIANTS, VARIANT_IDS, createGame, applyMove, isLegal, vanishing, replay, other } from './engine/rules.js';
import { chooseMove, LEVELS } from './engine/ai.js';
import { BoardView, markSvg, ultToGrid } from './board.js';
import { OnlineMatch, EMOTES } from './net.js';
import { emptyProfile, mergeProfile, recordResult, ACHIEVEMENTS, pushReplay } from './profile.js';
import { sfx, configure as configureSound, unlock as unlockSound } from './sound.js';
import { confetti, buzz, reducedMotion } from './fx.js';
import { picto, STAR } from './pictos.js';
import { MenuScene } from './scene.js';

const DEFAULT_AVATAR = 'assets/avatar.png';
const LANGS = { default: 'tr', supported: ['tr', 'en'], files: 'locales/{lang}.json' };
const THEMES = ['night', 'neon', 'paper', 'sunset'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let G; let t;
let profile = emptyProfile();
let replays = [];
let online = null;
let board = null;
let session = null; // { kind: 'ai'|'local'|'online'|'replay', ... }
let aiTimer = null; let replayTimer = null; let resultTimer = null;
let usingKeyboard = false;
let scene = null; let screen = 'menu'; let setupKind = 'solo';

(async function boot() {
  G = await loadSdk();
  await G.init({ languages: LANGS, manifest: '../cayagame.json' });
  t = (k, v) => G.t(k, v);

  try { const s = await G.save.load('profile'); profile = mergeProfile(s && s.data); } catch (_) { profile = emptyProfile(); }
  try { const r = await G.save.load('replays'); replays = Array.isArray(r && r.data) ? r.data : []; } catch (_) { replays = []; }
  if (!VARIANT_IDS.includes(profile.settings.variant)) profile.settings.variant = 'classic';
  if (!LEVELS.includes(profile.settings.level)) profile.settings.level = 'normal';

  applyTheme(); configureSound({ on: profile.settings.sound, vol: profile.settings.volume });
  try { scene = new MenuScene($('scene')); } catch (_) { scene = null; } // canvas yoksa düz zemin kalır
  board = new BoardView($('board'), { onPlay: onCellPlay, label: cellLabel });
  online = new OnlineMatch(G, {
    variant: profile.settings.variant, rating: profile.rating,
    onChange: () => { if (session && session.kind === 'online') renderOnline(); },
    onEmote: showEmote,
    onToast: (k, v) => toast(t(k, v)),
  });
  G.on('room', enterOnline);
  G.on('room-closed', () => { if (session && session.kind === 'online') { toast(t('room.failed')); showMenu(); } });
  G.on('kicked', () => { if (session && session.kind === 'online') showMenu(); });
  G.on('lang', relabel);
  G.on('player', renderMe);
  G.on('player-join', (p) => { if (session && session.kind === 'online' && p.id !== G.rooms.me) toast(t('room.joined', { name: p.name || '?' })); });

  wireMenu(); wireGame(); wireSheet();
  document.addEventListener('pointerdown', () => { usingKeyboard = false; unlockSound(); }, { capture: true });
  document.addEventListener('keydown', (e) => { usingKeyboard = true; if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); else if (screen === 'setup') showMenu(); } unlockSound(); }, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session && session.kind === 'online') {
      session.pending = null;
      online.resync();
      renderOnline();
    }
  });

  $('boot').hidden = true; $('app').hidden = false;
  relabel();
  if (G.rooms.inRoom) enterOnline(); else showMenu();
  G.ready();
})();

// ================================================================ kayıt
let saveTimer = null;
function saveProfile() { clearTimeout(saveTimer); saveTimer = setTimeout(() => G.save.store('profile', profile).catch(() => {}), 300); }
function setting(k, v) { profile.settings[k] = v; saveProfile(); }

// ================================================================ yardımcılar
function toast(text) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
  $('toasts').appendChild(el); setTimeout(() => el.remove(), 3300);
}
function applyTheme() {
  const th = THEMES.includes(profile.settings.theme) ? profile.settings.theme : 'night';
  document.documentElement.dataset.theme = th;
  if (scene) scene.theme();
}
function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function variantName(v) { return t('variants.' + v + '.name'); }
function cellLabel(i, m) {
  const v = session && session.g ? session.g.v : 'classic';
  const [r, c] = v === 'ultimate' ? ultToGrid(i) : [Math.floor(i / VARIANTS[v].size), i % VARIANTS[v].size];
  return m ? t('game.cellMark', { r: r + 1, c: c + 1, mark: m }) : t('game.cell', { r: r + 1, c: c + 1 });
}
function setRadio(group, value) { group.querySelectorAll('[role="radio"]').forEach((b) => { const on = b.dataset.v === value; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); }
function wireRadio(group, onPick) {
  group.addEventListener('click', (e) => { const b = e.target.closest('[role="radio"]'); if (b) { onPick(b.dataset.v); sfx.tap(); } });
  group.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const items = [...group.querySelectorAll('[role="radio"]')];
    const i = items.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const n = items[(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? items.length - 1 : 1)) % items.length];
    e.preventDefault(); onPick(n.dataset.v); n.focus();
  });
}

// ================================================================ menü
function wireMenu() {
  const sel = $('lang');
  sel.addEventListener('change', () => G.i18n.set(sel.value));
  $('brand').addEventListener('click', () => showMenu());
  $('go-solo').addEventListener('click', () => openSetup('solo'));
  $('go-online').addEventListener('click', () => openSetup('online'));
  $('setup-back').addEventListener('click', () => showMenu());
  $('btn-sound').addEventListener('click', () => { setting('sound', !profile.settings.sound); configureSound({ on: profile.settings.sound }); renderSoundBtn(); sfx.tap(); });
  $('btn-settings').addEventListener('click', () => openSheet('settings'));

  const modes = $('modes');
  modes.innerHTML = VARIANT_IDS.map((v) => `<button type="button" role="radio" data-v="${v}"></button>`).join('');
  wireRadio(modes, (v) => { setting('variant', v); online.pref = v; renderMenu(); });
  wireRadio($('opp'), (v) => { setting('opponent', v); renderMenu(); });
  wireRadio($('level'), (v) => { setting('level', v); renderMenu(); });
  wireRadio($('first'), (v) => { setting('first', v); renderMenu(); });

  $('btn-start').addEventListener('click', () => { startLocal(); });
  $('btn-quick').addEventListener('click', () => goOnline('quick'));
  $('btn-create').addEventListener('click', () => goOnline('create'));
  $('btn-lobby').addEventListener('click', () => goOnline('lobby'));
  $('join-form').addEventListener('submit', (e) => { e.preventDefault(); const code = $('join-code').value.trim().toUpperCase(); if (code) goOnline('join', code); });

  $('name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await G.player.setName($('name-input').value); toast(t('player.saved')); renderMe(); } catch (_) { toast(t('player.badName')); sfx.bad(); }
  });
  $('sign-in').addEventListener('click', (e) => { e.preventDefault(); G.ui.signIn(); });
  document.querySelectorAll('[data-sheet]').forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.sheet)));
}

function relabel() {
  if (G.i18n.apply) G.i18n.apply();
  document.title = t('title') + ' · CaYaGame';
  const sel = $('lang');
  sel.innerHTML = G.i18n.languages.map((l) => `<option value="${esc(l)}">${esc(G.i18n.name(l))}</option>`).join('');
  sel.value = G.i18n.lang;
  $('emotes').innerHTML = EMOTES.map((k) => `<button type="button" data-e="${k}">${esc(t('emotes.' + k))}</button>`).join('');
  renderSoundBtn(); renderMenu(); renderMe();
  if (session) renderGame();
  if (!$('sheet').hidden) openSheet(sheetKind);
}

function renderSoundBtn() {
  const b = $('btn-sound'); b.setAttribute('aria-pressed', profile.settings.sound ? 'true' : 'false');
  const label = t(profile.settings.sound ? 'soundOn' : 'soundOff'); b.setAttribute('aria-label', label); b.title = label;
}

function renderMe() {
  $('me-name').textContent = G.player.name || t('player.guest');
  $('me-avatar').src = G.player.avatarOr(DEFAULT_AVATAR);
  $('me-rating').textContent = t('player.points', { n: profile.rating });
  const s = profile.stats;
  $('me-record').textContent = t('player.record', { w: s.wins, l: s.losses, d: s.draws }) + (s.streak > 1 ? ' · ' + t('player.streak', { n: s.streak }) : '');
  const showForm = !G.player.signedIn;
  $('name-form').hidden = !showForm;
  if (showForm && document.activeElement !== $('name-input')) $('name-input').value = G.player.name || '';
  $('sign-in').hidden = G.player.signedIn || G.env !== 'hub';
}

function renderMenu() {
  const st = profile.settings;
  setRadio($('modes'), st.variant);
  $('modes').querySelectorAll('[role="radio"]').forEach((b) => { b.textContent = variantName(b.dataset.v); });
  $('mode-rules').textContent = t('variants.' + st.variant + '.rules', { n: VARIANTS.fading.maxMoves });
  if (scene) scene.mode(st.variant);
  const isOnline = setupKind === 'online';
  $('setup-title').textContent = t(isOnline ? 'menu.playOnline' : 'menu.playNow');
  setRadio($('opp'), st.opponent); setRadio($('level'), st.level); setRadio($('first'), st.first);
  $('opp-block').hidden = isOnline;
  $('ai-opts').hidden = isOnline || st.opponent !== 'ai';
  $('online-opts').hidden = !isOnline;
  $('btn-start').hidden = isOnline;
  const canOnline = G.env !== 'offline';
  ['btn-quick', 'btn-create', 'btn-lobby'].forEach((id) => { $(id).disabled = !canOnline; });
  $('join-form').querySelectorAll('input,button').forEach((el) => { el.disabled = !canOnline; });
  $('online-hint').textContent = canOnline ? t('menu.onlineHint') : t('menu.onlineOnSite');
  $('offline-note').hidden = G.env !== 'offline';
}

function openSetup(kind) {
  setupKind = kind;
  if (kind === 'solo' && profile.settings.opponent === 'online') setting('opponent', 'ai');
  showScreen('setup'); renderMenu();
  if (usingKeyboard) $(kind === 'online' ? 'btn-quick' : 'btn-start').focus();
}

function showScreen(name) {
  screen = name;
  $('screen-menu').hidden = name !== 'menu'; $('screen-setup').hidden = name !== 'setup'; $('screen-game').hidden = name !== 'game';
  $('app').dataset.screen = name;
  if (scene) scene.show(name !== 'game');
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function showMenu() {
  stopTimers();
  if (session && session.kind === 'online' && G.rooms.inRoom) G.rooms.leave().catch(() => {});
  session = null;
  $('result').hidden = true;
  showScreen('menu'); renderMenu(); renderMe();
}

function stopTimers() { clearTimeout(aiTimer); clearInterval(replayTimer); clearTimeout(resultTimer); aiTimer = null; replayTimer = null; }

// ================================================================ yerel oyun (bilgisayar / aynı cihaz)
function startLocal(keepSeries) {
  stopTimers();
  const st = profile.settings;
  const kind = st.opponent === 'local' ? 'local' : 'ai';
  const prev = keepSeries && session && session.kind === kind ? session : null;
  let myMark = 'X';
  if (kind === 'ai') myMark = st.first === 'ai' ? 'O' : st.first === 'random' ? (Math.random() < 0.5 ? 'X' : 'O') : 'X';
  // aynı cihazda: her elde başlayan değişir (X hep önce oynar, X'i oynayan değişir)
  const swap = prev && kind === 'local' ? !prev.swap : false;
  session = {
    kind, variant: st.variant, level: st.level, myMark, aiMark: other(myMark), swap,
    g: createGame(st.variant, 'X'), history: [], assisted: false, recorded: false, hint: -1,
    series: prev ? prev.series : { me: 0, them: 0, draws: 0, X: 0, O: 0 }, startedAt: Date.now(),
  };
  $('result').hidden = true;
  showScreen('game'); renderGame();
  if (usingKeyboard) board.focusBoard();
  maybeAi();
}

function maybeAi() {
  const s = session;
  if (!s || s.kind !== 'ai' || s.g.result || s.g.turn !== s.aiMark) return;
  renderGame();
  const delay = reducedMotion() ? 150 : 380 + Math.random() * 320;
  aiTimer = setTimeout(() => {
    if (session !== s) return;
    const mv = chooseMove(s.g, s.level);
    commitLocal(mv, true);
  }, delay);
}

function commitLocal(idx, byAi) {
  const s = session;
  const next = applyMove(s.g, idx);
  if (!next) { sfx.bad(); buzz(30); return; }
  s.history.push(s.g);
  const removed = next.fade && s.g.fade && next.fade[s.g.turn].length <= s.g.fade[s.g.turn].length;
  s.g = next; s.hint = -1;
  (s.g.board[idx] === 'X' ? sfx.x : sfx.o)();
  if (removed) setTimeout(() => sfx.vanish(), 90);
  if (next.mini && s.history[s.history.length - 1].mini.join() !== next.mini.join() && !next.result) setTimeout(() => sfx.board(), 120);
  if (!byAi) buzz();
  renderGame();
  if (next.result) finishLocal(); else maybeAi();
}

function onCellPlay(idx) {
  const s = session;
  if (!s || s.kind === 'replay') return;
  if (s.kind === 'online') {
    const m = online.match;
    if (!m || !m.g || m.g.result || m.g.turn !== online.myMark || !isLegal(m.g, idx)) { sfx.bad(); return; }
    // anında geri bildirim: taşı yerelde çiz, host onayıyla kesinleşir
    const opt = applyMove(m.g, idx);
    if (opt) { (online.myMark === 'X' ? sfx.x : sfx.o)(); s.pending = opt; s.pendingAt = Date.now(); renderOnline(); setTimeout(renderOnline, 2600); }
    online.move(idx);
    return;
  }
  if (s.g.result) return;
  if (s.kind === 'ai' && s.g.turn !== s.myMark) { sfx.bad(); return; }
  if (!isLegal(s.g, idx)) { sfx.bad(); buzz(30); return; }
  commitLocal(idx, false);
}

function finishLocal() {
  const s = session; if (s.recorded) return; s.recorded = true;
  const w = s.g.result.winner;
  let outcome = 'draw';
  if (s.kind === 'ai') outcome = w === 'draw' ? 'draw' : w === s.myMark ? 'win' : 'loss';
  if (w === 'draw') s.series.draws++;
  else if (s.kind === 'ai') { if (w === s.myMark) s.series.me++; else s.series.them++; }
  else s.series[localSeat(w)]++;
  const rec = recordResult(profile, { variant: s.variant, outcome, kind: s.kind, level: s.level, assisted: s.assisted, game: s.g, myMark: s.myMark });
  afterRecord(rec, s, outcome);
  const names = localNames();
  storeReplay({ v: s.variant, moves: s.g.moves, first: s.g.first, x: names.X, o: names.O, w, kind: s.kind });
  presentResult(outcome, rec);
}

function localSeat(mark) { return session.swap ? (mark === 'X' ? 'O' : 'X') : mark; }
function localNames() {
  const s = session; const me = G.player.name || t('player.you');
  if (s.kind === 'ai') return s.myMark === 'X' ? { X: me, O: t('game.computer') } : { X: t('game.computer'), O: me };
  return { X: localSeat('X') === 'X' ? 'X' : 'O', O: localSeat('O') === 'O' ? 'O' : 'X' };
}

function afterRecord(rec, s, outcome) {
  rec.from = profile.rating - rec.ratingChange;
  if (rec.counted) {
    saveProfile();
    G.scores.submit('wins', profile.stats.wins).catch(() => {});
    G.scores.submit('best-streak', profile.stats.bestStreak).catch(() => {});
    G.scores.submit('rating', profile.rating).catch(() => {});
    rec.achievements.forEach((id) => G.achievements.unlock(id).catch(() => {}));
    if (s.kind === 'online') { online.rating = profile.rating; G.rooms.setMyState('rating', profile.rating).catch(() => {}); }
  }
  if (outcome === 'win' || (s.kind === 'local' && s.g && s.g.result.winner !== 'draw')) {
    setTimeout(() => { sfx.win(); confetti($('confetti'), [cssVar('--x'), cssVar('--o'), '#ffffff']); buzz([20, 40, 20]); }, 380);
  } else if (outcome === 'loss') setTimeout(() => sfx.lose(), 380);
  else setTimeout(() => sfx.draw(), 380);
  renderMe();
}

function storeReplay(e) {
  replays = pushReplay(replays, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...e });
  G.save.store('replays', replays).catch(() => {});
}

// ================================================================ sonuç paneli
function presentResult(outcome, rec) {
  const s = session;
  const g = s.kind === 'online' ? online.match.g : s.g;
  const r = g.result; const w = r.winner;
  let title; let sub = '';
  if (s.kind === 'local' || (s.kind === 'online' && !online.myMark)) title = w === 'draw' ? t('game.draw') : t('game.markWins', { mark: w });
  else if (outcome === 'win') title = t('game.win');
  else if (outcome === 'loss') title = t('game.lose', { name: s.kind === 'ai' ? t('game.computer') : oppName() });
  else title = t('game.draw');
  if (r.resigned && s.kind === 'online' && online.myMark) title = r.resigned === online.myMark ? t('game.lose', { name: oppName() }) : t('game.resigned', { name: oppName() });
  if (r.abandoned) sub = t('game.abandoned');
  else if (r.limit) sub = t('game.limit', { n: VARIANTS.fading.maxMoves });
  else if (r.byCount) sub = t('game.byCount', { x: g.mini.filter((x) => x === 'X').length, o: g.mini.filter((x) => x === 'O').length });
  const lines = [];
  if (sub) lines.push(sub);
  if (s.kind === 'local') lines.push(t('game.unrated'));
  else if (rec && s.assisted) lines.push(t('game.assisted'));
  else if (rec && rec.counted) lines.push(t('game.rating', { from: rec.from, to: profile.rating, delta: (rec.ratingChange >= 0 ? '+' : '') + rec.ratingChange }));
  $('result-title').textContent = title;
  $('result-sub').textContent = lines.join(' · ');
  const rm = $('result-mark'); $('result').dataset.o = outcome;
  rm.innerHTML = markSvg(w); rm.hidden = w === 'draw';
  rm.className = 'result-mark' + (w !== 'draw' ? ' m-' + w.toLowerCase() : '');
  $('result-ach').innerHTML = (rec ? rec.achievements : []).map((id) => `<li>${STAR}${esc(t('game.achievement', { name: t('ach.' + id + '.name') }))}</li>`).join('');
  $('btn-again').textContent = s.kind === 'online' ? t('game.rematch') : t('game.again');
  $('btn-again').hidden = s.kind === 'online' && !online.myMark;
  $('btn-again').disabled = false;
  clearTimeout(resultTimer);
  resultTimer = setTimeout(() => { $('result').hidden = false; if (usingKeyboard) $('btn-again').focus(); }, reducedMotion() ? 200 : 1100);
}

// ================================================================ oyun ekranı
function wireGame() {
  $('btn-menu').addEventListener('click', () => { if (session && session.kind === 'replay' && session.back) { const b = session.back; session = b; stopTimers(); $('replay-bar').hidden = true; renderGame(); if (b.g && b.g.result) $('result').hidden = false; return; } showMenu(); });
  $('btn-result-menu').addEventListener('click', showMenu);
  $('btn-again').addEventListener('click', () => {
    if (!session) return;
    if (session.kind === 'online') { online.rematch(); $('btn-again').disabled = true; toast(t('game.rematchSent')); return; }
    startLocal(true);
  });
  $('btn-watch').addEventListener('click', () => {
    const g = session.kind === 'online' ? online.match && online.match.g : session.g;
    if (!g) return;
    const names = session.kind === 'online' ? { X: nameOf(online.match.x), O: nameOf(online.match.o) } : localNames();
    openReplay({ v: g.v, moves: g.moves, first: g.first, x: names.X, o: names.O, w: g.result && g.result.winner }, session);
  });
  $('btn-undo').addEventListener('click', undo);
  $('btn-hint').addEventListener('click', hint);
  let resignArmed = 0;
  $('btn-resign').addEventListener('click', () => {
    if (Date.now() - resignArmed > 2500) { resignArmed = Date.now(); toast(t('game.resignConfirm')); return; }
    resignArmed = 0;
    if (session.kind === 'online') online.resign();
    else if (session.kind === 'ai' && !session.g.result) { session.g = { ...session.g, result: { winner: session.aiMark, line: [], resigned: session.myMark } }; renderGame(); finishLocal(); }
  });
  $('emotes').addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (b) online.emote(b.dataset.e); });
  $('room-variant').addEventListener('change', (e) => { if (!online.setVariant(e.target.value)) renderOnline(); });
  $('room-players').addEventListener('click', (e) => {
    const b = e.target.closest('[data-report]');
    if (!b) return;
    const pid = b.dataset.report;
    if (!pid || pid === G.rooms.me || !G.rooms.report) return;
    G.rooms.report(pid).catch((err) => { if (err && err.code !== 'CANCELLED') toast(t('room.reportFailed')); });
  });

  // tekrar denetimleri
  $('rp-first').addEventListener('click', () => replayStep(0));
  $('rp-prev').addEventListener('click', () => replayStep(session.step - 1));
  $('rp-next').addEventListener('click', () => replayStep(session.step + 1));
  $('rp-last').addEventListener('click', () => replayStep(session.entry.moves.length));
  $('rp-range').addEventListener('input', (e) => replayStep(Number(e.target.value)));
  $('rp-play').addEventListener('click', () => replayToggle());
}

function undo() {
  const s = session; if (!s || s.g.result || !s.history.length) return;
  if (s.kind === 'ai') {
    clearTimeout(aiTimer);
    // kendi son hamlemden öncesine dön
    let g = s.history.pop();
    while (g && g.turn !== s.myMark && s.history.length) g = s.history.pop();
    if (!g || g.turn !== s.myMark) return;
    s.g = g; s.assisted = true;
  } else if (s.kind === 'local') s.g = s.history.pop();
  s.hint = -1; sfx.tap(); renderGame(); maybeAi();
}

function hint() {
  const s = session; if (!s || s.g.result) return;
  if (s.kind === 'ai' && s.g.turn !== s.myMark) return;
  s.hint = chooseMove(s.g, s.g.v === 'classic' ? 'expert' : 'hard');
  if (s.kind === 'ai') s.assisted = true;
  sfx.tap(); renderGame();
}

function nameOf(id) {
  const p = G.rooms.players.find((x) => x.id === id);
  if (p) return p.name || '?';
  const m = online.match; return (m && m.names && m.names[id]) || '?';
}
function avatarOf(id) { const p = G.rooms.players.find((x) => x.id === id); return (p && p.avatar) || DEFAULT_AVATAR; }
function oppName() { const m = online.match; if (!m) return '?'; return nameOf(online.myMark === 'X' ? m.o : m.x); }

function renderGame() {
  const s = session; if (!s) return;
  if (s.kind === 'online') return renderOnline();
  if (s.kind === 'replay') return renderReplay();
  const g = s.g;
  const interactive = !g.result && (s.kind === 'local' || g.turn === s.myMark);
  const mark = s.kind === 'local' ? g.turn : s.myMark;
  board.render(g, { interactive, myMark: mark, hint: s.hint });
  const names = localNames();
  setChip('p-x', names.X, s.kind === 'ai' ? (s.myMark === 'X' ? G.player.avatarOr(DEFAULT_AVATAR) : DEFAULT_AVATAR) : DEFAULT_AVATAR,
    s.kind === 'ai' ? (s.myMark === 'X' ? t('player.rating') + ' ' + profile.rating : t('levels.' + s.level)) : '', s.kind === 'ai' ? (s.myMark === 'X' ? s.series.me : s.series.them) : s.series[localSeat('X')]);
  setChip('p-o', names.O, s.kind === 'ai' ? (s.myMark === 'O' ? G.player.avatarOr(DEFAULT_AVATAR) : DEFAULT_AVATAR) : DEFAULT_AVATAR,
    s.kind === 'ai' ? (s.myMark === 'O' ? t('player.rating') + ' ' + profile.rating : t('levels.' + s.level)) : '', s.kind === 'ai' ? (s.myMark === 'O' ? s.series.me : s.series.them) : s.series[localSeat('O')]);
  $('p-x').classList.toggle('turn', !g.result && g.turn === 'X'); $('p-o').classList.toggle('turn', !g.result && g.turn === 'O');
  $('vs-label').textContent = variantName(g.v);
  let status;
  if (g.result) status = g.result.winner === 'draw' ? t('game.draw') : s.kind === 'local' ? t('game.markWins', { mark: g.result.winner }) : g.result.winner === s.myMark ? t('game.win') : t('game.lose', { name: t('game.computer') });
  else if (s.kind === 'local') status = t('game.markTurn', { mark: g.turn });
  else status = g.turn === s.myMark ? t('game.yourTurn') : t('game.aiThinking');
  $('status').textContent = status;
  $('substatus').textContent = subStatus(g, interactive);
  $('btn-undo').hidden = false; $('btn-undo').disabled = !s.history.length || Boolean(g.result) || (s.kind === 'ai' && g.turn !== s.myMark);
  $('btn-hint').hidden = false; $('btn-hint').disabled = Boolean(g.result) || !interactive;
  $('btn-resign').hidden = s.kind !== 'ai' || Boolean(g.result);
  $('btn-menu').textContent = t('game.menu');
  $('online-bar').hidden = true; $('replay-bar').hidden = true; $('actions').hidden = false;
}

function subStatus(g, interactive) {
  if (g.result) return t('game.moves', { n: g.moves.length });
  if (g.v === 'ultimate') return g.next >= 0 && !g.mini[g.next] ? t('game.mustPlay') : t('game.anyBoard');
  if (g.v === 'fading' && profile.settings.hints && interactive && vanishing(g) >= 0) return t('game.vanishSoon');
  return '';
}

function setChip(id, name, avatar, sub, score) {
  const el = $(id);
  el.querySelector('.pname').textContent = name;
  el.querySelector('.psub').textContent = sub || '';
  el.querySelector('img').src = avatar;
  el.querySelector('.pmark').innerHTML = markSvg(id === 'p-x' ? 'X' : 'O');
  el.querySelector('.pscore').textContent = score === undefined || score === null ? '' : String(score);
}

// ================================================================ çevrim içi
async function goOnline(how, code) {
  if (G.env === 'offline') { toast(t('menu.onlineOnSite')); return; }
  online.pref = profile.settings.variant; online.rating = profile.rating;
  try {
    if (how === 'quick') await G.rooms.quickJoin({ mode: profile.settings.variant });
    else if (how === 'create') await G.rooms.create({ mode: profile.settings.variant, private: true, maxPlayers: 2 });
    else if (how === 'join') await G.rooms.join(code);
    else await G.rooms.openLobby();
  } catch (e) { if (e && e.code !== 'CANCELLED') toast(t('room.failed')); }
}

function enterOnline() {
  if (session && session.kind === 'online') { renderOnline(); return; }
  stopTimers();
  session = { kind: 'online', recordedRound: null, pending: null };
  $('result').hidden = true;
  online.start();
  showScreen('game'); renderOnline();
}

let lastOnlineSig = '';
function renderOnline() {
  const s = session; if (!s || s.kind !== 'online') return;
  const m = online.match;
  const myMark = online.myMark;
  let g = m && m.g ? m.g : createGame(online.variant);
  // host reddederse ya da yanıt gecikirse iyimser taş 2.5 sn sonra geri alınır
  if (s.pending && m && m.g && s.pending.moves.length > m.g.moves.length && !m.g.result && s.pending.v === m.g.v && Date.now() - s.pendingAt < 2500) g = s.pending; else s.pending = null;
  const interactive = Boolean(m && m.g && !m.g.result && myMark && g.turn === myMark && !s.pending);
  board.render(g, { interactive, myMark });

  // sesler: rakibin hamlesi ve küçük tahta
  const sig = m && m.g ? m.round + ':' + m.g.moves.length : '';
  if (m && m.g && sig !== lastOnlineSig && lastOnlineSig.split(':')[0] === String(m.round)) {
    const last = m.g.moves[m.g.moves.length - 1]; const idx = Array.isArray(last) ? last[0] : last;
    if (m.g.board[idx] && m.g.board[idx] !== myMark) (m.g.board[idx] === 'X' ? sfx.x : sfx.o)();
  }
  lastOnlineSig = sig;

  const xId = m && m.x; const oId = m && m.o;
  const ratingSub = (id) => { const r = online.ratingOf(id); return r ? t('player.rating') + ' ' + r : ''; };
  setChip('p-x', xId ? nameOf(xId) : t('room.waiting'), xId ? avatarOf(xId) : DEFAULT_AVATAR, xId ? ratingSub(xId) : '', m && xId ? (m.series[xId] || 0) : '');
  setChip('p-o', oId ? nameOf(oId) : '…', oId ? avatarOf(oId) : DEFAULT_AVATAR, oId ? ratingSub(oId) : '', m && oId ? (m.series[oId] || 0) : '');
  $('p-x').classList.toggle('turn', Boolean(m && m.g && !m.g.result && g.turn === 'X'));
  $('p-o').classList.toggle('turn', Boolean(m && m.g && !m.g.result && g.turn === 'O'));
  $('vs-label').textContent = variantName(online.variant);

  let status; let sub = '';
  if (!m || m.waiting || !m.g) status = t('room.waiting');
  else if (m.g.result) {
    const w = m.g.result.winner;
    status = w === 'draw' ? t('game.draw') : !myMark ? t('game.markWins', { mark: w }) : w === myMark ? t('game.win') : t('game.lose', { name: oppName() });
    const oppId = myMark === 'X' ? oId : xId;
    if (myMark && m.rematch && m.rematch[oppId] && !m.rematch[G.rooms.me]) sub = t('game.rematchAsked', { name: oppName() });
    else if (!oId || !xId || !G.rooms.players.some((p) => p.id === oppId)) sub = t('room.waiting');
  } else if (!myMark) status = t('room.spectating') + ' · ' + t('game.markTurn', { mark: g.turn });
  else {
    status = g.turn === myMark ? t('game.yourTurn') : t('game.theirTurn', { name: oppName() });
    const oppId = myMark === 'X' ? oId : xId;
    const oppPlayer = G.rooms.players.find((p) => p.id === oppId);
    if (oppPlayer && oppPlayer.connected === false) sub = t('room.oppDisconnected', { name: oppName() });
  }
  $('status').textContent = status;
  $('substatus').textContent = sub || (m && m.g ? subStatus(g, interactive) : '');

  $('btn-undo').hidden = true; $('btn-hint').hidden = true;
  $('btn-resign').hidden = !(m && m.g && !m.g.result && myMark);
  $('btn-menu').textContent = t('room.leave');
  $('actions').hidden = false; $('replay-bar').hidden = true; $('online-bar').hidden = false;
  $('room-code').textContent = G.rooms.code ? t('room.code', { code: G.rooms.code }) : '';
  renderRoomPlayers();
  const vp = $('variant-pick');
  vp.hidden = !(G.rooms.isHost && !online.variantLocked && (!m || !m.g || m.g.result || m.waiting));
  const rv = $('room-variant');
  if (!vp.hidden) { rv.innerHTML = VARIANT_IDS.map((v) => `<option value="${v}">${esc(variantName(v))}</option>`).join(''); rv.value = online.variant; }

  // sonuç
  if (m && m.g && m.g.result && s.recordedRound !== m.round) {
    s.recordedRound = m.round;
    if (myMark) {
      const w = m.g.result.winner;
      const outcome = w === 'draw' ? 'draw' : w === myMark ? 'win' : 'loss';
      const opp = myMark === 'X' ? oId : xId;
      const rec = recordResult(profile, { variant: m.variant, outcome, kind: 'online', assisted: false, game: m.g, myMark, oppRating: online.ratingOf(opp) });
      afterRecord(rec, s, outcome);
      storeReplay({ v: m.variant, moves: m.g.moves, first: m.g.first, x: nameOf(xId), o: nameOf(oId), w, kind: 'online' });
      presentResult(outcome, rec);
    } else presentResult('draw', null);
  } else if (m && m.g && !m.g.result) { $('result').hidden = true; clearTimeout(resultTimer); }
}

function renderRoomPlayers() {
  const wrap = $('room-players');
  if (!wrap) return;
  const players = G.rooms.players || [];
  const me = G.rooms.me;
  const hostId = G.rooms.hostId;
  wrap.innerHTML = players.map((p) => {
    const isMe = p.id === me;
    const isHost = p.id === hostId;
    const off = p.connected === false;
    const tags = [];
    if (isMe) tags.push(`<span class="room-tag">${esc(t('room.you'))}</span>`);
    if (isHost) tags.push(`<span class="room-tag">${esc(t('room.host'))}</span>`);
    if (p.spectator) tags.push(`<span class="room-tag">${esc(t('room.spectating'))}</span>`);
    if (off) tags.push(`<span class="room-tag off">${esc(t('room.disconnected'))}</span>`);
    const reportBtn = !isMe && G.rooms.report
      ? `<button class="textlink" type="button" data-report="${esc(p.id)}" aria-label="${esc(t('room.reportPlayer', { name: p.name || '?' }))}">${esc(t('room.report'))}</button>`
      : '';
    return `<li class="room-player${off ? ' off' : ''}"><span class="nm">${esc(p.name || '?')}</span>${tags.join('')}${reportBtn}</li>`;
  }).join('');
}

function showEmote({ from, e }) {
  const pop = $('emote-pop'); const span = document.createElement('span');
  span.textContent = t('emotes.' + e); pop.innerHTML = ''; pop.appendChild(span);
  if (from !== G.rooms.me) sfx.emote();
  setTimeout(() => { if (span.parentNode) span.remove(); }, 1700);
}

// ================================================================ tekrar izleme
function openReplay(entry, back) {
  stopTimers();
  session = { kind: 'replay', entry, step: entry.moves.length, back: back && back.kind !== 'replay' ? back : null, g: null };
  $('result').hidden = true; closeSheet();
  showScreen('game'); renderReplay();
  if (entry.moves.length) { replayStep(0); replayToggle(true); }
}
function replayStep(i) {
  const s = session; if (!s || s.kind !== 'replay') return;
  const n = s.entry.moves.length;
  const step = Math.max(0, Math.min(n, i));
  const forward = step === s.step + 1;
  s.step = step;
  try { s.g = replay(s.entry.v, s.entry.moves, s.entry.first || 'X', step); } catch (_) { s.g = createGame(s.entry.v); }
  if (forward && step > 0) { const mv = s.entry.moves[step - 1]; const idx = Array.isArray(mv) ? mv[0] : mv; (s.g.board[idx] === 'X' ? sfx.x : sfx.o)(); }
  if (step >= n) replayToggle(false);
  renderReplay(forward);
}
function replayToggle(force) {
  const s = session; if (!s || s.kind !== 'replay') return;
  const on = typeof force === 'boolean' ? force : !replayTimer;
  clearInterval(replayTimer); replayTimer = null;
  if (on) {
    if (s.step >= s.entry.moves.length) replayStep(0);
    replayTimer = setInterval(() => replayStep(session.step + 1), 750);
  }
  const b = $('rp-play'); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  const label = t(on ? 'replay.pause' : 'replay.play'); b.setAttribute('aria-label', label); b.title = label;
}
function renderReplay(animate) {
  const s = session; const e = s.entry;
  if (!s.g) s.g = replay(e.v, e.moves, e.first || 'X', s.step);
  board.render(s.g, { interactive: false, animate: Boolean(animate) });
  setChip('p-x', e.x || 'X', DEFAULT_AVATAR, '', ''); setChip('p-o', e.o || 'O', DEFAULT_AVATAR, '', '');
  $('p-x').classList.toggle('turn', !s.g.result && s.g.turn === 'X'); $('p-o').classList.toggle('turn', !s.g.result && s.g.turn === 'O');
  $('vs-label').textContent = variantName(e.v);
  $('status').textContent = t('replay.title') + (s.g.result ? ' · ' + t('replay.result.' + s.g.result.winner) : '');
  $('substatus').textContent = '';
  const n = e.moves.length;
  $('rp-range').max = String(n); $('rp-range').value = String(s.step);
  $('rp-step').textContent = t('replay.step', { i: s.step, n });
  $('replay-bar').hidden = false; $('online-bar').hidden = true;
  $('btn-undo').hidden = true; $('btn-hint').hidden = true; $('btn-resign').hidden = true;
  $('btn-menu').textContent = s.back ? t('replay.close') : t('game.menu');
}

// ================================================================ paneller
let sheetKind = null; let lbTab = 'wins'; let resetArmed = 0;
function wireSheet() {
  $('sheet-close').addEventListener('click', closeSheet);
  $('sheet-back').addEventListener('click', closeSheet);
  $('sheet-body').addEventListener('click', onSheetClick);
  $('sheet-body').addEventListener('input', (e) => { if (e.target.id === 'vol') { setting('volume', Number(e.target.value)); configureSound({ vol: profile.settings.volume }); } });
  $('sheet-body').addEventListener('change', (e) => { if (e.target.id === 'vol') sfx.x(); });
}
function closeSheet() {
  if ($('sheet').hidden) return;
  $('sheet').hidden = true; $('sheet-back').hidden = true; sheetKind = null;
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}
let lastFocus = null;
async function openSheet(kind) {
  if ($('sheet').hidden) lastFocus = document.activeElement;
  sheetKind = kind;
  $('sheet').hidden = false; $('sheet-back').hidden = false;
  const body = $('sheet-body'); const title = $('sheet-title');
  if (kind === 'howto') {
    title.textContent = t('howto.title');
    body.innerHTML = VARIANT_IDS.map((v) => `<h3>${picto(v)}${esc(variantName(v))}</h3><p>${esc(t('variants.' + v + '.rules', { n: VARIANTS.fading.maxMoves }))}</p>`).join('')
      + `<h3>${esc(t('menu.settings'))}</h3><p>${esc(t('howto.controls'))}</p><p>${esc(t('howto.rating'))}</p>`;
  } else if (kind === 'replays') {
    title.textContent = t('replay.title');
    body.innerHTML = replays.length ? '<ul class="list">' + replays.map((r, i) => `<li><span class="ach-ico">${picto(r.v)}</span><span class="grow"><b>${esc(t('replay.vs', { a: r.x, b: r.o }))}</b><small>${esc(variantName(r.v))}, ${esc(t('replay.result.' + (r.w || 'draw')))}, ${esc(G.i18n.date ? G.i18n.date(new Date(r.at)) : new Date(r.at).toLocaleDateString())}</small></span><button class="btn small" type="button" data-replay="${i}">${esc(t('replay.watch'))}</button></li>`).join('') + '</ul>'
      : `<p>${esc(t('replay.empty'))}</p>`;
  } else if (kind === 'achievements') {
    title.textContent = t('ach.title');
    const n = ACHIEVEMENTS.filter((id) => profile.unlocked[id]).length;
    body.innerHTML = `<p>${esc(t('ach.progress', { n, total: ACHIEVEMENTS.length }))}</p><ul class="list">` + ACHIEVEMENTS.map((id) => `<li class="${profile.unlocked[id] ? '' : 'locked'}"><span class="ach-ico">${STAR}</span><span class="grow"><b>${esc(t('ach.' + id + '.name'))}</b><small>${esc(t('ach.' + id + '.desc'))}</small></span></li>`).join('') + '</ul>';
  } else if (kind === 'leaderboard') {
    title.textContent = t('board.title');
    const tabs = ['wins', 'best-streak', 'rating'];
    body.innerHTML = `<div class="seg" role="tablist">${tabs.map((b) => `<button type="button" role="tab" data-lb="${b}" aria-selected="${b === lbTab}">${esc(t('board.' + b))}</button>`).join('')}</div><div id="lb-list"><p>${esc(t('loading'))}</p></div>`;
    const mine = lbTab === 'wins' ? profile.stats.wins : lbTab === 'best-streak' ? profile.stats.bestStreak : profile.rating;
    try {
      const res = await G.scores.top(lbTab, { limit: 20 });
      if (sheetKind !== 'leaderboard') return;
      const list = $('lb-list');
      if (res.local || !res.top) list.innerHTML = `<p>${esc(t('board.local', { score: G.i18n.number(mine) }))}</p>`;
      else if (!res.top.length) list.innerHTML = `<p>${esc(t('board.empty'))}</p>`;
      else list.innerHTML = '<ul class="list">' + res.top.map((r) => `<li class="${res.me && res.me.rank === r.rank ? 'me' : ''}"><span class="rank">${esc(t('board.rank', { n: r.rank }))}</span><img class="avatar sm" alt="" src="${esc(r.avatar || DEFAULT_AVATAR)}"><span class="grow"><b>${esc(r.name)}</b></span><span class="score">${esc(G.i18n.number(r.score))}</span></li>`).join('') + '</ul>'
        + (res.me && !res.top.some((r) => r.rank === res.me.rank) ? `<ul class="list"><li class="me"><span class="rank">${esc(t('board.rank', { n: res.me.rank }))}</span><span class="grow"><b>${esc(G.player.name || t('player.you'))}</b></span><span class="score">${esc(G.i18n.number(res.me.score))}</span></li></ul>` : '');
    } catch (_) { const list = $('lb-list'); if (list) list.innerHTML = `<p>${esc(t('board.local', { score: G.i18n.number(mine) }))}</p>`; }
  } else if (kind === 'settings') {
    title.textContent = t('settings.title');
    const st = profile.settings;
    body.innerHTML = `<h3 class="label">${esc(t('settings.theme'))}</h3><div class="themes" role="radiogroup">${THEMES.map((th) => `<button type="button" class="theme-btn" role="radio" data-theme-pick="${th}" aria-checked="${st.theme === th}"><span class="swatch" data-theme="${th}"><svg viewBox="0 0 64 28" aria-hidden="true"><path class="pic-x" d="M5 5 L23 23 M23 5 L5 23"/><circle class="pic-o" cx="49" cy="14" r="8.5"/></svg></span>${esc(t('settings.themes.' + th))}</button>`).join('')}</div>
      <div class="row"><span>${esc(t('settings.sound'))}</span><button type="button" class="switch" role="switch" data-toggle="sound" aria-checked="${st.sound}" aria-label="${esc(t('settings.sound'))}"></button></div>
      <div class="row"><label for="vol">${esc(t('settings.volume'))}</label><input type="range" class="vol" id="vol" min="0" max="1" step="0.05" value="${st.volume}"></div>
      <div class="row"><span>${esc(t('settings.hints'))}</span><button type="button" class="switch" role="switch" data-toggle="hints" aria-checked="${st.hints}" aria-label="${esc(t('settings.hints'))}"></button></div>
      <div class="row"><button class="btn" type="button" data-act="fullscreen">${esc(t('settings.fullscreen'))}</button><button class="btn danger-soft" type="button" data-act="reset">${esc(t('settings.reset'))}</button></div>`;
  }
  if (!$('sheet').contains(document.activeElement)) $('sheet-close').focus();
}

function onSheetClick(e) {
  const r = e.target.closest('[data-replay]'); if (r) { openReplay(replays[Number(r.dataset.replay)], null); return; }
  const lb = e.target.closest('[data-lb]'); if (lb) { lbTab = lb.dataset.lb; openSheet('leaderboard'); return; }
  const th = e.target.closest('[data-theme-pick]'); if (th) { setting('theme', th.dataset.themePick); applyTheme(); openSheet('settings'); sfx.tap(); return; }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { const k = tg.dataset.toggle; setting(k, !profile.settings[k]); tg.setAttribute('aria-checked', String(profile.settings[k])); if (k === 'sound') { configureSound({ on: profile.settings.sound }); renderSoundBtn(); } if (session) renderGame(); sfx.tap(); return; }
  const act = e.target.closest('[data-act]');
  if (act && act.dataset.act === 'fullscreen') G.ui.fullscreen(!document.fullscreenElement).catch(() => {});
  if (act && act.dataset.act === 'reset') {
    if (Date.now() - resetArmed > 3000) { resetArmed = Date.now(); toast(t('settings.resetConfirm')); return; }
    resetArmed = 0;
    const keep = profile.settings; profile = emptyProfile(); profile.settings = keep; saveProfile(); renderMe(); toast(t('settings.resetDone'));
  }
}
