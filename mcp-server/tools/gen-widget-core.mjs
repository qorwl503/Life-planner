// 앱(index.html)의 위젯 계산 코드를 그대로 뽑아 src/widget-core.js 를 만든다 → 앱·비서·위젯이 같은 계산을 쓴다
//   앱의 계산을 고쳤으면:  node tools/gen-widget-core.mjs   (안 돌리면 test/widget-core.test.mjs 가 실패한다)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const ENTRY = ['widgetData', 'widgetAgenda'];
const STATE = ['todos', 'budget', 'workoutLog', 'settings', 'assets', 'currentUser', 'today', 'todayDate', 'now', 'pct'];   // 밖에서 넣거나 앱 화면에서만 쓰는 이름
const STUB = ['netWorth', 'missingPrices', 'lastGoodWidgetAsset', 'assetKrwValue'];                                       // 자산은 서버가 시세로 따로 계산한다
export function generate() {
  const L = fs.readFileSync(at('../../index.html'), 'utf8').replace(/\r\n/g, '\n').split('\n'), defs = new Map();
  for (let i = 0; i < L.length; i++) {
    const m = L[i].match(/^(?:async )?(?:function|const|let|var) ([A-Za-z_$][\w$]*)/);
    if (!m || defs.has(m[1])) continue;
    let j = i;
    const one = /^(const|let|var).*;\s*(\/\/.*)?$/.test(L[i]) || /^(?:async )?function.*\}\s*(\/\/.*)?$/.test(L[i]);
    if (!one) while (j < L.length - 1 && !/^[}\])]/.test(L[++j]));
    defs.set(m[1], [i, j]);
  }
  const text = ([a, b]) => L.slice(a, b + 1).join('\n'), used = new Set();
  const visit = (n) => {
    if (used.has(n) || STATE.includes(n) || STUB.includes(n) || !defs.has(n)) return;
    used.add(n);
    for (const w of new Set(text(defs.get(n)).replace(/\/\/.*$/gm, '').match(/(?<![.\w$'"])[A-Za-z_$][\w$]*/g))) visit(w);
  };
  for (const n of ENTRY) { if (!defs.has(n)) throw new Error('앱에 없는 함수: ' + n); visit(n); }
  const body = [...used].map((n) => defs.get(n)).sort((x, y) => x[0] - y[0]).map(text).join('\n');
  if (/document\.|localStorage\.(?!setItem\('mp_widgetAsset')|fetch\(/.test(body)) throw new Error('화면이나 저장소를 건드리는 코드가 섞였다');
  return `// ⚠️ 자동으로 만든 파일 — 직접 고치지 말 것. 앱(index.html)을 고친 뒤 node tools/gen-widget-core.mjs
// 앱의 위젯 계산을 그대로 옮긴 것. data = 저장된 앱 자료, nowMs = 지금 (한국 시간으로 계산한다)
export function widgetCore(data, nowMs) {
const KST = nowMs + 9 * 3600e3, RealDate = globalThis.Date;
class Date extends RealDate { constructor(...a) { if (a.length) super(...a); else super(KST); } static now() { return KST; } }
const window = {}, currentUser = null, localStorage = { setItem() {} };
const todos = data.todos || [], budget = data.budget || {}, workoutLog = data.workoutLog || {}, assets = [];
${text(defs.get('settings')).replace(/^let settings = /, 'const settings = Object.assign(').replace(/\};\s*$/, '}, data.settings);')}
const ${STUB.map((n) => n + ' = () => null').join(', ')};
${body}
return { widget: widgetData(), agenda: widgetAgenda() };
}
`;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { fs.writeFileSync(at('../src/widget-core.js'), generate()); console.log('만들었어요: src/widget-core.js'); }
