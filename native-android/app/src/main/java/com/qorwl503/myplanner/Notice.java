package com.qorwl503.myplanner;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import org.json.JSONObject;

/** 화면 위로 내려오는 팝업. 잠금 화면에는 내용을 가린다. */
final class Notice {
    static final String RECORD = "record", TODO = "todo", LOUD = "alarm", QUIET = "quiet", WEB = "web";

    private Notice() {}

    static boolean on(Context c) { return c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    static void channels(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        long[] shake = { 0, 300, 150, 300 };
        for (String[] x : new String[][] { { RECORD, "결제·운동·수면 기록" }, { TODO, "할 일 알림" }, { WEB, "플래너 알림" } }) {
            NotificationChannel h = new NotificationChannel(x[0], x[1], NotificationManager.IMPORTANCE_HIGH);
            h.setVibrationPattern(shake);
            m.createNotificationChannel(h);
        }
        NotificationChannel loud = new NotificationChannel(LOUD, "할 일 알람 (크게)", NotificationManager.IMPORTANCE_HIGH);
        loud.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        loud.setVibrationPattern(new long[] { 0, 600, 400, 600, 400 });
        m.createNotificationChannel(loud);
        m.createNotificationChannel(new NotificationChannel(QUIET, "놓친 할 일 알람", NotificationManager.IMPORTANCE_LOW));
    }

    static void show(Context c, String channel, String tag, String title, String body, String url, Notification.Action... actions) {
        if (!on(c)) return;
        channels(c);
        // 서버가 준 주소는 플래너 안의 화면 이름만 받는다
        String tail = url != null && url.matches("\\./index\\.html\\?open=[a-z]{1,20}") ? url.substring(2) : "";
        PendingIntent open = PendingIntent.getActivity(c, 4, HomeActivity.planner(c, tail).setIdentifier(tag), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        boolean todo = !channel.equals(RECORD);
        Notification.Builder b = new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_noti).setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(open).setAutoCancel(true).setShowWhen(true).setCategory(channel.equals(LOUD) ? Notification.CATEGORY_ALARM : todo ? Notification.CATEGORY_REMINDER : Notification.CATEGORY_STATUS)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_noti).setContentTitle(todo ? "⏰ 할 일 시간이에요" : "새 기록이 있어요").build());
        for (Notification.Action a : actions) b.addAction(a);
        Notification n = b.build();
        if (channel.equals(LOUD)) n.flags |= Notification.FLAG_INSISTENT;   // 끌 때까지 되풀이
        c.getSystemService(NotificationManager.class).notify(tag, 1, n);
    }

    /** 서버가 적은 결과를 알린다. 내용은 폰에 남기지 않는다 */
    static void result(Context c, JSONObject reply) {
        JSONObject n = reply.optJSONObject("notice");
        if (n != null && !n.optString("title").isEmpty()) show(c, RECORD, "r" + System.currentTimeMillis(), n.optString("title"), n.optString("body"), n.optString("url"));
    }

    static void cancel(Context c, String tag) { c.getSystemService(NotificationManager.class).cancel(tag, 1); }
    static boolean showing(Context c, String tag) {
        for (android.service.notification.StatusBarNotification s : c.getSystemService(NotificationManager.class).getActiveNotifications()) if (tag.equals(s.getTag())) return true;
        return false;
    }
    static Intent settings(Context c) { return new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName()); }
    static Uri id(String tag) { return Uri.fromParts("alarm", tag, null); }
}
