import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAll } from '../tools/validate.js';

test('cayagame.json içe aktarma denetiminden geçer', async () => {
  const r = await validateAll();
  assert.deepEqual(r.errors, []);
  if (!r.usedSystem) console.log('# not: game.cayadev.com denetleyicisi bulunamadı, yalnız yerel denetim');
});
