package com.qorwl503.myplanner;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 할 일 시각에 폰이 직접 울린다. 인터넷이 없어도 된다. 다음 것 하나만 예약하고, 울리면 그다음을 예약한다. */
public class Alarms extends BroadcastReceiver {
    private static final String FIRE = "fire", AGAIN = "again", SNOOZE = "snooze", DONE = "done", STOP = "stop", CALM = "calm";
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final long LATE = 30 * 60000, SNOOZE_MS = 10 * 60000, RING_MS = 60000;

    /** 폰이 진동·무음이어도 알람 소리로 울린다. 설정에서 끌 수 있다 */
    static boolean loud(Context c) { return Store.prefs(c).getBoolean("loud", true); }

    static long time(JSONObject a) {
        try { return LocalDateTime.parse(a.optString("on") + "T" + a.optString("at")).atZone(KST).toInstant().toEpochMilli(); } catch (RuntimeException e) { return 0; }
    }

    static synchronized void schedule(Context c) {
        JSONArray a = Store.data(c).optJSONArray("alerts");
        long now = System.currentTimeMillis(), seen = Store.prefs(c).getLong("alarmSeen", 0), next = Long.MAX_VALUE;
        if (seen == 0) Store.prefs(c).edit().putLong("alarmSeen", seen = now).commit();   // 처음 연결한 때보다 앞선 것은 울리지 않는다
        for (int i = 0; a != null && i < a.length(); i++) {
            long t = time(a.optJSONObject(i));
            if (t > seen && t > now - LATE) next = Math.min(next, t);
        }
        PendingIntent p = send(c, FIRE, "next", null);
        if (next == Long.MAX_VALUE || !Store.linked(c)) c.getSystemService(AlarmManager.class).cancel(p); else set(c, next, p);
    }

    private static void set(Context c, long at, PendingIntent p) {
        AlarmManager m = c.getSystemService(AlarmManager.class);
        if (m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }

    private static PendingIntent send(Context c, String what, String tag, String todo) {
        Intent i = new Intent(c, Alarms.class).setAction(what).setData(Notice.id(tag)).putExtra("tag", tag).putExtra("todo", todo);
        return PendingIntent.getBroadcast(c, 5, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** 지난번 뒤로 시각이 된 것을 모두 울린다 */
    private static synchronized void fire(Context c) {
        JSONObject d = Store.data(c);
        JSONArray a = d.optJSONArray("alerts");
        long now = System.currentTimeMillis(), seen = Store.prefs(c).getLong("alarmSeen", now);
        Store.prefs(c).edit().putLong("alarmSeen", now).commit();
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject x = a.optJSONObject(i);
            long t = time(x);
            if (t > seen && t <= now && t > now - LATE && !done(d, x)) ring(c, "todo" + Integer.toHexString((x.optString("on") + x.optString("at") + x.optString("id") + x.optString("title")).hashCode()), x, loud(c));
        }
        schedule(c);
    }

    private static boolean done(JSONObject d, JSONObject x) {
        JSONArray t = d.optJSONArray("todos");
        if (!x.optString("day").equals(d.optString("date"))) return false;
        for (int i = 0; t != null && i < t.length(); i++) if (t.optJSONObject(i).optString("id").equals(x.optString("id"))) return t.optJSONObject(i).optBoolean("done");
        return false;
    }

    static void ring(Context c, String tag, JSONObject x, boolean loud) {
        show(c, tag, x, loud ? Notice.LOUD : Notice.TODO);
        if (loud) set(c, System.currentTimeMillis() + RING_MS, send(c, CALM, tag, x.toString()));   // 아무도 안 끄면 1분 뒤 소리만 멈추고 알림은 남긴다
    }

    private static void show(Context c, String tag, JSONObject x, String channel) {
        String note = x.optString("note"), todo = x.toString();
        Notification.Action later = button(c, "10분 뒤", send(c, SNOOZE, tag, todo)), stop = button(c, "끄기", send(c, STOP, tag, todo));
        // 서버는 오늘 할 일만 체크할 수 있다
        boolean can = !x.optString("id").isEmpty() && x.optString("day").equals(LocalDate.now(KST).toString());
        Notification.Action last = can ? button(c, "완료", send(c, DONE, tag, todo)) : stop;
        String title = "⏰ " + x.optString("at") + " " + x.optString("title"), body = note.isEmpty() ? "지금 할 시간이에요" : note;
        if (channel.equals(Notice.LOUD) && can) Notice.show(c, channel, tag, title, body, "", stop, later, last); else Notice.show(c, channel, tag, title, body, "", last, later);
    }

    private static Notification.Action button(Context c, String s, PendingIntent p) { return new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_check), s, p).build(); }

    @Override
    public void onReceive(Context c, Intent i) {
        String what = String.valueOf(i.getAction()), tag = String.valueOf(i.getStringExtra("tag"));
        JSONObject x;
        try { x = new JSONObject(String.valueOf(i.getStringExtra("todo"))); } catch (JSONException e) { x = new JSONObject(); }
        switch (what) {
            case FIRE: fire(c); return;
            case AGAIN: ring(c, tag, x, loud(c)); return;
            case CALM: if (Notice.showing(c, tag)) show(c, tag, x, Notice.QUIET); return;
            case STOP: Notice.cancel(c, tag); return;
            case SNOOZE: Notice.cancel(c, tag); set(c, System.currentTimeMillis() + SNOOZE_MS, send(c, AGAIN, tag, x.toString())); return;
            case DONE: Notice.cancel(c, tag); finish(c.getApplicationContext(), x); return;
            default:   // 폰을 다시 켜거나 앱을 새로 깔거나 시각을 바꾸면 예약이 사라진다
                schedule(c);
                if (Store.linked(c)) { SyncWorker.schedule(c); SyncWorker.now(c); }
        }
    }

    private void finish(Context c, JSONObject x) {
        PendingResult r = goAsync();
        String id = x.optString("id");
        new Thread(() -> {
            try {
                Widgets.mark(c, id, true);
                if (Widgets.send(c, Store.obj("op", "done", "id", id))) return;
                Widgets.mark(c, id, false);
                Notice.show(c, Notice.TODO, "fail" + id, "⚠️ 완료로 바꾸지 못했어요", x.optString("title") + " — 인터넷을 확인하고 위젯이나 앱에서 눌러 주세요", "");
            } finally { r.finish(); }
        }).start();
    }
}
