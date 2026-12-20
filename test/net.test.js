import test from 'node:test';
import assert from 'node:assert/strict';
import { newRound, reduce, hostSync, onLeave, seated } from '../game/js/net.js';

const P = (id, extra = {}) => ({ id, name: id.toUpperCase(), connected: true, ...extra });
const two = [P('a'), P('b')];

test('yeni el: iki oyuncu oturur, sonraki elde X değişir', () => {
  const m1 = newRound(null, two, 'classic');
  assert.equal(m1.waiting, false); assert.equal(m1.x, 'a'); assert.equal(m1.o, 'b'); assert.equal(m1.round, 1);
  const m2 = newRound(m1, two, 'classic');
  assert.equal(m2.x, 'b'); assert.equal(m2.o, 'a'); assert.equal(m2.round, 2);
  assert.equal(newRound(null, [P('a')], 'big').waiting, true);
  assert.deepEqual(seated([P('a'), P('s', { spectator: true }), P('b')]).map((p) => p.id), ['a', 'b']);
});

test('hamle: yalnız sırası gelen oturan oyuncu, doğru elde', () => {
  const m = newRound(null, two, 'classic');
  assert.equal(reduce(m, { t: 'move', idx: 0 }, 'b', two), null, 'sıra X (a) oyuncusunda');
  assert.equal(reduce(m, { t: 'move', idx: 0 }, 'zz', two), null, 'oturmayan oyuncu');
  assert.equal(reduce(m, { t: 'move', idx: 0, round: 99 }, 'a', two), null, 'eski el');
  assert.equal(reduce(m, { t: 'move', idx: 12 }, 'a', two), null, 'tahta dışı');
  const m2 = reduce(m, { t: 'move', idx: 0, round: 1 }, 'a', two);
  assert.equal(m2.g.board[0], 'X');
  assert.equal(reduce(m2, { t: 'move', idx: 0 }, 'b', two), null, 'dolu kare');
});

test('el biter, seri puanı yazılır; rövanş iki oyuncunun da isteğiyle', () => {
  let m = newRound(null, two, 'classic');
  for (const [who, i] of [['a', 0], ['b', 3], ['a', 1], ['b', 4], ['a', 2]]) m = reduce(m, { t: 'move', idx: i }, who, two);
  assert.equal(m.g.result.winner, 'X');
  assert.equal(m.series.a, 1);
  const r1 = reduce(m, { t: 'rematch' }, 'a', two);
  assert.equal(r1.g.result.winner, 'X', 'tek istekle yeni el başlamaz');
  const r2 = reduce(r1, { t: 'rematch' }, 'b', two);
  assert.equal(r2.round, 2); assert.equal(r2.g.result, null); assert.equal(r2.x, 'b');
  assert.equal(r2.series.a, 1);
  assert.equal(reduce(newRound(null, two, 'classic'), { t: 'rematch' }, 'a', two), null, 'süren elde rövanş olmaz');
});

test('teslim olma ve ayrılma eli rakibe verir', () => {
  const m = reduce(newRound(null, two, 'big'), { t: 'move', idx: 24 }, 'a', two);
  const res = reduce(m, { t: 'resign' }, 'b', two);
  assert.equal(res.g.result.winner, 'X'); assert.equal(res.g.result.resigned, 'O'); assert.equal(res.series.a, 1);
  const left = onLeave(m, 'a');
  assert.equal(left.g.result.winner, 'O'); assert.equal(left.series.b, 1);
  assert.equal(onLeave(left, 'a'), null, 'biten el yeniden bitmez');
});

test('host eşitlemesi: ayrılan, bekleyen, yeni gelen oyuncu', () => {
  assert.equal(hostSync(null, [P('a')], 'classic').waiting, true);
  const m = newRound(null, two, 'classic');
  assert.equal(hostSync(m, two, 'classic'), null, 'değişiklik yok');
  const ended = hostSync(m, [P('a')], 'classic');
  assert.equal(ended.g.result.winner, 'X'); assert.equal(ended.g.result.abandoned, 'O');
  assert.equal(hostSync(ended, [P('a')], 'classic'), null, 'biten el ekranda kalır');
  const fresh = hostSync(ended, [P('a'), P('c')], 'classic');
  assert.equal(fresh.waiting, false); assert.deepEqual([fresh.x, fresh.o].sort(), ['a', 'c']); assert.equal(fresh.g.result, null);
  // bekleyen odaya ikinci oyuncu gelince oyun başlar
  const w = hostSync(null, [P('a')], 'five');
  const started = hostSync(w, [P('a'), P('b')], 'five');
  assert.equal(started.g.v, 'five'); assert.equal(started.waiting, false);
});
