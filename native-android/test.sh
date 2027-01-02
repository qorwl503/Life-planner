# 가상 폰 시험. gradle 은 끝나면 앱을 지워 화면 그림이 사라지므로 직접 설치해서 돌린다
set -e
P=com.qorwl503.myplanner
adb shell settings put global hide_error_dialogs 1
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
# 크롬 첫 안내를 건너뛰어야 플래너 화면이 보인다 (가상 폰에서만)
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb shell am instrument -w $P.test/androidx.test.runner.AndroidJUnitRunner | tee result.txt
adb pull /sdcard/Android/data/$P/files/shots shots || true
grep -q '^OK (' result.txt
