// ⌚ 아이폰 단축어 '운동' 자동화의 시작·종료 신호 → 운동 기록 (판단만 한다. 저장은 index.js 의 writeChange 가 맡는다)
//
// 단축어는 시작할 때와 끝날 때 같은 주소를 한 번씩 부르기만 한다. 종목은 주소에 적혀 있고(s=walk) 칼로리는 오지 않는다.
//   첫 신호 = 시작, 다음 신호 = 종료. 한 번 빠져도 MAX 가 지나면 새 시작으로 봐서 저절로 바로잡힌다.
const SAME = 3 * 60000;          // 워치와 아이폰이 같은 신호를 따로 보낸 것
const MAX = 5 * 3600000;         // 이보다 길면 종료 신호를 놓친 것

export function step(state, now) {
  const s = state && Number(state.last) ? state : null;
  if (s && now - s.last < SAME) return { kind: 'ignored' };
  if (s && s.start && now - s.start <= MAX) {
    return { kind: 'end', start: s.start, minutes: Math.round((now - s.start) / 60000), state: { start: 0, last: now } };
  }
  return { kind: 'start', first: !s, state: { start: now, last: now } };
}

export const kstDate = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

export function sessionsOf(day) {
  if (!day) return [];
  if (Array.isArray(day.sessions)) return day.sessions;
  return Number(day.minutes) > 0 || Number(day.kcal) > 0 ? [{ sport: String(day.note || '').slice(0, 20) || '운동', minutes: Number(day.minutes) || 0, kcal: Number(day.kcal) || 0, at: 0 }] : [];
}

// 주소의 종목 표시 → 앱의 종목 이름 (index.html 의 SPORTS 와 같은 이름)
export const SIGNAL_SPORTS = { walk: '걷기', run: '러닝', bike: '자전거', hike: '등산', gym: '근력', cardio: '유산소', yoga: '요가', ball: '구기', swim: '수영' };

// 그날 기록에 이미 같은 운동이 있나 (캡처·건강 앱·손으로 먼저 적은 것, 또는 같은 신호가 두 번 온 것)
export function already(day, sport, minutes, now) {
  return sessionsOf(day).some((x) => x && x.sport === sport && Number(x.minutes) > 0 && Math.abs(Number(x.minutes) - minutes) <= Math.max(3, minutes * 0.1)
    && now - (Number(x.at) || 0) < 3 * 3600000);
}

// 🙋 신호로 시간만 적히고 종류를 모르는 기록
export const isUnknown = (x) => !!x && x.via === 'signal' && x.sport === '기타';
// 비서가 "걷기 45분"이라고 하면 어느 기록을 채울지 — 시간이 5분 또는 15% 안으로 맞는 것 중 가장 가까운 것. 없으면 -1 (새 기록)
export function matchUnknown(sessions, minutes) {
  let best = -1, gap = Infinity;
  (Array.isArray(sessions) ? sessions : []).forEach((x, i) => {
    const g = Math.abs((Number(x && x.minutes) || 0) - minutes);
    if (isUnknown(x) && g <= Math.max(5, minutes * 0.15) && g < gap) { best = i; gap = g; }
  });
  return best;
}
// 종류를 채운다. 신호가 잰 시간은 그대로 둔다
export function fillKind(x, s) {
  const o = { ...x, sport: s.sport };
  if (s.sport === '기타') o.via = 'watch';   // 기타로 정한 것은 다시 묻지 않는다
  if (Number(s.kcal) > 0) o.kcal = s.kcal;
  if (Number(s.dist) > 0) { o.dist = s.dist; o.unit = s.unit; }
  return o;
}
