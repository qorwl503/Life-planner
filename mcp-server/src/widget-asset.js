// 📱 위젯 자산 — 앱을 안 열어도 지금 수량·지금 시세로 (get_assets 가 계산한 것을 합계와 종류별로만 줄인다. 종목·수량은 내보내지 않는다)
//   시세를 하나라도 못 받았으면 null — 옛 금액이 섞인 합계보다 앱이 마지막으로 계산한 값이 낫다
export function widgetAsset(brief, deposit) {
  const list = (brief && brief.assets) || [];
  if (!list.length || list.length !== brief.count) return null;
  if (list.some((x) => !deposit.includes(x.type) && x.value_basis !== '실시간 시세' && (x.ticker || x.type === '금' || x.type === '달러'))) return null;
  const by = {};
  for (const x of list) { const v = Number(x.current_value) || 0; if (v > 0) by[x.type || '기타'] = (by[x.type || '기타'] || 0) + v; }
  const total = Math.round(Number(brief.current_total) || 0);
  return total > 0 ? { total, mix: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => [k, Math.round(v)]) } : null;
}
