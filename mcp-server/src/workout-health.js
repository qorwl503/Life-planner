// ⌚ 안드로이드 앱이 헬스 커넥트에서 읽어 보낸 운동 → 운동 기록 (판단만 한다. 저장은 index.js 의 writeChange 가 맡는다)
//   같은 규칙이 index.html 의 applyHealthWorkouts(아이폰 건강 앱)에도 있다. 기록에는 hid(고유번호)와 from(시작 시각)을 남긴다
import { sessionsOf } from './workout-signal.js';

const SPORTS = ['걷기', '러닝', '자전거', '등산', '근력', '유산소', '요가', '구기', '수영', '스트레칭', '기타'];
const DAY = 86400000;
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };

// 받은 목록을 믿지 않고 다시 확인한다. 워치와 다른 앱이 같은 운동을 각각 적은 것(절반 넘게 겹침)은 칼로리가 큰 하나만 쓴다
//   dup 도 '처리했다'고 답해야 폰이 다시 보내지 않는다
export function cleanHealth(list, now) {
  const rows = (Array.isArray(list) ? list : []).slice(0, 20).map((x) => {
    const from = Number(x && x.from), to = Number(x && x.to), id = String((x && x.id) || '');
    if (!/^[\w-]{8,80}$/.test(id) || !(from > now - 31 * DAY) || !(to <= now + 300000) || to - from < 60000 || to - from > DAY) return null;
    const sport = SPORTS.includes(x.sport) ? x.sport : '기타', m = num(x.meters, 500000);
    const dist = sport === '수영' ? { dist: Math.round(m), unit: 'm' } : { dist: Math.round(m / 10) / 100, unit: 'km' };
    return { id, sport, from, to, minutes: Math.round((to - from) / 60000), kcal: Math.round(num(x.kcal, 20000)),
      ...(['걷기', '러닝', '자전거', '등산', '수영'].includes(sport) && dist.dist > 0 ? dist : {}) };
  }).filter(Boolean).sort((a, b) => (b.sport !== '기타') - (a.sport !== '기타') || b.kcal - a.kcal || a.from - b.from);
  const keep = [], dup = [];
  for (const x of rows) (keep.some((y) => overlap(x, y)) ? dup : keep).push(x);
  return { rows: keep.sort((a, b) => a.from - b.from), dup };
}
const overlap = (x, y) => Math.min(x.to, y.to) - Math.max(x.from, y.from) > Math.min(x.to - x.from, y.to - y.from) / 2;

// 그날 기록에 넣는다. null = 이미 있다
export function putHealth(day, x, now) {
  const ss = sessionsOf(day).map((s) => ({ ...s }));
  const span = (s) => ({ from: Number(s.from), to: Number(s.from) + (Number(s.minutes) || 0) * 60000 });
  if (ss.some((s) => s.hid === x.id || (Number(s.from) > 0 && overlap(x, span(s))))) return null;
  const near = (s) => Math.abs((Number(s.minutes) || 0) - x.minutes) <= Math.max(3, x.minutes * 0.15);
  // 손·캡처·비서가 먼저 적은 같은 운동이면 새로 넣지 않고 빈 값만 채운다.
  //   시간이 비었거나 비슷할 때만 — 하루에 두 번 걸은 것을 하나로 합치지 않는다
  const old = ss.find((s) => !s.hid && s.sport === x.sport && (!(Number(s.minutes) > 0) || near(s)))
    || ss.find((s) => !s.hid && (s.sport === '기타' || x.sport === '기타') && near(s));
  if (old) {
    old.hid = x.id; old.from = x.from;
    if (old.sport === '기타' && x.sport !== '기타') { old.sport = x.sport; if (old.via === 'signal') old.via = 'watch'; }
    if (!(Number(old.minutes) > 0)) old.minutes = x.minutes;
    if (!(Number(old.kcal) > 0)) old.kcal = x.kcal;
    if (!(Number(old.dist) > 0) && x.dist && old.sport === x.sport) { old.dist = x.dist; old.unit = x.unit; }
  } else {
    // 종류를 모르면 '신호'로 적어 앱과 비서가 무슨 운동이었는지 묻게 한다
    ss.push({ sport: x.sport, minutes: x.minutes, kcal: x.kcal, ...(x.dist ? { dist: x.dist, unit: x.unit } : {}), at: now, hid: x.id, from: x.from, via: x.sport === '기타' ? 'signal' : 'watch' });
  }
  return { sessions: ss, filled: !!old };
}

// 😴 잠든 시간을 일어난 날(한국 시간)별로 모은다. 워치와 폰이 같은 밤을 각각 적으면 하나만 센다
export function sleepDays(list, now) {
  const rows = (Array.isArray(list) ? list : []).slice(0, 40).map((x) => {
    const from = Number(x && x.from), to = Number(x && x.to), min = Number(x && x.minutes);
    if (!(from > now - 8 * DAY) || !(to <= now + 300000) || to - from < 20 * 60000 || to - from > DAY || !(min >= 20)) return null;
    return { from, to, minutes: Math.round(Math.min(min, (to - from) / 60000)) };
  }).filter(Boolean).sort((a, b) => b.minutes - a.minutes);
  const keep = [];
  for (const x of rows) if (!keep.some((y) => Math.min(x.to, y.to) > Math.max(x.from, y.from))) keep.push(x);
  const days = {}, k = (ms) => new Date(ms + 9 * 3600000).toISOString();
  for (const x of keep.sort((a, b) => a.from - b.from)) {
    const d = days[k(x.to).slice(0, 10)] ||= { minutes: 0, long: 0 };
    d.minutes += x.minutes;
    if (x.minutes > d.long) { d.long = x.minutes; d.from = k(x.from).slice(11, 16); d.to = k(x.to).slice(11, 16); }   // 낮잠이 아니라 긴 잠의 시각
  }
  return Object.keys(days).sort().map((date) => ({ date, minutes: days[date].minutes, hours: Math.min(16, Math.max(0.5, Math.round(days[date].minutes / 30) / 2)), from: days[date].from, to: days[date].to }));
}
// 넣어도 되나 — old: 지금 적힌 것, mine: 전에 워치가 적은 것
export function putSleep(old, mine, hours) {
  if (old === hours) return false;
  return mine === undefined ? !old : old === mine;   // 처음이면 빈 날에만, 그다음은 워치가 적은 그대로일 때만(사용자가 고치거나 지우지 않음)
}
