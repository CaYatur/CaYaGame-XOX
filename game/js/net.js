/*
 * Çevrim içi maç: host yetkili model (CaYaGame SDK odaları).
 * Oyuncular hamlelerini host'a yollar; host kural motoruyla denetler ve odadaki "match" durumunu yazar.
 * Host ayrılırsa SDK host'luğu sıradakine verir; durum odada olduğu için maç kaldığı yerden sürer.
 */
import { VARIANT_IDS, createGame, applyMove, other } from './engine/rules.js';

export const EMOTES = { gg: 'GG', clap: '👏', wow: '😮', fire: '🔥', think: '🤔', oops: '😅' };

/** Oturan iki oyuncu: izleyici olmayanlardan ilk ikisi (odaya giriş sırasıyla). */
export function seated(players) {
  return players.filter((p) => !p.spectator).slice(0, 2);
}

/** Yeni el. Önceki elde O olan bu elde X olur (ilk hamle sırası değişir). */
export function newRound(prev, players, variant) {
  const v = VARIANT_IDS.includes(variant) ? variant : (prev && prev.variant) || 'classic';
  const base = {
    variant: v,
    round: (prev ? prev.round : 0) + 1,
    series: prev ? { ...prev.series } : {},
    draws: prev ? prev.draws : 0,
    rematch: {},
  };
  const seats = seated(players);
  if (seats.length < 2) return { ...base, waiting: true, x: seats[0] ? seats[0].id : null, o: null, g: null, names: {} };
  const ids = seats.map((p) => p.id);
  let x = ids[0]; let o = ids[1];
  if (prev && prev.x && prev.o && ids.includes(prev.x) && ids.includes(prev.o)) { x = prev.o; o = prev.x; }
  const names = {}; seats.forEach((p) => { names[p.id] = p.name || '?'; });
  return { ...base, waiting: false, x, o, g: createGame(v, 'X'), names };
}

function finish(m, g) {
  const next = { ...m, g };
  if (g.result) {
    next.series = { ...m.series };
    if (g.result.winner === 'draw') next.draws = (m.draws || 0) + 1;
    else { const id = g.result.winner === 'X' ? m.x : m.o; next.series[id] = (next.series[id] || 0) + 1; }
  }
  return next;
}

/**
 * Host'un bir oyuncu isteğini işlemesi. Geçersiz istekte null döner (durum değişmez).
 * msg: { t: 'move', idx, round } | { t: 'rematch' } | { t: 'resign' }
 */
export function reduce(m, msg, from, players) {
  if (!m || !msg || typeof msg !== 'object') return null;
  const mark = from === m.x ? 'X' : from === m.o ? 'O' : null;
  if (!mark) return null;
  if (msg.t === 'move') {
    if (!m.g || m.g.result || m.g.turn !== mark) return null;
    if (msg.round !== undefined && msg.round !== m.round) return null;
    const g = applyMove(m.g, msg.idx);
    return g ? finish(m, g) : null;
  }
  if (msg.t === 'resign') {
    if (!m.g || m.g.result) return null;
    const g = { ...m.g, result: { winner: other(mark), line: [], resigned: mark } };
    return finish(m, g);
  }
  if (msg.t === 'rematch') {
    if (!m.g || !m.g.result) return null;
    const rematch = { ...m.rematch, [from]: true };
    if (rematch[m.x] && rematch[m.o]) return newRound(m, players, m.variant);
    return { ...m, rematch };
  }
  return null;
}

/** Oturan oyunculardan biri ayrıldı: süren el kalan oyuncunun olur. Sonra yeni oyuncu beklenir. */
export function onLeave(m, leftId) {
  if (!m || (leftId !== m.x && leftId !== m.o) || !m.g || m.g.result) return null;
  const mark = leftId === m.x ? 'X' : 'O';
  return finish(m, { ...m.g, result: { winner: other(mark), line: [], abandoned: mark } });
}

/**
 * Host'un oda durumunu oyunculara göre düzeltmesi (yeni oyuncu, ayrılan oyuncu, host değişimi).
 * Değişiklik yoksa null döner.
 */
export function hostSync(m, players, variant) {
  const ids = players.map((p) => p.id);
  if (!m) return newRound(null, players, variant);
  // ayrılan oturan oyuncu: süren el biter
  for (const id of [m.x, m.o]) {
    if (id && !ids.includes(id)) { const ended = onLeave(m, id); if (ended) return ended; }
  }
  const seats = seated(players).map((p) => p.id);
  const seatedOk = m.x && m.o && seats.includes(m.x) && seats.includes(m.o);
  if (seatedOk) return null;
  if (seats.length >= 2) return newRound(m.waiting ? { ...m, x: null, o: null } : m, players, variant);
  if (m.waiting) {
    const x = seats[0] || null;
    return x !== m.x ? { ...m, x } : null;
  }
  return null; // biten el ekranda kalır; rakip beklenir
}

