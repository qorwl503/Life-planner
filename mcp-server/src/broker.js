// 🏦 증권 잔고 자동 연동 (2026-12-22) — 집 PC 의 조회 프로그램이 보낸 '보유 종목'만 받는다.
//   · 증권사 키는 PC 에만 있다. 서버로 오는 것은 종목·수량·평단·평가금액뿐 (계좌번호도 받지 않는다)
//   · PC 열쇠(기기 토큰)는 해시로만 저장하고, 잔고 보내기 말고는 아무 데도 못 쓴다
//   · 앱에서 한 번 승인한 종목(brokerSnapshot.auto)만 자동으로 맞춘다. 새 종목·사라진 종목·한꺼번에 많이 바뀐 경우는 앱에서 확인
const enc = (s) => new TextEncoder().encode(s);
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc(s)));
export const MAX_AUTO = 5;          // 한 번에 이보다 많이 바뀌면 자동 반영을 멈춘다
const DAY = 86400;
// 증권사 이름표. PC 프로그램은 토스용(toss-pc)과 키움·한투용(broker-pc, broker:'multi') 두 가지가 있다
export const SRC = { toss: '토스', kiwoom: '키움', kis: '한국투자', kisgold: '한투 금' };
const srcOf = (x) => (x && Object.hasOwn(SRC, x.src) ? x.src : 'toss');

// ── 받은 값 검사: 모양이 조금이라도 이상하면 통째로 거절 ──
const num = (v, hi) => { const n = typeof v === 'number' ? v : NaN; return Number.isFinite(n) && n >= 0 && n <= hi ? n : null; };
export function cleanPayload(b) {
  if (!b || !['toss', 'multi'].includes(b.broker) || !Array.isArray(b.items) || b.items.length > 200) return null;
  const multi = b.broker === 'multi';
  // 이번에 끝까지 읽은 증권사만 — 못 읽은 곳의 종목을 '사라졌다'고 보지 않게
  const read = multi ? [...new Set(Array.isArray(b.read) ? b.read : [])] : ['toss'];
  if (!read.length || read.some((r) => !['toss', 'kiwoom', 'kis', 'kisgold'].includes(r)) || (multi && read.includes('toss'))) return null;
  const fx = num(b.usdKrw, 5000);
  const items = [], seen = new Set();
  for (const x of b.items) {
    if (!x || typeof x !== 'object') return null;
    const symbol = String(x.symbol || ''), acct = String(x.acct || '');
    if (!/^[A-Za-z0-9.\-]{1,20}$/.test(symbol) || !/^\d{1,18}$/.test(acct)) return null;
    if (x.currency !== 'KRW' && x.currency !== 'USD') return null;
    const qty = num(x.qty, 1e9), avg = num(x.avg, 1e10), cost = num(x.cost, 1e13), value = num(x.value, 1e13);
    if (qty === null || avg === null || cost === null || value === null) return null;
    if (x.currency === 'USD' && !(fx > 500)) return null;      // 환율 없이는 원화로 못 바꾼다
    const src = multi ? x.src : 'toss';
    if (!read.includes(src)) return null;
    const costKrw = x.costKrw === undefined ? 0 : num(x.costKrw, 1e13); if (costKrw === null) return null;
    // costDay: 산 날 환율로 셈한 원화 매입금액. 환율로 말이 안 되는 값이면 쓰지 않는다
    const day = x.costDay === true && x.currency === 'USD' && cost > 0 && costKrw / cost > 700 && costKrw / cost < 2500;
    if (x.costDay !== undefined && !day) return null;
    const k = src + '|' + acct + '|' + symbol.toUpperCase(); if (seen.has(k)) return null; seen.add(k);
    if (qty > 0) items.push({ src, acct, symbol, name: String(x.name || symbol).replace(/[<>\u0000-\u001f]/g, '').slice(0, 40), country: x.country === 'KR' ? 'KR' : String(x.country || '').replace(/[^A-Z]/g, '').slice(0, 3), currency: x.currency, qty, avg, cost, value, ...(costKrw ? { costKrw } : {}), ...(day ? { costDay: true } : {}) });
  }
  return { broker: b.broker, read, usdKrw: fx || 0, items };
}

const same = (a, b, eps) => Math.abs(a - b) <= eps;
// 원화 매입금액: 환율이 움직였다고 옛 매입가가 바뀌면 안 된다 → 늘어난 만큼만 지금 환율로, 줄면 비율대로
export function nextCostKrw(snap, it, fx) {
  if (it.currency === 'KRW') return Math.round(it.cost);
  const oldQty = Number(snap.quantity) || 0, oldAvg = Number(snap.avgNative) || 0, oldKrw = Number(snap.purchaseAmountKrw) || 0;
  if (!(oldQty > 0 && oldAvg > 0 && oldKrw > 0)) return Math.round(it.cost * fx);
  if (it.qty <= oldQty) return Math.round(oldKrw * it.qty / oldQty);
  const added = it.cost - oldQty * oldAvg;
  return added > 0 ? Math.round(oldKrw + added * fx) : Math.round(it.cost * fx);
}
const krw = (it, v, fx) => Math.round(it.currency === 'USD' ? v * fx : v);

