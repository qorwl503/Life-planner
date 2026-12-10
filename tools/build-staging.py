# -*- coding: utf-8 -*-
"""시험 환경 빌드 — 운영 앱(index.html)을 시험용으로 바꿔 staging-dist/ 에 만든다.

- Firebase 설정을 시험 프로젝트(myplanner-staging)로 바꾼다
- 알림·위젯 서버를 시험 Worker 로 바꾼다
- 화면 맨 위에 '시험 환경' 띠를 붙인다
- 자동 검사: 결과물에 운영 연결 정보가 하나라도 남아 있으면 실패하고 아무것도 만들지 않는다
  (반대로 운영 index.html 에 시험 정보가 섞여도 실패)
배포:  npx wrangler deploy -c wrangler.staging-app.toml
"""
import io, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'staging-dist')

PROD = {
    'project': 'life-planner-a03d2',
    'push': 'myplanner-push.qorwl503.workers.dev',
    'mcp': 'myplanner-mcp.qorwl503.workers.dev',
}
STG = {
    'project': 'myplanner-staging',
    'push': 'myplanner-push-staging.qorwl503.workers.dev',
    'mcp': 'myplanner-mcp-staging.qorwl503.workers.dev',
}
BANNER = ('<div id="staging-banner" style="position:fixed;top:0;left:0;right:0;z-index:2147483647;'
          'background:#B23A2E;color:#fff;font:700 11px/1.6 -apple-system,sans-serif;text-align:center;'
          'padding:calc(env(safe-area-inset-top) + 2px) 8px 2px;pointer-events:none;">'
          '🧪 시험 환경 · 실제 데이터 아님 · myplanner-staging</div>')


def fail(msg):
    print('❌ ' + msg)
    sys.exit(1)


def main():
    src = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()

    # 키 값은 저장소에 적지 않는다 (공개 저장소라 GitHub 경고가 뜬다).
    #  - 운영 키: index.html 의 firebaseConfig 에서 그때그때 읽는다
    #  - 시험 설정: 이 컴퓨터에만 있는 tools/staging-firebase-config.local.js (.gitignore)
    pm = re.search(r'const firebaseConfig = \{[\s\S]*?apiKey:\s*"([^"]+)"', src)
    if not pm:
        fail('운영 firebaseConfig 의 apiKey 를 찾지 못했어요')
    PROD['apiKey'] = pm.group(1)
    cfg_path = os.path.join(ROOT, 'tools', 'staging-firebase-config.local.js')
    if not os.path.exists(cfg_path):
        fail('시험 설정 파일이 없어요: tools/staging-firebase-config.local.js (Firebase 콘솔 > myplanner-staging > 웹 앱 설정에서 복사)')
    STG['config'] = io.open(cfg_path, encoding='utf-8').read().strip()
    if 'myplanner-staging' not in STG['config'] or PROD['apiKey'] in STG['config']:
        fail('시험 설정 파일 내용이 이상해요 (시험 프로젝트가 아니거나 운영 키가 들어 있음)')

    # 운영 파일이 깨끗한지 먼저 본다 (시험 정보가 운영에 섞이면 안 된다)
    for bad in ('myplanner-staging', STG['push'], STG['mcp']):
        if bad in src:
            fail('운영 index.html 에 시험 정보가 들어 있어요: ' + bad)

    out = src
    m = re.search(r'const firebaseConfig = \{[\s\S]*?\};', out)
    if not m:
        fail('firebaseConfig 를 찾지 못했어요')
    out = out[:m.start()] + STG['config'] + out[m.end():]
    out = out.replace(PROD['project'], STG['project'])
    out = out.replace(PROD['push'], STG['push'])
    out = out.replace(PROD['mcp'], STG['mcp'])
    out = out.replace('<title>', '<title>[시험] ', 1)
    if '<body' not in out:
        fail('<body> 를 찾지 못했어요')
    out = re.sub(r'(<body[^>]*>)', lambda x: x.group(1) + BANNER, out, count=1)

    # 자동 검사 — 운영 연결 정보가 하나라도 남으면 실패
    for bad in (PROD['apiKey'], PROD['project'], PROD['push'], PROD['mcp']):
        if bad in out:
            fail('시험 빌드에 운영 연결 정보가 남아 있어요: ' + bad)
    for must in (STG['project'], 'staging-banner'):
        if must not in out:
            fail('시험 빌드에 필요한 값이 없어요: ' + must)

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    io.open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8', newline='').write(out)
    for f in ('sw.js', 'manifest.json', 'privacy.html'):
        p = os.path.join(ROOT, f)
        if os.path.exists(p):
            t = io.open(p, encoding='utf-8').read()
            for bad in (PROD['apiKey'], PROD['project'], PROD['push']):
                if bad in t:
                    fail(f + ' 에 운영 연결 정보가 있어요: ' + bad)
            io.open(os.path.join(OUT, f), 'w', encoding='utf-8', newline='').write(t)
    # 검색 엔진에 안 잡히게
    io.open(os.path.join(OUT, 'robots.txt'), 'w').write('User-agent: *\nDisallow: /\n')
    io.open(os.path.join(OUT, '_headers'), 'w').write('/*\n  X-Robots-Tag: noindex\n')
    print('✅ 시험 빌드 완료 → staging-dist/ (운영 연결 정보 0건)')


if __name__ == '__main__':
    main()
