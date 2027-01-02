import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../src/cancel.js';
import { readPay } from '../src/pay.js';
import { readCash } from '../src/cash.js';
import { readTrade } from '../src/trade.js';
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = read('../../index.html'), src = read('../src/index.js'), push = read('../../push-worker.js');
const NOW = Date.parse('2026-12-29T21:47:00+09:00'), GYM = '가나구시설안전관리공단';
const REAL = '신한카드\n[신한체크취소] 홍*동(0000)\n- 취소일시: 12/29 21:46\n- 취소금액: 31,000원\n- 가맹점명: 가나구시설안전관리공단';
const noti = (text) => readPay({ via: 'noti', text }, NOW);
const fnOf = (s, name) => { const i = s.search(new RegExp('^(async )?function ' + name + '\\(', 'm')); assert.ok(i >= 0, name); return s.slice(i, s.indexOf('\n}\n', i) + 3); };
const block = (s) => s.slice(s.indexOf('// [취소 짝짓기 시작]'), s.indexOf('// [취소 짝짓기 끝]'));

test('짝짓기 규칙은 앱과 글자까지 같다', () => { assert.ok(block(app).length > 500); assert.equal(block(app), block(read('../src/cancel.js'))); });

test('끝난 취소·환불만 읽는다', () => {
  for (const via of ['noti', 'sms']) assert.deepEqual(readPay({ via, text: REAL }, NOW).cancel, { amount: 31000, store: GYM, dateKey: '2026-12-29', payClock: '21:46' });
  assert.equal(readCash(REAL), null); assert.equal(readTrade(REAL, NOW), null);
  const ok = { '취소 완료 12,340원': '', '매출취소 12,340원': '', '[취소] 12,340원': '', '12,340원이 환불되었습니다': '', '[취소] 12,340원 한빛상사': '한빛상사', '한빛상사에서 12,340원 환불 완료': '한빛상사',
    '신한카드\n[신한카드 승인취소] 홍*동 12,340원(일시불) 12/29 18:20 한빛상사 누적 523,100원': '한빛상사', '토스\n12,340원 결제 취소\n한빛상사 | 토스뱅크 체크카드': '한빛상사', '결제가 취소되었습니다\n12,340원\n한빛상사': '한빛상사',
    '카카오페이\n결제 취소 완료\n한빛상사 12,340원': '한빛상사', '네이버페이\n한빛상사 12,340원 결제가 취소되었어요. 자세히 확인해보세요': '한빛상사', '결제금액 50,000원\n취소금액 12,340원\n사용처: 한빛상사': '한빛상사', '삼성카드\n삼성1234취소 홍*동\n12,340원 일시불\n12/29 12:10 한빛상사': '한빛상사' };
  for (const [t, store] of Object.entries(ok)) { const r = noti(t); assert.deepEqual(r.cancel && [r.cancel.amount, r.cancel.store, r.cancel.dateKey], [12340, store, '2026-12-29'], t + ' → ' + JSON.stringify(r)); }
  for (const t of ['12,340원 취소 가능', '결제 취소 시 12,340원 환불', '취소 시 12,340원이 환불됩니다', '12,340원 환불 예정', '취소 불가 상품 12,340원', '환불 신청이 접수됐어요 12,340원', '환불 요청 완료 12,340원', '(광고) 취소 완료 고객 12,340원 쿠폰',
    '친구\n12,340원 결제 취소했어?', '친구\n12,340원 취소해줘', '승인거절 취소 12,340원', '최대 30,000원 환불 이벤트', '예약이 취소되었습니다', '결제 취소는 7일 안에 가능 12,340원'])
    assert.ok(noti(t).skip, t + ' → ' + JSON.stringify(noti(t)));
  assert.ok(noti('해외승인 취소 USD 12.30 AMAZON').defer);
  assert.equal(noti('4,500원 결제\n스타벅스').items.length, 1);
});

