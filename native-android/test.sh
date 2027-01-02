# 가상 폰 시험. gradle 은 끝나면 앱을 지워 화면 그림이 사라지므로 직접 설치해서 돌린다
set -e
P=com.qorwl503.myplanner
adb shell settings put global hide_error_dialogs 1
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w $P.test/androidx.test.runner.AndroidJUnitRunner | tee result.txt
adb pull /sdcard/Android/data/$P/files/shots shots || true
grep -q '^OK (' result.txt