// 지금 자산 기록과 비교 → 자동으로 맞출 것(changes)과 앱에서 확인할 것(review)
export function planSync(assets, p) {
  const linked = (Array.isArray(assets) ? assets : []).filter((a) => a && a.brokerSnapshot && p.read.includes(a.brokerSnapshot.source) && a.brokerSnapshot.auto === true);
  const key = (src, acct, sym) => src + '|' + String(acct) + '|' + String(sym).toUpperCase();
  const byKey = new Map(p.items.map((it) => [key(srcOf(it), it.acct, it.symbol), it]));
  const used = new Set(), changes = [], missing = [];
  for (const a of linked) {
    const s = a.brokerSnapshot, k = key(s.source, s.accountSeq, s.symbol), it = byKey.get(k);
    if (!it) { missing.push(a.name); continue; }
    used.add(k);
    const qtyDiff = !same(Number(a.qty) || 0, it.qty, 0.00011);
    const avgDiff = !same(Number(s.avgNative) || 0, it.avg, Math.max(0.005, it.avg * 1e-6)) || !same(Number(s.quantity) || 0, it.qty, 0.00000051);
    // 수량은 그대로인데 원화 매입금액만 다르면(산 날 환율로 바로잡기) 따로 센다
    const krwOnly = !qtyDiff && !avgDiff && it.costDay === true && !same(Number(s.purchaseAmountKrw) || 0, it.costKrw, Math.max(100, it.costKrw * 0.001));
    if (qtyDiff || avgDiff || krwOnly) changes.push({ id: String(a.id), item: it, ...(krwOnly ? { krwOnly } : {}) });
  }
  const fresh = p.items.filter((it) => !used.has(key(srcOf(it), it.acct, it.symbol))).map((it) => it.name);
  const moved = changes.filter((c) => !c.krwOnly).length;
  const review = { fresh, missing, many: moved > MAX_AUTO ? moved : 0 };
  changes.sort((a, b) => (a.krwOnly ? 1 : 0) - (b.krwOnly ? 1 : 0));   // 한 번에 5개까지. 원화만 바로잡을 것은 남으면 다음 번에
  return { linked: linked.length, changes: review.many ? [] : changes.slice(0, MAX_AUTO), review };
}

// 자산 1개를 증권사 잔고에 맞춘 새 기록 (앱 applyTossSync 와 같은 모양)
export function syncedAsset(a, it, fx, today, now) {
  const x = JSON.parse(JSON.stringify(a)), s = x.brokerSnapshot, src = srcOf(it), label = src.startsWith('kis') ? '한국투자증권' : SRC[src] + '증권';
  const cost = it.costKrw > 0 ? Math.round(it.costKrw) : nextCostKrw(s, it, fx), avgKrw = it.qty > 0 ? Math.round(cost / it.qty) : 0, value = krw(it, it.value, fx);
  x.qty = parseFloat(it.qty.toFixed(4)); x.price = avgKrw; x.priceCurrency = 'KRW'; delete x.avgBuyRate;
  x.lots = [{ id: now, source: `${SRC[src]} 자동 연동 ${today}`, qty: it.qty, price: avgKrw, date: today, autoBuy: false, fixedId: null, exactAmount: cost, isCaptureBase: true, note: `${label} 잔고 기준 확정 (${today})` }];
  x.assetBaseDate = today;
  x.evalAmount = value;
  x.ocrSnapshot = { date: today, evalAmount: value, profitPct: cost ? (value - cost) / cost * 100 : null, profitAmount: value - cost, source: src };
  x.brokerSnapshot = { source: src, auto: true, accountSeq: s.accountSeq, symbol: s.symbol, syncedAt: new Date(now).toISOString(), currency: it.currency, quantity: it.qty, avgNative: it.avg,
    averagePurchasePriceKrw: avgKrw, purchaseAmountKrw: cost, krwValue: value, profitAmountKrw: value - cost, profitRate: cost ? (value - cost) / cost : 0,
    ...(it.currency === 'USD' && it.cost > 0 && (it.costDay || s.costDay) ? { costDay: true, buyRate: Math.round(cost / it.cost * 10) / 10 } : {}) };
  return x;
}

// ── 최신 잔고 보관 (암호화해서 저장, 3일 뒤 저절로 지워짐) ──
async function stateKey(env) { return crypto.subtle.importKey('raw', await sha('broker-state-v1|' + String(env.MCP_SA || '')), 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function putState(env, uid, st) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc(uid) }, await stateKey(env), enc(JSON.stringify(st))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  await env.OAUTH_KV.put('broker:state:' + uid, all, { expirationTtl: 3 * DAY });
}
export async function getState(env, uid) {
  try {
    const b = await env.OAUTH_KV.get('broker:state:' + uid, 'arrayBuffer');
    if (!b) return null;
    const u = new Uint8Array(b);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc(uid) }, await stateKey(env), u.slice(12))));
  } catch (e) { return null; }
}