/**
 * Oda bağlantısı. `G` = CaYaGame. Olaylar: onChange(match), onEmote({from, e}), onToast(key, vars).
 */
export class OnlineMatch {
  constructor(G, { variant = 'classic', rating = 1000, disconnectGraceMs = 20000, onChange = () => {}, onEmote = () => {}, onToast = () => {} } = {}) {
    this.G = G; this.pref = variant; this.rating = rating;
    this.disconnectGraceMs = disconnectGraceMs;
    this.onChange = onChange; this.onEmote = onEmote; this.onToast = onToast;
    this.offs = [];
    this.disconnected = new Set();
    this.disconnectTimers = new Map();
    const on = (ev, fn) => this.offs.push(G.on(ev, fn));
    on('message', (e) => this.message(e));
    on('state', (e) => { if (e.key === 'match' || e.key.startsWith('players.')) this.onChange(this.match); });
    on('player-join', (p) => this.onPlayerUpdate(p, 'join'));
    on('player-update', (p) => this.onPlayerUpdate(p, 'update'));
    on('player-leave', (p) => this.leave(p));
    on('host', (hostId) => this.onHost(hostId));
    on('room', () => this.start());
    on('start', () => this.sync('start'));
    on('resume', () => this.resync());
    on('visibility', (d) => { if (d && !d.hidden) this.resync(); });
    on('net', (d) => { if (!d || d.online !== false) this.resync(); });
  }

  get match() { return this.G.rooms.state.match || null; }
  get me() { return this.G.rooms.me; }
  get myMark() { const m = this.match; if (!m) return null; return m.x === this.me ? 'X' : m.o === this.me ? 'O' : null; }
  /** Odanın kipi: lobi kipi seçtiyse o, yoksa host'un tercihi. */
  get variant() {
    const info = this.G.rooms.info;
    if (info && VARIANT_IDS.includes(info.mode)) return info.mode;
    const m = this.match; return m ? m.variant : this.pref;
  }
  get variantLocked() { const info = this.G.rooms.info; return Boolean(info && VARIANT_IDS.includes(info.mode)); }

  start() {
    this.clearDisconnectTimers();
    this.disconnected.clear();
    this.G.rooms.setMyState('rating', this.rating).catch(() => {});
    this.sync('room');
    this.onChange(this.match);
    // Odaya sonradan giren, host'tan durumu yeniden ister (ilk durum yolda kaybolmuş olabilir).
    clearTimeout(this.askTimer);
    const ask = (n) => {
      if (!this.G.rooms.inRoom || this.G.rooms.isHost || (this.match && this.match.g) || n > 4) return;
      this.G.rooms.send({ t: 'hello' }, { to: 'host' }).catch(() => {});
      this.askTimer = setTimeout(() => ask(n + 1), 700);
    };
    this.askTimer = setTimeout(() => ask(0), 450);
  }

  /** Sekme dönüşü / yeniden bağlanma: mevcut durum eski kalmış olabileceği için host'tan taze durum ister. */
  resync() {
    if (!this.G.rooms.inRoom) return;
    this.G.rooms.setMyState('rating', this.rating).catch(() => {});
    if (this.G.rooms.isHost) {
      const next = hostSync(this.match, this.G.rooms.players, this.variant);
      if (next) this.write(next);
      else if (this.match) this.write(this.match);
    } else {
      this.G.rooms.send({ t: 'hello' }, { to: 'host' }).catch(() => {});
    }
    this.onChange(this.match);
  }

  onPlayerUpdate(p, kind) {
    if (p && p.id) {
      if (p.connected === false) {
        if (!this.disconnected.has(p.id)) {
          this.disconnected.add(p.id);
          if (p.id !== this.me) this.onToast('room.disconnectedToast', { name: p.name || '?' });
        }
        this.armDisconnectTimer(p.id);
      } else {
        const wasOff = this.disconnected.has(p.id);
        this.clearDisconnectTimer(p.id);
        this.disconnected.delete(p.id);
        if (wasOff && p.id !== this.me) {
          this.onToast('room.reconnected', { name: p.name || '?' });
          if (this.G.rooms.isHost && this.match) this.write(this.match);
        }
      }
    }
    this.sync(kind);
  }

  armDisconnectTimer(playerId) {
    if (!this.G.rooms.isHost || !playerId || this.disconnectTimers.has(playerId)) return;
    const t = setTimeout(() => {
      this.disconnectTimers.delete(playerId);
      if (!this.G.rooms.inRoom || !this.G.rooms.isHost) return;
      const cur = this.G.rooms.players.find((x) => x.id === playerId);
      if (cur && cur.connected !== false) return;
      const ended = onLeave(this.match, playerId);
      if (ended) this.write(ended);
    }, this.disconnectGraceMs);
    this.disconnectTimers.set(playerId, t);
  }

