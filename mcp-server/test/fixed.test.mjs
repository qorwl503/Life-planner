import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixedMatch } from '../src/fixed.js';
import { pickCancel, sameCancel } from '../src/cancel.js';
import { readPay, findSamePay } from '../src/pay.js';
import { readCash } from '../src/cash.js';
import { readTrade } from '../src/trade.js';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('../../index.html'), src = read('../src/index.js'), push = read('../../push-worker.js');
const fnOf = (s, name) => { const i = s.search(new RegExp('^(async )?function ' + name + '\\(', 'm')); assert.ok(i >= 0, name); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const cut = (s, name) => s.slice(s.indexOf(`// [${name} 시작]`), s.indexOf(`// [${name} 끝]`));
const F = (id, name, amt, day, x) => ({ id, name, amt, day, cat: '구독', cycle: 'monthly', ...x });
const FX = [F(1, '넷플릭스', 17000, 10), F(2, '챗GPT', 29000, 29), F(3, '음악', 11900, 31), F(4, 'S&P 자동매수', 50000, 10, { autoBuy: true }), F(5, '청소', 50000, 10, { cycle: 'weekly', dow: 1 })];
const hit = (amount, store, dateKey, rows = [], fixed = FX) => { const f = fixedMatch(fixed, rows, { id: 'new', amount, store, dateKey }); return f && f.id; };

test('판단 함수는 앱과 글자까지 같다', () => { assert.ok(cut(app, '고정비 짝짓기').length > 500); assert.equal(cut(app, '고정비 짝짓기'), cut(read('../src/fixed.js'), '고정비 짝짓기')); });
test('고정비로 보는 것과 아닌 것', () => {
  assert.equal(hit(17000, 'NETFLIX.COM', '2026-12-10'), 1); assert.equal(hit(17000, '넷플릭스서비시스코리아', '2026-12-25'), 1, '이름과 금액이 맞으면 날짜는 안 본다');
  assert.equal(hit(30100, 'OPENAI *CHATGPT', '2026-12-30'), 2, '환율로 조금 다른 금액'); assert.equal(hit(30100, 'OPENAI', '2026-12-15'), null);
  assert.equal(hit(11900, '드림어스컴퍼니', '2027-01-01'), 3, '이름이 달라도 금액이 똑같고 결제일 무렵(말일 → 다음 달 1일)'); assert.equal(hit(11900, '드림어스컴퍼니', '2026-12-15'), null);
  assert.equal(hit(17000, '김밥천국', '2026-12-10'), null, '천 원 단위 금액은 우연일 수 있다'); assert.equal(hit(17000, '', '2026-12-10'), 1);
  assert.equal(hit(50000, '키움', '2026-12-10'), null, '자동매수·매주 항목은 빼고'); assert.equal(hit(17000, '넷플릭스', '2026-12-10', [], [F(1, '넷플릭스', 17000, 10, { skipMonths: ['2026-12'] })]), null);
  assert.equal(hit(17000, '넷플릭스', '2026-12-10', [{ id: 9, fixedOf: 1, dateKey: '2026-12-09' }]), null, '한 달에 한 번'); assert.equal(hit(17000, '넷플릭스', '2027-01-10', [{ id: 9, fixedOf: 1, dateKey: '2026-12-09' }]), 1);
  assert.equal(hit(17000, '넷플릭스', '2026-12-10', [{ id: 9, notFixed: 1, memo: '넷플릭스', dateKey: '2026-11-10' }]), null, '아니라고 한 가게');
  assert.equal(hit(12900, '드림어스컴퍼니', '2027-01-15', [{ id: 9, fixedOf: 3, payStore: '드림어스컴퍼니', dateKey: '2026-12-31' }]), 3, '한 번 알려 준 가게는 기억한다');
  assert.equal(hit(9900, '', '2026-12-10', [], [F(1, '가', 9900, 10), F(2, '나', 9900, 11)]), null, '둘 다 맞으면 정하지 않는다');
  assert.equal(hit(17000, '넷플릭스', ''), null); assert.equal(fixedMatch(undefined, undefined, { amount: 1, dateKey: '2026-12-10' }), null);
});
test('칸 이름을 가게로 읽지 않는다', () => {
  const NOW = Date.parse('2026-12-30T12:00:00+09:00'), one = (t) => readPay({ via: 'noti', text: t }, NOW).items[0];
  assert.equal(one('신한카드\n[신한체크승인] 홍*동(0000)\n- 승인일시: 12/30 11:51\n- 승인금액: 9,900원').store, '');
  assert.equal(one('신한카드\n[신한체크승인] 홍*동(0000)\n- 승인일시: 12/30 11:51\n- 승인금액: 9,900원\n- 가맹점명: 주식회사 한빛상사').store, '한빛상사');
  assert.equal(one('신한카드\n[신한체크승인] 홍*동(0000)\n- 가맹점명: 한빛상사\n- 승인일시: 12/30 11:51\n- 승인금액: 9,900원').store, '한빛상사');
});
const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), dd = Number(day.slice(8));
test('서버: 구독료는 고정비 결제로 적고, 두 번 알려도 한 번만', async () => {
  const db = { budget: { expenses: [], fixed: [F(1, '넷플릭스', 17000, dd)] }, dataVersion: 0 };
  let ver = 0;
  const deps = { fixedMatch, pickCancel, sameCancel, readPay, readTrade, readCash, findSamePay, json: (x) => x, str: (x, n) => String(x == null ? '' : x).slice(0, n), payUid: async () => 'u', allowedUids: () => ['u'], rateOk: () => true, userIdToken: async () => 't', assertEnabled: async () => ({}), recordTrade: null, recordCash: null,
    pickCat: async () => '통신·구독', EXP_CATS: [], fpath: (...p) => p.join('.'), toFs: (v) => (v && v.tool ? { mapValue: { fields: v } } : v), docName: () => 'd', byName: () => '', sha256hex: async () => 'h', approvalReason: async () => '', fsGetPath: async () => null,
    fsGet: async (e, t, u, paths) => { const r = structuredClone(db); if (!paths.includes('budget.fixed')) delete r.budget.fixed; const updateTime = ver; await new Promise((ok) => setTimeout(ok, 5)); return { data: r, updateTime }; },
    fsCommit: async (e, t, w) => { if (w[0].currentDocument.updateTime !== ver) return { conflict: true }; ver++; assert.deepEqual(w[0].updateTransforms.map((x) => x.fieldPath), ['budget.expenses']); db.budget.expenses.push(...w[0].updateTransforms[0].appendMissingElements.values); return { ok: true }; } };
  const run = new Function(...Object.keys(deps), fnOf(src, 'writeChange') + fnOf(src, 'recordCancel') + fnOf(src, 'handlePay') + 'return handlePay')(...Object.values(deps));
  const send = (text) => run({ method: 'POST', headers: { get: () => null }, json: async () => ({ via: 'noti', text }) }, {});
  const r = await Promise.all([send('토스\n17,000원 결제\nNETFLIX'), send('신한카드\n17,000원 승인\n넷플릭스')]);
  assert.deepEqual(r.map((x) => x.results[0].state).sort(), ['added', 'duplicate']); assert.equal(db.budget.expenses.length, 1);
  const e = db.budget.expenses[0]; assert.deepEqual([e.type, e.cat, e.fixedOf, e.from, e.to], ['transfer', '고정비', 1, '카드', '넷플릭스']);
  const note = new Function('cashNotice', 'tradeNotice', 'cancelNotice', fnOf(push, 'payNotice') + 'return payNotice')()({ results: r.find((x) => x.results[0].state === 'added').results });
  assert.match(note.title, /고정비 결제/); assert.match(note.body, /넷플릭스 17,000원 · 고정비라/);
  db.budget.fixed.push(F(6, '월세', 700000, dd)); await run({ method: 'POST', headers: { get: () => null }, json: async () => ({ via: 'sms', text: '[Web발신] 출금 700,000원 월세 이체' }) }, {});
  const w = db.budget.expenses.pop(); assert.deepEqual([w.fixedOf, w.from], [6, '계좌이체']);
  const c = await send('토스\n4,500원 결제\n스타벅스'); assert.equal(c.results[0].fixed, undefined); assert.equal(db.budget.expenses[1].type, 'expense');
});
test('앱: 겹친 결제 확인 → 고정비 → 되돌리기', () => {
  const budget = { fixed: [F(1, '넷플릭스', 17000, dd)], expenses: [{ id: 7, type: 'expense', cat: '기타', amt: 17000, memo: '넷플릭스', dateKey: day }, { id: 8, type: 'expense', cat: '식비', amt: 9000, memo: '김밥', dateKey: day }] };
  const line = (n) => app.split('\n').find((l) => l.startsWith(n));
  const A = new Function('budget', 'todayKey', 'saveData', 'showToast', 'closeModal', 'renderMoney', 'openFixedSuspects', 'isSpendRow', cut(app, '취소 짝짓기') + cut(app, '고정비 짝짓기') + [line('function cancelledSoFar('), line('const asPay ='), line('function setFixedRow(')].join('\n') + '\n'
    + ['markFixedPaid', 'fixedSuspects', 'answerFixed', 'chooseFixed', 'undoFixedRow', 'addParsedExpense'].map((n) => fnOf(app, n)).join('') + 'return { markFixedPaid, fixedSuspects, answerFixed, chooseFixed, undoFixedRow, addParsedExpense }')(
    budget, () => day, () => {}, () => {}, () => {}, () => {}, () => {}, (e) => e.type === 'expense');
  assert.deepEqual(A.fixedSuspects().map((x) => x.e.id), [7]);
  A.answerFixed('7', true); const e = budget.expenses[0]; assert.deepEqual([e.type, e.cat, e.to, budget.fixed[0].paid], ['transfer', '고정비', '넷플릭스', true]);
  budget.fixed[0].paid = false; assert.equal(A.markFixedPaid(), 0, '직접 푼 것은 다시 켜지 않는다');
  A.undoFixedRow('7'); assert.deepEqual([e.type, e.cat, e.fixedOf, e.to], ['expense', '기타', undefined, undefined]); assert.equal(A.fixedSuspects().length, 0, '아니라고 한 것은 다시 묻지 않는다');
  A.chooseFixed('8', '1'); assert.equal(budget.expenses[1].fixedOf, 1); assert.equal(budget.expenses[1].wasCat, '식비');
});
