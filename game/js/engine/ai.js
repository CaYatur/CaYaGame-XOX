/*
 * Yapay zekâ rakip. Dört düzey: easy, normal, hard, expert.
 *   classic   tam minimax (expert hiç kaybetmez)
 *   fading    derinliği sınırlı negamax + alfa-beta
 *   big/five  dizi (pencere) puanlaması + sınırlı alfa-beta
 *   ultimate  Monte Carlo ağaç araması (UCT)
 * Tüm işlevler saftır; rastgelelik `rng` ile verilir (testlerde sabitlenir).
 */
import { VARIANTS, LINES3, applyMove, legalMoves, other, runThrough, winner3 } from './rules.js';

export const LEVELS = ['easy', 'normal', 'hard', 'expert'];
/** Puan (rating) hesabında yapay zekânın gücü. */
export const LEVEL_RATING = { easy: 700, normal: 1000, hard: 1300, expert: 1600 };

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

/** Herhangi bir kipte hemen kazandıran hamle (yoksa -1). */
export function winningMove(g, mark = g.turn) {
  const probe = { ...g, turn: mark };
  for (const mv of legalMoves(probe)) {
    const n = applyMove(probe, mv);
    if (n && n.result && n.result.winner === mark) return mv;
  }
  return -1;
}

export function chooseMove(g, level = 'normal', rng = Math.random) {
  const moves = legalMoves(g);
  if (!moves.length) return -1;
  if (moves.length === 1) return moves[0];
  switch (g.v) {
    case 'classic': return classicMove(g, level, rng, moves);
    case 'fading': return fadingMove(g, level, rng, moves);
    case 'ultimate': return ultimateMove(g, level, rng, moves);
    default: return gomokuMove(g, level, rng, moves);
  }
}

// ---------------------------------------------------------------- classic
const memo = new Map();
function minimax(board, turn, me) {
  const key = board.map((x) => x || '.').join('') + turn + me;
  if (memo.has(key)) return memo.get(key);
  let res;
  const w = winner3(board);
  if (w) res = w.mark === me ? 10 : -10;
  else if (board.every(Boolean)) res = 0;
  else {
    let best = turn === me ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i]) continue;
      board[i] = turn;
      const s = minimax(board, other(turn), me);
      board[i] = null;
      const v = s > 0 ? s - 1 : s < 0 ? s + 1 : 0; // çabuk kazanmayı, geç kaybetmeyi seç
      best = turn === me ? Math.max(best, v) : Math.min(best, v);
    }
    res = best;
  }
  memo.set(key, res);
  return res;
}
/** Klasik kip: her hamlenin minimax değeri. */
export function classicScores(g) {
  const me = g.turn;
  return legalMoves(g).map((i) => { const b = g.board.slice(); b[i] = me; return { move: i, score: minimax(b, other(me), me) }; });
}
function classicMove(g, level, rng, moves) {
  const win = winningMove(g); const block = winningMove(g, other(g.turn));
  if (level === 'easy') {
    if (win >= 0 && rng() < 0.6) return win;
    if (block >= 0 && rng() < 0.4) return block;
    return pick(moves, rng);
  }
  if (win >= 0) return win;
  if (level === 'normal') {
    if (block >= 0 && rng() < 0.85) return block;
    if (rng() < 0.45) return pick(moves, rng);
  }
  const scored = classicScores(g);
  const best = Math.max(...scored.map((s) => s.score));
  if (level === 'hard' && rng() < 0.12) {
    // ara sıra kaybettirmeyen ama en iyi olmayan bir hamle
    const safe = scored.filter((s) => s.score >= 0);
    if (safe.length) return pick(safe, rng).move;
  }
  return pick(scored.filter((s) => s.score === best), rng).move;
}

