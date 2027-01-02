import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const day = (n) => new Date(Date.parse(TODAY) + n * 864e5).toISOString().slice(0, 10);

// 가짜 저장소 — 읽기·저장만 바꾸고 도구 코드는 실제 것을 그대로 돌린다
function server(todos, alerts, conflict) {
  const db = { todos, saves: 0 }, kv = { v: JSON.stringify({ todoAlerts: alerts || [] }) };
  const fsGet = async () => ({ data: JSON.parse(JSON.stringify({ todos: db.todos, dataVersion: db.saves })), updateTime: 't' });
  const fsCommit = async (e, t, w) => { if (conflict) { conflict(db); conflict = null; return { ok: false, conflict: true, status: 409 }; } db.todos = w[0].update.fields.todos; db.saves++; return { ok: true }; };
  const make = new Function('fsGet', 'fsCommit', 'fsGetPath', 'approvalReason', 'docName', 'toFs', 'byName', 'toolsFor', 'todoSport',
    cut('function kstToday()', 'function allowedUids') + cut('async function writeChange', '// 💸 가계부 수정') + cut('const TODO_CATS', '// 읽기 전용 표시')
    + cut('function rangeArgs', 'const PERIOD_RE') + cut('async function callLinked', '\nfunction toolText') + ';return callLinked');
  const fs = (v) => Object.assign(v, v && typeof v === 'object' ? {} : null);
  const call = make(fsGet, fsCommit, async () => null, async () => '', () => 'doc', (v) => (v && v.tool ? { mapValue: { fields: v } } : fs(v)), () => '',
    () => ['get_todos', 'skip_todo', 'complete_todo', 'update_todo'].map((name) => ({ name })), () => '');
  const env = { PUSH_KV: { get: async () => kv.v, put: async (k, v) => { kv.v = v; } } };
  return { db, call: (n, a) => call(env, { uid: 'u', token: 't', profile: 'p' }, n, a), alerts: () => JSON.parse(kv.v).todoAlerts, t: () => db.todos[0] };
}
const one = (x) => ({ id: 1, title: '은행', dateKey: TODAY, done: false, ...x });
const daily = (x) => ({ id: 1, title: '약', dateKey: day(-3), repeat: { type: 'daily' }, ...x });

