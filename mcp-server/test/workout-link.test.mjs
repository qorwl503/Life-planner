import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPORT_ALIAS, NOT_WORKOUT, sportKey, todoSport, todoToFinish, applyLink, autoLinked, setAuto, workoutLinkPlan, dayAfterTodo } from '../src/workout-link.js';
const app = readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const D = '2026-12-25', T = (title, x) => ({ id: title, title, tag: '운동', dateKey: D, ...x }), R = (title, x) => T(title, { repeat: { type: 'daily' }, ...x }), on = () => true;
test('앱과 같은 종목 표·제외 낱말', () => {
  const i = app.indexOf('const SPORTS = ['), S = new Function(app.slice(i, app.indexOf('\n];\n', i) + 3) + '; return SPORTS;')();
  assert.deepEqual(SPORT_ALIAS, S.filter((x) => x.key !== '기타').map((x) => [x.key, x.alias]));
  assert.equal(app.includes('const NOT_WORKOUT = ' + NOT_WORKOUT + ';'), true);
});
test('운동 → 할 일', () => {
  const swim = { done: true, sessions: [{ sport: '수영' }] };
  assert.equal(sportKey('헬스 가기'), '근력');
  assert.equal(todoSport(T('수영 추첨 확인')), ''); assert.equal(todoSport(T('가방 챙기기')), ''); assert.equal(todoSport(T('운동하기')), '기타'); assert.equal(todoSport({ ...T('등산'), tag: '업무' }), '');
  const go = (...a) => { const r = todoToFinish(...a); return r && [r.i, r.act]; };
  assert.deepEqual(go([T('수영 접수'), R('수영강습')], D, swim, null, on), [1, 'do']);
  assert.equal(go([R('수영강습')], D, { done: true, sessions: [{ sport: '걷기' }] }, null, on), null);
  assert.equal(go([R('수영강습', { doneDates: { [D]: 1 } })], D, swim, null, on), null);
  assert.deepEqual(go([T('토요일 등산')], D, null, { 등산: true }, on), [0, 'do']);
  assert.equal(go([T('운동하기')], D, null, null, on), null);
  assert.deepEqual(go([T('등산')], D, { done: true, minutes: 30, note: '수영 1km' }, null, on), null, '예전 형식 기록도 종목을 읽는다');
});
test('할 일 → 운동', () => {
  const a = dayAfterTodo(null, null, '수영', true); assert.deepEqual(a, { done: true, marked: true, checked: { 수영: true } });
  assert.deepEqual(dayAfterTodo(a, null, '수영', false), { done: false, marked: false });
  assert.equal(dayAfterTodo({ done: true, sessions: [{ sport: '수영' }] }, null, '수영', true), null);
  assert.equal(dayAfterTodo({ done: true, sessions: [{ sport: '수영' }] }, null, '수영', false), null);
  assert.equal(dayAfterTodo(null, { 수영: true }, '수영', true), null);
});

// ── 종목 없이 '운동했음'만 있는 날 ──  앱 함수와 서버 함수를 같은 상황에 함께 돌려 결과가 같은지 본다
const fn = (name) => { const i = app.search(new RegExp('^function ' + name + '\\(', 'm')); assert.ok(i >= 0, name); return app.slice(i, app.indexOf('\n}\n', i) + 3); };
const con = (name) => { const i = app.indexOf('const ' + name + ' = '); assert.ok(i >= 0, name); return app.slice(i, app.indexOf(name === 'SPORTS' ? '\n];\n' : '\n', i) + (name === 'SPORTS' ? 4 : 1)); };
const NAMES = ['workoutLinkPlan', 'autoLinked', 'dropAuto', 'linkWorkoutToTodos', 'linkTodoToWorkout', 'workoutTodosOn', 'workoutTodoSport', 'todoDoneOn', 'todoSkippedOn', 'todoRepeatsOn', 'dayWorkedOut', 'dayTickSports', 'planTickedOn', 'planTicks', 'planDayState', 'workoutSessions', 'sportMeta', 'parseWorkoutNote'];
const appOn = (todos, workoutLog, ticks) => new Function('todos', 'workoutLog', 'settings', 'todayKey', 'catKey',
  con('SPORTS') + con('NOT_WORKOUT') + NAMES.map(fn).join('') + 'return { link: () => linkWorkoutToTodos("' + D + '"), toggle: (t, on) => { const r = !!t.repeat; if (on) { if (r) (t.doneDates = t.doneDates || {})["' + D + '"] = Date.now() + 5; else { t.done = true; t.completedAt = Date.now() + 5; } } else if (r) delete t.doneDates["' + D + '"]; else { t.done = false; delete t.completedAt; } return linkTodoToWorkout(t, "' + D + '", on); } };')(
  todos, workoutLog, { planTicks: ticks ? { [D]: ticks } : {} }, () => D, (x) => (x === '헬스' ? '운동' : x));
const onDay = (t, d) => d >= t.dateKey && !(t.skipDates && t.skipDates[d]);
const server = (todos, day, ticks) => { for (let k = 0; k < 9; k++) { const r = todoToFinish(todos, D, day, ticks, onDay); if (!r) return; applyLink(todos[r.i], D, r.act, Date.now()); } assert.fail('끝나지 않음'); };
const done = (t) => (t.repeat ? !!(t.doneDates && t.doneDates[D]) : !!t.done);
const MARK = { done: true, marked: true };
// 앱과 서버를 같이 돌리고 완료 여부가 같은지 확인
function both(todos, day, ticks) {
  const a = structuredClone(todos), b = structuredClone(todos);
  appOn(a, day ? { [D]: structuredClone(day) } : {}, ticks && { ...ticks }).link(); server(b, day, ticks);
  const see = (l) => l.map((t) => [done(t), autoLinked(t, D)]);
  assert.deepEqual(see(a), see(b), JSON.stringify({ todos, day, ticks }));
  return b;
}
const state = (l) => l.map(done);

