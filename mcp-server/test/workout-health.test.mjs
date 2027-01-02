import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHealth, putHealth } from '../src/workout-health.js';
const NOW = Date.parse('2027-01-02T20:00:00+09:00'), M = 60000;
const S = (id, sport, ago, min, x) => ({ id: 'session-' + id, sport, from: NOW - ago * M, to: NOW - (ago - min) * M, kcal: 0, meters: 0, ...x });

test('받은 운동 확인', () => {
  const { rows, dup } = cleanHealth([S(1, '걷기', 120, 45, { kcal: 180, meters: 3214 }), S(2, '걷기', 118, 40, { kcal: 90 }), S(3, '외계운동', 60, 30), S(4, '수영', 300, 50, { meters: 1000 }),
    S(5, '러닝', 50000, 30), S(6, '러닝', 10, 30), { id: '<x>', sport: '걷기' }, null], NOW);
  assert.deepEqual(rows.map((x) => [x.sport, x.minutes, x.dist, x.unit]), [['수영', 50, 1000, 'm'], ['걷기', 45, 3.21, 'km'], ['기타', 30, undefined, undefined]]);
  assert.deepEqual(dup.map((x) => x.id), ['session-2']);
  assert.deepEqual(cleanHealth('x', NOW), { rows: [], dup: [] });
});

test('그날 기록에 넣기', () => {
  const x = cleanHealth([S(1, '걷기', 120, 45, { kcal: 180, meters: 3200 })], NOW).rows[0];
  const a = putHealth(null, x, NOW); assert.equal(a.filled, false); assert.equal(a.sessions[0].hid, 'session-1');
  assert.equal(putHealth(a, x, NOW), null);                                                 // 같은 것이 또 와도 한 번
  assert.equal(putHealth(a, { ...x, id: 'other-app-1' }, NOW), null);                       // 다른 앱이 적은 같은 시간대
  const hand = putHealth({ sessions: [{ sport: '걷기', minutes: 46, kcal: 0 }] }, x, NOW);   // 손으로 먼저 적음
  assert.deepEqual([hand.sessions.length, hand.filled, hand.sessions[0].minutes, hand.sessions[0].kcal, hand.sessions[0].dist], [1, true, 46, 180, 3.2]);
  assert.equal(putHealth({ sessions: [{ sport: '걷기', minutes: 15, kcal: 0 }] }, x, NOW).sessions.length, 2);   // 아침에 따로 걸은 것은 그대로
  const sig = putHealth({ sessions: [{ sport: '기타', minutes: 44, via: 'signal' }] }, x, NOW).sessions[0];
  assert.deepEqual([sig.sport, sig.via], ['걷기', 'watch']);
  const u = cleanHealth([S(9, '', 60, 30)], NOW).rows[0];
  assert.equal(putHealth(null, u, NOW).sessions[0].via, 'signal');                          // 모르는 종목은 앱이 묻는다
  assert.equal(putHealth({ sessions: [{ sport: '근력', minutes: 31 }] }, u, NOW).sessions[0].sport, '근력');
});

test('서버: 저장 → 다시 보내도 한 번, 지운 것은 안 돌아옴, 실패한 것은 다시 받음', async () => {
  const { readFileSync } = await import('node:fs');
  const wsig = await import('../src/workout-signal.js');
  const src = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const i = src.indexOf('async function handleWorkoutHealth('), code = src.slice(i, src.indexOf('\n}\n', i) + 3);
  const db = { workoutLog: {} }, kv = new Map(), linked = []; let fail = false, uid = 'u';
  const deps = { cleanHealth, putHealth, sessionsOf: wsig.sessionsOf, kstDate: wsig.kstDate, json: (x, s = 200) => ({ ...x, status: s }), str: (x, n) => String(x ?? '').slice(0, n), payUid: async () => uid, allowedUids: () => ['u'], rateOk: () => true,
    userIdToken: async () => 't', assertEnabled: async () => ({}), fpath: (...p) => p.join('.'), linkWorkout: async (e, c, d) => { linked.push(d); },
    writeChange: async (e, c, tool, args, paths, make) => { if (fail) return { error: 'x' }; const r = make(structuredClone(db)); if (r.noop) return { noop: true }; Object.assign(db.workoutLog, r.fields.workoutLog); return { ok: true }; } };
  const run = new Function(...Object.keys(deps), code + 'return handleWorkoutHealth')(...Object.values(deps));
  const env = { PUSH_KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) } };
  const from = Date.now() - 3 * 3600e3, x = { id: 'session-77', sport: '걷기', from, to: from + 45 * M, kcal: 180, meters: 3200 };
  const send = (sessions, h = {}) => run({ method: 'POST', headers: { get: (k) => h[k] || null }, json: async () => ({ sessions }) }, env);
  fail = true; assert.equal((await send([x])).status, 503); fail = false;
  const a = await send([x]); assert.deepEqual([a.done, a.items.length, a.items[0].state], [['session-77'], 1, 'added']);
  const d = wsig.kstDate(from), day = db.workoutLog[d]; assert.deepEqual([day.done, day.minutes, day.kcal, day.note], [true, 45, 180, '걷기 3.2km']); assert.deepEqual(linked, [d]);
  const b = await send([x]); assert.deepEqual([b.done, b.items], [['session-77'], []]); assert.equal(db.workoutLog[d].sessions.length, 1);
  db.workoutLog[d].sessions = []; await send([x]); assert.equal(db.workoutLog[d].sessions.length, 0);
  assert.equal((await send([x], { Origin: 'https://evil.example' })).status, 405); uid = ''; assert.equal((await send([x])).status, 401);
});
