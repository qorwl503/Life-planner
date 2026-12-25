import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generate } from '../tools/gen-widget-core.mjs';
import { widgetCore } from '../src/widget-core.js';
import { widgetAsset } from '../src/widget-asset.js';
test('위젯 계산이 앱 코드와 같다 (다르면 node tools/gen-widget-core.mjs)', () => {
  assert.equal(fs.readFileSync(new URL('../src/widget-core.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), generate());
});
test('한국 시간 기준으로 오늘·지출·운동을 센다', () => {
  const now = Date.parse('2026-12-31T00:30:00+09:00');   // UTC 로는 아직 30일
  const d = { todos: [{ id: 1, title: '오늘', dateKey: '2026-12-31', tag: '업무' }, { id: 2, title: '어제', dateKey: '2026-12-30', tag: '업무' }, { id: 3, title: '매일', dateKey: '2026-12-01', tag: '업무', repeat: { type: 'daily' }, doneDates: { '2026-12-31': 1 } }, { id: 4, title: '내일', dateKey: '2027-01-01', time: '10:00', tag: '업무' }],
    budget: { fixed: [], expenses: [{ id: 1, dateKey: '2026-12-31', amt: 5000, cat: '식비', memo: '점심' }, { id: 2, dateKey: '2026-11-30', amt: 900, cat: '식비' }] },
    workoutLog: { '2026-12-31': { done: true, minutes: 30 } }, settings: { livingGoals: { '2026-12': 100000 } } };
  const { widget: w, agenda } = widgetCore(d, now);
  assert.equal(w.date, '2026-12-31'); assert.deepEqual(w.todos.map((t) => [t.t, t.done]), [['오늘', false], ['매일', true]]);
  assert.equal(w.spent, 5000); assert.equal(w.spend.total, 5000); assert.equal(w.living.left, 95000); assert.equal(w.living.daysLeft, 1);
  assert.equal(w.workout.done, true); assert.equal(w.workout.mDone, 1); assert.equal(w.mon, '2026-12'); assert.equal(w.month.length, 31);
  assert.equal(w.upcoming[0].t, '내일'); assert.equal(agenda['2027-01-01'][0].title, '내일'); assert.equal(w.asset, undefined);
  assert.equal(widgetCore({}, now).widget.date, '2026-12-31');   // 빈 자료에도 멈추지 않는다
});
test('시세를 못 받은 종목이 있으면 자산 합계를 내지 않는다', () => {
  const a = [{ type: '현금', current_value: 5, value_basis: '잔액' }, { type: '국내ETF', ticker: '1', current_value: 7, value_basis: '실시간 시세' }];
  assert.deepEqual(widgetAsset({ assets: a, count: 2, current_total: 12 }, ['현금']), { total: 12, mix: [['국내ETF', 7], ['현금', 5]] });
  a[1].value_basis = '앱 저장 금액'; assert.equal(widgetAsset({ assets: a, count: 2, current_total: 12 }, ['현금']), null);
});
