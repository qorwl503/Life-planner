// 실행: cd mcp-server && node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readPay, findSamePay, guessCat, learnedCat, pickCat, askCat } from '../src/pay.js';
const NOW = Date.parse('2026-12-22T14:35:00+09:00');
const sms = (text) => readPay({ via: 'sms', text }, NOW);
const one = (r) => { assert.equal(r.items?.length, 1, JSON.stringify(r)); return r.items[0]; };
const is = (r, amount, store, date = '2026-12-22', income = false) => assert.deepEqual(one(r), { amount, store, date, income });

test('카드사 문자 형식', () => {
  is(sms('[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)12/22 14:32 스타벅스강남점 누적1,234,000원'), 12500, '스타벅스강남점');
  is(sms('[Web발신]\nKB국민카드1234승인\n홍*동님\n8,900원 일시불\n12/22 14:32\n할리스\n누적123,456원'), 8900, '할리스');
  is(sms('[Web발신]\n삼성1234승인 홍*동\n34,490원 일시불\n12/21 19:02 보쌈집\n누적500,000원'), 34490, '보쌈집', '2026-12-21');
  is(sms('[Web발신]\n[현대카드] 승인\n홍*동님\n59,215원 3개월\n12/22 10:00\n컬리\n누적1,000,000원'), 59215, '컬리');
  is(sms('[Web발신]\n하나카드(1*2*)승인 홍*동님 4,500원 일시불 12/22 08:10 GS25 역삼점 누적20,000원'), 4500, 'GS25 역삼점');
  is(sms('신한카드 12,500원 일시불 승인 스타벅스 11/28 14:32'), 12500, '스타벅스', '2026-11-28');
  is(sms('[토스뱅크] 6,000원 결제 | 메가커피'), 6000, '메가커피');
});
test('말로 한 내용·입금', () => {
  is(sms('스타벅스 5600원'), 5600, '스타벅스');
  is(sms('스타벅스에서 5600원 결제'), 5600, '스타벅스');
  is(sms('[Web발신] 12/22 14:32 입금 50,000원 김엄마 잔액 1,250,000원'), 50000, '김엄마', '2026-12-22', true);
});
test('돈이 안 나간 것은 건너뛰고, 애매한 것은 앱에 맡긴다', () => {
  assert.ok(sms('신한카드 승인거절 12,500원 한도초과 스타벅스').skip);
  assert.ok(sms('(광고) 5,000원 할인 쿠폰').skip);
  assert.ok(sms('12월 명세서 결제 1,200,000원').skip);
  assert.deepEqual(sms('신한카드 승인취소 12,500원 스타벅스').cancel, { amount: 12500, store: '스타벅스', dateKey: '2026-12-22', payClock: '' });
  assert.ok(sms('해외승인 USD 12.30 AMAZON').defer);
});
test('새해 첫날에 온 작년 문자', () => {
  const r = readPay({ via: 'sms', text: '신한카드 승인 5,000원 12/31 23:59 이디야' }, Date.parse('2027-01-01T00:01:00+09:00'));
  assert.equal(one(r).date, '2026-12-31');
});
test('Apple Pay', () => {
  for (const amount of ['₩12,500', '12500', '12,500원', '12500.00']) is(readPay({ via: 'wallet', amount, store: '스타벅스' }, NOW), 12500, '스타벅스');
  assert.ok(readPay({ via: 'wallet', amount: '$12.30', store: 'X' }, NOW).defer);
  assert.ok(readPay({ via: 'wallet', amount: '', store: 'X' }, NOW).defer);
});
test('알림 화면 캡처', () => {
  const r = readPay({ via: 'shot', text: '14:32\n12월 22일 화요일\n토스 지금\n12,500원 결제\n스타벅스 강남점\n카카오페이 5분 전\n결제 완료\n이디야커피에서 4,300원 결제\n쿠팡 1시간 전\n지금 5,000원 쿠폰 받기' }, NOW);
  assert.deepEqual(r.items.map((x) => [x.amount, x.store]), [[12500, '스타벅스 강남점'], [4300, '이디야커피']]);
  assert.ok(readPay({ via: 'shot', text: '토스\n12,500원 결제 취소\n스타벅스' }, NOW).defer);
  assert.ok(readPay({ via: 'shot', text: '배경화면' }, NOW).defer);
});
test('겹침 판단', () => {
  const it = { date: '2026-12-22', amount: 12500, store: '스타벅스', income: false };
  const row = (o) => [{ dateKey: '2026-12-22', amt: 12500, type: 'expense', memo: 'STARBUCKS KOREA', payVia: 'wallet', payAt: NOW - 60000, ...o }];
  assert.ok(findSamePay(row(), it, 'sms', NOW), 'Apple Pay 뒤 문자');
  assert.ok(!findSamePay(row({ payAt: NOW - 3600000 }), it, 'sms', NOW), '한 시간 뒤 같은 금액은 다른 결제');
  assert.ok(findSamePay(row({ payAt: NOW - 3600000 }), it, 'shot', NOW), '나중에 찍은 캡처');
  assert.ok(findSamePay(row({ payVia: 'sms', memo: '스타벅스강남' }), it, 'sms', NOW), '같은 문자 두 번');
  assert.ok(!findSamePay(row({ payVia: 'sms', memo: '이디야' }), it, 'sms', NOW), '가맹점이 다르면 다른 결제');
  assert.ok(!findSamePay(row({ payVia: undefined, memo: '점심' }), it, 'sms', NOW));
  assert.ok(findSamePay(row({ payVia: undefined, memo: '스타벅스' }), it, 'sms', NOW), '손으로 이미 적음');
});
test('분류', () => {
  const m = { 스타벅스강남점: '카페·간식', 쿠팡이츠: '배달', 쿠팡: '쇼핑·의류', 이마트24: '식비', 이마트성수: '마트·생필품', '모르는 곳': '기타', 'CU 역삼': '식비', 롯데하이마트: '쇼핑·의류', 'STARBUCKS KOREA': '카페·간식', 'OLIVE YOUNG': '마트·생필품' };
  for (const [k, v] of Object.entries(m)) assert.equal(guessCat(k), v, k);
});