  clearDisconnectTimer(playerId) {
    const t = this.disconnectTimers.get(playerId);
    if (t) { clearTimeout(t); this.disconnectTimers.delete(playerId); }
  }

  clearDisconnectTimers() {
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    this.disconnectTimers.clear();
  }

  onHost(hostId) {
    if (!this.G.rooms.inRoom) return;
    if (this.G.rooms.isHost) {
      const next = hostSync(this.match, this.G.rooms.players, this.variant);
      if (next) this.write(next);
      else if (this.match) this.write(this.match);
      for (const p of this.G.rooms.players) {
        if (p.connected === false) this.armDisconnectTimer(p.id);
      }
    } else {
      this.clearDisconnectTimers();
      this.G.rooms.send({ t: 'hello' }, { to: 'host' }).catch(() => {});
    }
    const hp = this.G.rooms.players.find((x) => x.id === hostId);
    if (hp) this.onToast('room.hostChanged', { name: hp.name || '?' });
    this.onChange(this.match);
  }

  ratingOf(id) {
    const v = this.G.rooms.state['players.' + id + '.rating'];
    return Number.isFinite(v) ? v : null;
  }

  sync() {
    const G = this.G;
    if (!G.rooms.inRoom) return;
    if (G.rooms.isHost) {
      const next = hostSync(this.match, G.rooms.players, this.variant);
      if (next) this.write(next);
    }
    this.onChange(this.match);
    this.syncStarted();
  }

  leave(p) {
    if (p && p.id) {
      this.clearDisconnectTimer(p.id);
      this.disconnected.delete(p.id);
    }
    if (this.G.rooms.isHost) this.sync();
    this.onToast('room.left', { name: (p && p.name) || '?' });
    this.onChange(this.match);
  }

  write(m) { const r = this.G.rooms.setState('match', m).catch(() => {}); this.syncStarted(m); return r; }

  /**
   * Oda özelliği "started": site "Açık odalar" listesi buna göre Bekliyor / Oyunda ayırır.
   * İki oyuncu oturup el başladıysa (ya da biten el ekrandayken iki oyuncu hâlâ odadaysa) true;
   * rakip bekleniyorsa false. Yalnız değişince yazılır.
   */
  syncStarted(m = this.match) {
    const G = this.G;
    if (!G.rooms.inRoom || !G.rooms.isHost || typeof G.rooms.setProps !== 'function') return;
    const playing = Boolean(m && !m.waiting && m.g && seated(G.rooms.players).length >= 2);
    if (this.startedProp === playing) return;
    this.startedProp = playing;
    try { const pr = G.rooms.setProps({ started: playing }); if (pr && pr.catch) pr.catch(() => {}); } catch (_) { /* */ }
  }

  message({ from, data }) {
    if (!data || typeof data !== 'object') return;
    if (data.t === 'emote' && EMOTES[data.e]) { this.onEmote({ from, e: data.e }); return; }
    if (!this.G.rooms.isHost) return;
    if (data.t === 'hello') {
      const m = this.match;
      if (m) this.write(m); else this.sync();
      this.G.rooms.setMyState('rating', this.rating).catch(() => {});
      return;
    }
    const next = reduce(this.match, data, from, this.G.rooms.players);
    if (next) this.write(next);
  }

  /** Oyuncunun kendi isteği: host ise doğrudan uygular, değilse host'a yollar. */
  request(msg) {
    if (this.G.rooms.isHost) {
      const next = reduce(this.match, msg, this.me, this.G.rooms.players);
      if (next) { this.write(next); return true; }
      return false;
    }
    this.G.rooms.send(msg, { to: 'host' }).catch(() => {});
    return true;
  }

  move(idx) { const m = this.match; return this.request({ t: 'move', idx, round: m && m.round }); }
  rematch() { return this.request({ t: 'rematch' }); }
  resign() { return this.request({ t: 'resign' }); }
  emote(e) { if (!EMOTES[e]) return; this.G.rooms.send({ t: 'emote', e }, { to: 'others' }).catch(() => {}); this.onEmote({ from: this.me, e }); }

  /** Yalnız host, el aralarında ve lobi kipi seçmediyse: kipi değiştirir. */
  setVariant(v) {
    if (!this.G.rooms.isHost || this.variantLocked || !VARIANT_IDS.includes(v)) return false;
    const m = this.match;
    if (m && m.g && !m.g.result) return false;
    this.pref = v;
    this.write(newRound(m ? { ...m, round: m.round, x: m.o, o: m.x } : null, this.G.rooms.players, v));
    return true;
  }

  dispose() { clearTimeout(this.askTimer); this.clearDisconnectTimers(); this.offs.forEach((f) => f()); this.offs = []; }
}
