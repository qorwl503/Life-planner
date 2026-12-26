// 💰 증권사 '입금·출금 안내'(잔액이 적힌 것) → 현금·CMA 자산의 잔액 (판단만 한다. 저장은 index.js)
//   · 금액을 더하고 빼지 않는다. 알림에 적힌 잔액으로 맞춘다 — 같은 알림이 두 번 와도, 하나를 놓쳐도 틀어지지 않는다
//   · 계좌번호·이름은 돌려주지도 저장하지도 않는다
const BROKERS = [[/미래에셋/, ['미래에셋', 'CMA']]];   // 실제 문구를 확인한 곳만. CMA 는 이름에 증권사가 없을 때 쓴다
const NUM = '(\\d{1,3}(?:,\\d{3})+|\\d+)(?![\\d,])';
const num = (t, names) => { const m = t.match(new RegExp('(?<![가-힣])(?:' + names + ')\\s*[:：]?\\s*' + NUM)); return m ? Number(m[1].replace(/,/g, '')) : null; };
const CASH = ['현금', '예적금'];

// { amount(+입금 -출금), balance, names } · null 잔액이 적힌 입출금 안내가 아님
export function readCash(text) {
  const t = String(text || '').replace(/\r/g, '').slice(0, 2000);
  const b = BROKERS.find(([re]) => re.test(t));
  if (!b || /\(광고\)|\[광고\]|이벤트|체결|예정|취소|실패|[ㅋㅎㅠㅜ]{2}|USD|\$|달러|외화/.test(t)) return null;
  const inn = num(t, '입금액|입금금액'), out = num(t, '출금액|출금금액|이체금액'), balance = num(t, '잔액|출금\\s*후\\s*잔액|입금\\s*후\\s*잔액');
  if ((inn === null) === (out === null) || balance === null || !(balance < 1e11)) return null;
  return { amount: inn !== null ? inn : -out, balance, names: b[1] };
}

// 어느 자산인가. 이름·메모에 증권사 이름이 있는 현금 자산, 없으면 CMA. 하나로 정해지지 않으면 null
export function matchCash(assets, names) {
  const list = (assets || []).filter((a) => a && CASH.includes(a.type));
  for (const n of names) {
    const hit = list.filter((a) => (String(a.name || '') + ' ' + String(a.note || '')).toUpperCase().includes(n));
    if (hit.length) return hit.length === 1 ? hit[0] : null;
  }
  return null;
}

// { asset, old } 새 잔액 · { same } 이미 그 값 · { odd } 이 자산의 잔액으로 보기 어려움(다른 계좌이거나 숫자가 잘림)
export function applyCash(a, c, now = Date.now()) {
  const old = Math.round((Number(a.qty) || 1) * (Number(a.price) || 0));
  if (old === c.balance) return { same: true, old };
  const gap = Math.abs(c.balance - (old + c.amount));   // 놓친 알림·이자만큼은 어긋날 수 있다
  if (Math.min(gap, Math.abs(c.balance - old)) > Math.max(100000, old * 0.1)) return { odd: true, old };
  const x = JSON.parse(JSON.stringify(a));
  if (Array.isArray(x.lots) && x.lots.length) x.initialBalance = c.balance - x.lots.reduce((n, l) => n + (Number(l.exactAmount) > 0 ? Number(l.exactAmount) : (Number(l.qty) || 0) * (Number(l.price) || 0)), 0);
  x.qty = 1; x.price = c.balance; x.editedBy = 'ai'; x.editedAt = now;
  return { asset: x, old };
}
