import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPayload, planSync, syncedAsset, mergeState, coveredBySync, overlay } from '../src/broker.js';

const us = { src: 'kiwoom', acct: '1', symbol: 'AAA', name: '가짜 미국 ETF', country: 'US', currency: 'USD', qty: 10.5, avg: 50, cost: 525, value: 630, costKrw: 700000 };
const kr = { src: 'kis', acct: '1', symbol: '000000', name: '가짜 국내 ETF', country: 'KR', currency: 'KRW', qty: 7, avg: 10000, cost: 70000, value: 77000 };
const body = (o = {}) => ({ broker: 'multi', read: ['kiwoom', 'kis'], usdKrw: 1400, items: [us, kr], ...o });
const asset = (src, symbol, qty) => ({ id: src, name: src, qty, brokerSnapshot: { source: src, auto: true, accountSeq: '1', symbol, quantity: qty, avgNative: 50, purchaseAmountKrw: 700000 } });

test('형식 검사: 모르는 증권사·읽지 않은 증권사 종목·중복은 통째로 거절', () => {
  assert.equal(cleanPayload(body()).items.length, 2);
  assert.equal(cleanPayload(body({ read: ['kis'] })), null);
  assert.equal(cleanPayload(body({ read: [] })), null);
  assert.equal(cleanPayload(body({ read: ['toss'] })), null);
  assert.equal(cleanPayload(body({ read: ['constructor'] })), null);
  assert.equal(cleanPayload(body({ items: [us, { ...us, symbol: 'aaa' }] })), null);
  assert.equal(cleanPayload(body({ items: [{ ...us, qty: -1 }] })), null);
  assert.equal(cleanPayload(body({ usdKrw: 0 })), null);
});
test('옛 토스 프로그램도 그대로 된다', () => {
  const { src, costKrw, ...t } = us, p = cleanPayload({ broker: 'toss', usdKrw: 1400, items: [t] });
  assert.equal(p.items[0].src, 'toss');
  assert.equal(planSync([asset('toss', 'AAA', 9)], p).changes.length, 1);
});
test('승인한 종목만 맞추고, 증권사가 다르면 건드리지 않는다', () => {
  const p = cleanPayload(body()), r = planSync([asset('kiwoom', 'AAA', 10), asset('toss', '000000', 3), { ...asset('kis', '000000', 1), brokerSnapshot: { source: 'kis', auto: false, accountSeq: '1', symbol: '000000' } }], p);
  assert.deepEqual(r.changes.map((c) => c.id), ['kiwoom']);
  assert.deepEqual(r.review.fresh, ['가짜 국내 ETF']);
  const x = syncedAsset(asset('kiwoom', 'AAA', 10), us, 1400, '2026-12-26', 1);
  assert.equal(x.qty, 10.5); assert.equal(x.lots[0].exactAmount, 700000); assert.equal(x.brokerSnapshot.source, 'kiwoom'); assert.match(x.lots[0].note, /키움증권/);
});
test('한 곳을 못 읽으면 그쪽 종목은 사라진 것으로 보지 않고 옛 값을 둔다', () => {
  const p1 = cleanPayload(body()), a = [asset('kiwoom', 'AAA', 10.5), asset('kis', '000000', 7)];
  const s1 = mergeState(null, p1, planSync(a, p1), 1e12), p2 = cleanPayload(body({ read: ['kis'], items: [kr], usdKrw: 0 })), plan = planSync(a, p2);
  assert.deepEqual(plan.review.missing, []);
  const s2 = mergeState(s1, p2, plan, 1e12 + 6e5);
  assert.equal(s2.items.length, 2); assert.equal(s2.usdKrw, 1400); assert.equal(s2.readAt.kiwoom, 1e12); assert.equal(s2.readAt.kis, 1e12 + 6e5);
  assert.equal(mergeState(s1, p2, plan, 1e12 + 4 * 864e5).items.length, 1);   // 3일 지난 값은 버린다
  assert.deepEqual(planSync(a, cleanPayload(body({ items: [us] }))).review.missing, ['kis']);   // 읽었는데 없으면 알린다
});
test('증권사 잔고로 맞추는 종목은 체결 알림을 또 더하지 않는다', () => {
  const now = Date.parse('2026-12-31T08:00:00+09:00'), a = asset('kiwoom', 'AAA', 10);
  assert.equal(coveredBySync(a, { readAt: { kiwoom: now - 5 * 60e3 } }, '2026-12-31', now), true);
  assert.equal(coveredBySync(a, { readAt: { kiwoom: now - 2 * 3600e3 } }, '2026-12-30', now), true);
  assert.equal(coveredBySync(a, { readAt: { kiwoom: now - 30 * 3600e3 } }, '2026-12-30', now), false);   // 체결 전에 읽은 잔고 → 알림으로 적는다
  assert.equal(coveredBySync(a, { readAt: { kis: now } }, '2026-12-30', now), false);
  assert.equal(coveredBySync({ name: 'x' }, { readAt: { kiwoom: now } }, '2026-12-30', now), false);
});
test('비서가 보는 목록에 어느 증권사 잔고인지 적는다', () => {
  const p = cleanPayload(body()), st = mergeState(null, p, { linked: 1, review: {} }, Date.now());
  assert.match(overlay([{ id: 'kis' }], [asset('kis', '000000', 7)], st)[0].value_source, /^한국투자 잔고/);
});

