// 📈 증권사 '체결 안내' 알림 → 자산 기록 (판단만 한다. 저장은 index.js). 실제 주문과는 무관하다 — 이미 끝난 매수를 앱 기록에 옮길 뿐이다
//   · 종목·수량·단가·주문번호만 쓴다. 계좌번호·이름은 돌려주지도 저장하지도 않는다
//   · 정기매수(앱의 자동매수)로 보이면 그 회차의 추정치를 실제 값으로 바꾸고, 아니면 따로 산 것으로 더한다
const BROKER = /한국투자|한투|키움|영웅문|미래에셋|나무증권|NH투자|삼성증권|토스증권|신한투자|KB증권|증권/;
const num = (v) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };
const norm = (v) => String(v || '').toUpperCase().replace(/[\s\p{P}\p{S}]/gu, '');
const field = (t, names) => { const m = t.match(new RegExp('(?<![가-힣])(?:' + names + ')\\s*[:：]?\\s*([^\\n*]+)')); return m ? m[1].trim() : ''; };

// { trade } 기록할 매수 · { sell } 매도 · { noqty } 수량 없는 안내 · null 체결 알림이 아님
export function readTrade(text, now = Date.now()) {
  const t = String(text || '').replace(/\r/g, '').slice(0, 2000);
  const gather = /모으기/.test(t) && /성공|완료|체결/.test(t);
  if (!(BROKER.test(t) && /체결/.test(t)) && !gather) return null;
  if (/\(광고\)|\[광고\]|이벤트|[ㅋㅎㅠㅜ]{2}|미체결|체결\s*(?:취소|실패)|주문\s*(?:접수|거부|취소)|추천/.test(t)) return null;
  const side = field(t, '매매구분|구분|주문구분') || t;
  const sell = /매도/.test(side) && !/매수/.test(side);
  const qty = num((field(t, '체결수량|체결량|매수수량|수량').match(/[\d,.]+/) || t.match(/([\d,]+(?:\.\d+)?)\s*주(?![가-힣])/) || [])[/체결수량|체결량|매수수량|(?<![가-힣])수량/.test(t) ? 0 : 1]);
  const pf = field(t, '체결단가|체결가격|체결가|평균단가|매수단가|단가') || (t.match(/(?:US)?\$\s*[\d,.]+|[\d,.]+\s*(?:달러|USD)/) || [''])[0];
  const price = num((pf.match(/[\d,]+(?:\.\d+)?/) || [])[0]);
  const usd = /\$|달러|USD/i.test(pf) || (price % 1 !== 0);
  if (!sell && !/매수/.test(side) && !gather) return null;
  if (sell) return { sell: true };
  if (!(qty > 0 && price > 0 && qty < 1e6 && price < 1e8)) return { noqty: true };
  if (num((field(t, '잔량').match(/[\d,.]+/) || [])[0]) > 0) return { noqty: true };   // 키움 부분체결 안내 — 전량체결 안내가 또 오므로 겹치지 않게 넘긴다
  // 미국 주식은 한국 시각 밤~새벽에 체결된다 → 미국 날짜로 맞춘다 (앱의 자동매수 회차 날짜와 같은 기준)
  const date = new Date(now + (usd ? -5 : 9) * 3600e3).toISOString().slice(0, 10);
  return { trade: { qty, price, currency: usd ? 'USD' : 'KRW', order: (field(t, '주문번호').match(/\d{3,20}/) || [''])[0],
    orderQty: num((field(t, '주문수량').match(/[\d,.]+/) || [])[0]) || qty, total: num((field(t, '총체결수량|누적체결수량').match(/[\d,.]+/) || [])[0]) || 0, date, at: now }, text: t };
}

const STOCK = ['주식', '국내주식', '미국주식', '해외주식', 'ETF', '국내ETF', '해외ETF', '펀드'];
// 알림 글에 종목코드나 이름이 들어 있는 자산. 하나로 정해지지 않으면 null
export function matchAsset(assets, text) {
  const list = (assets || []).filter((a) => a && STOCK.includes(a.type));
  const code = (a) => String(a.ticker || '').toUpperCase().replace(/\.(KS|KQ)$/, '');
  const by = list.filter((a) => code(a) && new RegExp('(?<![A-Z0-9])' + code(a).replace(/[^A-Z0-9]/g, '\\$&') + '(?![A-Z0-9])').test(String(text).toUpperCase()));
  if (by.length) return by.length === 1 ? by[0] : null;
  const n = norm(text), nm = list.filter((a) => norm(a.name).length >= 4 && n.includes(norm(a.name)));
  return nm.length === 1 ? nm[0] : null;
}

