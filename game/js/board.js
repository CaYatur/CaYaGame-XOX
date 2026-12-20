/*
 * Tahta çizimi: düğmelerden oluşan ızgara + SVG taşlar + kazanma çizgisi katmanı.
 * Klasik/kaybolan/büyük/beşli için tek ızgara, Süper XOX için 3x3 küçük tahta.
 * Klavye: oklar kareler arasında gezer, Enter/Boşluk taş koyar, 1-9 klasik kipte doğrudan.
 */
import { isLegal, vanishing, legalMoves } from './engine/rules.js';

const SVG_X = '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="s1" pathLength="1" d="M26 26 L74 74"/><path class="s2" pathLength="1" d="M74 26 L26 74"/></svg>';
const SVG_O = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle pathLength="1" cx="50" cy="50" r="25"/></svg>';
export const markSvg = (m) => (m === 'X' ? SVG_X : m === 'O' ? SVG_O : '');

/** Süper XOX'ta hücre <-> 9x9 ızgara konumu. */
export function ultToGrid(idx) { const b = Math.floor(idx / 9); const s = idx % 9; return [Math.floor(b / 3) * 3 + Math.floor(s / 3), (b % 3) * 3 + (s % 3)]; }
export function gridToUlt(r, c) { return (Math.floor(r / 3) * 3 + Math.floor(c / 3)) * 9 + (r % 3) * 3 + (c % 3); }

