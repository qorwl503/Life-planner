package com.qorwl503.myplanner;

import android.app.Notification;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/** 결제 알림이 뜨면 폰이 이 코드를 부른다. 앱을 열어 두지 않아도 된다. */
public class PayListener extends NotificationListenerService {
    private static final long SAME_MS = 2 * 60 * 1000;
    private final Map<String, Long> seen = new LinkedHashMap<>();

    /** 폰을 켜서 잠금을 풀면 워치 기록을 바로 읽는다. 15분을 기다리지 않게 */
    private final BroadcastReceiver unlock = new BroadcastReceiver() {
        private long last;
        @Override
        public void onReceive(Context c, Intent i) {
            long now = System.currentTimeMillis();
            if (now - last < 60000 || !Store.linked(c)) return;
            last = now;
            SyncWorker.now(c);
        }
    };

    @Override
    public void onCreate() { super.onCreate(); registerReceiver(unlock, new IntentFilter(Intent.ACTION_USER_PRESENT)); }
    @Override
    public void onDestroy() { unregisterReceiver(unlock); super.onDestroy(); }

    @Override
    public void onListenerDisconnected() { requestRebind(new ComponentName(this, PayListener.class)); }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try { handle(sbn); } catch (RuntimeException e) { Store.note(this, "last", "알림을 읽지 못했어요"); }
    }

    private void handle(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        Notification n = sbn.getNotification();
        if (pkg.equals(getPackageName()) || sbn.isOngoing() || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        if (pkg.equals("com.sec.android.app.shealth")) { SyncWorker.soon(this); return; }   // 내용은 읽지 않고, 새 운동이 있는지 보라는 신호로만 쓴다
        Bundle x = n.extras;
        String title = text(x, Notification.EXTRA_TITLE), big = text(x, Notification.EXTRA_BIG_TEXT);
        String body = big.isEmpty() ? text(x, Notification.EXTRA_TEXT) : big;
        String label = label(pkg);
        int kind = pkg.equals("com.kakao.talk") ? PayFilter.CHAT
            : pkg.equals(Telephony.Sms.getDefaultSmsPackage(this)) ? PayFilter.SMS : PayFilter.APP;
        if (!PayFilter.shouldSend(kind, label, title, body) || !Store.linked(this)) return;

        // 같은 알림이 내용 그대로 다시 갱신되면 한 번만 보낸다
        String id = sbn.getKey() + '\n' + title + '\n' + body;
        long now = System.currentTimeMillis();
        seen.values().removeIf(at -> now - at > SAME_MS);
        if (seen.putIfAbsent(id, now) != null) return;

        String sealed;   // 보낼 때까지 폰에 남는 글이라 암호화해서 둔다
        try { sealed = Store.seal(PayFilter.body(label, title, body)); } catch (Exception e) { Store.note(this, "last", "알림을 보관하지 못했어요"); return; }
        WorkManager.getInstance(this).enqueue(new OneTimeWorkRequest.Builder(PaySender.class)
            .setInputData(new Data.Builder().putString("sealed", sealed).putLong("at", sbn.getPostTime()).build())
            .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS).build());
    }

    private static String text(Bundle x, String key) {
        CharSequence s = x.getCharSequence(key);
        return s == null ? "" : s.toString().trim();
    }

    private String label(String pkg) {
        if (BuildConfig.DEBUG && pkg.equals("com.android.shell")) return "토스";   // 시험 빌드에서만: 명령으로 만든 가짜 알림
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return "";
        }
    }
}
