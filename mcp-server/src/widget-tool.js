// 📱 비서 앱의 홈 화면 위젯에 줄 한 번 조회용 요약 (get_widget). 계산은 앱과 같은 widgetCore 를 그대로 쓴다.
//   비서에게 보이는 도구라서 위젯에 필요한 것만 추린다 — 최근 지출 내역·종목·수량은 내보내지 않는다.
import { widgetCore } from './widget-core.js';

const prevMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const nextMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

export function widgetBrief(data, nowMs, asset) {
  const w = widgetCore(data, nowMs).widget, ym = w.date.slice(0, 7);
  const out = { date: w.date, todos: w.todos, upcoming: w.upcoming || [], ddays: w.ddays || [], months: {} };
  for (const k of [prevMonth(ym), ym, nextMonth(ym)]) if (w.months && w.months[k]) out.months[k] = w.months[k];
  if (w.workout) out.workout = { month_days: w.workout.mDone, week_done: w.workout.wDid, week_target: w.workout.wTarget };
  if (w.spend) out.living = { spent: w.living ? w.living.spent : w.spend.total, goal: w.living ? w.living.total : null };
  if (asset) {
    // 지난달 대비 — 앱과 같이 순자산끼리 비교한다
    const snaps = (data.settings && data.settings.assetSnapshots) || {}, prev = snaps[prevMonth(ym)], last = snaps[Object.keys(snaps).sort().pop()];
    const debt = Number(last && last.debt) || 0, before = prev ? Number(prev.net != null ? prev.net : prev.total) : NaN;
    out.asset = { total: asset.total, mix: asset.mix, diff: Number.isFinite(before) ? Math.round(asset.total - debt - before) : null };
  }
  return out;
}
