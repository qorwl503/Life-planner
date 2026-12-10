// MCP 서버 배포 — 환경 검사 후에만 올린다 (2026-12-11, 시험 서버를 운영 설정으로 올린 실수 재발 방지)
//   node tools/deploy.mjs staging   → wrangler.staging.toml 만 사용
//   node tools/deploy.mjs prod      → wrangler.toml, 사용자 승인 후 MYPLANNER_PROD_OK=yes 일 때만
// '--env' 는 쓰지 않는다 (env 섹션이 없어 운영 설정이 그대로 딸려 간다)
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const target = process.argv[2];
const SPEC = {
  staging: { file: 'wrangler.staging.toml', name: 'myplanner-mcp-staging', project: 'myplanner-staging', stage: 'staging' },
  prod:    { file: 'wrangler.toml',         name: 'myplanner-mcp',         project: 'life-planner-a03d2', stage: 'prod' },
};
const s = SPEC[target];
if (!s) { console.error('사용법: node tools/deploy.mjs staging|prod'); process.exit(1); }
const t = fs.readFileSync(s.file, 'utf8');
const val = (k) => { const m = t.match(new RegExp('^' + k + '\\s*=\\s*"([^"]*)"', 'm')); return m ? m[1] : null; };
const bad = [];
if (val('name') !== s.name) bad.push(`name=${val('name')} (기대 ${s.name})`);
if (val('FIREBASE_PROJECT_ID') !== s.project) bad.push(`FIREBASE_PROJECT_ID=${val('FIREBASE_PROJECT_ID')} (기대 ${s.project})`);
if (val('STAGE') !== s.stage) bad.push(`STAGE=${val('STAGE')} (기대 ${s.stage})`);
if (/^\[env\./m.test(t)) bad.push('env 섹션이 있음 — 환경은 파일로만 나눈다');
if (bad.length) { console.error('⛔ 배포 중단 — 설정 불일치:\n  ' + bad.join('\n  ')); process.exit(1); }
if (target === 'prod' && process.env.MYPLANNER_PROD_OK !== 'yes') { console.error('⛔ 운영 배포는 사용자 승인 후 MYPLANNER_PROD_OK=yes 로만'); process.exit(1); }
console.log(`✅ 검사 통과: ${s.name} → Firebase ${s.project} (${s.stage})`);
const r = spawnSync('npx', ['wrangler', 'deploy', '-c', s.file], { stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