// ── PC 열쇠: PC 가 만들고, 앱에 로그인한 본인이 그 '지문'(해시)만 등록한다. 서버는 열쇠를 만들지도 저장하지도 않는다 ──
export async function pairDevice(env, uid, h) {
  if (!/^[0-9a-f]{64}$/.test(String(h || ''))) return false;
  const owner = await env.OAUTH_KV.get('broker:dev:' + h);
  if (owner && owner !== uid) return false;
  await unpairDevice(env, uid);           // 사용자마다 1대. 새로 연결하면 이전 PC 는 끊긴다
  await env.OAUTH_KV.put('broker:dev:' + h, uid);
  await env.OAUTH_KV.put('broker:cur:' + uid, h);   // 퍼지는 데 1분쯤 걸릴 수 있다 → PC 는 401 을 몇 번 다시 해 본다
  return true;
}
export async function unpairDevice(env, uid) {
  const old = await env.OAUTH_KV.get('broker:cur:' + uid);
  if (old && old !== 'off') await env.OAUTH_KV.delete('broker:dev:' + old);
  await env.OAUTH_KV.put('broker:cur:' + uid, 'off');   // 지우지 않고 'off' — 남은 옛 열쇠가 있어도 확실히 막힌다
  await env.OAUTH_KV.delete('broker:state:' + uid);
}
export async function isPaired(env, uid) { const c = await env.OAUTH_KV.get('broker:cur:' + uid); return !!c && c !== 'off'; }
export async function deviceUid(env, auth) {
  const t = String(auth || '').replace(/^Bearer /, '');
  if (!/^mpb_[0-9a-f]{64}$/.test(t)) return null;
  const h = hex(await sha(t));
  const uid = await env.OAUTH_KV.get('broker:dev:' + h);
  if (!uid || (await env.OAUTH_KV.get('broker:cur:' + uid)) !== h) return null;
  return uid;
}

// 비서가 볼 자산 목록에 방금 받은 평가금액을 얹는다 (저장된 기록은 안 바꾼다)
export function overlay(list, raw, st) {
  if (!st || !(Date.now() - st.at < 3 * DAY * 1000)) return list;
  const m = new Map(st.items.map((it) => [srcOf(it) + '|' + it.acct + '|' + it.symbol.toUpperCase(), it]));
  const src = new Map((raw || []).filter((a) => a && a.brokerSnapshot && Object.hasOwn(SRC, a.brokerSnapshot.source) && a.brokerSnapshot.auto).map((a) => [String(a.id), a.brokerSnapshot]));
  const when = (ms) => { const t = new Date(ms + 9 * 3600e3).toISOString(); return t.slice(5, 10).replace('-', '/') + ' ' + t.slice(11, 16); };
  return list.map((b) => {
    const s = src.get(b.id), it = s && m.get(s.source + '|' + String(s.accountSeq) + '|' + String(s.symbol).toUpperCase());
    return it ? { ...b, recorded_value: krw(it, it.value, st.usdKrw), value_source: `${SRC[srcOf(it)]} 잔고 ${when((st.readAt && st.readAt[srcOf(it)]) || st.at)}` } : b;
  });
}

// 새 상태 = 이번에 읽은 증권사 것은 새로, 못 읽은 곳은 3일 안의 옛 값을 그대로 둔다
export function mergeState(old, p, plan, now) {
  const oldAt = (old && old.readAt) || (old ? { toss: old.at } : {}), readAt = {};
  for (const r of p.read) readAt[r] = now;
  if (p.broker === 'multi') for (const [r, at] of Object.entries(oldAt)) if (r !== 'toss' && !readAt[r] && now - at < 3 * DAY * 1000) readAt[r] = at;
  const kept = ((old && old.items) || []).filter((it) => readAt[srcOf(it)] && !p.read.includes(srcOf(it)));
  return { at: now, readAt, usdKrw: p.usdKrw || (old && old.usdKrw) || 0, items: [...p.items, ...kept], linked: plan.linked, review: plan.review };
}
// 증권사 잔고로 맞추는 종목이면 체결 알림은 적지 않는다 — 방금 읽었거나 체결 다음 날 읽은 잔고에는 그 매수가 이미 들어 있다(두 번 잡힘 방지)
export function coveredBySync(asset, st, tradeDate, now) {
  const s = asset && asset.brokerSnapshot, at = s && s.auto && st && st.readAt && st.readAt[s.source];
  return !!at && (now - at < 3600e3 || new Date(at + 9 * 3600e3).toISOString().slice(0, 10) > tradeDate);
}
