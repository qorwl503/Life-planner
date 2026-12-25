import test from 'node:test'; import assert from 'node:assert/strict';
import { liveValues, quoteSymbol } from '../src/quotes.js';
const P = { 'SPY': [700, 'USD'], '379810.KS': [24000, 'KRW'], 'USDKRW=X': [1400, 'KRW'] };
let down = false;
globalThis.fetch = async (u) => { const s = decodeURIComponent(String(u)).match(/chart\/([^?]+)/)?.[1]; const p = P[s];
  if (down || !p) return { ok: false, status: 429 }; return { ok: true, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: p[0], currency: p[1] } }] } }) }; };
test('앱과 같은 식', async () => {
  const r = await liveValues([{ id: 1, type: '해외ETF', ticker: 'SPY', qty: 2 }, { id: 2, type: '국내ETF', ticker: '379810', qty: 10, evalCalib: { ratio: 1.01 } }, { id: 3, type: '현금', qty: 1, price: 5 }, { id: 4, type: '미국주식', ticker: 'NONE', qty: 1 }]);
  assert.equal(r[1].value, 1960000); assert.equal(r[2].value, 240000); assert.ok(!r[3] && !r[4]);
});
test('엉뚱하거나 못 받은 시세는 쓰지 않는다', async () => {
  assert.deepEqual(await liveValues([{ id: 1, type: '해외ETF', ticker: 'SPY', qty: 2 }], { 1: 100000 }), {});
  down = true; assert.deepEqual(await liveValues([{ id: 1, type: '해외ETF', ticker: 'SPY', qty: 2 }]), {});
  assert.equal(quoteSymbol({ type: '금' }), 'GOLD');
});
