/*
 * XOX kuralları: tüm kipler için tek, saf (DOM'suz) kural motoru.
 * Durum düz JSON'dur; çevrim içi odada olduğu gibi paylaşılabilir.
 *
 * Kipler:
 *   classic   3x3, üç taş yan yana
 *   fading    3x3, her oyuncunun tahtada en çok 3 taşı olur; 4. taşta en eskisi kaybolur
 *   big       7x7, dört taş yan yana
 *   five      13x13, beş taş yan yana
 *   ultimate  3x3 tahtanın her karesinde bir 3x3 tahta; nereye oynarsan rakip oraya gider
 */

export const VARIANTS = {
  classic: { id: 'classic', size: 3, k: 3 },
  fading: { id: 'fading', size: 3, k: 3, keep: 3, maxMoves: 60 },
  big: { id: 'big', size: 7, k: 4 },
  five: { id: 'five', size: 13, k: 5 },
  ultimate: { id: 'ultimate', size: 9, k: 3, ultimate: true },
};
export const VARIANT_IDS = Object.keys(VARIANTS);

export const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export const other = (m) => (m === 'X' ? 'O' : 'X');

/** Yeni oyun. `first` ilk oynayan işaret (varsayılan X). */
export function createGame(variant = 'classic', first = 'X') {
  const v = VARIANTS[variant];
  if (!v) throw new Error('UNKNOWN_VARIANT');
  const n = v.ultimate ? 81 : v.size * v.size;
  const g = { v: v.id, size: v.size, k: v.k, board: new Array(n).fill(null), turn: first, first, moves: [], result: null };
  if (v.keep) g.fade = { X: [], O: [] };
  if (v.ultimate) { g.mini = new Array(9).fill(null); g.next = -1; g.miniLines = {}; }
  return g;
}

export function clone(g) {
  const c = { ...g, board: g.board.slice(), moves: g.moves.slice() };
  if (g.fade) c.fade = { X: g.fade.X.slice(), O: g.fade.O.slice() };
  if (g.mini) { c.mini = g.mini.slice(); c.miniLines = { ...g.miniLines }; }
  if (g.result) c.result = { ...g.result, line: g.result.line.slice() };
  return c;
}

/** k yan yana: son taşın geçtiği dört doğrultuya bakar, kazanan diziyi döndürür. */
export function runThrough(board, size, idx, k) {
  const m = board[idx];
  if (!m) return null;
  const r0 = Math.floor(idx / size); const c0 = idx % size;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [idx];
    for (const s of [1, -1]) {
      let r = r0 + dr * s; let c = c0 + dc * s;
      while (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === m) {
        if (s === 1) cells.push(r * size + c); else cells.unshift(r * size + c);
        r += dr * s; c += dc * s;
      }
    }
    if (cells.length >= k) { cells.sort((a, b) => a - b); return cells; }
  }
  return null;
}

/** 3x3 bir dizinin kazananı (ultimate'in küçük ve büyük tahtası için). */
export function winner3(cells) {
  for (const l of LINES3) {
    const a = cells[l[0]];
    if (a && a !== 'draw' && a === cells[l[1]] && a === cells[l[2]]) return { mark: a, line: l };
  }
  return null;
}

/** Ultimate: küçük tahta b'nin hücreleri (b*9 .. b*9+8). */
export const miniCells = (board, b) => board.slice(b * 9, b * 9 + 9);

export function legalMoves(g) {
  if (g.result) return [];
  const out = [];
  if (g.mini) {
    const boards = g.next >= 0 && !g.mini[g.next] ? [g.next] : [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((b) => !g.mini[b]);
    for (const b of boards) for (let i = 0; i < 9; i++) if (!g.board[b * 9 + i]) out.push(b * 9 + i);
    return out;
  }
  for (let i = 0; i < g.board.length; i++) if (!g.board[i]) out.push(i);
  return out;
}

export function isLegal(g, idx) {
  if (g.result || !Number.isInteger(idx) || idx < 0 || idx >= g.board.length || g.board[idx]) return false;
  if (g.mini) {
    const b = Math.floor(idx / 9);
    if (g.mini[b]) return false;
    if (g.next >= 0 && !g.mini[g.next] && b !== g.next) return false;
  }
  return true;
}

/** Kaybolan kipte sıradaki oyuncunun bir sonraki hamlede silinecek taşı (yoksa -1). */
export function vanishing(g, mark = g.turn) {
  if (!g.fade) return -1;
  const q = g.fade[mark];
  return q.length >= VARIANTS[g.v].keep ? q[0] : -1;
}

/** Hamleyi uygular, yeni durum döndürür. Kuralsız hamlede null. */
export function applyMove(g, idx) {
  if (!isLegal(g, idx)) return null;
  const n = clone(g);
  const m = n.turn;
  const v = VARIANTS[n.v];
  let removed = -1;
  if (n.fade) {
    if (n.fade[m].length >= v.keep) { removed = n.fade[m].shift(); n.board[removed] = null; }
    n.fade[m].push(idx);
  }
  n.board[idx] = m;
  n.moves.push(removed >= 0 ? [idx, removed] : idx);
  n.turn = other(m);

  if (n.mini) {
    const b = Math.floor(idx / 9);
    const cells = miniCells(n.board, b);
    const w = winner3(cells);
    if (w) { n.mini[b] = w.mark; n.miniLines[b] = w.line.map((i) => b * 9 + i); }
    else if (cells.every(Boolean)) n.mini[b] = 'draw';
    const big = winner3(n.mini);
    if (big) n.result = { winner: big.mark, line: big.line, big: true };
    else if (n.mini.every(Boolean)) {
      // Tüm küçük tahtalar bitti: çok küçük tahta alan kazanır, eşitse berabere.
      const cx = n.mini.filter((x) => x === 'X').length; const co = n.mini.filter((x) => x === 'O').length;
      n.result = { winner: cx > co ? 'X' : co > cx ? 'O' : 'draw', line: [], big: true, byCount: cx !== co };
    }
    const s = idx % 9;
    n.next = n.mini[s] ? -1 : s;
    return n;
  }

  const line = runThrough(n.board, n.size, idx, n.k);
  if (line) n.result = { winner: m, line };
  else if (!n.fade && n.board.every(Boolean)) n.result = { winner: 'draw', line: [] };
  else if (n.fade && n.moves.length >= v.maxMoves) n.result = { winner: 'draw', line: [], limit: true };
  return n;
}

/** Hamle listesinden durumu yeniden kurar (tekrar izleme ve doğrulama için). */
export function replay(variant, moves, first = 'X', upTo = moves.length) {
  let g = createGame(variant, first);
  for (let i = 0; i < upTo; i++) {
    const mv = moves[i];
    const next = applyMove(g, Array.isArray(mv) ? mv[0] : mv);
    if (!next) throw new Error('BAD_MOVE_' + i);
    g = next;
  }
  return g;
}

/** Bir oyuncunun bu oyunda yaptığı hamle sayısı (kusursuz zafer başarımı için). */
export function movesBy(g, mark) {
  const n = g.moves.length;
  return g.first === mark ? Math.ceil(n / 2) : Math.floor(n / 2);
}

/** Durumun ağ üzerinden gelen bir kopyasını denetler (bozuk ya da hileli durum için). */
export function sane(g) {
  try {
    if (!g || !VARIANTS[g.v] || !Array.isArray(g.moves)) return false;
    const r = replay(g.v, g.moves, g.first || 'X');
    return JSON.stringify(r.board) === JSON.stringify(g.board) && r.turn === g.turn;
  } catch (_) { return false; }
}
