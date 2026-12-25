// 🤖 자동매수 추정 ↔ 실제 비교: 실제 보유로 맞출 때, 그동안 자동으로 더한 수량이 실제와 얼마나 달랐는지 배운다.
//    앱(index.html)과 비서 서버(src/autobuy.js)가 같은 식이다. 15% 넘게 다르면 배우지 않는다 (설정 금액이 다르거나 따로 산 것)
export function learnAutoBuy(asset, realQty, date) {
  const auto = (asset.lots || []).filter(l => l && l.autoBuy);
  const est = auto.reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const base = (asset.lots || []).filter(l => l && !l.autoBuy).reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const real = Number(realQty) - base;
  if (!(est > 0) || !(base > 0) || !(real > 0)) return null;
  const ratio = real / est, out = { times: auto.length, estimated: parseFloat(est.toFixed(4)), actual: parseFloat(real.toFixed(4)), ratio: parseFloat(ratio.toFixed(4)), learned: false };
  if (auto.length < 3 || ratio < 0.85 || ratio > 1.15) return out;
  const k = (Number(asset.autoBuyRatio && asset.autoBuyRatio.k) || 1) * ratio;
  if (k < 0.8 || k > 1.2) return out;
  asset.autoBuyRatio = { k: parseFloat(k.toFixed(5)), at: date, times: auto.length };
  out.learned = true;
  return out;
}