test('앱과 저장 모양이 같다', () => {
  const run = (t, d) => { const f = app.slice(app.indexOf('function skipTodo(id'), app.indexOf('\n}\n', app.indexOf('function skipTodo(id')) + 3);
    new Function('todos', 'todayKey', 'showToast', 'saveData', 'render', f + ';return skipTodo')([t], () => TODAY, () => {}, () => {}, () => {})(1, null, d); return t; };
  return Promise.all([[one(), undefined], [daily(), day(1)]].map(async ([t, date]) => {
    const s = server([JSON.parse(JSON.stringify(t))]); await s.call('skip_todo', { todo_id: '1', date });
    const mine = s.t(), theirs = run(t, date), flat = (x) => JSON.stringify(x, (k, v) => (typeof v === 'number' && v > 1e12 ? 'now' : v));
    assert.equal(flat(mine), flat(theirs));
  }));
});
test('한 번짜리: 안 함 → 되돌리기, 같은 상태면 저장 안 함', async () => {
  const s = server([one()]);
  let r = await s.call('skip_todo', { todo_id: '1' });
  assert.equal(r.ok, true); assert.equal(r.result.skipped, true); assert.equal(r.result.done, false);
  assert.equal(s.t().skipped, true); assert.equal(s.t().skippedAt, TODAY);
  assert.equal((await s.call('skip_todo', { todo_id: '1', skip: true })).noop, true); assert.equal(s.db.saves, 1);
  r = await s.call('skip_todo', { todo_id: '1', skip: false });
  assert.equal(r.result.skipped, false); assert.ok(!('skipped' in s.t()) && !('skippedAt' in s.t()));
  assert.equal((await s.call('skip_todo', { todo_id: '1', skip: false })).noop, true); assert.equal(s.db.saves, 2);
  assert.ok((await s.call('skip_todo', { todo_id: '9' })).error);
});
test('반복: 그날만 넘기고 그날만 되돌린다', async () => {
  const s = server([daily({ skipDates: { [day(-1)]: 5 } })]);
  await s.call('skip_todo', { todo_id: '1', date: day(1) });
  assert.deepEqual(Object.keys(s.t().skipDates).sort(), [day(-1), day(1)]); assert.ok(s.t().skipDates[day(1)] > 1e12); assert.ok(!s.t().skipped);
  assert.equal((await s.call('skip_todo', { todo_id: '1', date: day(1) })).noop, true);
  await s.call('skip_todo', { todo_id: '1', date: day(1), skip: false });
  assert.deepEqual(s.t().skipDates, { [day(-1)]: 5 });
  assert.ok((await s.call('skip_todo', { todo_id: '1', date: day(-9) })).error, '반복이 없는 날');
  assert.ok((await s.call('skip_todo', { todo_id: '1', date: '내일' })).error); assert.equal(s.db.saves, 2);
});
test('get_todos', async () => {
  const s = server([one({ skipped: true, skippedAt: TODAY }), one({ id: 2 }), one({ id: 3, done: true, skipped: true }), daily({ id: 4, skipDates: { [TODAY]: 1 } })]);
  assert.deepEqual((await s.call('get_todos', {})).todos.map((t) => [t.id, t.skipped]), [['2', false]]);
  assert.deepEqual((await s.call('get_todos', { include_done: true })).todos.map((t) => [t.id, t.done, t.skipped]).sort(), [['1', false, true], ['2', false, false], ['3', true, false], ['4', false, true]]);
  const w = (await s.call('get_todos', { from: TODAY, to: day(1), include_done: true })).todos.filter((t) => t.id === '4');
  assert.deepEqual(w.map((t) => [t.date, t.skipped]), [[TODAY, true], [day(1), false]]);
  assert.deepEqual((await s.call('get_todos', { from: TODAY, to: day(1) })).todos.filter((t) => t.id === '4').map((t) => t.date), [day(1)]);
});
test('알림: 안 함이면 지우고, 되돌리면 다시 예약', async () => {
  const al = (n, title) => ({ on: day(n), at: '09:00', title, note: '' });
  for (const x of [{ alarmBefore: 0 }, {}]) {   // 값이 없는 예전 할 일은 앱이 정시로 예약해 둔다
    const s = server([one({ dateKey: day(1), time: '09:00', ...x })], [al(1, '은행'), al(1, '다른 일')]);
    let r = await s.call('skip_todo', { todo_id: '1' }); assert.deepEqual(s.alerts(), [al(1, '다른 일')]); assert.equal(r.alarm, undefined);
    r = await s.call('update_todo', { todo_id: '1', memo: 'x' }); assert.deepEqual(s.alerts(), [al(1, '다른 일')], '안 함인 채로 고쳐도 예약하지 않는다'); assert.equal(r.alarm, undefined);
    await s.call('update_todo', { todo_id: '1', memo: '' });
    r = await s.call('skip_todo', { todo_id: '1', skip: false }); assert.equal(s.alerts().length, 2); assert.equal(r.alarm, '예약됨');
  }
  const s = server([daily({ time: '09:00', alarmBefore: 0 })], [al(1, '약'), al(2, '약')]);
  await s.call('skip_todo', { todo_id: '1', date: day(1) }); assert.deepEqual(s.alerts(), [al(2, '약')], '그날 것만');
  await s.call('skip_todo', { todo_id: '1', date: day(1), skip: false }); assert.deepEqual(s.alerts(), [{ ...al(1, '약'), id: '1', day: day(1) }, al(2, '약')]);
});
test('그 사이 다른 기기가 바꾸면 덮어쓰지 않는다', async () => {
  const s = server([one()], [], (db) => { db.todos[0].title = '바뀜'; });
  assert.match((await s.call('skip_todo', { todo_id: '1' })).error, /바뀌어서 멈췄어요/); assert.equal(s.db.saves, 0);
});
