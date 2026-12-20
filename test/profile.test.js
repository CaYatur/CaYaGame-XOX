import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile, mergeProfile, recordResult, pushReplay, ACHIEVEMENTS } from '../game/js/profile.js';
import { createGame, applyMove } from '../game/js/engine/rules.js';

test('aynı cihazda oynanan oyun sayılmaz', () => {
  const p = emptyProfile();
  const r = recordResult(p, { variant: 'classic', outcome: 'win', kind: 'local' });
  assert.equal(r.counted, false); assert.equal(p.stats.played, 0);
});

test('galibiyet: istatistik, seri, puan ve başarımlar', () => {
  const p = emptyProfile();
  let g = createGame('classic');
  for (const m of [0, 3, 1, 4, 2]) g = applyMove(g, m);
  const r = recordResult(p, { variant: 'classic', outcome: 'win', kind: 'ai', level: 'hard', game: g, myMark: 'X' });
  assert.equal(p.stats.wins, 1); assert.equal(p.stats.streak, 1);
  assert.ok(r.ratingChange > 0); assert.equal(p.rating, 1000 + r.ratingChange);
  assert.ok(r.achievements.includes('first-win'));
  assert.ok(r.achievements.includes('flawless'), 'üç hamlede kazanma');
  const r2 = recordResult(p, { variant: 'classic', outcome: 'loss', kind: 'ai', level: 'easy' });
  assert.equal(p.stats.streak, 0); assert.ok(r2.ratingChange < 0); assert.deepEqual(r2.achievements, []);
});

test('yardım alınan oyun puanı değiştirmez; usta beraberliği başarımı', () => {
  const p = emptyProfile();
  const r = recordResult(p, { variant: 'classic', outcome: 'draw', kind: 'ai', level: 'expert', assisted: true });
  assert.equal(r.ratingChange, 0); assert.ok(!r.achievements.includes('expert-draw'));
  const r2 = recordResult(p, { variant: 'classic', outcome: 'draw', kind: 'ai', level: 'expert' });
  assert.ok(r2.achievements.includes('expert-draw'));
});

test('tüm kiplerde kazanma ve çevrim içi', () => {
  const p = emptyProfile();
  const got = new Set();
  for (const v of ['classic', 'fading', 'big', 'five', 'ultimate']) recordResult(p, { variant: v, outcome: 'win', kind: 'online', oppRating: 1000 }).achievements.forEach((a) => got.add(a));
  for (const a of ['online-win', 'all-modes', 'streak-5', 'ultimate-win', 'fading-win', 'five-win']) assert.ok(got.has(a), a);
  assert.equal(p.stats.onlineWins, 5);
  for (const a of got) assert.ok(ACHIEVEMENTS.includes(a));
});

test('kayıt birleştirme bozuk veriye dayanıklı', () => {
  assert.deepEqual(mergeProfile(null), emptyProfile());
  const m = mergeProfile({ stats: { wins: 3, byVariant: { big: { w: 2 } } }, rating: 1200, settings: { theme: 'neon' }, unlocked: { 'first-win': 1 } });
  assert.equal(m.stats.wins, 3); assert.equal(m.stats.byVariant.big.w, 2); assert.equal(m.rating, 1200);
  assert.equal(m.settings.theme, 'neon'); assert.equal(m.settings.level, 'normal');
});

test('tekrar listesi en çok 12', () => {
  let list = [];
  for (let i = 0; i < 20; i++) list = pushReplay(list, { id: String(i) });
  assert.equal(list.length, 12); assert.equal(list[0].id, '19');
});
