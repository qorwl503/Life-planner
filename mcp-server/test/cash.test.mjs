import test from 'node:test';
import assert from 'node:assert/strict';
import { readCash, matchCash, applyCash } from '../src/cash.js';
const note = (kind, amt, bal, tail = '원') => `미래에셋증권\n[미래에셋증권] ${kind}\n123-45**-**67-0\n${kind}액: ${amt}${tail}\n잔액: ${bal}${tail}`;
const A = (o) => ({ id: 1, name: '비상금 cma 현금', type: '현금', qty: 1, price: 5000000, ...o });
test('입금·출금 안내에서 금액과 잔액만 읽는다', () => {
  assert.deepEqual(readCash(note('입금', '1,000', '5,001,000')), { amount: 1000, balance: 5001000, names: ['미래에셋', 'CMA'] });
  assert.equal(readCash(note('출금', '30,000', '4,970,000', '')).amount, -30000);
  assert.equal(readCash(note('입금', '1,000', '5,001,000', '...')).balance, 5001000);
  assert.equal(readCash(note('입금', '1,000', '5,001,000').replace(/\n/g, ' ')).balance, 5001000);
  assert.equal(readCash(note('출금', '5,000', '0')).balance, 0);
  assert.equal(JSON.stringify(readCash(note('입금', '1,000', '5,001,000'))).includes('123'), false);
});
test('다른 알림은 건드리지 않는다', () => {
  for (const t of ['미래에셋증권\n[미래에셋증권] 알리미서비스 안내\n\n홍길동 고객님\n123-45**-**67-0', '미래에셋증권\n(광고) 입금액: 1,000 잔액: 5,000 이벤트', '친구\n입금액: 1,000 잔액: 5,000',
    '미래에셋증권\n입금액: 1,000', '미래에셋증권\n잔액: 5,000,000', '미래에셋증권\n입금액: 100 USD\n잔액: 500 USD', '미래에셋증권\n입금액: 1,000\n잔액: 5,001,0', '신한카드 1,000원 승인']) assert.equal(readCash(t), null, t);
});
test('자산이 하나로 정해질 때만 고른다', () => {
  const s = A({ id: 9, name: 'CMA ETF', type: '국내ETF' }), n = ['미래에셋', 'CMA'];
  assert.equal(matchCash([s, A()], n).id, 1);
  assert.equal(matchCash([A(), A({ id: 2, name: '미래에셋 통장' })], n).id, 2);
  assert.equal(matchCash([A(), A({ id: 2 })], n), null); assert.equal(matchCash([s], n), null); assert.equal(matchCash(null, n), null);
});
test('잔액으로 맞추고, 두 번 와도 그대로, 이상하면 멈춘다', () => {
  const c = readCash(note('입금', '1,000', '4,999,200')), r = applyCash(A(), c, 5);
  assert.equal(r.asset.price, 4999200); assert.equal(r.old, 5000000); assert.equal(applyCash(r.asset, c).same, true);
  assert.ok(applyCash(A(), { amount: 1000, balance: 5001 }).odd);                      // 잘린 숫자·다른 계좌
  assert.equal(applyCash(A(), { amount: -4000000, balance: 1000000 }).asset.price, 1000000);   // 크게 빠져도 금액이 맞으면 반영
  assert.equal(applyCash(A({ lots: [{ exactAmount: 300000 }] }), { amount: 1000, balance: 5001000 }).asset.initialBalance, 4701000);
});