const pay = (id, x) => ({ id, dateKey: '2026-12-28', amt: 31000, cat: '운동', type: 'expense', memo: '가맹점명: 가나구시설안전관리공', ...x });
const c = { amount: 31000, store: GYM, dateKey: '2026-12-29', payClock: '21:46' };
test('원래 결제 고르기', () => {
  assert.equal(C.pickCancel([pay(1)], c).id, 1, '잘린 가게 이름');
  assert.equal(C.pickCancel([pay(1), pay(2)], c).id, 2, '같은 날 같은 가게·금액이면 가장 최근 것');
  assert.equal(C.pickCancel([pay(1), pay(2), { id: 3, type: 'income', amt: 31000, cancelOf: 2, dateKey: '2026-12-29' }], c).id, 1, '이미 취소된 것은 빼고');
  assert.equal(C.pickCancel([pay(1), pay(2, { dateKey: '2026-12-27' })], c), null, '다른 날이면 묻는다');
  assert.equal(C.pickCancel([pay(1, { memo: '수영강습', payStore: GYM })], c).id, 1, '메모를 고쳤어도');
  assert.equal(C.pickCancel([pay(1, { memo: '스타벅스' })], c), null); assert.equal(C.pickCancel([], c), null);
  assert.equal(C.pickCancel([pay(1)], { ...c, amount: 10000 }).id, 1, '부분 취소'); assert.equal(C.pickCancel([pay(1)], { ...c, amount: 60000 }), null);
  assert.equal(C.pickCancel([pay(1), pay(2, { memo: '이마트' })], { ...c, store: '' }), null, '가게를 모르고 후보가 다르면 묻는다');
  assert.equal(C.pickCancel([pay(1, { dateKey: '2026-08-01' })], c), null, '120일이 지난 결제');
});

