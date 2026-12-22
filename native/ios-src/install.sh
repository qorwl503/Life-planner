#!/bin/bash
# 'npx cap add ios' 가 만든 앱에 결제 기록 기능을 끼워 넣는다. 사용: bash ios-src/install.sh  (native 폴더에서)
set -euo pipefail
APP=ios/App/App
SRC="$(dirname "$0")/PayIntents.swift"
grep -q PayLinkPlugin "$APP/AppDelegate.swift" && { echo "이미 들어 있음"; exit 0; }
printf '\n' >> "$APP/AppDelegate.swift"
cat "$SRC" >> "$APP/AppDelegate.swift"
# 첫 화면을 우리 것으로 — Capacitor 버전에 따라 SceneDelegate 또는 스토리보드에서 만든다
for f in "$APP/SceneDelegate.swift" "$APP/Base.lproj/Main.storyboard"; do
  [ -f "$f" ] || continue
  sed -e 's/= CAPBridgeViewController()/= MainViewController()/' \
      -e 's/customClass="CAPBridgeViewController" customModule="Capacitor"/customClass="MainViewController" customModule="App" customModuleProvider="target"/' "$f" > "$f.tmp"
  mv "$f.tmp" "$f"
done
grep -rq 'MainViewController()\|customClass="MainViewController"' "$APP/SceneDelegate.swift" "$APP/Base.lproj/Main.storyboard" \
  || { echo "첫 화면을 바꾸지 못했습니다 — Capacitor 틀이 바뀐 것 같습니다"; exit 1; }
echo "결제 기록 기능을 넣었습니다"