const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400e3);
const codeOf = (v) => String(v || '').toUpperCase().replace(/\.(KS|KQ)$/, '');
const fixedOf = (a, fixed) => (fixed || []).filter((f) => f && f.autoBuy && f.assetInfo && (codeOf(f.assetInfo.ticker) ? codeOf(f.assetInfo.ticker) === codeOf(a.ticker) : f.assetInfo.name === a.name));
// 이 매수가 정기매수인가 → { fixed, date(회차 날짜) }. 휴장으로 밀린 경우까지 4일을 본다
function plannedBuy(a, fixed, tr, krwPrice) {
  for (const f of fixedOf(a, fixed)) {
    const want = Number(f.amt) / krwPrice; if (!(want > 0)) continue;
    const k = Number(a.autoBuyRatio && a.autoBuyRatio.k) || 1;
    const near = f.fractional === true ? [want, want * k].some((w) => Math.abs(tr.orderQty / w - 1) <= 0.12) : Math.abs(tr.orderQty - Math.floor(want)) <= 1;
    if (!near) continue;
    for (let back = 0; back <= 4; back++) {
      const d = new Date(Date.parse(tr.date + 'T00:00:00Z') - back * 86400e3), date = d.toISOString().slice(0, 10);
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      if (f.cycle === 'weekly' || f.cycle === 'biweekly' ? d.getUTCDay() !== Number(f.dow) : d.getUTCDate() !== Math.min(Number(f.day) || 1, last)) continue;
      if (a.assetBaseDate && date < a.assetBaseDate) break;
      if ((a.lots || []).some((l) => l.autoBuy && l.fixedId === f.id && l.date === date && l.actual)) break;   // 그 회차는 이미 실제 값
      return { fixed: f, date };
    }
  }
  return null;
}
// 자산 1개에 매수를 반영한 새 자산 → { asset, kind: 'planned'|'extra'|'part' } · 이미 있으면 { dup: true }
export function applyTrade(a0, fixed, tr, fx) {
  const krw = tr.currency === 'USD' ? tr.price * fx : tr.price;
  if (!(krw > 0)) return { error: '환율을 받지 못했어요' };
  const a = JSON.parse(JSON.stringify(a0)); a.lots = Array.isArray(a.lots) ? a.lots : [];
  if (!a.lots.length && Number(a.qty) > 0) {   // 매수 기록 없이 수량만 적힌 종목 → 지금 수량을 기준 줄로 남긴다
    if (a.priceCurrency === 'USD') return { error: '평단이 달러로 적힌 종목' };
    a.lots.push({ id: tr.at + 0.1, source: '기존 보유', qty: Number(a.qty), price: Number(a.price) || 0, date: a.assetBaseDate || tr.date, autoBuy: false, fixedId: null, exactAmount: Math.round(Number(a.qty) * (Number(a.price) || 0)), isCaptureBase: true });
  }
  const mine = tr.order ? a.lots.find((l) => l.order === tr.order && dayDiff(l.tradeDate, tr.date) === 0) : null;
  let kind;
  if (mine) {                                    // 같은 주문이 나눠 체결된 것
    if (tr.total ? tr.total <= mine.qty + 1e-9 : tr.at - mine.at < 120e3 && mine.lastQty === tr.qty) return { dup: true };
    mine.exactAmount = Math.round(mine.exactAmount + tr.qty * krw); mine.qty += tr.qty; mine.price = mine.exactAmount / mine.qty; mine.lastQty = tr.qty; mine.at = tr.at; kind = 'part';
  } else {
    // 같은 체결을 카톡과 증권사 앱이 따로 알린 것 (한쪽에 주문번호가 없다)
    if (a.lots.some((l) => l.actual && l.tradeDate === tr.date && l.lastQty === tr.qty && Math.abs(l.price / krw - 1) < 0.01 && (!l.order && !tr.order ? l.unit === tr.price && tr.at - l.at < 120e3 : (!l.order || !tr.order) && tr.at - l.at < 600e3))) return { dup: true };   // 둘 다 주문번호가 없으면(키움) 단가까지 똑같고 2분 안일 때만 — 연달아 산 것을 빠뜨리지 않게
    const p = plannedBuy(a, fixed, tr, krw);
    const lot = { id: tr.at + Math.random(), source: p ? `🤖 ${p.fixed.name}` : '📩 체결 알림', qty: tr.qty, price: krw, exactAmount: Math.round(tr.qty * krw), date: p ? p.date : tr.date, autoBuy: !!p, fixedId: p ? p.fixed.id : null,
      actual: true, order: tr.order || '', tradeDate: tr.date, lastQty: tr.qty, unit: tr.price, at: tr.at, note: p ? '정기매수 (실제 체결)' : '추가매수 (실제 체결)' };
    if (p) a.lots = a.lots.filter((l) => !(l.autoBuy && !l.actual && l.fixedId === p.fixed.id && l.date === p.date));   // 그 회차의 추정치 대신
    a.lots.push(lot); kind = p ? 'planned' : 'extra';
  }
  const q = a.lots.reduce((n, l) => n + (Number(l.qty) || 0), 0), c = a.lots.reduce((n, l) => n + (Number(l.exactAmount) > 0 ? Number(l.exactAmount) : (Number(l.qty) || 0) * (Number(l.price) || 0)), 0);
  a.qty = parseFloat(q.toFixed(4)); a.price = q > 0 ? Math.round(c / q) : 0; a.priceCurrency = 'KRW'; delete a.avgBuyRate;
  return { asset: a, kind };
}
