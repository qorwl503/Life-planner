import test from 'node:test';
import assert from 'node:assert/strict';
import { step, already, kstDate } from '../src/workout-signal.js';
const T = Date.parse('2026-12-24T19:00:00+09:00'), M = 60000;
test('시작 → 종료, 겹친 신호, 놓친 신호', () => {
  const a = step(null, T); assert.equal(a.kind, 'start'); assert.equal(a.first, true);
  assert.equal(step(a.state, T + 2000).kind, 'ignored');
  const b = step(a.state, T + 52 * M); assert.equal(b.kind, 'end'); assert.equal(b.minutes, 52);
  assert.equal(step(b.state, T + 53 * M).kind, 'ignored');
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
