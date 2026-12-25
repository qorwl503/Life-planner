import test from 'node:test';
import assert from 'node:assert/strict';
import { step, already, kstDate, isUnknown, matchUnknown, fillKind, planAdd } from '../src/workout-signal.js';
const T = Date.parse('2026-12-24T19:00:00+09:00'), M = 60000;
test('시작 → 종료, 겹친 신호, 놓친 신호', () => {
  const a = step(null, T); assert.equal(a.kind, 'start'); assert.equal(a.first, true);
  assert.equal(step(a.state, T + 2000).kind, 'ignored');
  const b = step(a.state, T + 52 * M); assert.equal(b.kind, 'end'); assert.equal(b.minutes, 52);
  assert.equal(step(b.state, T + 52 * M + 5000).kind, 'ignored');
  const c = step(a.state, T + 1.5 * M); assert.equal(c.kind, 'end'); assert.equal(c.minutes, 2);      // 1분 30초도 적는다
  const e = step(a.state, T + 40000); assert.equal(e.kind, 'short'); assert.equal(step(e.state, T + 2 * M).kind, 'start');
  assert.equal(step(b.state, T + 60 * M).kind, 'start');
  const lost = step(a.state, T + 48 * 60 * M); assert.equal(lost.kind, 'start'); assert.equal(lost.first, false);
  assert.equal(kstDate(Date.parse('2026-12-24T00:30:00+09:00')), '2026-12-24');
});
test('이미 있는 기록', () => {
  const d = (sport) => ({ sessions: [{ sport, minutes: 50, at: T }] });
  assert.equal(already(d('수영'), '수영', 52, T + M), true);
  assert.equal(already(d('수영'), '걷기', 50, T + M), false);
  assert.equal(already(d('수영'), '수영', 20, T + M), false);
  assert.equal(already(d('수영'), '수영', 50, T + 10 * 3600000), false);
});

test('종류 모르는 기록 채우기', () => {
  const u = (minutes) => ({ sport: '기타', minutes, kcal: 0, at: 1, via: 'signal' });
  assert.equal(isUnknown(u(10)), true);
  assert.equal(isUnknown({ sport: '기타', minutes: 10 }), false);
  assert.equal(matchUnknown([u(30), u(45)], 45), 1);
  assert.equal(matchUnknown([u(30), u(45)], 32), 0);
  assert.equal(matchUnknown([u(30)], 60), -1);
  assert.equal(matchUnknown([{ sport: '수영', minutes: 45, via: 'signal' }], 45), -1);
  assert.equal(matchUnknown(undefined, 45), -1);
  assert.deepEqual(fillKind(u(45), { sport: '걷기', kcal: 0, dist: 3.2, unit: 'km' }), { sport: '걷기', minutes: 45, kcal: 0, at: 1, via: 'signal', dist: 3.2, unit: 'km' });
  assert.equal(fillKind(u(45), { sport: '기타' }).via, 'watch');
});

test('비서 여럿이 같은 운동을 말할 때', () => {
  const u = (m) => ({ sport: '기타', minutes: m, via: 'signal' }), w = { sport: '걷기', minutes: 45, via: 'signal' };
  const s = (sport, minutes, x) => ({ sport, minutes, kcal: 0, ...x });
  assert.deepEqual(planAdd([u(45)], s('걷기', 45)), { do: 'fill', i: 0 });
  assert.deepEqual(planAdd([w], s('걷기', 45)), { do: 'same', i: 0 });
  assert.deepEqual(planAdd([w], s('걷기', 45, { dist: 3 })), { do: 'more', i: 0 });
  assert.deepEqual(planAdd([w], s('러닝', 44)), { do: 'same', i: 0, other: true });
  assert.deepEqual(planAdd([w, u(44)], s('걷기', 45)), { do: 'same', i: 0 });          // 둘째 비서가 남의 기록을 채우지 않는다
  assert.deepEqual(planAdd([w, u(44)], s('걷기', 45), true), { do: 'fill', i: 1 });     // 사용자가 '또 걸었다'고 확인
  assert.deepEqual(planAdd([w], s('근력', 90)), { do: 'add' });
  assert.deepEqual(planAdd([], s('근력', 30)), { do: 'add' });
});
