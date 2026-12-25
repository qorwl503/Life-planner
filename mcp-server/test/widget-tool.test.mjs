import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { widgetBrief } from '../src/widget-tool.js';

const now = Date.parse('2026-12-26T01:00:00+09:00');
const data = {
  todos: [{ id: 1, title: '접수', dateKey: '2026-12-28', time: '10:00', tag: '운동' }],
  budget: { fixed: [], expenses: [{ id: 1, dateKey: '2026-12-02', amt: 1900000, cat: '식비', memo: '비밀 메모' }] },
  workoutLog: { '2026-12-21': { done: true, sessions: [{ sport: '수영', minutes: 60 }] } },
  settings: { livingGoals: { '2026-12': 1500000 }, workoutPlan: { 수영: 3 }, ddays: [{ title: '생일', emoji: '🎂', date: '2025-05-13' }],
    assetSnapshots: { '2026-11': { total: 100, debt: 10, net: 90 }, '2026-12': { total: 150, debt: 10, net: 140 } } },
};
test('목표·운동 계획·기념일·지난달 대비를 앱 자료에서 읽는다', () => {
  const w = widgetBrief(data, now, { total: 160, mix: [['현금', 160]] });
  assert.deepEqual(w.living, { spent: 1900000, goal: 1500000 });
  assert.deepEqual(w.workout, { month_days: 1, week_done: 1, week_target: 3 });
  assert.deepEqual(w.ddays, [{ t: '생일', e: '🎂', date: '2025-05-13' }]);
  assert.equal(w.asset.diff, 60);   // (160 − 10) − 90
  assert.deepEqual(Object.keys(w.months), ['2026-11', '2026-12', '2027-01']);
  assert.equal(w.upcoming[0].t, '접수');
  assert.ok(!JSON.stringify(w).includes('비밀 메모'));   // 지출 메모는 내보내지 않는다
});
test('빈 자료와 시세 없는 자산에도 멈추지 않는다', () => {
  const w = widgetBrief({}, now, null);
  assert.equal(w.date, '2026-12-26'); assert.equal(w.asset, undefined);
});
test('조회 도구는 모두 읽기 전용 표시가 있다', () => {
  const src = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(src, /name: 'get_widget'/);
  assert.match(src, /\]\.map\(\(t\) => \(\{ annotations: R, \.\.\.t \}\)\);/);
});