test('금 계좌는 ISA 와 따로 읽고, 종목코드를 자산에 적지 않는다', () => {
  const g = { src: 'kisgold', acct: '1', symbol: 'KRXGOLD', name: '가짜 금', country: 'KR', currency: 'KRW', qty: 3, avg: 100000, cost: 300000, value: 330000 };
  const p = cleanPayload({ broker: 'multi', read: ['kisgold'], usdKrw: 0, items: [g] }), a = { ...asset('kisgold', 'KRXGOLD', 2), type: '금' };
  const r = planSync([a, asset('kis', '000000', 7)], p);
  assert.equal(r.changes.length, 1); assert.deepEqual(r.review.missing, []);
  const x = syncedAsset(a, r.changes[0].item, 0, '2026-12-26', 1);
  assert.equal(x.qty, 3); assert.equal(x.price, 100000); assert.equal(x.ticker, undefined); assert.match(x.lots[0].note, /^한국투자증권/);
});

test('산 날 환율: 원화 매입금액만 바로잡고, 이미 맞으면 그대로 둔다', () => {
  const it = (sym, o = {}) => ({ src: 'kiwoom', acct: '1', symbol: sym, name: '가짜', country: 'US', currency: 'USD', qty: 2, avg: 50, cost: 100, value: 120, costKrw: 130000, costDay: true, ...o });
  const pay = (items) => cleanPayload({ broker: 'multi', read: ['kiwoom'], usdKrw: 1400, items });
  const own = (sym) => { const a = asset('kiwoom', sym, 2); a.brokerSnapshot = { ...a.brokerSnapshot, currency: 'USD', quantity: 2, avgNative: 50, purchaseAmountKrw: 140000 }; return a; };
  const r = planSync([own('AAA')], pay([it('AAA')]));
  assert.equal(r.changes.length, 1); assert.equal(r.changes[0].krwOnly, true); assert.equal(r.review.many, 0);
  const x = syncedAsset(own('AAA'), r.changes[0].item, 1400, '2026-12-26', 1);
  assert.equal(x.qty, 2); assert.equal(x.price, 65000); assert.equal(x.brokerSnapshot.buyRate, 1300); assert.equal(x.evalAmount, 168000);
  assert.equal(planSync([x], pay([it('AAA')])).changes.length, 0);
  assert.equal(planSync([x], pay([it('AAA', { costKrw: 130050 })])).changes.length, 0, '조금 움직인 환율로는 다시 적지 않는다');
  // 환율을 못 받아 원화 금액 없이 온 날: 그대로 두고, 더 샀으면 늘어난 만큼만 지금 환율로
  const none = (o) => { const y = it('AAA', o); delete y.costKrw; delete y.costDay; return y; };
  assert.equal(planSync([x], pay([none()])).changes.length, 0);
  assert.equal(syncedAsset(x, pay([none({ qty: 3, cost: 150 })]).items[0], 1400, '2026-12-26', 1).brokerSnapshot.purchaseAmountKrw, 200000);
  // 6개가 한꺼번에 원화만 바뀌어도 멈추지 않고 5개씩
  const six = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], m = planSync(six.map(own), pay(six.map((s) => it(s))));
  assert.equal(m.review.many, 0); assert.equal(m.changes.length, 5);
  const q = planSync(six.map(own), pay(six.map((s) => it(s, { qty: 3 })))); assert.equal(q.review.many, 6); assert.equal(q.changes.length, 0);
  for (const bad of [{ costKrw: 100 }, { costKrw: 1e9 }, { costDay: 'x' }, { currency: 'KRW' }]) assert.equal(pay([it('AAA', bad)]), null);
});
