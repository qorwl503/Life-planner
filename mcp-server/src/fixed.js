// 🔁 결제가 '고정지출'에 등록된 것인지 (판단만 한다). 고정비는 예산에서 이미 빠져 있어, 생활비에 또 더하면 두 번 계산된다
import { normStore, storeHit } from './cancel.js';
// ⚠️ 아래 표시 사이는 index.html 과 글자까지 같아야 한다 (test/fixed.test.mjs 가 비교한다)
// [고정비 짝짓기 시작]
const FIXED_ALIAS = [['넷플릭스', 'netflix'], ['유튜브', 'youtube', '구글', 'google'], ['애플', 'apple', '아이클라우드', 'icloud'], ['디즈니', 'disney'], ['티빙', 'tving'], ['웨이브', 'wavve'], ['왓챠', 'watcha'], ['스포티파이', 'spotify'],
  ['챗gpt', 'chatgpt', 'openai', '지피티'], ['클로드', 'claude', 'anthropic'], ['제미나이', 'gemini', '구글', 'google'], ['멜론', 'melon', '카카오엔터'], ['밀리', 'millie'], ['리디', 'ridi'], ['네이버플러스', '네이버멤버십', '네이버파이낸셜'], ['쿠팡와우', '로켓와우', '와우멤버십'],
  ['skt', 'sk텔레콤', '에스케이텔레콤'], ['kt', '케이티'], ['lg유플러스', 'lgu+', '유플러스', '엘지유플러스'], ['노션', 'notion'], ['어도비', 'adobe'], ['마이크로소프트', 'microsoft']];
function fixedNameHit(name, names) {
  const a = normStore(name);
  return a.length > 1 && (storeHit(a, names) || names.some(v => { const b = normStore(v); return !!b && FIXED_ALIAS.some(g => g.some(k => a.includes(k)) && g.some(k => b.includes(k))); }));
}
// it: { id, amount, store, memo, dateKey } → 맞는 고정비 하나, 없거나 여럿이면 null. 같은 고정비는 한 달에 한 번만 짝짓는다
function fixedMatch(fixed, rows, it) {
  const day = String(it.dateKey || ''), ym = day.slice(0, 7), amt = Number(it.amount) || 0, names = [it.store, it.memo], known = names.some(v => normStore(v));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(amt > 0)) return null;
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)) - 1, t = Date.UTC(y, m, Number(day.slice(8)));
  const gap = f => Math.min(...[-1, 0, 1].map(k => Math.abs(t - Date.UTC(y, m + k, Math.min(Number(f.day) || 1, new Date(Date.UTC(y, m + k + 1, 0)).getUTCDate()))) / 86400000));
  const sameStore = (e) => [e.payStore, e.memo].some(v => { const n = normStore(v); return n.length > 1 && storeHit(n, names); });
  const hits = (fixed || []).map(f => {
    if (!f || f.autoBuy || f.cat === '투자' || (f.cycle && f.cycle !== 'monthly') || !(Number(f.amt) > 0) || (Array.isArray(f.skipMonths) && f.skipMonths.includes(ym))) return null;
    const mine = (rows || []).filter(e => e && String(e.id) !== String(it.id) && (String(e.fixedOf) === String(f.id) || String(e.notFixed) === String(f.id)));
    if (mine.some(e => String(e.fixedOf) === String(f.id) && String(e.dateKey).startsWith(ym))) return null;   // 이번 달 것은 이미 찾았다
    if (mine.some(e => String(e.notFixed) === String(f.id) && sameStore(e))) return null;                       // 고정비가 아니라고 한 가게
    const off = Math.abs(Number(f.amt) - amt) / Number(f.amt), g = gap(f), name = fixedNameHit(f.name, names);
    if (off <= 0.3 && mine.some(e => String(e.fixedOf) === String(f.id) && sameStore(e))) return { f, s: 3 };     // 전에 고정비라고 한 가게
    if (name && (off === 0 || (off <= 0.1 && g <= 3))) return { f, s: 2 };                                      // 이름이 맞고 금액이 같거나 비슷(해외 구독은 환율로 조금씩 다르다)
    return off === 0 && g <= 3 && (!known || amt % 1000 !== 0) ? { f, s: 1 } : null;                            // 이름은 달라도 금액이 똑같고 결제일 무렵
  }).filter(Boolean);
  const top = Math.max(0, ...hits.map(h => h.s)), best = hits.filter(h => h.s === top);
  return best.length === 1 ? best[0].f : null;
}
// [고정비 짝짓기 끝]
export { fixedMatch };