function server(expenses, pendingCancels) {
  const db = { budget: { expenses: structuredClone(expenses), ...(pendingCancels ? { pendingCancels } : {}) }, dataVersion: 0 };
  let ver = 0;
  const deps = { ...C, readPay, readTrade, readCash, json: (x) => x, str: (x, n) => String(x == null ? '' : x).slice(0, n), payUid: async () => 'u', allowedUids: () => ['u'], rateOk: () => true, userIdToken: async () => 't', assertEnabled: async () => ({}),
    recordTrade: null, recordCash: null, pickCat: async () => '기타', findSamePay: () => null, fixedMatch: () => null, EXP_CATS: [], fpath: (...p) => p.join('.'), toFs: (v) => (v && v.tool ? { mapValue: { fields: v } } : v), docName: () => 'doc', byName: () => '', sha256hex: async () => 'h',
    fsGet: async () => { const r = { data: structuredClone(db), updateTime: ver }; await new Promise((ok) => setTimeout(ok, 5)); return r; }, fsGetPath: async () => null, approvalReason: async () => '',
    fsCommit: async (e, t, w) => { if (w[0].currentDocument.updateTime !== ver) return { conflict: true }; ver++; assert.deepEqual(w[0].updateTransforms.map((x) => x.fieldPath), ['budget.expenses'], '규칙이 허용한 칸만 쓴다'); db.budget.expenses.push(...w[0].updateTransforms[0].appendMissingElements.values); return { ok: true }; } };
  const run = new Function(...Object.keys(deps), fnOf(src, 'writeChange') + fnOf(src, 'recordCancel') + fnOf(src, 'handlePay') + 'return handlePay')(...Object.values(deps));
  const send = (text, via = 'noti') => run({ method: 'POST', headers: { get: () => null }, json: async () => ({ via, text }) }, {});
  return { db, send, refunds: () => db.budget.expenses.filter((x) => x.type === 'income') };
}
const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), md = day.slice(5).replace('-', '/');
const now = (t, clock = '21:46') => t.replace('12/29 21:46', md + ' ' + clock);
test('서버: 실제 형식을 바로 환불로 적고, 두 번 와도 한 번만', async () => {
  const s = server([pay(1, { dateKey: day }), pay(2, { dateKey: day })]);
  const r = await Promise.all([s.send(now(REAL)), s.send('토스\n31,000원 결제 취소\n' + GYM), s.send(now(REAL), 'sms')]);
  assert.deepEqual(r.map((x) => x.cancel.state).sort(), ['added', 'duplicate', 'duplicate']);
  const [x] = s.refunds(); assert.equal(s.refunds().length, 1); assert.deepEqual([x.cat, x.type, x.cancelOf, x.amt, x.dateKey], ['환불', 'income', 2, 31000, day]);
  assert.equal((await s.send(now(REAL, '21:55'))).cancel.state, 'added', '시각이 다르면 다른 취소'); assert.equal(s.refunds()[1].cancelOf, 1);
});
test('서버: 손으로 적은 환불이 있으면 다시 넣지 않는다', async () => {
  const s = server([pay(1, { dateKey: day }), pay(2, { dateKey: day }), { id: 3, dateKey: day, amt: 31000, cat: '운동', type: 'income', memo: GYM + ' 결제 취소 환불' }]);
  const r = await s.send(now(REAL)); assert.equal(r.cancel.state, 'duplicate'); assert.equal(r.cancel.late, true); assert.equal(s.refunds().length, 1);
});
test('서버: 못 정하면 읽은 값만 앱에 넘긴다', async () => {
  const s = server([]), r = await s.send(now(REAL));
  assert.deepEqual(r, { handled: false, reason: '취소 확인', wait: { amount: 31000, store: GYM, dateKey: day, payClock: '21:46' } }); assert.equal(s.refunds().length, 0);
  const p = server([], [{ amount: 31000, store: GYM, dateKey: day, at: Date.now() }]); assert.equal((await p.send(now(REAL))).cancel.state, 'duplicate');
});
test('앱: 넘겨받은 취소를 대기에 넣고, 고르면 이어지고, 다시 와도 한 번만', () => {
  const budget = { expenses: [pay(1), pay(2, { dateKey: '2026-12-27' })] };
  const A = new Function('budget', 'todayKey', 'saveData', 'showToast', 'closeModal', 'renderMoney', 'openPendingCancels', 'confirm', block(app) + ['cancelledSoFar(', 'cancelRemaining(', 'cancelCandidates('].map((n) => app.split('\n').find((l) => l.startsWith('function ' + n))).join('\n') + '\n'
    + fnOf(app, 'cancelEntry') + fnOf(app, 'ledgerAddCancel') + fnOf(app, 'resolvePendingCancel') + 'return { ledgerAddCancel, resolvePendingCancel, cancelCandidates }')(budget, () => '2026-12-29', () => {}, () => {}, () => {}, () => {}, () => {}, () => true);
  assert.equal(A.ledgerAddCancel({ ...c, at: NOW }), true); assert.equal(budget.pendingCancels.length, 1);
  assert.equal(A.ledgerAddCancel({ ...c, payClock: '', at: NOW + 5000 }), false); assert.equal(A.cancelCandidates({ ...c }).length, 2);
  A.resolvePendingCancel(budget.pendingCancels[0].id, '1'); assert.equal(budget.pendingCancels.length, 0);
  const e = budget.expenses[2]; assert.deepEqual([e.cancelOf, e.amt, e.payClock, e.payStore], [1, 31000, '21:46', GYM]);
  assert.equal(A.ledgerAddCancel({ ...c, at: NOW + 9e6 }), false);
  assert.equal(A.ledgerAddCancel({ amount: 31000, store: GYM, dateKey: '2026-12-29', payClock: '22:30', at: NOW }), true); assert.equal(budget.expenses[3].cancelOf, 2);
});
test('알림 서버: 결과를 알리고, 대기 건은 읽은 값만 수신함에', async () => {
  const wrote = [], sent = [], notes = [];
  const K = new Function('adminInboxWrite', 'noteRelay', 'sendToUser', 'json', 'cashNotice', 'tradeNotice', fnOf(push, 'teller') + fnOf(push, 'keepCancel') + fnOf(push, 'cancelNotice') + fnOf(push, 'payNotice') + 'return { teller, keepCancel, payNotice }')(
    async (e, u, k, b) => { wrote.push([k, JSON.parse(b)]); return { ok: true }; }, async (...a) => notes.push(a), async (e, u, m) => { sent.push(m); return { sent: 1 }; }, (x) => x);
  const r = await K.keepCancel({}, 'u', c, K.teller({}, 'u', false)); assert.deepEqual([r.ok, r.cancel], [true, 'wait']); assert.equal(wrote[0][0], 'expenseInbox'); assert.deepEqual(Object.keys(wrote[0][1].fields).sort(), ['at', 'cancel']);
  assert.match(sent[0].title, /골라 주세요/); assert.match(sent[0].url, /open=cancel/);
  const own = await K.keepCancel({}, 'u', c, K.teller({}, 'u', true)); assert.equal(sent.length, 1, '안드로이드 앱이 띄우면 웹 알림은 안 보낸다'); assert.match(own.notice.title, /골라 주세요/);
  const n = (state, late) => K.payNotice({ results: [], cancel: { amount: 12340, store: '한빛상사', state, late } });
  assert.match(n('added').title, /취소를 가계부에 반영했어요/); assert.match(n('added').body, /12,340원/); assert.equal(n('duplicate'), null); assert.match(n('duplicate', true).title, /이미 적은/); assert.match(n('pending').title, /승인/);
});
