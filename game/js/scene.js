/*
 * Menü sahnesi: masadaki tahta kendi kendine oynar. Seçili kipin tahtası kurulur, taşlar iner,
 * kazanan dizi zıplar, tahta toplanır ve yeni el başlar.
 */
import { createGame, applyMove, legalMoves } from './engine/rules.js';
import { chooseMove } from './engine/ai.js';
import { ultToGrid } from './board.js';
import { Iso, rrect, ease, loop, region } from './iso.js';
import { reducedMotion } from './fx.js';

const U = [1, 0, 0]; const V = [0, 1, 0]; const N = [0, 0, 1];
const xPath = () => { const p = new Path2D(); for (const a of [45, -45]) { const q = new Path2D(); q.roundRect(-0.43, -0.115, 0.86, 0.23, 0.03); p.addPath(q, new DOMMatrix().rotate(a)); } return p; };
const oPath = () => { const p = new Path2D(); p.arc(0, 0, 0.345, 0, 7); p.closePath(); p.moveTo(0.135, 0); p.arc(0, 0, 0.135, 0, -7, true); p.closePath(); return p; };
let X_PATH; let O_PATH;

export class MenuScene {
  constructor(canvas) {
    X_PATH = xPath(); O_PATH = oPath();
    this.cv = canvas; this.iso = new Iso(canvas); this.v = 'classic';
    this.loop = loop(canvas, (now, dt) => this.draw(now, dt), reducedMotion);
    window.addEventListener('resize', () => { if (!this.loop.running && this.shown) this.loop.once(); });
    this.theme(); this.reset();
  }
  theme() { const cs = getComputedStyle(document.documentElement); const g = (n) => cs.getPropertyValue(n).trim(); this.col = { table: g('--table'), frame: g('--frame'), frame2: g('--frame2'), cell: g('--cell'), cell2: g('--cell2'), win: g('--cell-win'), x: g('--x'), x2: g('--x2'), o: g('--o'), o2: g('--o2') }; if (this.shown && !this.loop.running) this.loop.once(); }
  mode(v) { if (this.v === v && this.g) return; this.v = v; this.reset(); if (this.shown && !this.loop.running) this.loop.once(); }
  show(on) { this.shown = on; this.cv.hidden = !on; if (on) this.loop.start(); else this.loop.stop(); }

  reset() {
    const v = this.v; this.g = createGame(v, Math.random() < 0.5 ? 'X' : 'O'); this.pieces = new Map(); this.t = 0; this.wait = 0.7; this.end = 0; this.rise = 0;
    const n = v === 'ultimate' ? 9 : this.g.size; this.n = n;
    const size = 3.36; const pad = 0.1; const gap = n === 3 ? 0.075 : n === 7 ? 0.035 : 0.018; const big = v === 'ultimate' ? 0.1 : 0;
    const cs = (size - 2 * pad - (n - 1) * gap - 2 * big) / n; this.cs = cs; this.size = size;
    this.at = (i) => { const [r, c] = v === 'ultimate' ? ultToGrid(i) : [Math.floor(i / n), i % n]; const f = (k) => -size / 2 + pad + cs / 2 + k * (cs + gap) + (big ? Math.floor(k / 3) * big : 0); return [f(c), f(r)]; };
    this.cell = rrect(cs, cs, cs * 0.07); this.frame = rrect(size, size, 0.07);
    // Sahne boş açılmasın: ilk hamleler hazır gelir.
    const pre = { classic: 4, fading: 5, big: 10, five: 16, ultimate: 18 }[v] || 4;
    for (let i = 0; i < pre && !this.g.result; i++) this.move(true);
    if (this.g.result && !this.tried) { this.tried = true; this.reset(); this.tried = false; }
  }
  move(now) {
    const g = this.g; let i;
    if (g.moves.length < 1) { const l = legalMoves(g); i = l[Math.floor(l.length / 2)]; } else i = chooseMove(g, this.v === 'classic' || this.v === 'fading' ? 'normal' : 'easy');
    const next = applyMove(g, i) || g; this.g = next;
    this.pieces.set(i, { m: g.turn, t: now ? 9 : 0, out: -1 });
    for (const [k, p] of this.pieces) if (!next.board[k] && p.out < 0) p.out = 0;
    if (next.result) this.end = 0.001;
  }