test('판단 함수는 앱과 글자까지 같다', () => { assert.equal(fn('workoutLinkPlan').trim(), workoutLinkPlan.toString().trim()); });
test("'운동했음'만 있고 운동 할 일이 하나면 종목이 달라도 완료", () => {
  for (const day of [MARK, { done: true, sessions: [{ sport: '기타', minutes: 45, via: 'signal' }] }]) {
    assert.deepEqual(state(both([R('수영강습')], day)), [true]);
    assert.deepEqual(state(both([T('토요일 등산')], day)), [true]);
  }
  assert.deepEqual(state(both([R('수영강습')], null)), [false]);
  assert.deepEqual(state(both([R('수영강습')], { done: false, sessions: [{ sport: '수영' }] })), [false]);
});
test('둘 이상이면 종목이 맞는 것만', () => {
  const two = [R('수영강습'), R('요가')];
  assert.deepEqual(state(both(two, MARK)), [false, false]);
  assert.deepEqual(state(both(two, MARK, { 요가: true })), [false, true]);
  assert.deepEqual(state(both([R('운동하기'), R('수영강습')], MARK)), [true, false], '하나가 먼저 완료돼도 남은 하나를 짐작하지 않는다');
});
test("'안 함'과 추첨·접수는 뺀다", () => {
  assert.deepEqual(state(both([R('수영강습', { skipDates: { [D]: 1 } })], MARK)), [false]);
  assert.deepEqual(state(both([T('수영강습', { skipped: true })], MARK)), [false]);
  assert.deepEqual(state(both([T('수영 추첨 확인'), T('수영 접수'), R('수영강습')], MARK)), [false, false, true]);
  assert.deepEqual(state(both([R('요가', { skipDates: { [D]: 1 } }), R('수영강습')], MARK)), [false, true]);
});
test('다른 종목을 고르거나 취소하면 자동 완료만 되돌린다', () => {
  for (const t of [R('수영강습'), T('수영 가기')]) {
    const auto = both([t], MARK);
    assert.deepEqual(state(both(auto, MARK, { 걷기: true })), [false]);
    assert.deepEqual(state(both(auto, { done: true, sessions: [{ sport: '걷기', minutes: 45 }] })), [false]);
    assert.deepEqual(state(both(auto, { done: false, marked: false })), [false]);
    assert.ok(!('autoDone' in both(auto, null)[0]));
    assert.deepEqual(state(both(auto, MARK, { 수영: true })), [true], '맞는 종목을 고르면 그대로');
    assert.deepEqual(state(both(auto, MARK)), [true]);
    // 직접 완료한 것 — 표시가 남아 있어도 완료 시각이 다르면 건드리지 않는다
    const mine = structuredClone(t); if (mine.repeat) mine.doneDates = { [D]: 5 }; else Object.assign(mine, { done: true, completedAt: 5 });
    for (const x of [mine, { ...mine, autoDone: { [D]: 4 } }]) for (const day of [null, { done: false }, { done: true, sessions: [{ sport: '걷기' }] }]) assert.deepEqual(state(both([x], day)), [true]);
  }
});
test('자동 완료를 직접 풀면 운동했음은 남고 다시 짐작하지 않는다', () => {
  const todos = [R('수영강습')], log = { [D]: { ...MARK } }, a = appOn(todos, log);
  a.link(); assert.deepEqual(state(todos), [true]);
  a.toggle(todos[0], false); assert.deepEqual(log[D], MARK); assert.equal(a.link(), false); assert.deepEqual(state(todos), [false]);
  assert.deepEqual(state(both(todos, MARK)), [false], '서버도 다시 짐작하지 않는다');
  assert.deepEqual(state(both(todos, MARK, { 수영: true })), [true], '종목을 고르면 완료');
  log[D] = { done: false }; a.link(); log[D] = { ...MARK }; a.link(); assert.deepEqual(state(todos), [true], '취소했다가 다시 누르면 처음부터');
  a.toggle(todos[0], false); a.toggle(todos[0], true); assert.equal(autoLinked(todos[0], D), false);
  log[D] = { done: false }; a.link(); assert.deepEqual(state(todos), [true], '직접 완료한 것은 운동을 취소해도 그대로');
});
test('무작위 상황 3000가지에서 앱과 서버가 같다', () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, pick = (a) => a[rnd(a.length)];
  for (let k = 0; k < 3000; k++) {
    const todos = Array.from({ length: rnd(4) }, () => { const t = pick([T, R])(pick(['수영강습', '요가', '운동하기', '수영 접수', '걷기 30분'])), r = !!t.repeat, m = rnd(6);
      if (m === 1) r ? (t.doneDates = { [D]: 9 }) : Object.assign(t, { done: true, completedAt: 9 });
      if (m === 2) { r ? (t.doneDates = { [D]: 9 }) : Object.assign(t, { done: true, completedAt: 9 }); setAuto(t, D, 9); }
      if (m === 3) setAuto(t, D, 0);
      if (m === 4) r ? (t.skipDates = { [D]: 1 }) : (t.skipped = true);
      return t; });
    both(todos, pick([null, MARK, { done: false }, { done: true, sessions: [{ sport: pick(['수영', '기타', '걷기', '요가']), minutes: 9 }] }, { done: true, minutes: 20, note: pick(['수영 1km', '']) }]), pick([null, null, { 수영: true }, { 걷기: true, 요가: true }]));
  }
});