// ---------------------------------------------------------------- fading
function fadingEval(g, me) {
  // Her açık çizgide: kendi iki taşı ve boş üçüncü kare iyidir; silinecek taş sayılmaz.
  const gone = { X: g.fade.X.length >= 3 ? g.fade.X[0] : -1, O: g.fade.O.length >= 3 ? g.fade.O[0] : -1 };
  let s = 0;
  for (const l of LINES3) {
    for (const m of ['X', 'O']) {
      let own = 0; let opp = 0;
      for (const i of l) { const c = g.board[i]; if (c === m && i !== gone[m]) own++; else if (c && c !== m) opp++; }
      if (opp === 0 && own === 2) s += (m === me ? 1 : -1) * (g.turn === m ? 6 : 3);
      else if (opp === 0 && own === 1) s += m === me ? 1 : -1;
    }
  }
  return s;
}
function negamax(g, depth, alpha, beta, me) {
  if (g.result) {
    if (g.result.winner === 'draw') return 0;
    return (g.result.winner === me ? 1000 : -1000) + (g.result.winner === me ? depth : -depth);
  }
  if (depth === 0) return fadingEval(g, me);
  const maxing = g.turn === me;
  let best = maxing ? -Infinity : Infinity;
  for (const mv of legalMoves(g)) {
    const v = negamax(applyMove(g, mv), depth - 1, alpha, beta, me);
    if (maxing) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (beta <= alpha) break;
  }
  return best;
}
function fadingMove(g, level, rng, moves) {
  const depth = { easy: 1, normal: 2, hard: 5, expert: 7 }[level] || 2;
  if (level === 'easy' && rng() < 0.5) return pick(moves, rng);
  const me = g.turn;
  const scored = moves.map((mv) => ({ move: mv, score: negamax(applyMove(g, mv), depth - 1, -Infinity, Infinity, me) + rng() * 0.5 }));
  scored.sort((a, b) => b.score - a.score);
  if (level === 'normal' && rng() < 0.25 && scored.length > 1) return scored[1].move;
  return scored[0].move;
}

// ---------------------------------------------------------------- big / five (pencere puanlaması)
const WIN_SCORE = 1e9;
function windowWeights(k) {
  // pencerede n taş: üstel ağırlık; k-1 taş neredeyse kazanmak demek
  const w = [0];
  for (let n = 1; n <= k; n++) w.push(Math.pow(12, n));
  w[k] = WIN_SCORE;
  return w;
}
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** Bir karenin içinden geçen tüm k'lık pencerelerin puanı (mark için). */
function cellPotential(board, size, k, idx, mark, W) {
  const r0 = Math.floor(idx / size); const c0 = idx % size;
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let dirBest = 0; let dirSum = 0;
    for (let off = -(k - 1); off <= 0; off++) {
      let own = 0; let blocked = false;
      for (let j = 0; j < k; j++) {
        const r = r0 + dr * (off + j); const c = c0 + dc * (off + j);
        if (r < 0 || r >= size || c < 0 || c >= size) { blocked = true; break; }
        const v = board[r * size + c];
        if (v === mark) own++; else if (v) { blocked = true; break; }
      }
      if (!blocked) { const s = W[own + 1] || WIN_SCORE; dirSum += s; dirBest = Math.max(dirBest, s); }
    }
    total += dirBest * 2 + dirSum;
  }
  return total;
}

/** Aday kareler: var olan taşlara en çok 2 uzaklıktaki boş kareler. */
export function candidates(g, radius = 2) {
  const { size, board } = g;
  const set = new Set();
  let any = false;
  for (let i = 0; i < board.length; i++) {
    if (!board[i]) continue;
    any = true;
    const r0 = Math.floor(i / size); const c0 = i % size;
    for (let dr = -radius; dr <= radius; dr++) for (let dc = -radius; dc <= radius; dc++) {
      const r = r0 + dr; const c = c0 + dc;
      if (r >= 0 && r < size && c >= 0 && c < size && !board[r * size + c]) set.add(r * size + c);
    }
  }
  if (!any) return [Math.floor(size / 2) * size + Math.floor(size / 2)];
  return [...set];
}

function rankMoves(g, W, defense = 1.0) {
  const me = g.turn; const op = other(me);
  return candidates(g).map((i) => {
    const att = cellPotential(g.board, g.size, g.k, i, me, W);
    const def = cellPotential(g.board, g.size, g.k, i, op, W);
    return { move: i, score: att + def * defense };
  }).sort((a, b) => b.score - a.score);
}

function staticEval(g, me, W) {
  // Tahtadaki her açık pencere: kendi taşları artı, rakibinki eksi
  const { size, k, board } = g;
  let s = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    for (const [dr, dc] of DIRS) {
      const er = r + dr * (k - 1); const ec = c + dc * (k - 1);
      if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
      let x = 0; let o = 0;
      for (let j = 0; j < k; j++) { const v = board[(r + dr * j) * size + (c + dc * j)]; if (v === 'X') x++; else if (v === 'O') o++; }
      if (x && o) continue;
      const n = x || o; if (!n) continue;
      const val = W[n] / 4;
      s += (x ? 'X' : 'O') === me ? val : -val * 1.15;
    }
  }
  return s;
}

function abSearch(g, depth, alpha, beta, me, W, width) {
  if (g.result) return g.result.winner === me ? WIN_SCORE * (1 + depth) : g.result.winner === 'draw' ? 0 : -WIN_SCORE * (1 + depth);
  if (depth === 0) return staticEval(g, me, W);
  const maxing = g.turn === me;
  const ranked = rankMoves(g, W).slice(0, width);
  let best = maxing ? -Infinity : Infinity;
  for (const { move } of ranked) {
    const v = abSearch(applyMove(g, move), depth - 1, alpha, beta, me, W, width);
    if (maxing) { if (v > best) best = v; if (v > alpha) alpha = v; } else { if (v < best) best = v; if (v < beta) beta = v; }
    if (beta <= alpha) break;
  }
  return best;
}

