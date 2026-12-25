import test from 'node:test';
import assert from 'node:assert/strict';
import { readTrade, matchAsset, applyTrade } from '../src/trade.js';
const at = (s) => Date.parse(s + '+09:00'), WED = at('2026-12-30T10:36:00');
const kis = (o = {}) => `한국투자증권\n[한국투자증권 체결안내]10:36\n\n*계좌번호:12****34-01\n*계좌명:홍길동\n*매매구분:현금${o.side || '매수'}체결\n*종목명:TIGER 미국S&P500(360750)\n*체결수량:${o.q || 11}주\n*체결단가:24,280원\n\n*주문수량:${o.oq || o.q || 11}주\n*총체결수량:${o.tot || o.q || 11}주\n*주문번호:${o.no || 9248100}`;
const A = (x) => ({ id: 1, name: 'TIGER 미국S&P500', type: '국내ETF', ticker: '360750', qty: 300, price: 26000, assetBaseDate: '2026-12-25', lots: [{ qty: 300, price: 26000, exactAmount: 7800000, date: '2026-12-25', isCaptureBase: true }], ...x });
const F = [{ id: 7, name: 'TIGER', autoBuy: true, amt: 280000, cycle: 'weekly', dow: 3, assetInfo: { ticker: '360750' } }];
const go = (a, o, now = WED) => applyTrade(a, F, readTrade(kis(o), now).trade, 1);
test('한투 체결 안내를 읽고 개인정보는 돌려주지 않는다', () => {
  const r = readTrade(kis(), WED); assert.deepEqual({ ...r.trade }, { qty: 11, price: 24280, currency: 'KRW', order: '9248100', orderQty: 11, total: 11, date: '2026-12-30', at: WED });
  assert.equal(JSON.stringify(r.trade).includes('홍길동') || JSON.stringify(r.trade).includes('12****'), false);
  assert.equal(readTrade(kis().replace(/\n+/g, ' '), WED).trade.qty, 11);        // 줄바꿈이 사라져 와도
  assert.equal(readTrade(kis().replace(/\n+/g, ' '), WED).trade.price, 24280);
});
test('정기매수는 추정치를 바꾸고, 추가매수는 더한다', () => {
  const est = A(); est.lots.push({ qty: 12, price: 24000, autoBuy: true, fixedId: 7, date: '2026-12-30' }); est.qty = 312;
  let r = go(est); assert.equal(r.kind, 'planned'); assert.equal(r.asset.qty, 311); assert.equal(r.asset.lots.length, 2); assert.equal(r.asset.lots[1].autoBuy, true);
  r = go(A()); assert.equal(r.asset.lots[1].date, '2026-12-30'); assert.equal(r.asset.lots[1].fixedId, 7);
  assert.equal(go(r.asset).dup, true);
  const ex = go(r.asset, { q: 9, no: 555 }); assert.equal(ex.kind, 'extra'); assert.equal(ex.asset.qty, 320);
  const same = go(r.asset, { no: 556 }); assert.equal(same.kind, 'extra'); assert.equal(same.asset.qty, 322);   // 같은 날 11주를 또 삼
});
test('나눠 체결·휴장으로 밀림', () => {
  let r = go(A(), { q: 5, oq: 11, tot: 5 }); assert.equal(r.kind, 'planned');
  r = go(r.asset, { q: 6, oq: 11, tot: 11 }); assert.equal(r.kind, 'part'); assert.equal(r.asset.qty, 311); assert.equal(go(r.asset, { q: 6, oq: 11, tot: 11 }).dup, true);
  r = go(A(), {}, at('2027-01-01T10:00:00')); assert.equal(r.kind, 'planned'); assert.equal(r.asset.lots[1].date, '2026-12-30');
});
test('매도·대화·광고·모으기 안내는 기록하지 않는다', () => {
  assert.deepEqual(readTrade(kis({ side: '매도' }), WED), { sell: true });
  assert.deepEqual(readTrade('키움증권 체결알림\n[키움]고객님, 해외주식 더모으기 성공했어요.\n▶성공한 더모으기 : 2건\n▶내 모으기 바로가기 :\n https://i.kiwoom.com/more_C\n내가 모은 해외주식을 확인해보세요.', WED), { noqty: true });
  for (const t of ['친구\nTIGER 10주 매수했어 ㅋㅋ', '한국투자증권\n(광고) 체결 수수료 0원 매수 이벤트', '신한카드 12,000원 승인 스타벅스', '한국투자증권 주문 접수 매수 10주 미체결']) assert.equal(readTrade(t, WED), null);
});
test('미국 주식: 달러·소수점·미국 날짜', () => {
  const now = at('2026-12-31T08:21:00'), r = readTrade('[키움증권] 체결 안내\n종목명: SPYM\n매매구분: 매수\n체결수량: 3.5123주\n체결단가: $79.12', now);
  assert.equal(r.trade.date, '2026-12-30'); assert.equal(r.trade.currency, 'USD'); assert.equal(r.trade.qty, 3.5123);
  const list = [{ id: 1, name: 'SPY', type: '해외ETF', ticker: 'SPY' }, { id: 2, name: 'x', type: '해외ETF', ticker: 'SPYM', qty: 100, price: 115000, lots: [{ qty: 100, price: 115000, date: '2026-12-25' }] }];
  assert.equal(matchAsset(list, r.text).id, 2);
  const out = applyTrade(list[1], [{ id: 3, name: 'SPYM', autoBuy: true, fractional: true, amt: 430000, cycle: 'weekly', dow: 3, assetInfo: { ticker: 'SPYM' } }], r.trade, 1480);
  assert.equal(out.kind, 'planned'); assert.equal(out.asset.qty, 103.5123); assert.ok(applyTrade(list[1], [], r.trade, 0).error);
});
test('종목이 하나로 정해지지 않으면 고르지 않는다', () => assert.equal(matchAsset([A(), A({ id: 2 })], kis()), null));
test('키움 체결 안내 (실제 문구 모양)', () => {
  const now = at('2026-12-28T21:43:00'), m = (p, left = 0) => `[키움증권 체결 안내]\n▶종목명: 시험 ETF(QQQM)\n▶매수수량: 1주\n▶잔량: ${left}주\n▶체결단가: USD ${p}\n▶계좌번호: 12**-**34`;
  const a = { id: 1, name: 'x', type: '해외ETF', ticker: 'QQQM', qty: 26, price: 400000, lots: [{ qty: 26, price: 400000, date: '2026-11-26' }] };
  const go = (x, p, t) => applyTrade(x, [], readTrade(m(p), t).trade, 1480), r = go(a, '283.2000', now);
  assert.equal(r.kind, 'extra'); assert.equal(r.asset.qty, 27);
  assert.equal(go(r.asset, '283.2000', now + 5000).dup, true);
  assert.equal(go(r.asset, '283.9000', now + 60000).asset.qty, 28);       // 이어서 또 산 것
  assert.equal(go(r.asset, '283.2000', now + 240000).asset.qty, 28);
  assert.deepEqual(readTrade(m('283.2', 2), now), { noqty: true });
});
