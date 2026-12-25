import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPORT_ALIAS, NOT_WORKOUT, sportKey, todoSport, todoToFinish, dayAfterTodo } from '../src/workout-link.js';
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
  assert.equal(todoToFinish([T('수영 접수'), R('수영강습')], D, swim, null, on), 1);
  assert.equal(todoToFinish([R('수영강습')], D, { done: true, sessions: [{ sport: '걷기' }] }, null, on), -1);
  assert.equal(todoToFinish([R('수영강습', { doneDates: { [D]: 1 } })], D, swim, null, on), -1);
  assert.equal(todoToFinish([T('토요일 등산')], D, null, { 등산: true }, on), 0);
  assert.equal(todoToFinish([T('운동하기')], D, null, null, on), -1);
});
test('할 일 → 운동', () => {
  const a = dayAfterTodo(null, null, '수영', true); assert.deepEqual(a, { done: true, marked: true, checked: { 수영: true } });
  assert.deepEqual(dayAfterTodo(a, null, '수영', false), { done: false, marked: false });
  assert.equal(dayAfterTodo({ done: true, sessions: [{ sport: '수영' }] }, null, '수영', true), null);
  assert.equal(dayAfterTodo({ done: true, sessions: [{ sport: '수영' }] }, null, '수영', false), null);
  assert.equal(dayAfterTodo(null, { 수영: true }, '수영', true), null);
});
