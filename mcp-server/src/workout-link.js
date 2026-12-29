// 🔗 운동 할 일 ↔ 운동 기록 (판단만). 앱 index.html 의 workoutTodoSport·linkWorkoutToTodos·linkTodoToWorkout 와 같은 규칙이어야 한다
//    종목 표와 제외 낱말은 test/workout-link.test.mjs 가 index.html 과 같은지 확인한다
export const SPORT_ALIAS = [
  ['수영', ['수영', '풀 수영', '오픈 워터', '수중', '수구', 'swim']],
  ['러닝', ['러닝', '달리기', '조깅', '육상', 'run']],
  ['걷기', ['걷기', '워킹', '산책', 'walk']],
  ['자전거', ['자전거', '사이클', '싸이클', 'cycl', 'bike']],
  ['등산', ['등산', '하이킹', '클라이밍', '암벽', 'hiking', 'climb']],
  ['근력', ['근력', '웨이트', '헬스', '코어', '발레', '체조', 'strength', 'core']],
  ['스트레칭', ['정리운동', '준비운동', '마무리', '스트레칭', '쿨다운', '유연', '재생하기', 'cooldown', 'flexib']],
  ['명상', ['명상', '마음챙김', '마음 챙김', '호흡', '숨쉬기', 'meditat', 'mindful', 'breath']],
  ['요가', ['요가', '필라테스', '태극권', '심신', 'yoga', 'pilates']],
  ['구기', ['구기', '축구', '농구', '배구', '야구', '소프트볼', '테니스', '배드민턴', '골프', '탁구', '핸드볼', '럭비', '하키', '크리켓', '컬링', '볼링', '라크로스', '스쿼시', '라켓볼', '피클볼', '패들', '원반', '미식']],
  ['유산소', ['유산소', '고강도', '인터벌', '크로스 트레이닝', '크로스컨트리', '일립티컬', '로잉', '줄넘기', '킥복싱', '권투', '복싱', '무술', '댄스', '스케이팅', '스키', '스노보', '설상', '계단', '스텝', '멀티 스포츠', '피트니스 게임', '휠체어', 'hiit', 'cardio', 'elliptical', 'rowing']],
];
export const NOT_WORKOUT = /추첨|당첨|접수|확인|등록|신청|예약|결제|입금|환불|취소|문의|상담|구매|구입|주문|사기|준비물|수강료|회비|발표|마감|알아보|연장|양도/;
const squash = (x) => String(x || '').toLowerCase().replace(/\s+/g, '');
export function sportKey(name) {
  const n = squash(name);
  const hit = n && SPORT_ALIAS.find(([, al]) => al.some((a) => n.includes(squash(a))));
  return hit ? hit[0] : '기타';
}
const repeats = (t) => !!(t && t.repeat && t.repeat.type);
// 이 할 일이 어떤 운동인가 ('' = 운동하는 일이 아님, '기타' = 아무 운동이나)
export function todoSport(t) {
  if (!t || t.tag !== '운동' && t.tag !== '헬스' || NOT_WORKOUT.test(t.title || '')) return '';
  const s = sportKey(t.title);
  return !repeats(t) && s === '기타' && !/운동/.test(t.title || '') ? '' : s;
}
// 그날 한 종목들 (기록 + 체크)
export function sportsOf(day, ticks) {
  const out = new Set();
  // 예전 형식(세션 없이 합계만)은 요약 글에서 종목을 읽는다 (앱의 workoutSessions 와 같게)
  const ss = !day ? [] : Array.isArray(day.sessions) ? day.sessions : Number(day.minutes) > 0 || Number(day.kcal) > 0 || day.note ? [{ sport: day.note }] : [];
  for (const x of ss) if (x) out.add(sportKey(x.sport));
  for (const o of [ticks, day && day.checked]) for (const k of Object.keys(o || {})) if (o[k]) out.add(k);
  return out;
}
// 📋 그날 운동 할 일마다 무엇을 할까 — 앱(index.html)과 비서 서버(workout-link.js)가 글자까지 같은 함수를 쓴다 (시험이 확인)
//   items: '안 함'을 뺀 그날 운동 할 일 [{ sport, done, auto, no }]  did: 그날 한 종목들  any: 운동한 날인가
//   'do'   종목이 맞아 완료          'auto' 종목을 모르는데 할 일이 하나뿐이라 짐작으로 완료 (표시를 남긴다)
//   'undo' 짐작이 틀렸거나 운동을 취소함 → 짐작으로 완료한 것만 되돌린다.  no: 짐작 완료를 사용자가 직접 푼 날
export function workoutLinkPlan(items, did, any) {
  const known = [...did].some(s => s !== '기타'), only = items.length === 1;
  return items.map(x => {
    const fit = any && (x.sport === '기타' || did.has(x.sport));
    const guess = any && !known && only;   // 무슨 운동인지 모르는 날 + 운동 할 일이 하나뿐
    if (!x.done) return guess ? (x.no ? '' : 'auto') : fit ? 'do' : '';
    return x.auto && !fit && (known || !any) ? 'undo' : '';
  });
}
const doneAt = (t, d) => (repeats(t) ? t.doneDates && t.doneDates[d] : t.done && t.completedAt);
// 짐작으로 완료한 것인가 — 완료 시각까지 같아야 한다 (직접 다시 완료한 것은 시각이 다르다)
export const autoLinked = (t, d) => !!(t.autoDone && t.autoDone[d]) && t.autoDone[d] === doneAt(t, d);
export function setAuto(t, d, v) {
  if (v !== undefined) { t.autoDone = { ...(t.autoDone || {}), [d]: v }; return; }
  if (!t.autoDone) return;
  delete t.autoDone[d];
  if (!Object.keys(t.autoDone).length) delete t.autoDone;
}
// 다음에 바꿀 할 일 하나 { i, act }. 없으면 null.  onDay(t, d) = 반복 할 일이 그날 있는가 ('안 함' 은 제외)
export function todoToFinish(todos, date, day, ticks, onDay) {
  const at = [], items = [];
  (todos || []).forEach((t, i) => {
    const sport = todoSport(t);
    if (!sport || (repeats(t) ? !onDay(t, date) || (t.skipDates && t.skipDates[date]) : t.skipped || t.dateKey !== date)) return;
    at.push(i);
    items.push({ sport, done: repeats(t) ? !!(t.doneDates && t.doneDates[date]) : !!t.done, auto: autoLinked(t, date), no: !!t.autoDone && t.autoDone[date] === 0 });
  });
  const any = !!(day && day.done) || sportsOf({ checked: day && day.checked }, ticks).size > 0;
  const acts = workoutLinkPlan(items, sportsOf(day, ticks), any), k = acts.findIndex(Boolean);
  return k < 0 ? null : { i: at[k], act: acts[k] };
}
// 위 판단대로 할 일을 고친다 (t 는 복사본)
export function applyLink(t, date, act, now) {
  if (act === 'undo') { if (repeats(t)) delete t.doneDates[date]; else { t.done = false; delete t.completedAt; } setAuto(t, date); return; }
  if (repeats(t)) t.doneDates = { ...(t.doneDates || {}), [date]: now }; else { t.done = true; t.completedAt = now; }
  setAuto(t, date, act === 'auto' ? now : undefined);
}
// 할 일을 완료(취소)했으니 그날 운동을 어떻게 바꿀까. 바꿀 것이 없으면 null
export function dayAfterTodo(day, ticks, sport, on) {
  if (on) {
    if (sport === '기타' ? (day && day.done) || sportsOf(day, ticks).size : sportsOf(day, ticks).has(sport)) return null;
    const d = { ...(day || {}) };
    if (!d.done) { d.done = true; d.marked = true; }
    if (sport !== '기타') d.checked = { ...(d.checked || {}), [sport]: true };
    return d;
  }
  if (!day) return null;
  const d = { ...day }, has = !!(d.checked && d.checked[sport]);
  if (has) { d.checked = { ...d.checked }; delete d.checked[sport]; if (!Object.keys(d.checked).length) delete d.checked; }
  const rest = sportsOf(d, ticks).size;
  if (d.marked && !rest) { d.done = false; d.marked = false; } else if (!has) return null;
  return d;
}
