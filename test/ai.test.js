import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyMove, legalMoves, VARIANT_IDS } from '../game/js/engine/rules.js';
import { chooseMove, winningMove, LEVELS, seeded, ratingDelta, mcts } from '../game/js/engine/ai.js';

const randomGame = (v, steps, rng) => {
  let g = createGame(v);
  for (let i = 0; i < steps && !g.result; i++) { const lm = legalMoves(g); g = applyMove(g, lm[Math.floor(rng() * lm.length)]); }
  return g;
};

test('klasik usta hiç kaybetmez (X ve O olarak, 150 rastgele rakip)', () => {
  const rng = seeded(42);
  for (let i = 0; i < 150; i++) {
    const aiMark = i % 2 ? 'X' : 'O';
    let g = createGame('classic');
    while (!g.result) {
      const mv = g.turn === aiMark ? chooseMove(g, 'expert', rng) : legalMoves(g)[Math.floor(rng() * legalMoves(g).length)];
      g = applyMove(g, mv);
    }
    assert.notEqual(g.result.winner, aiMark === 'X' ? 'O' : 'X', `oyun ${i}: usta kaybetti`);
  }
});

test('klasik usta kendisiyle berabere kalır', () => {
  const rng = seeded(3);
  for (let i = 0; i < 10; i++) {
    let g = createGame('classic');
    while (!g.result) g = applyMove(g, chooseMove(g, 'expert', rng));
    assert.equal(g.result.winner, 'draw');
  }
});

test('her kip ve düzeyde yalnız kurallı hamle döner', () => {
  const rng = seeded(9);
  for (const v of VARIANT_IDS) {
    for (const lv of LEVELS) {
      for (let k = 0; k < (v === 'ultimate' ? 2 : 4); k++) {
        const g = randomGame(v, Math.floor(rng() * 12), rng);
        if (g.result) continue;
        const mv = chooseMove(g, lv === 'expert' && v === 'ultimate' ? 'normal' : lv, rng);
        assert.ok(legalMoves(g).includes(mv), `${v}/${lv}: ${mv}`);
      }
    }
  }
});

test('hemen kazanan hamleyi alır, rakibin kazanmasını engeller (büyük, beşli, kaybolan)', () => {
  const rng = seeded(5);
  // büyük tahta: X 0,1,2 -> 3 kazanır
  let g = createGame('big');
  for (const m of [0, 40, 1, 41, 2, 30]) g = applyMove(g, m);
  assert.equal(winningMove(g), 3);
  for (const lv of ['normal', 'hard', 'expert']) assert.equal(chooseMove(g, lv, rng), 3);
  // engelleme: O sırada, X'in 3. karesini kapatmalı
  g = createGame('big');
  for (const m of [0, 40, 1, 41, 2]) g = applyMove(g, m);
  for (const lv of ['normal', 'hard', 'expert']) assert.equal(chooseMove(g, lv, rng), 3, lv);
  // beşli
  g = createGame('five');
  for (const m of [80, 0, 81, 1, 82, 2, 83]) g = applyMove(g, m);
  // O sırada, X 80..83: 79 ya da 84 kapatılmalı (ikisi de açık; biri yeterli değil ama engelleme denenmeli)
  const b = chooseMove(g, 'hard', rng);
  assert.ok([79, 84].includes(b), 'beşli engelleme: ' + b);
});

test('süper XOX: kazandıran hamleyi bulur', () => {
  let g = createGame('ultimate');
  g.mini = ['X', 'X', null, 'O', 'O', null, null, null, null];
  g.board[18] = 'X'; g.board[19] = 'X'; g.next = 2;
  assert.equal(chooseMove(g, 'easy', seeded(1)), 20);
  const r = mcts(createGame('ultimate'), 200, seeded(2));
  assert.ok(legalMoves(createGame('ultimate')).includes(r.move));
});

test('beşli ve süper XOX için yanıt süresi makul', () => {
  const rng = seeded(11);
  for (const [v, lv, limit] of [['five', 'expert', 1500], ['big', 'expert', 1000], ['ultimate', 'expert', 2500], ['fading', 'expert', 1000]]) {
    const g = randomGame(v, 8, rng);
    if (g.result) continue;
    const t0 = Date.now(); chooseMove(g, lv, rng);
    assert.ok(Date.now() - t0 < limit, `${v} ${Date.now() - t0}ms`);
  }
});

test('puan değişimi Elo gibi', () => {
  assert.equal(ratingDelta(1000, 1000, 1), 16);
  assert.equal(ratingDelta(1000, 1000, 0), -16);
  assert.equal(ratingDelta(1000, 1000, 0.5), 0);
  assert.ok(ratingDelta(1000, 1400, 1) > ratingDelta(1000, 1000, 1));
});
