// 📈 시세 — 앱(index.html fetchAssetLive)과 같은 출처·같은 식. 앱을 안 열어도 지금 금액을 보여주려고 서버가 직접 받는다.
//   밖으로 나가는 것은 종목 코드뿐이다 (수량·금액·이용자 정보는 보내지 않는다).
const H = { 'User-Agent': 'Mozilla/5.0' };
const NOCASH = ['청약', '예적금', '현금', '부동산', '퇴직금'];
async function get(url, sec) {
  const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(4500), cf: { cacheTtl: sec, cacheEverything: true } });
  if (!r.ok) throw new Error('시세 ' + r.status);
  return r.json();
}
async function yahoo(sym, sec = 60) {
  for (const host of ['query1', 'query2']) {
    try {
      const j = await get(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=2d`, sec);
      const m = j.chart.result[0].meta, price = Number(m.regularMarketPrice);
      if (price > 0) return { price, currency: m.currency, at: Number(m.regularMarketTime) * 1000 || Date.now() };
    } catch (e) { /* 다음 주소로 */ }
  }
  return null;
}
async function gold() {
  for (const url of ['https://api.stock.naver.com/marketindex/metals/M04020000', 'https://m.stock.naver.com/front-api/marketIndex/productDetail?category=metals&reutersCode=M04020000']) {
    try {
      const j = await get(url, 300);
      for (const o of [j, j.result, j.exchangeInfo, j.marketindex]) {
        const p = Number(String((o && (o.closePrice ?? o.nowVal ?? o.price)) ?? '').replace(/,/g, ''));
        if (p > 50000 && p < 500000) return { price: p, currency: 'KRW', at: Date.now() };
      }
    } catch (e) { /* 다음 주소로 */ }
  }
  return null;
}
export const quoteSymbol = (x) => {
  if (NOCASH.includes(x.type)) return '';
  const t = String(x.ticker || '').trim().toUpperCase();
  if (!t) return x.type === '금' ? 'GOLD' : '';
  return /^\d{6}$/.test(t) ? t + '.KS' : /^[A-Z0-9.^=-]{1,12}$/.test(t) ? t : '';
};
// 원본 자산 목록 → { 자산id: { value, at } }. 못 받은 종목은 빠진다 (부르는 쪽이 앱 저장 금액을 쓴다)
export async function liveValues(raw, app = {}) {
  const list = (raw || []).filter((x) => x && x.id != null && quoteSymbol(x) && Number(x.qty) > 0).slice(0, 40);
  const syms = [...new Set(list.map(quoteSymbol))];
  const q = {};
  const fxJob = list.length ? yahoo('USDKRW=X', 300).then((r) => r || yahoo('KRW=X', 300)) : null;
  await Promise.all(syms.map(async (s) => { q[s] = await (s === 'GOLD' ? gold() : yahoo(s)).catch(() => null); }));
  const fx = fxJob ? await fxJob.catch(() => null) : null;
  const out = {};
  for (const x of list) {
    const r = q[quoteSymbol(x)]; if (!r) continue;
    const usd = r.currency === 'USD';
    if (!usd && r.currency !== 'KRW') continue;
    if (usd && !(fx && fx.price > 500 && fx.price < 5000)) continue;
    const price = Number(x.manualPrice) > 0 ? Number(x.manualPrice) : r.price;
    const v = Number(x.qty) * price * (usd ? fx.price : 1);
    const was = Number(app[String(x.id)]);
    if (was > 0 && (v / was > 3 || v / was < 1 / 3)) continue;   // 엉뚱한 시세(액면분할 직후 등)면 쓰지 않는다
    out[String(x.id)] = { value: Math.round(v), at: r.at };
  }
  return out;
}

export async function usdKrw() { const r = (await yahoo('USDKRW=X', 300).catch(() => null)) || (await yahoo('KRW=X', 300).catch(() => null)); return r && r.price > 500 && r.price < 5000 ? r.price : 0; }