function gomokuMove(g, level, rng, moves) {
  const W = windowWeights(g.k);
  const me = g.turn; const op = other(me);
  const win = winningMove(g); const block = winningMove(g, op);
  if (level === 'easy') {
    if (win >= 0 && rng() < 0.7) return win;
    if (block >= 0 && rng() < 0.5) return block;
    const top = rankMoves(g, W, 0.6).slice(0, 8);
    return pick(top, rng).move;
  }
  if (win >= 0) return win;
  if (block >= 0) return block;
  const ranked = rankMoves(g, W);
  if (level === 'normal') {
    const top = ranked.slice(0, 3);
    return rng() < 0.65 ? top[0].move : pick(top, rng).move;
  }
  const depth = level === 'expert' ? 3 : 2;
  const width = level === 'expert' ? (g.size > 9 ? 9 : 10) : 7;
  let best = ranked[0].move; let bestV = -Infinity;
  for (const { move } of ranked.slice(0, width)) {
    const v = abSearch(applyMove(g, move), depth - 1, -Infinity, Infinity, me, W, width) + rng();
    if (v > bestV) { bestV = v; best = move; }
  }
  return best;
}

// ---------------------------------------------------------------- ultimate (MCTS)
function rollout(g, rng) {
  let s = g;
  let guard = 0;
  while (!s.result && guard++ < 100) {
    const ms = legalMoves(s);
    if (!ms.length) break;
    // hafif yönlendirme: küçük tahtayı hemen alan hamleyi biraz daha sık seç
    let mv = ms[Math.floor(rng() * ms.length)];
    if (rng() < 0.5) {
      for (const cand of ms) {
        const b = Math.floor(cand / 9); const cells = s.board.slice(b * 9, b * 9 + 9); cells[cand % 9] = s.turn;
        if (winner3(cells)) { mv = cand; break; }
      }
    }
    s = applyMove(s, mv);
  }
  return s.result ? s.result.winner : 'draw';
}

export function mcts(g, iterations, rng = Math.random) {
  const me = g.turn;
  const root = { g, parent: null, move: -1, kids: null, untried: legalMoves(g), n: 0, w: 0, mover: other(g.turn) };
  for (let it = 0; it < iterations; it++) {
    let node = root;
    // seçim
    while (node.untried.length === 0 && node.kids && node.kids.length) {
      let best = null; let bv = -Infinity;
      const ln = Math.log(node.n);
      for (const c of node.kids) {
        const v = c.w / c.n + 1.25 * Math.sqrt(ln / c.n);
        if (v > bv) { bv = v; best = c; }
      }
      node = best;
    }
    // genişletme
    if (node.untried.length && !node.g.result) {
      const i = Math.floor(rng() * node.untried.length);
      const mv = node.untried.splice(i, 1)[0];
      const ng = applyMove(node.g, mv);
      const child = { g: ng, parent: node, move: mv, kids: null, untried: ng.result ? [] : legalMoves(ng), n: 0, w: 0, mover: node.g.turn };
      (node.kids = node.kids || []).push(child);
      node = child;
    }
    // benzetim ve geri yayılım
    const res = node.g.result ? node.g.result.winner : rollout(node.g, rng);
    while (node) {
      node.n++;
      if (res === 'draw') node.w += 0.5; else if (res === node.mover) node.w += 1;
      node = node.parent;
    }
  }
  if (!root.kids) return { move: root.untried[0], stats: [] };
  const stats = root.kids.map((c) => ({ move: c.move, n: c.n, rate: c.w / c.n })).sort((a, b) => b.n - a.n);
  return { move: stats[0].move, stats, me };
}

const MCTS_ITER = { easy: 120, normal: 700, hard: 2500, expert: 7000 };
function ultimateMove(g, level, rng, moves) {
  const win = winningMove(g);
  if (win >= 0) return win;
  if (level === 'easy' && rng() < 0.35) return pick(moves, rng);
  return mcts(g, MCTS_ITER[level] || 700, rng).move;
}

/** Puan: Elo benzeri. sonuç 1 (galibiyet), 0.5 (beraberlik), 0 (yenilgi). */
export function ratingDelta(mine, theirs, outcome, k = 32) {
  const expected = 1 / (1 + Math.pow(10, (theirs - mine) / 400));
  return Math.round(k * (outcome - expected));
}

/** Basit, tohumlanabilir rastgele sayı üreteci (testler ve tekrar için). */
export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export { VARIANTS };