  step(dt) {
    for (const [k, p] of this.pieces) { p.t += dt; if (p.out >= 0) { p.out += dt; if (p.out > 0.45) this.pieces.delete(k); } }
    if (this.end) { this.end += dt; if (this.end > 3.4 && !this.clear) { this.clear = true; let d = 0; for (const p of this.pieces.values()) { p.out = -0.001 - d; p.wait = d; d += 0.5 / this.pieces.size; } } if (this.clear) { for (const p of this.pieces.values()) if (p.out < 0) { p.wait -= dt; p.out = p.wait <= 0 ? 0 : -0.001; } if (!this.pieces.size) { this.clear = false; this.reset2(); } } return; }
    this.wait -= dt; if (this.wait <= 0) { this.move(false); this.wait = this.n === 3 ? 1.15 : 0.8; }
  }
  reset2() { this.g = createGame(this.v, 'X'); this.end = 0; this.wait = 0.5; }

  piece(m, x, y, z, k, rot = 0) {
    const I = this.iso; const c = Math.cos(rot) * k; const s = Math.sin(rot) * k; const path = m === 'X' ? X_PATH : O_PATH;
    const u = [c, s, 0]; const v = [-s, c, 0]; const h = 0.17 * k;
    I.shadow(path, [x, y, z + h], u, v, 0.1, z > 0.5 ? 0.16 : 0.28); I.solid(path, [x, y, z], u, v, N, h, m === 'X' ? this.col.x : this.col.o, m === 'X' ? this.col.x2 : this.col.o2);
  }

  draw(now, dt) {
    if (dt) this.step(dt);
    const I = this.iso; const C = this.col; I.resize(); const R = region(I.w, I.h);
    I.s = R.phone ? R.w * 0.27 : Math.min(R.w * 0.262, R.h * 0.252) * (R.h < 520 ? 1.12 : 1);
    I.ox = R.x + Math.sin(now * 0.22) * 5 + (R.phone ? 0 : I.s * 0.02); I.oy = R.y + Math.cos(now * 0.17) * 5 + I.s * 0.05; I.clear(C.table);
    // tahta
    I.shadow(this.frame, [0, 0, 0.24], U, V, 0, 0.24); I.solid(this.frame, [0, 0, 0], U, V, N, 0.1, C.frame, C.frame2);
    const win = new Set(this.g.result && !this.g.result.big ? this.g.result.line : []); const bw = new Set(this.g.result && this.g.result.big ? this.g.result.line : []);
    const n = this.g.board.length; const hot = Math.min(1, Math.max(0, (this.end - 0.35) * 4));
    for (let i = 0; i < n; i++) { const [x, y] = this.at(i); const w = hot && !this.clear && (win.has(i) || bw.has(Math.floor(i / 9))); I.fill(this.cell, [x, y, 0.1], U, V, w ? C.win : C.cell); }
    // kenardaki yedek taşlar
    const e = this.size / 2;
    for (let i = 0; i < 4; i++) this.piece('O', e + 0.72, -e + 0.62, i * 0.17, 1, i);
    this.piece('X', e + 0.66, 0.35, 0, 1, 0.35); this.piece('O', e + 0.95, 1.5, 0, 1); this.piece('X', -e + 0.5, e + 0.68, 0, 1, 0.2); this.piece('X', -e + 0.62, e + 0.72, 0.17, 1, 0.75); this.piece('O', 0.75, e + 0.78, 0, 1);
    this.piece('X', -0.5, -e - 0.72, 0, 1, 0.5); this.piece('O', -e - 0.75, -0.4, 0, 1);
    // oynanan taşlar, arkadan öne
    const list = [...this.pieces].map(([i, p]) => ({ i, p, at: this.at(i) })).sort((a, b) => a.at[1] + a.at[0] * 0.2 - b.at[1] - b.at[0] * 0.2);
    for (const { i, p, at } of list) {
      let z = 0.1; let k = this.cs * 1;
      if (p.t < 0.32) z += (1 - ease(p.t / 0.32)) * 1.1; else if (p.t < 0.46) z += Math.sin(((p.t - 0.32) / 0.14) * Math.PI) * 0.035;
      if (win.has(i) && this.end) { const d = this.end - 0.45 - this.g.result.line.indexOf(i) * 0.09; if (d > 0 && d < 0.42) z += Math.sin((d / 0.42) * Math.PI) * 0.34; }
      if (p.out >= 0) { const q = p.out / 0.45; k *= 1 - q * q; z += q * 0.3; }
      if (k > 0.004) this.piece(p.m, at[0], at[1], z, k);
    }
  }
}
