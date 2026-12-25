// 비서 화면(dashboard.html) 미리보기 — 진짜 서버 코드 + 메모리 속 가짜 데이터. 실제 저장소에 접속하지 않는다.
//   node tools/ui-preview.mjs → http://localhost:3111   (?assets=deny 로 자산 쓰기 거부 상황도 볼 수 있음)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { pathToFileURL, fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), srcDir = path.join(dir, '..', 'src');
const code = fs.readFileSync(path.join(srcDir, 'index.js'), 'utf8')
  .replace(/^import .*workers-oauth-provider';$/m, 'class OAuthProvider { constructor(){} } class AuthorizationError extends Error {} class CimdFetchError extends Error {}')
  .replace(/^import DASHBOARD_HTML.*$/m, 'const DASHBOARD_HTML = "";')
  .replace('async function userIdToken(', 'async function userIdToken() { return "T"; }\nasync function _unused(') + '\nexport { handleRpc, toFs, fromFs };\n';
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mpui-')), 'server.mjs'); fs.writeFileSync(tmp, code); for (const f of ['pay.js', 'broker.js']) fs.copyFileSync(path.join(srcDir, f), path.join(path.dirname(tmp), f));
const { handleRpc, toFs, fromFs } = await import(pathToFileURL(tmp).href);
const day = (n) => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10), T = day(0), M = T.slice(0, 7);
let deny = false, ver = 1; const changes = {};
const DB = { dataVersion: 1, todos: [
  { id: 1, title: '치과 예약 전화하기', dateKey: T, time: '10:00', tag: '병원·약', done: false, alarmBefore: 10 },
  { id: 2, title: '수영 강습', dateKey: day(-30), time: '19:00', tag: '운동', repeat: { type: 'daily' }, doneDates: {}, alarmBefore: -1 },
  { id: 3, title: '<img src=x onerror=alert(1)> 아주 긴 제목의 할 일도 화면을 넘치지 않고 잘 접혀야 해요', dateKey: T, tag: '업무', memo: '메모', done: true, alarmBefore: -1 },
  { id: 4, title: '여행', dateKey: day(-1), endDateKey: day(1), tag: '여행', done: false, alarmBefore: -1 }],
  budget: { fixed: [], expenses: Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, dateKey: M + '-' + String(1 + i % Number(T.slice(8))).padStart(2, '0'), amt: 3000 + i * 1700, cat: ['식비', '카페·간식', '교통', '쇼핑·의류'][i % 4], memo: i % 3 ? '가게 ' + i : '', type: i === 5 ? 'income' : 'expense' })) },
  assets: [{ id: 11, name: '예시 현금', type: '현금', qty: 1, price: 5000000 }, { id: 12, name: '예시 미국 ETF', type: '해외ETF', ticker: 'AAA', qty: 12.5, price: 90000, priceCurrency: 'KRW', lots: [{ qty: 12.5, price: 90000 }], ocrSnapshot: { evalAmount: 1300000 } }, { id: 13, name: '예시 적금', type: '예적금', qty: 1, price: 300000, rate: 2.5 }],
  workoutLog: { [T]: { done: true, minutes: 50, sessions: [{ sport: '수영', minutes: 50, dist: 1, unit: 'km', kcal: 400 }] }, [day(-2)]: { done: true, sessions: [] } },
  settings: { condition: { [T]: { sleep: 6.5 } }, monthlyGoals: { [M]: [{ id: 21, text: '책 3권 읽기', target: 3, cur: 1, done: false }] }, assetLive: { at: Date.now() - 6e5, total: 6700000, debt: 0, v: { 12: { krw: 1700000, qty: 12.5 } } }, assetSnapshots: { [M]: { total: 6600000, net: 6600000, debt: 0, date: T + 'T00:00:00Z' } } } };
