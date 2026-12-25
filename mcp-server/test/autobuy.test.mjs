import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { learnAutoBuy } from '../src/autobuy.js';
const mk = (base, qs, x) => ({ lots: [{ qty: base }, ...qs.map((qty) => ({ qty, autoBuy: true }))], ...x });
test('앱과 서버가 같은 식', () => {
  const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), src = readFileSync(new URL('../src/autobuy.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(app.includes(src.slice(src.indexOf('function learnAutoBuy')).trim()), true);
});
test('비율을 배우고, 크게 다르면 배우지 않는다', () => {
  const a = mk(100, [4, 4, 4, 4]); assert.equal(learnAutoBuy(a, 115, 'd').learned, true); assert.equal(a.autoBuyRatio.k, 0.9375);
  const b = mk(100, [4, 4, 4, 4], { autoBuyRatio: { k: 0.9375 } }); learnAutoBuy(b, 116, 'd'); assert.equal(b.autoBuyRatio.k, 0.9375);
  const c = mk(100, [4, 5, 5, 4]); assert.equal(learnAutoBuy(c, 128, 'd').learned, false); assert.equal(c.autoBuyRatio, undefined);
  assert.equal(learnAutoBuy(mk(100, [4, 4]), 107.5, 'd').learned, false);
  assert.equal(learnAutoBuy(mk(100, []), 107, 'd'), null);
  assert.equal(learnAutoBuy(mk(100, [4, 4, 4]), 90, 'd'), null);
});
