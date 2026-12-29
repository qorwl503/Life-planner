import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../src/workout-link.js';
import { fillKind, planAdd } from '../src/workout-signal.js';
// 실제 도구 코드를 가짜 저장소 위에서 돌린다: 운동 기록 ↔ 할 일
const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };
const D = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const merge = (o, f) => { for (const [k, v] of Object.entries(f)) if (v && typeof v === 'object' && !Array.isArray(v) && k === 'workoutLog') o[k] = { ...(o[k] || {}), ...v }; else o[k] = v; };
function server(todos, workoutLog = {}, planTicks = {}) {
  const db = { todos, workoutLog, settings: { planTicks }, dataVersion: 0 }, log = [];
  const deps = { ...L, fillKind, planAdd, fsGet: async () => ({ data: structuredClone(db), updateTime: 't' }), fsGetPath: async () => null,
    fsCommit: async (e, t, w) => { merge(db, structuredClone(w[0].update.fields)); log.push(w[1].update.fields.summary); return { ok: true }; },
    approvalReason: async () => '', docName: () => 'doc', toFs: (v) => (v && v.tool ? { mapValue: { fields: v } } : v), byName: () => '', fpath: (...p) => p.join('.'), similarTitle: (a, b) => a === b, sha256hex: async () => 'h',
    toolsFor: () => ['add_workout', 'delete_workout', 'complete_todo'].map((name) => ({ name })) };
  const call = new Function(...Object.keys(deps), cut('function kstToday()', 'function allowedUids') + cut('async function writeChange', '// 💸 가계부 수정') + cut('async function deleteTool', '// ───────────────────────── 도구')
    + cut('const TODO_CATS', '// 읽기 전용 표시') + cut('function rangeArgs', 'const PERIOD_RE') + cut('async function linkWorkout', '\nfunction toolText') + ';return callLinked')(...Object.values(deps));
  return { db, log, call: (n, a) => call({}, { uid: 'u', token: 't', profile: 'p' }, n, a), done: (i = 0) => !!(db.todos[i].doneDates && db.todos[i].doneDates[D]) };
}
const R = (id, title, x) => ({ id, title, tag: '운동', dateKey: D, repeat: { type: 'daily' }, ...x });

test('기타 운동 기록 → 하나뿐인 할 일 완료 → 종목이 밝혀지면 되돌림', async () => {
  const s = server([R(1, '수영강습')]);
  let r = await s.call('add_workout', { sport: '기타', minutes: 45 }); assert.deepEqual(r.result.todos_done, ['수영강습']); assert.equal(s.done(), true);
  assert.equal(Object.keys(s.db.workoutLog[D].checked || {}).length, 0, '수영을 했다고 적지 않는다');
  r = await s.call('add_workout', { sport: '걷기', minutes: 30 }); assert.deepEqual(r.result.todos_undone, ['수영강습']); assert.equal(s.done(), false); assert.equal(s.log.length, 4);
});
test('운동 기록을 지우면 자동 완료도 되돌리고, 직접 완료한 것은 둔다', async () => {
  const s = server([R(1, '수영강습')]);
  await s.call('add_workout', { sport: '기타', minutes: 45 });
  const r = await s.call('delete_workout', { date: D }); assert.deepEqual(r.result.todos_undone, ['수영강습']); assert.equal(s.done(), false);
  await s.call('complete_todo', { todo_id: '1' }); assert.equal(s.db.workoutLog[D].checked['수영'], true);
  await s.call('delete_workout', { date: D }); assert.equal(s.done(), true);
});
test('짐작 완료를 직접 풀면 운동했음은 남고 다시 완료하지 않는다', async () => {
  const s = server([R(1, '수영강습')]);
  await s.call('add_workout', { sport: '기타', minutes: 45 });
  const r = await s.call('complete_todo', { todo_id: '1', done: false }); assert.equal(r.ok, true); assert.equal(s.done(), false); assert.equal(s.db.workoutLog[D].done, true);
  await s.call('add_workout', { sport: '기타', minutes: 20 }); assert.equal(s.done(), false);
  await s.call('add_workout', { sport: '수영', minutes: 90 }); assert.equal(s.done(), true); assert.equal(s.db.todos[0].autoDone, undefined);
});
test('할 일이 둘이면 종목이 맞는 것만', async () => {
  const s = server([R(1, '수영강습'), R(2, '요가')]);
  await s.call('add_workout', { sport: '기타', minutes: 45 }); assert.deepEqual([s.done(0), s.done(1)], [false, false]);
  await s.call('add_workout', { sport: '요가', minutes: 100 }); assert.deepEqual([s.done(0), s.done(1)], [false, true]);
});
