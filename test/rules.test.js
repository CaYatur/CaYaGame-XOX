import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyMove, legalMoves, isLegal, vanishing, replay, sane, runThrough, movesBy, VARIANTS } from '../game/js/engine/rules.js';

const play = (v, moves) => moves.reduce((g, m) => { const n = applyMove(g, m); assert.ok(n, `hamle ${m} kuralsız`); return n; }, createGame(v));

test('klasik: satır, sütun ve çapraz kazanır; çizgi doğru', () => {
  assert.deepEqual(play('classic', [0, 3, 1, 4, 2]).result, { winner: 'X', line: [0, 1, 2] });
  assert.deepEqual(play('classic', [1, 0, 2, 3, 4, 6]).result.line, [0, 3, 6]);
  assert.deepEqual(play('classic', [2, 0, 4, 1, 6]).result.line, [2, 4, 6]);
  assert.equal(play('classic', [0, 1, 2, 4, 3, 5, 7, 6, 8]).result.winner, 'draw');
});

test('kuralsız hamleler reddedilir', () => {
  const g = play('classic', [4]);
  assert.equal(applyMove(g, 4), null);
  assert.equal(applyMove(g, -1), null);
  assert.equal(applyMove(g, 9), null);
  assert.equal(applyMove(g, 1.5), null);
  const done = play('classic', [0, 3, 1, 4, 2]);
  assert.equal(applyMove(done, 8), null);
  assert.deepEqual(legalMoves(done), []);
});

test('büyük tahta: dört yan yana, kenarlardan taşmaz', () => {
  // 7x7: 0,1,2 ve sonraki satırın başı (7) yan yana sayılmamalı
  let g = play('big', [5, 40, 6, 41, 7, 42]);
  assert.equal(g.result, null);
  assert.equal(runThrough(g.board, 7, 6, 4), null);
  g = play('big', [0, 40, 8, 41, 16, 42, 24]);
  assert.equal(g.result.winner, 'X');
  assert.deepEqual(g.result.line, [0, 8, 16, 24]);
  // ters çapraz
  g = play('big', [6, 0, 12, 1, 18, 2, 24]);
  assert.deepEqual(g.result.line, [6, 12, 18, 24]);
});

test('beşli: beşi yan yana, dördü yetmez; uzun dizi de kazanır', () => {
  const n = 13;
  let g = play('five', [0, 100, 1, 101, 2, 102, 3, 103]);
  assert.equal(g.result, null);
  g = applyMove(g, 4);
  assert.deepEqual(g.result.line, [0, 1, 2, 3, 4]);
  // dikey
  g = play('five', [5, 0, 5 + n, 1, 5 + 2 * n, 2, 5 + 3 * n, 4, 5 + 4 * n]);
  assert.equal(g.result.winner, 'X');
});

test('kaybolan: dördüncü taşta en eski taş kaybolur', () => {
  let g = play('fading', [0, 3, 1, 4, 8]);
  assert.equal(vanishing(g, 'O'), -1);
  g = applyMove(g, 6); // O: 3,4,6
  assert.equal(vanishing(g), 0); // sıra X'te: en eski X taşı (0) kaybolacak
  g = applyMove(g, 7); // X: 1,8,7 -> 0 silinir
  assert.equal(g.board[0], null);
  assert.deepEqual(g.fade.X, [1, 8, 7]);
  assert.deepEqual(g.moves[g.moves.length - 1], [7, 0]);
  assert.equal(g.result, null);
});

test('kaybolan: kaybolan taşla kazanılmaz, yeni taşla kazanılır', () => {
  // X: 0,1 sonra 5; O: 3,4,8 ... X 2 koyunca 0 silinir -> 1,5,2 dizi değil
  let g = play('fading', [0, 3, 1, 4, 5, 8, 2]);
  assert.equal(g.board[0], null);
  assert.equal(g.result, null);
  g = play('fading', [0, 3, 1, 4, 2]);
  assert.equal(g.result.winner, 'X');
});

test('kaybolan: hamle sınırında berabere', () => {
  const g = createGame('fading');
  g.moves = new Array(VARIANTS.fading.maxMoves - 1).fill(0); // sınırdan bir önceki an
  const n = applyMove(g, 4);
  assert.deepEqual(n.result, { winner: 'draw', line: [], limit: true });
});

test('süper XOX: gönderilen tahtada oynanır, biten tahtaya gönderilince serbest', () => {
  let g = createGame('ultimate');
  assert.equal(legalMoves(g).length, 81);
  g = applyMove(g, 4 * 9 + 2); // orta tahtada 2. kare -> rakip 2. tahtaya
  assert.equal(g.next, 2);
  assert.ok(legalMoves(g).every((m) => Math.floor(m / 9) === 2));
  assert.equal(isLegal(g, 0), false);
});

test('süper XOX: küçük tahta kazanılır ve oraya gönderilen serbest oynar', () => {
  // Küçük tahta 0'ı X kazanır: X 0,1,2 (tahta 0), O bu arada başka tahtalarda
  let g = createGame('ultimate');
  const moves = [];
  // el ile kurulmuş, kurallara uygun bir dizi
  const mv = (i) => { const n = applyMove(g, i); assert.ok(n, 'kuralsız ' + i + ' next=' + g.next); g = n; moves.push(i); };
  mv(0 * 9 + 1); // X t0 k1 -> O t1
  mv(1 * 9 + 0); // O t1 k0 -> X t0
  mv(0 * 9 + 4); // X t0 k4 -> O t4
  mv(4 * 9 + 0); // O t4 k0 -> X t0
  mv(0 * 9 + 7); // X t0 k7: 1,4,7 dikey -> t0 X'in
  assert.equal(g.mini[0], 'X');
  assert.deepEqual(g.miniLines[0], [1, 4, 7]);
  assert.equal(g.next, 7);
  mv(7 * 9 + 0); // O t7 k0 -> t0 bitmiş -> serbest
  assert.equal(g.next, -1);
  assert.ok(legalMoves(g).every((m) => Math.floor(m / 9) !== 0));
  assert.equal(isLegal(g, 0), false);
});

test('süper XOX: büyük tahtada üçü yan yana kazanır', () => {
  // durumu doğrudan kurarak büyük tahta kontrolü
  let g = createGame('ultimate');
  g.mini = ['X', 'X', null, 'O', 'O', null, null, null, null];
  // tahta 2'de X'e iki taş, kazandıracak üçüncüsü 2*9+2
  g.board[18] = 'X'; g.board[19] = 'X'; g.next = 2;
  g = applyMove(g, 20);
  assert.equal(g.mini[2], 'X');
  assert.equal(g.result.winner, 'X');
  assert.equal(g.result.big, true);
  assert.deepEqual(g.result.line, [0, 1, 2]);
});

test('tekrar ve doğrulama: hamle listesinden aynı durum', () => {
  const g = play('fading', [0, 3, 1, 4, 8, 6, 7]);
  const r = replay('fading', g.moves);
  assert.deepEqual(r.board, g.board);
  assert.ok(sane(g));
  assert.equal(sane({ ...g, board: g.board.map((x, i) => (i === 2 ? 'O' : x)) }), false);
  assert.throws(() => replay('classic', [0, 0]));
});

test('movesBy: oyuncunun hamle sayısı', () => {
  const g = play('classic', [0, 3, 1, 4, 2]);
  assert.equal(movesBy(g, 'X'), 3);
  assert.equal(movesBy(g, 'O'), 2);
});
