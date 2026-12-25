// ⚠️ 자동으로 만든 파일 — 직접 고치지 말 것. 앱(index.html)을 고친 뒤 node tools/gen-widget-core.mjs
// 앱의 위젯 계산을 그대로 옮긴 것. data = 저장된 앱 자료, nowMs = 지금 (한국 시간으로 계산한다)
export function widgetCore(data, nowMs) {
const KST = nowMs + 9 * 3600e3, RealDate = globalThis.Date;
class Date extends RealDate { constructor(...a) { if (a.length) super(...a); else super(KST); } static now() { return KST; } }
const window = {}, currentUser = null, localStorage = { setItem() {} };
const todos = data.todos || [], budget = data.budget || {}, workoutLog = data.workoutLog || {}, assets = [];
const settings = Object.assign({
  monthlyIncome: 3000000,        // 기본값 (월별 미설정시 사용)
  monthlyIncomes: {},            // 월별 수입: { '2026-04': 3000000, '2026-05': 3500000 }
  savingsGoal: 500000,
  riskProfile: 'balanced',
  defaultFxDiscount: 0,          // 🔧 기본 환전 우대율 % — 종목별 fxDiscount 미설정 시 적용 (미국 주식 수익률 정확도)
}, data.settings);
const netWorth = () => null, missingPrices = () => null, lastGoodWidgetAsset = () => null, assetKrwValue = () => null;
function getMonthlyIncome(year, monthIdx) {
  const key = `${year}-${String(monthIdx+1).padStart(2,'0')}`;
  if (settings.monthlyIncomes && settings.monthlyIncomes[key] !== undefined) {
    return Number(settings.monthlyIncomes[key]) || 0;
  }
  return Number(settings.monthlyIncome) || 0;
}
const CATEGORIES = [
  { key: '업무',        emoji: '💼', color: '#456E9E', exp: 0, todo: 1, alias: ['업무'] },
  { key: '미팅·약속',   emoji: '🤝', color: '#3E6696', exp: 0, todo: 1, alias: ['미팅', '약속'] },
  { key: '서류·관공서', emoji: '📄', color: '#5F6B73', exp: 0, todo: 1, alias: ['서류', '관공서'] },
  { key: '식비',        emoji: '🍚', color: '#C08A4A', exp: 1, todo: 1, alias: ['식비', '외식', '편의점', '식사'] },
  { key: '카페·간식',   emoji: '☕', color: '#8B6A4E', exp: 1, todo: 0, alias: ['카페', '간식'] },
  { key: '배달',        emoji: '🛵', color: '#D07A3A', exp: 1, todo: 0, alias: ['배달'] },
  { key: '술·모임',     emoji: '🍺', color: '#B8873A', exp: 1, todo: 0, alias: ['술·모임', '술', '모임'] },
  { key: '마트·생필품', emoji: '🛒', color: '#3D8168', exp: 1, todo: 1, alias: ['마트', '생필품', '생활', '세탁', '쇼핑(장보기)', '장보기'] },
  { key: '집·관리비',   emoji: '🏠', color: '#4E7F68', exp: 1, todo: 1, alias: ['집안일', '정리', '관리비', '주거', '월세'] },
  { key: '통신·구독',   emoji: '📱', color: '#5A7CA6', exp: 1, todo: 0, alias: ['통신', '구독', '게임·앱'] },
  { key: '교통',        emoji: '🚌', color: '#4A6B80', exp: 1, todo: 0, alias: ['교통', '택시'] },
  { key: '차량',        emoji: '🚗', color: '#3F5E70', exp: 1, todo: 1, alias: ['차량', '주유', '주차'] },
  { key: '쇼핑·의류',   emoji: '🛍️', color: '#B87D3C', exp: 1, todo: 1, alias: ['쇼핑', '의류', '가전·가구'] },
  { key: '병원·약',     emoji: '🏥', color: '#9B3A33', exp: 1, todo: 1, alias: ['의료', '약국', '병원', '건강'] },
  { key: '미용',        emoji: '💇', color: '#B06B8E', exp: 1, todo: 1, alias: ['미용'] },
  { key: '운동',        emoji: '🏋️', color: '#327059', exp: 1, todo: 1, alias: ['운동', '헬스'] },
  { key: '공부·도서',   emoji: '📚', color: '#6B5B96', exp: 1, todo: 1, alias: ['학습', '교육', '도서', '자기계발', '학회'] },
  { key: '문화·취미',   emoji: '🎬', color: '#8B7FAE', exp: 1, todo: 1, alias: ['문화', '취미'] },
  { key: '여행',        emoji: '✈️', color: '#2E5F73', exp: 1, todo: 1, alias: ['여행'] },
  { key: '가족·자녀',   emoji: '👨‍👩‍👧', color: '#A55265', exp: 1, todo: 1, alias: ['가족', '자녀'] },
  { key: '친구·연락',   emoji: '👥', color: '#7C9CC4', exp: 0, todo: 1, alias: ['친구', '연락'] },
  { key: '데이트',      emoji: '💕', color: '#B06B7E', exp: 1, todo: 1, alias: ['데이트'] },
  { key: '반려동물',    emoji: '🐾', color: '#9A7B52', exp: 1, todo: 1, alias: ['반려동물', '반려'] },
  { key: '선물·경조사', emoji: '🎁', color: '#C0605A', exp: 1, todo: 1, alias: ['선물', '경조사', '기부'] },
  { key: '금융·투자',   emoji: '💰', color: '#895B29', exp: 1, todo: 1, alias: ['금융', '은행', '수수료'] },
  { key: '기타',        emoji: '📦', color: '#5F6B73', exp: 1, todo: 1, alias: ['기타'] },
];
const _CAT_BY = (() => {
  const m = {};
  for (const c of CATEGORIES) { m[c.key] = c; for (const a of c.alias) if (!m[a]) m[a] = c; }
  return m;
})();
function catKey(name) {
  const n = String(name || '기타');
  const c = _CAT_BY[n];
  return c ? c.key : n;
}
function catMeta(name) {
  return _CAT_BY[String(name || '기타')] || { key: String(name || '기타'), emoji: '📌', color: '#5F6B73' };
}
function todoRepeatsOn(t, dayK) {
  const r = t && t.repeat;
  if (!r || !r.type || !t.dateKey) return false;
  if (dayK < t.dateKey) return false;                 // 시작 전
  if (r.until && dayK > r.until) return false;        // 종료 후
  const d = new Date(dayK + 'T00:00:00');
  if (isNaN(d.getTime())) return false;

  if (r.type === 'daily') return true;
  if (r.type === 'weekly') {
    const dows = Array.isArray(r.dows) ? r.dows : [];
    return dows.length === 0 ? true : dows.includes(d.getDay());
  }
  if (r.type === 'monthly') {
    const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const target = Math.min(Number(r.day) || Number(t.dateKey.slice(8, 10)) || 1, dim);
    return d.getDate() === target;
  }
  return false;
}
function todoDoneOn(t, dayK) {
  if (t.repeat) return !!(t.doneDates && t.doneDates[dayK]);
  return !!t.done;
}
function todoSkippedOn(t, dayK) {
  if (!t) return false;
  if (t.repeat) return !!(t.skipDates && t.skipDates[dayK]);
  return !!t.skipped;
}
function todoOnDay(t, dayK) {
  if (!t || !dayK) return false;
  if (t.dateKey === dayK) return true;
  if (t.endDateKey && t.dateKey && t.dateKey <= dayK && dayK <= t.endDateKey) return true;
  return todoRepeatsOn(t, dayK);
}
function todayKey() {
  // 요약을 하루 앞서 만들 때만 잠깐 다른 날로 본다 (withDay 참고).
  // 그 밖에는 언제나 진짜 오늘이다.
  if (window._asOfDay) return window._asOfDay;
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
}
function monthKeyOf(dateK) { return String(dateK || todayKey()).slice(0, 7); }
function getMonthlyGoals(mKey) {
  if (!settings.monthlyGoals) settings.monthlyGoals = {};
  const k = mKey || monthKeyOf();
  if (!Array.isArray(settings.monthlyGoals[k])) settings.monthlyGoals[k] = [];
  return settings.monthlyGoals[k];
}
function workoutPlan() {
  const p = settings.workoutPlan;
  return (p && typeof p === 'object') ? p : {};
}
function thisWeekKeys() {
  const now = new Date();
  const keys = [];
  for (let i = now.getDay(); i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }
  return keys;
}
function planTicks(dateK) {
  if (!settings.planTicks || typeof settings.planTicks !== 'object') settings.planTicks = {};
  const k = dateK || todayKey();
  if (!settings.planTicks[k] || typeof settings.planTicks[k] !== 'object') settings.planTicks[k] = {};
  return settings.planTicks[k];
}
function dayTickSports(dateK) {
  const d = settings.planTicks && settings.planTicks[dateK];
  return (d && typeof d === 'object') ? Object.keys(d).filter(k => d[k]) : [];
}
function dayWorkedOut(dateK) {
  const log = (workoutLog || {})[dateK];
  return !!(log && log.done) || dayTickSports(dateK).length > 0;
}
function weeklyDoneBySport() {
  const out = {};
  for (const k of thisWeekKeys()) {
    const seen = new Set();

    // 계획에만 체크한 것 — 운동 기록과 같은 자격으로 하루 1회 센다
    for (const sport of Object.keys(planTicks(k))) {
      if (seen.has(sport)) continue;
      seen.add(sport);
      out[sport] = (out[sport] || 0) + 1;
    }

    const log = (workoutLog || {})[k];
    if (!log) continue;
    for (const s of workoutSessions(log)) {
      const key = (sportMeta(s.sport) || {}).key || '기타';
      if (seen.has(key)) continue;
      seen.add(key);
      out[key] = (out[key] || 0) + 1;
    }
  }
  return out;
}
function workoutPlanRows() {
  const plan = workoutPlan();
  const done = weeklyDoneBySport();
  const rows = [];
  for (const [sport, targetRaw] of Object.entries(plan)) {
    const target = Number(targetRaw) || 0;
    if (target <= 0) continue;
    const did = done[sport] || 0;
    rows.push({
      sport, target, did,
      left: Math.max(0, target - did),
      pct: Math.min(100, Math.round((did / target) * 100)),
      emoji: (SPORTS.find(s => s.key === sport) || {}).emoji || '💪',
    });
  }
  rows.sort((a, b) => b.left - a.left || b.target - a.target);
  return rows;
}
const SPORTS = [
  { key: '수영',     emoji: '🏊', unit: 'm',  step: 25,  alias: ['수영', '풀 수영', '오픈 워터', '수중', '수구', 'swim'] },
  { key: '러닝',     emoji: '🏃', unit: 'km', step: 0.1, alias: ['러닝', '달리기', '조깅', '육상', 'run'] },
  { key: '걷기',     emoji: '🚶', unit: 'km', step: 0.1, alias: ['걷기', '워킹', '산책', 'walk'] },
  { key: '자전거',   emoji: '🚴', unit: 'km', step: 0.1, alias: ['자전거', '사이클', '싸이클', 'cycl', 'bike'] },
  { key: '등산',     emoji: '🥾', unit: 'km', step: 0.1, alias: ['등산', '하이킹', '클라이밍', '암벽', 'hiking', 'climb'] },
  { key: '근력',     emoji: '🏋️', unit: '',   step: 0,   alias: ['근력', '웨이트', '헬스', '코어', '발레', '체조', 'strength', 'core'] },
  { key: '스트레칭', emoji: '🤸', unit: '',   step: 0,   alias: ['정리운동', '준비운동', '마무리', '스트레칭', '쿨다운', '유연', '재생하기', 'cooldown', 'flexib'] },
  { key: '명상',     emoji: '🧘', unit: '',   step: 0,   alias: ['명상', '마음챙김', '마음 챙김', '호흡', '숨쉬기', 'meditat', 'mindful', 'breath'] },
  { key: '요가',     emoji: '🤍', unit: '',   step: 0,   alias: ['요가', '필라테스', '태극권', '심신', 'yoga', 'pilates'] },
  { key: '구기',     emoji: '⚽', unit: '',   step: 0,   alias: [
      '구기', '축구', '농구', '배구', '야구', '소프트볼', '테니스', '배드민턴', '골프', '탁구',
      '핸드볼', '럭비', '하키', '크리켓', '컬링', '볼링', '라크로스', '스쿼시', '라켓볼',
      '피클볼', '패들', '원반', '미식'] },
  { key: '유산소',   emoji: '🔥', unit: '',   step: 0,   alias: [
      '유산소', '고강도', '인터벌', '크로스 트레이닝', '크로스컨트리', '일립티컬', '로잉',
      '줄넘기', '킥복싱', '권투', '복싱', '무술', '댄스', '스케이팅', '스키', '스노보',
      '설상', '계단', '스텝', '멀티 스포츠', '피트니스 게임', '휠체어',
      'hiit', 'cardio', 'elliptical', 'rowing'] },
  { key: '기타',     emoji: '💪', unit: '',   step: 0,   alias: [] },
];
function sportMeta(name) {
  // 띄어쓰기가 제각각이다 (정리 운동 / 정리운동, 실외 달리기 / 실외달리기)
  // → 양쪽 공백을 모두 지우고 비교한다. 공백 하나로 기타가 되던 문제.
  const squash = x => String(x || '').toLowerCase().replace(/\s+/g, '');
  const n = squash(name);
  if (!n) return SPORTS[SPORTS.length - 1];
  for (const s of SPORTS) {
    if (s.key !== '기타' && s.alias.some(a => n.includes(squash(a)))) return s;
  }
  return SPORTS[SPORTS.length - 1];
}
function parseWorkoutNote(note) {
  const n = String(note || '');
  const m = n.match(/([\d.]+)\s*(km|m)\b/i);
  const sport = sportMeta(n).key;
  return { sport, dist: m ? Number(m[1]) : 0, unit: m ? m[2].toLowerCase() : '' };
}
function widgetData() {
  const tk = todayKey();
  const out = { date: tk, todos: [] };
  try {
    out.todos = (todos || [])
      .filter(t => t && todoOnDay(t, tk) && !todoSkippedOn(t, tk))
      .map(t => ({
        id: String(t.id), t: String(t.title || '할일').slice(0, 60),
        at: t.time ? String(t.time) : '', done: todoDoneOn(t, tk), rep: !!(t.repeat && t.repeat.type),
      }))
      .sort((a, b) => (a.done - b.done) || String(a.at || '99').localeCompare(String(b.at || '99')))
      .slice(0, 40);
  } catch (e) {}
  try {
    const log = (workoutLog || {})[tk];
    // 이번 달 운동한 날 (달력에서 '했음' 이나 종목 체크한 날) + 이번 주 계획
    const [yy, mm] = tk.split('-').map(Number);
    const dim = new Date(yy, mm, 0).getDate();
    let mDone = 0;
    for (let i = 1; i <= dim; i++) {
      const dk = `${yy}-${String(mm).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      if (dk > tk) break;
      if (dayWorkedOut(dk)) mDone++;
    }
    let wDid = 0, wTarget = 0;
    try { for (const r of workoutPlanRows()) { wTarget += r.target; wDid += Math.min(r.did, r.target); } } catch (e) {}
    out.workout = { done: dayWorkedOut(tk), min: Number(log && log.minutes) || 0, mDone, mDays: dim, wDid, wTarget };
  } catch (e) {}
  try {
    const rows = (budget?.expenses || []).filter(e => e.dateKey === tk && countsAsLiving(e));
    out.spent = Math.max(0, rows.reduce((n, e) => n + livingAmount(e), 0));
    const b = livingBudgetNow();
    if (b && b.total > 0) out.living = { left: b.left, perDay: b.perDay, daysLeft: b.daysLeft, total: b.total, spent: b.spent };
  } catch (e) {}
  // 📅 이번 주 일정 — 내일부터 7일. 반복 루틴은 매일 떠서 목록을 덮으므로 뺀다.
  try {
    const DOW = ['일', '월', '화', '수', '목', '금', '토'];
    const up = [];
    for (let i = 1; i <= 7 && up.length < 10; i++) {
      const dk = dayAfter(tk, i);
      const d = new Date(dk + 'T00:00:00');
      (todos || [])
        .filter(t => t && !(t.repeat && t.repeat.type) && todoOnDay(t, dk) && !todoDoneOn(t, dk) && !todoSkippedOn(t, dk))
        // 기간 일정은 첫날에만
        .filter(t => !t.endDateKey || t.dateKey === dk || i === 1)
        .sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99')))
        .forEach(t => {
          if (up.length >= 10) return;
          up.push({ d: (d.getMonth() + 1) + '/' + d.getDate(), w: DOW[d.getDay()], at: t.time ? String(t.time) : '', t: String(t.title || '할일').slice(0, 40), n: i });
        });
    }
    out.upcoming = up;
  } catch (e) {}
  // 📈 자산 — 순자산과 지난달 대비
  try {
    const nw = netWorth();
    if (nw && (nw.total > 0 || nw.debt > 0)) {
      const snaps = settings.assetSnapshots || {};
      const now = new Date();
      const pd = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prev = snaps[`${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`];
      const prevNet = prev ? (prev.net != null ? Number(prev.net) : Number(prev.total || 0)) : null;
      // 그래프용 — 최근 6달 월별 기록 + 지금
      const hist = [];
      for (let i = 6; i >= 1; i--) {
        const md = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const sn = snaps[`${md.getFullYear()}-${String(md.getMonth() + 1).padStart(2, '0')}`];
        if (sn) hist.push(Math.round(sn.net != null ? Number(sn.net) : Number(sn.total || 0)));
      }
      hist.push(Math.round(nw.net));
      out.asset = { net: Math.round(nw.net), total: Math.round(nw.total), debt: Math.round(nw.debt),
        diff: (prevNet != null && isFinite(prevNet)) ? Math.round(nw.net - prevNet) : null,
        hist: hist.filter(v => isFinite(v)) };
      // 종류별 구성 (도넛용)
      const byType = {};
      for (const a of (assets || [])) {
        const v = assetKrwValue(a);
        if (v > 0) byType[a.type || '기타'] = (byType[a.type || '기타'] || 0) + v;
      }
      out.asset.mix = Object.entries(byType).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => [k, Math.round(v)]);
      // 시세를 다 못 받았으면 원가·옛 금액이 섞여 실제보다 적게 나온다 → 마지막으로 제대로 계산한 값을 보낸다
      if (missingPrices().length) out.asset = lastGoodWidgetAsset() || out.asset;
      else localStorage.setItem('mp_widgetAsset', JSON.stringify({ uid: (currentUser && currentUser.uid) || '', at: Date.now(), asset: out.asset }));
    }
  } catch (e) {}
  // 🍩 이달 지출 — 분류별 합계, 지난달 같은 날까지, 최근 내역 (투자·이체는 뺀다)
  try {
    const [yy, mm, dd] = tk.split('-').map(Number);
    const ym = tk.slice(0, 7);
    const pd = new Date(yy, mm - 2, 1);
    const pm = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}`;
    const rows = (budget?.expenses || []).filter(e => e && countsAsLiving(e) && String(e.dateKey || '') <= tk);
    const sumOf = (list) => Math.round(list.reduce((n, e) => n + (Number(e.amt) || 0), 0));
    const netOf = (list) => Math.max(0, Math.round(list.reduce((n, e) => n + livingAmount(e), 0)));
    const month = rows.filter(e => String(e.dateKey || '').startsWith(ym));
    const spend = month.filter(isSpendRow);
    const byCat = {};
    for (const e of spend) { const k = catKey(e.cat); byCat[k] = (byCat[k] || 0) + (Number(e.amt) || 0); }
    const all = Object.entries(byCat).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const cats = all.slice(0, 9).map(([k, v]) => [k, catMeta(k).emoji, Math.round(v)]);
    const rest = all.slice(9).reduce((n, x) => n + x[1], 0);
    if (rest > 0) cats.push(['그 외', '', Math.round(rest)]);
    out.spend = {
      // 가계부 화면과 같게 — 입금받은 만큼 뺀다
      total: Math.max(0, sumOf(spend) - sumOf(month.filter(isDepositEntry))),
      prev: netOf(rows.filter(e => String(e.dateKey || '').startsWith(pm) && Number(String(e.dateKey).slice(8, 10)) <= dd)),
      cats,
      recent: month.slice().sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey))).slice(0, 6).map(e => ({
        d: Number(String(e.dateKey).slice(5, 7)) + '/' + Number(String(e.dateKey).slice(8, 10)),
        e: isDepositEntry(e) ? '💰' : catMeta(catKey(e.cat)).emoji,
        t: (String(e.memo || '').split(' · ')[0].trim() || catKey(e.cat)).slice(0, 24),
        a: Math.round(Number(e.amt) || 0), in: isDepositEntry(e),
      })),
    };
  } catch (e) {}
  // 🎂 D-day — 날짜만 보낸다. 며칠 남았는지는 서버가 그날 기준으로 센다 (앱을 안 열어도 줄어들게)
  try {
    out.ddays = (settings.ddays || [])
      .filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date || '')))
      .sort((a, b) => {
        const fa = String(a.date) >= tk, fb = String(b.date) >= tk;
        if (fa !== fb) return fa ? -1 : 1;
        return fa ? String(a.date).localeCompare(String(b.date)) : String(b.date).localeCompare(String(a.date));
      })
      .slice(0, 8)
      .map(x => ({ t: String(x.title || 'D-day').slice(0, 20), e: String(x.emoji || '📌').slice(0, 4), date: String(x.date) }));
  } catch (e) {}
  // 🗓️ 주간 달력 — 오늘부터 7일, 그날 할 일 수 (루틴 포함, 넘긴 것 제외)
  try {
    const DOW = ['일', '월', '화', '수', '목', '금', '토'];
    out.week = [];
    for (let i = 0; i < 7; i++) {
      const dk = i === 0 ? tk : dayAfter(tk, i);
      const d = new Date(dk + 'T00:00:00');
      const n = (todos || []).filter(t => t && todoOnDay(t, dk) && !todoSkippedOn(t, dk)).length;
      out.week.push({ d: d.getDate(), w: DOW[d.getDay()], n, sun: d.getDay() === 0, sat: d.getDay() === 6 });
    }
  } catch (e) {}
  // 📆 월 달력 — 이번 달 날짜마다 일정 수(루틴 빼고)·운동했나·D-day
  try {
    const [yy, mm] = tk.split('-').map(Number);
    const dim = new Date(yy, mm, 0).getDate();
    const ddMap = {};
    for (const x of (settings.ddays || [])) if (x && x.date) ddMap[x.date] = String(x.emoji || '📌').slice(0, 4);
    const ddName = {};
    for (const x of (settings.ddays || [])) if (x && x.date) ddName[x.date] = String(x.title || '').slice(0, 20);
    const monthOf = (y, m) => {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const n0 = new Date(y, m, 0).getDate();
      const arr = [];
      for (let i = 1; i <= n0; i++) {
        const dk = `${key}-${String(i).padStart(2, '0')}`;
        const list = (todos || []).filter(t => t && !(t.repeat && t.repeat.type) && todoOnDay(t, dk) && !todoSkippedOn(t, dk));
        // 앱 목록처럼 분류 이모지를 앞에
        const titles = list.slice(0, 3).map(t => catMeta(catKey(t.tag)).emoji + ' ' + (t.time ? t.time + ' ' : '') + String(t.title || '').slice(0, 24));
        if (ddMap[dk]) titles.unshift(ddMap[dk] + ' ' + (ddName[dk] || 'D-day'));
        arr.push({ d: i, n: list.length, wo: dk <= tk && dayWorkedOut(dk), dd: ddMap[dk] || '', t: titles });
      }
      return [key, arr];
    };
    const [k0, a0] = monthOf(yy, mm);
    out.mon = k0;
    out.month = a0;
    out.cats = CATEGORIES.filter(c => c.todo).map(c => [c.key, c.emoji]);
    // ◀ ▶ 로 넘겨볼 수 있게 지난달 ~ 11달 뒤 (1년치)
    out.months = {};
    for (let off = -1; off <= 11; off++) {
      const dt = new Date(yy, mm - 1 + off, 1);
      const [k, a] = monthOf(dt.getFullYear(), dt.getMonth() + 1);
      out.months[k] = a;
    }
  } catch (e) {}
  try {
    const g = getMonthlyGoals() || [];
    if (g.length) out.goals = { done: g.filter(x => x.done).length, total: g.length, items: g.filter(x => !x.done).slice(0, 3).map(x => String(x.text || '').slice(0, 40)) };
  } catch (e) {}
  return out;
}
function workoutSessions(log) {
  if (!log) return [];
  if (Array.isArray(log.sessions)) return log.sessions;
  // 예전 형식(세션 없이 단일 기록)도 한 건짜리 목록처럼 다룬다
  if (Number(log.minutes) > 0 || Number(log.kcal) > 0 || log.note) {
    const p = parseWorkoutNote(log.note);
    return [{ sport: p.sport, minutes: Number(log.minutes) || 0, kcal: Number(log.kcal) || 0,
              dist: p.dist, unit: p.unit, at: 0 }];
  }
  return [];
}
const LIVING_EXCLUDE_CATS = ['투자', '저축', '주식', '국내주식', '미국주식', 'ETF', '국내ETF', '해외ETF', '펀드', '채권', '금', '달러', '예적금', '청약', '현금', '부동산'];
function isInvestCat(cat) {
  return LIVING_EXCLUDE_CATS.includes(cat || '');
}
function countsAsLiving(e) {
  if (isTransferRow(e)) return false;
  return !isInvestCat(e && e.cat);
}
function isTransferRow(e) {
  return !!(e && e.type === 'transfer');
}
function isSpendRow(e) {
  return !!e && e.type !== 'income' && e.type !== 'transfer';
}
function isDepositEntry(e) {
  return !!(e && e.type === 'income');
}
function livingAmount(e) {
  if (isTransferRow(e)) return 0;   // 주머니 사이 이동은 쓴 돈이 아니다
  const amt = Number(e && e.amt) || 0;
  return isDepositEntry(e) ? -amt : amt;
}
function livingBudgetNow() {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  const b = budget || {};

  const occ = (f) => {
    // 화면 계산과 같은 방식 — 주간은 4회, 격주는 2회로 본다
    if (!f || !f.cycle || f.cycle === 'monthly') return 1;
    if (f.cycle === 'weekly') return 4;
    if (f.cycle === 'biweekly') return 2;
    return 1;
  };
  const fixed = b.fixed || [];
  const fixedAll = fixed.reduce((s, f) => s + (Number(f.amt) || 0) * occ(f), 0);
  const fixedInvest = fixed.filter(f => f.cat === '투자')
    .reduce((s, f) => s + (Number(f.amt) || 0) * occ(f), 0);
  const fixedLiving = fixedAll - fixedInvest;

  const rows = (b.expenses || []).filter(e => String(e.dateKey || '').startsWith(prefix));
  const investSpent = rows.filter(e => isSpendRow(e) && isInvestCat(e.cat))
    .reduce((s, e) => s + (Number(e.amt) || 0), 0) + fixedInvest;

  // 생활비 = 투자 뺀 지출 − 들어온 돈 전부 (가계부와 같은 기준)
  const spent = Math.max(0, rows.filter(countsAsLiving).reduce((s, e) => s + livingAmount(e), 0));

  // 기준은 '내가 정한 목표 생활비'가 먼저다 (가계부 화면의 비상금 카드와 같은 값).
  // 안 정해뒀을 때만 수입에서 고정지출·투자를 빼서 어림잡는다.
  const goalKey = `${y}-${String(m + 1).padStart(2, '0')}`;
  const goal = Number((settings.livingGoals || {})[goalKey] || settings.defaultLivingGoal || 0);

  const income = getMonthlyIncome(y, m);
  const total = goal > 0 ? goal : (income > 0
    ? Math.max(0, income - fixedLiving - investSpent)
    : Math.max(0, (Number(b.total) || 0) - fixedLiving));

  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);

  return {
    total, spent,
    left: total - spent,
    daysLeft,
    perDay: Math.floor(Math.max(0, total - spent) / daysLeft),
    fromGoal: goal > 0,   // 목표를 정해둔 값인지, 어림잡은 값인지
  };
}
function dayAfter(dateK, n) {
  const [y, m, d] = String(dateK).split('-').map(Number);
  const t = new Date(y, m - 1, d);
  t.setDate(t.getDate() + (Number(n) || 0));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
function widgetAgenda() {
  const out = {};
  const tk = todayKey();
  [tk, dayAfter(tk, 1)].forEach(dayK => {
    out[dayK] = (todos || [])
      .filter(t => t && t.time && todoOnDay(t, dayK) && !todoDoneOn(t, dayK))
      .sort((a, b) => String(a.time).localeCompare(String(b.time)))
      .slice(0, 12)
      .map(t => ({ at: String(t.time), title: String(t.title || '할일').slice(0, 30) }));
  });
  return out;
}
return { widget: widgetData(), agenda: widgetAgenda() };
}