export class BoardView {
  constructor(root, { onPlay = () => {}, label = (i) => String(i + 1) } = {}) {
    this.root = root; this.onPlay = onPlay; this.label = label;
    this.v = null; this.cells = []; this.marks = []; this.focus = 0; this.g = null;
    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.drawLine(false)) : null;
    root.addEventListener('keydown', (e) => this.key(e));
  }

  build(g) {
    this.v = g.v; this.size = g.v === 'ultimate' ? 9 : g.size;
    this.root.innerHTML = '';
    this.root.className = 'board v-' + g.v;
    this.root.style.setProperty('--n', String(this.size));
    this.root.setAttribute('role', 'grid');
    this.cells = new Array(g.board.length); this.marks = new Array(g.board.length).fill(null);
    const mkCell = (idx) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cell'; b.tabIndex = -1; b.dataset.i = String(idx);
      b.setAttribute('role', 'gridcell');
      b.innerHTML = '<span class="mark"></span><span class="ghost"></span>';
      b.addEventListener('click', () => { this.focus = idx; this.onPlay(idx); });
      this.cells[idx] = b; return b;
    };
    if (g.v === 'ultimate') {
      this.minis = [];
      for (let bi = 0; bi < 9; bi++) {
        const mini = document.createElement('div'); mini.className = 'mini'; mini.dataset.b = String(bi);
        for (let s = 0; s < 9; s++) mini.appendChild(mkCell(bi * 9 + s));
        const big = document.createElement('div'); big.className = 'mini-mark'; mini.appendChild(big);
        this.minis.push(mini); this.root.appendChild(mini);
      }
    } else {
      this.minis = null;
      for (let i = 0; i < g.board.length; i++) this.root.appendChild(mkCell(i));
    }
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'winline'); this.svg.setAttribute('aria-hidden', 'true');
    this.root.appendChild(this.svg);
    this.focus = g.v === 'ultimate' ? 40 : Math.floor(g.board.length / 2);
    if (this.ro) { this.ro.disconnect(); this.ro.observe(this.root); }
  }

  /**
   * @param {object} g oyun durumu
   * @param {object} o { interactive, myMark, hint, animate, ghost }
   */
  render(g, o = {}) {
    if (!g) return;
    if (this.v !== g.v || this.cells.length !== g.board.length) this.build(g);
    const prev = this.g; this.g = g; this.opts = o;
    const legal = o.interactive ? new Set(legalMoves(g)) : new Set();
    const vanish = !g.result ? vanishing(g) : -1;
    const lastMv = g.moves.length ? g.moves[g.moves.length - 1] : null;
    const last = Array.isArray(lastMv) ? lastMv[0] : lastMv;
    const winSet = new Set(g.result && !g.result.big ? g.result.line : []);
    for (let i = 0; i < g.board.length; i++) {
      const c = this.cells[i]; const m = g.board[i];
      if (this.marks[i] !== m) {
        const span = c.firstChild;
        if (m) { span.innerHTML = markSvg(m); span.className = 'mark m-' + m.toLowerCase() + (o.animate === false ? '' : ' new'); }
        else if (this.marks[i] && o.animate !== false) { span.className = span.className.replace(' new', '') + ' gone'; setTimeout(() => { if (!this.g.board[i]) { span.innerHTML = ''; span.className = 'mark'; } }, 320); }
        else { span.innerHTML = ''; span.className = 'mark'; }
        this.marks[i] = m;
      }
      c.classList.toggle('legal', legal.has(i));
      c.classList.toggle('last', i === last);
      c.classList.toggle('win', winSet.has(i));
      c.classList.toggle('vanish', i === vanish);
      c.classList.toggle('hint', o.hint === i);
      c.setAttribute('aria-disabled', legal.has(i) ? 'false' : 'true');
      c.setAttribute('aria-label', this.label(i, m));
      if (o.interactive && o.myMark && legal.has(i)) c.lastChild.innerHTML = markSvg(o.myMark), c.lastChild.className = 'ghost m-' + o.myMark.toLowerCase();
      else if (c.lastChild.innerHTML) c.lastChild.innerHTML = '';
    }
    if (this.minis) {
      const active = new Set(o.interactive ? [...legal].map((i) => Math.floor(i / 9)) : []);
      const bigWin = new Set(g.result && g.result.big ? g.result.line : []);
      this.minis.forEach((mini, b) => {
        const st = g.mini[b];
        mini.classList.toggle('active', active.has(b));
        mini.classList.toggle('next', !g.result && g.next === b);
        mini.classList.toggle('won', Boolean(st && st !== 'draw'));
        mini.classList.toggle('drawn', st === 'draw');
        mini.classList.toggle('win', bigWin.has(b));
        const mm = mini.lastChild;
        const want = st && st !== 'draw' ? st : '';
        if (mm.dataset.m !== want) { mm.dataset.m = want; mm.innerHTML = markSvg(want); mm.className = 'mini-mark' + (want ? ' m-' + want.toLowerCase() + (o.animate === false ? '' : ' new') : ''); }
      });
    }
    this.root.classList.toggle('done', Boolean(g.result));
    this.root.classList.toggle('my-turn', Boolean(o.interactive));
    const lineChanged = !prev || !prev.result !== !g.result || (prev.result && g.result && prev.result.line.join() !== g.result.line.join());
    if (lineChanged) this.drawLine(o.animate !== false);
    this.syncTabStop();
  }

  center(el) {
    const r = el.getBoundingClientRect(); const b = this.root.getBoundingClientRect();
    return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2];
  }

  drawLine(animate) {
    const g = this.g; if (!g || !this.svg) return;
    const b = this.root.getBoundingClientRect();
    this.svg.setAttribute('viewBox', `0 0 ${Math.max(1, b.width)} ${Math.max(1, b.height)}`);
    this.svg.innerHTML = '';
    if (!g.result || !g.result.line.length) return;
    const els = g.result.big ? g.result.line.map((i) => this.minis[i]) : g.result.line.map((i) => this.cells[i]);
    const [x1, y1] = this.center(els[0]); const [x2, y2] = this.center(els[els.length - 1]);
    // çizgiyi uçlardan biraz taşır
    const dx = x2 - x1; const dy = y2 - y1; const len = Math.hypot(dx, dy) || 1;
    const ext = (g.result.big ? 0.32 : 0.36) * (els[0].getBoundingClientRect().width);
    const ax = x1 - (dx / len) * ext; const ay = y1 - (dy / len) * ext; const bx = x2 + (dx / len) * ext; const by = y2 + (dy / len) * ext;
    const cls = 'line m-' + g.result.winner.toLowerCase() + (animate ? ' new' : '');
    this.svg.innerHTML = `<line class="${cls} glow" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" pathLength="1"/><line class="${cls}" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" pathLength="1"/>`;
  }

  // ------------------------------------------------------------ klavye
  pos(i) { return this.v === 'ultimate' ? ultToGrid(i) : [Math.floor(i / this.size), i % this.size]; }
  idx(r, c) { return this.v === 'ultimate' ? gridToUlt(r, c) : r * this.size + c; }
  syncTabStop() {
    if (!this.cells.length) return;
    const g = this.g;
    if (g && !isLegal(g, this.focus) && this.opts && this.opts.interactive) {
      const lm = legalMoves(g); if (lm.length && !this.root.contains(document.activeElement)) this.focus = lm[Math.floor(lm.length / 2)];
    }
    this.cells.forEach((c, i) => { c.tabIndex = i === this.focus ? 0 : -1; });
  }
  key(e) {
    const k = e.key;
    let [r, c] = this.pos(this.focus);
    const n = this.size;
    if (k === 'ArrowUp') r = (r + n - 1) % n; else if (k === 'ArrowDown') r = (r + 1) % n;
    else if (k === 'ArrowLeft') c = (c + n - 1) % n; else if (k === 'ArrowRight') c = (c + 1) % n;
    else if (k === 'Home') { c = 0; } else if (k === 'End') { c = n - 1; }
    else if (/^[1-9]$/.test(k) && this.v !== 'ultimate' && n === 3) { e.preventDefault(); this.focus = Number(k) - 1; this.onPlay(this.focus); return; }
    else return;
    e.preventDefault();
    this.focus = this.idx(r, c);
    this.syncTabStop();
    this.cells[this.focus].focus();
  }
  focusBoard() { const c = this.cells[this.focus]; if (c) c.focus({ preventScroll: true }); }
}