const seg = (p) => (p.match(/`[^`]*`|[^.]+/g) || []).map((x) => x.replace(/`/g, ''));
const get = (o, p) => seg(p).reduce((x, k) => (x == null ? undefined : x[k]), o);
const set = (o, p, v) => { const s = seg(p), l = s.pop(); for (const k of s) o = o[k] = o[k] || {}; if (v === undefined) delete o[l]; else o[l] = v; };
globalThis.fetch = async (url, opt = {}) => {
  const u = decodeURIComponent(String(url)), res = (o, status = 200) => ({ ok: status < 300, status, json: async () => o, text: async () => JSON.stringify(o) });
  if (u.includes(':runAggregationQuery')) return res([{ result: { aggregateFields: { n: { integerValue: String(Object.values(changes).filter((c) => c > Date.now() - 3e5).length) } } } }]);
  if (u.includes(':commit')) {
    const { writes } = JSON.parse(opt.body);
    if (deny && writes.some((w) => w.updateMask && w.updateMask.fieldPaths.includes('assets'))) return res({ error: { status: 'PERMISSION_DENIED' } }, 403);
    for (const w of writes) { const nm = w.update ? w.update.name : w.transform.document;
      if (!/\/users\/[^/]+$/.test(nm)) { changes[nm] = Date.now(); continue; }
      const f = w.update ? fromFs({ mapValue: { fields: w.update.fields || {} } }) : {};
      for (const p of (w.updateMask && w.updateMask.fieldPaths) || []) set(DB, p, get(f, p));
      for (const t of w.updateTransforms || (w.transform && w.transform.fieldTransforms) || []) if (t.appendMissingElements) set(DB, t.fieldPath, [...(get(DB, t.fieldPath) || []), ...t.appendMissingElements.values.map(fromFs)]); }
    ver++; return res({ commitTime: 'x' });
  }
  if (/\/users\/U1(\?|$)/.test(u)) return res({ fields: toFs(DB).mapValue.fields, updateTime: 't' + ver });
  return res({}, 404);
};
const HOST = `<!DOCTYPE html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>비서 화면 미리보기</title><body style="margin:0;background:light-dark(#eee,#111);color-scheme:light dark"><iframe id=f sandbox="allow-scripts allow-same-origin" style="border:0;width:100%;display:block;height:60px"></iframe><script>
const f=document.getElementById('f'),q=new URLSearchParams(location.search),log=window.log=[];const rpc=(method,params)=>fetch('/rpc',{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}).then(r=>r.json());const send=m=>f.contentWindow.postMessage(m,'*');
addEventListener('message',async e=>{if(e.source!==f.contentWindow)return;const m=e.data;log.push(m.method);if(m.method==='ui/initialize')send({jsonrpc:'2.0',id:m.id,result:{protocolVersion:'2026-01-26',hostInfo:{name:'p',version:'1'},hostCapabilities:{serverTools:{}},hostContext:{theme:q.get('theme')||'light',displayMode:'inline'}}});
else if(m.method==='ui/notifications/initialized'){const r=await rpc('tools/call',{name:'show_dashboard',arguments:{tab:q.get('tab')||undefined}});window.first=r.result;send({jsonrpc:'2.0',method:'ui/notifications/tool-input',params:{arguments:{}}});send({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:r.result})}
else if(m.method==='tools/call'){const r=await rpc('tools/call',m.params);send({jsonrpc:'2.0',id:m.id,result:r.result,error:r.error})}else if(m.method==='ui/notifications/size-changed')f.style.height=m.params.height+'px'});
fetch('/view').then(r=>r.text()).then(t=>f.srcdoc=t)</script>`;
http.createServer(async (rq, rs) => {
  const u = new URL(rq.url, 'http://x'); if (u.searchParams.has('assets')) deny = u.searchParams.get('assets') === 'deny';
  if (u.pathname === '/rpc') { let b = ''; for await (const c of rq) b += c; const r = await handleRpc({ FIREBASE_PROJECT_ID: 'p', STAGE: 'staging', APP_ORIGINS: 'https://example.invalid' }, { uid: 'U1', profile: 'chatgpt', app: 'Claude' }, JSON.parse(b)); rs.setHeader('Content-Type', 'application/json'); return rs.end(JSON.stringify(r)); }
  const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";
  rs.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (u.pathname === '/view') return rs.end(fs.readFileSync(path.join(srcDir, 'dashboard.html'), 'utf8').replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">'));
  rs.end(HOST);
}).listen(3111, '127.0.0.1', () => console.log('http://localhost:3111'));
