// ↩️ 결제 취소 → 원래 결제와 짝짓기 (판단만 한다. 저장은 index.js)
// ⚠️ 아래 표시 사이는 index.html 과 글자까지 같아야 한다 (test/cancel.test.mjs 가 비교한다)
// [취소 짝짓기 시작]
const CANCEL_DAYS = 120;
function normStore(x) {
  return String(x || '').replace(/(가맹점명?|사용처|이용처|상호)\s*[:：]/g, '').replace(/\([^)]*\)|\[[^\]]*\]|㈜|주식회사|\s+/g, '').replace(/(승인|매입|매출|결제|거래)?(취소|환불)/g, '').toLowerCase();
}
// 가게 이름은 카드사마다 잘려서 온다 → 한쪽이 다른 쪽을 품으면 같은 가게. 메모를 고쳤어도 처음 온 이름(payStore)으로 알아본다
function storeHit(ns, names) {
  return names.some(v => { const n = normStore(v); return n.length > 1 && ns.length > 1 && (n.includes(ns) || ns.includes(n)); });
}
function cancelledOf(rows, id) {
  return (rows || []).filter(x => x && x.cancelOf != null && String(x.cancelOf) === String(id)).reduce((n, x) => n + (Number(x.amt) || 0), 0);
}
function cancelCands(rows, c, loose) {
  const amt = Number(c.amount) || 0, day = String(c.dateKey), ns = normStore(c.store);
  const from = new Date(Date.parse(day + 'T00:00:00Z') - CANCEL_DAYS * 86400000).toISOString().slice(0, 10);
  return (rows || []).filter(e => {
    if (!e || e.type === 'income' || e.type === 'transfer' || e.cancelOf != null) return false;
    const d = String(e.dateKey || '');
    if (!d || d > day || d < from) return false;
    if ((Number(e.amt) || 0) - cancelledOf(rows, e.id) < amt) return false;   // 남은 금액보다 많이 취소할 수 없다
    if (loose) return true;
    if (ns && (normStore(e.memo) || normStore(e.payStore))) return storeHit(ns, [e.payStore, e.memo]);
    return !ns && Number(e.amt) === amt;                  // 가맹점을 모르면 금액이 똑같은 것만
  }).sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)) || (Number(b.payAt || b.id) || 0) - (Number(a.payAt || a.id) || 0));
}
function pickCancel(rows, c) {
  const cands = cancelCands(rows, c), exact = cands.filter(e => Number(e.amt) === Number(c.amount));
  if (exact.length === 1) return exact[0];
  if (exact.length === 0) return cands.length === 1 ? cands[0] : null;   // 부분 취소
  // 같은 날 같은 가게 같은 금액이면 어느 것을 취소해도 합계가 같다 → 가장 최근 것
  const a = exact[0], na = normStore(a.payStore || a.memo);
  return na && exact.every(e => e.dateKey === a.dateKey && storeHit(na, [e.payStore, e.memo])) ? a : null;
}
// 이미 적힌(또는 기다리는) 같은 취소. 카드사와 토스가 따로 알려도 한 번만 넣는다. 알림에 적힌 취소 시각이 서로 다르면 다른 취소다
function sameCancel(rows, pend, c, now) {
  const ns = normStore(c.store), mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const same = (o, names, at) => {
    if (names.some(v => normStore(v)) && ns && !storeHit(ns, names)) return false;
    if (o.payClock && c.payClock && Math.abs(mins(o.payClock) - mins(c.payClock)) > 1) return false;
    return o.dateKey === c.dateKey || (at > 0 && Math.abs(now - at) < 600000);
  };
  return (rows || []).find(x => {
    if (!x || x.type !== 'income' || Number(x.amt) !== Number(c.amount) || !(x.cancelOf != null || x.cat === '환불' || /취소|환불/.test(x.memo || ''))) return false;
    const o = x.cancelOf != null && rows.find(e => e && String(e.id) === String(x.cancelOf));
    return same(x, [x.payStore, x.memo, o && o.payStore, o && o.memo], Number(x.payAt) || 0);
  }) || (pend || []).find(p => p && Number(p.amount) === Number(c.amount) && same(p, [p.store], Number(p.at) || 0)) || null;
}
// [취소 짝짓기 끝]
export { normStore, storeHit, cancelledOf, cancelCands, pickCancel, sameCancel };