test('고쳐 준 분류를 기억한다', async () => {
  const cats = ['식비', '카페·간식', '운동', '쇼핑·의류', '마트·생필품', '반려동물', '기타'];
  const e = (id, cat, x) => ({ id, dateKey: '2026-12-' + id, cat, type: 'expense', ...x });
  let asked = [];
  const ai = (response) => ({ run: async (m, q) => { asked.push(q.messages[1].content); return { response }; } });
  const rows = [e(10, '운동', { memo: '수영장 월회비', payStore: '가나시설관리공단' }), e(11, '기타', { payStore: '모르는집' }), e(12, '마트·생필품', { memo: '쿠팡 배터리' })];
  assert.equal(await pickCat(ai('식비'), rows, '가맹점명: 가나시설관리공단', cats), '운동', '메모를 바꿔도 처음 가게 이름으로 알아본다');
  assert.equal(await pickCat(ai('식비'), rows, '다라광역시 가나시설관리공단', cats), '운동', '이름이 조금 달라도');
  assert.equal(await pickCat(ai('식비'), rows, '쿠팡', cats), '쇼핑·의류', '비슷할 뿐인 기록보다 낱말 표가 먼저');
  assert.equal(await pickCat(ai('식비'), [e(13, '식비', { payStore: '스타벅스' })], '스타벅스', cats), '식비', '직접 고친 것이 낱말 표보다 먼저');
  assert.equal(learnedCat([e(10, '운동', { memo: '가게' }), e(11, '운동', { memo: '가게' }), e(12, '식비', { memo: '가게' })], '가게', cats), '운동', '한 번 다르게 적어도 안 바뀐다');
  assert.equal(asked.length, 0);
  assert.equal(await pickCat(ai('반려동물'), rows, '(주)모르는집', cats), '반려동물');
  assert.deepEqual(asked, ['가게 이름: 모르는집']);
  for (const bad of ['없는분류', '', null]) assert.equal(await pickCat(ai(bad), [], '처음본집', cats), '기타');
  assert.equal(await pickCat({ run: async () => { throw new Error('x'); } }, [], '처음본집', cats), '기타');
  assert.equal(await pickCat(undefined, [], '처음본집', cats), '기타');
  assert.equal(await askCat({ run: () => new Promise(() => {}) }, '처음본집', cats, 20), '');
  assert.equal(readPay({ via: 'noti', text: '신한카드\n결제 9,900원 승인\n가맹점명: 주식회사 가나다' }, NOW).items[0].store, '가나다');
});
test('인증번호·할인 광고 문자는 지출로 적지 않는다', () => {
  for (const text of ['인증번호 [482910] 결제 35,000원 타인에게 알려주지 마세요', '(이벤트) 지금 결제하면 10,000원 할인 쿠폰 사용하세요', '[Web발신] 결제 시 5,000원 할인'])
    assert.ok(readPay({ via: 'sms', text }).skip, text);
});

