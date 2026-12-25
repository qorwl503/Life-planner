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
  for (const x of (day && Array.isArray(day.sessions) ? day.sessions : [])) if (x) out.add(sportKey(x.sport));
  for (const o of [ticks, day && day.checked]) for (const k of Object.keys(o || {})) if (o[k]) out.add(k);
  return out;
}
// 운동을 했으니 완료할 할 일의 자리. 없으면 -1.  onDay(t, d) = 그날 있는 할 일인가 ('안 함' 은 제외)
export function todoToFinish(todos, date, day, ticks, onDay) {
  const did = sportsOf(day, ticks), any = did.size > 0 || !!(day && day.done);
  if (!any) return -1;
  return (todos || []).findIndex((t) => {
    const s = todoSport(t);
    if (!s || t.skipped || !(repeats(t) ? onDay(t, date) && !(t.doneDates && t.doneDates[date]) : t.dateKey === date && !t.done)) return false;
    return s === '기타' || did.has(s);
  });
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