test('앱 알림: 결제만 적는다', () => {
  const ok = {
    '토스\n4,500원 결제\n스타벅스 강남점 | 토스뱅크 체크카드': [4500, '스타벅스 강남점'],
    '5,000원 결제 완료\n이디야커피': [5000, '이디야커피'],
    '이디야커피에서 4,300원 결제했어요\n43원 적립': [4300, '이디야커피'],
    '신한 SOL페이\n[신한카드 승인] 홍*동 12,300원(일시불) 12/22 18:20 GS25역삼점 누적 523,100원': [12300, 'GS25역삼점'],
    '삼성카드\n삼성1234승인 홍*동\n8,900원 일시불\n12/22 12:10 맥도날드\n누적1,234,567원': [8900, '맥도날드'],
    'KB국민카드\n[KB국민카드] 홍*동님 승인\n23,000원 일시불\n12/22 19:01\n올리브영': [23000, '올리브영'],
    '카카오페이\n결제 완료\n쿠팡 15,900원': [15900, '쿠팡'],
    '네이버페이\n네이버페이 결제 12,000원 다이소': [12000, '다이소'],
    '체크카드 사용 7,000원 김밥천국': [7000, '김밥천국'],
    '현대카드\n결제가 승인되었습니다\n9,900원\n무신사': [9900, '무신사'],
  };
  for (const [text, [amt, store]] of Object.entries(ok)) {
    const r = readPay({ via: 'noti', text }, NOW);
    assert.deepEqual(r.items && r.items.map((x) => [x.amount, x.store]), [[amt, store]], text + ' → ' + JSON.stringify(r));
  }
  for (const text of ['토스\n5,000원 받을 수 있어요! 지금 확인하세요', '홍길동님이 30,000원을 보냈어요', '홍길동님에게 30,000원을 보냈어요', '친구\n어제 밥값 15,000원 결제했어 보내줘',
    '토스\n포인트 120원 적립됐어요', '토스뱅크\n입금 30,000원 홍길동', '토스뱅크\n카드대금 출금 523,100원', '현대카드\n이번 달 결제금액 523,100원', '신한카드\n12/27 결제예정 금액 300,000원',
    '지금 결제하면 5,000원 할인', '네이버페이 결제 이벤트 10,000원', '승인거절 한도초과 50,000원', '인증번호 123456 결제 5,000원', '친구\n오늘 뭐해', '결제 요청 20,000원 홍길동', '최대 30,000원 사용 가능 쿠폰'])
    assert.ok(readPay({ via: 'noti', text }, NOW).skip, text + ' → ' + JSON.stringify(readPay({ via: 'noti', text }, NOW)));
  assert.equal(readPay({ via: 'noti', text: '토스\n12,500원 결제 취소\n스타벅스' }, NOW).cancel.store, '스타벅스');
  assert.ok(readPay({ via: 'noti', text: '해외승인 USD 12.30 AMAZON' }, NOW).defer);
  const it = { date: '2026-12-22', amount: 12500, store: '스타벅스강남', income: false };
  assert.ok(findSamePay([{ dateKey: '2026-12-22', amt: 12500, type: 'expense', memo: 'STARBUCKS', payVia: 'noti', payAt: NOW - 30000 }], it, 'noti', NOW), '토스와 카드사가 같이 알림');
  assert.ok(findSamePay([{ dateKey: '2026-12-22', amt: 12500, type: 'expense', memo: 'STARBUCKS', payVia: 'wallet', payAt: NOW - 30000 }], it, 'noti', NOW), 'Apple Pay 뒤 알림');
});
