package com.qorwl503.myplanner;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Bundle;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.io.IOException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 위젯들의 내용과 놓기. 그림은 Cute 가 그린다. 내용은 서버의 /widget 이 앱과 같은 계산으로 만들어 준다. */
final class Widgets {
    private static final Class<?>[] ALL = { AllWidget.class, TodoWidget.class, CalendarWidget.class, MoneyWidget.class };

    private Widgets() {}

    static void fetch(Context c) throws IOException {
        Api.Reply r = Api.widget(c, "/widget", null);
        if (r.later()) throw new IOException("later");
        if (!r.ok()) return;
        save(c, r.body);
        Alarms.schedule(c);
    }

    /** 체크·추가. 서버가 돌려준 새 내용으로 바로 다시 그린다 */
    static boolean send(Context c, JSONObject body) {
        try {
            Api.Reply r = Api.widget(c, "/widget/todo", body);
            if (!r.ok()) return false;
            JSONObject d = Store.data(c);
            for (String k : new String[] { "todos", "count", "month", "mon", "months", "upcoming" }) if (r.body.has(k)) d.put(k, r.body.get(k));
            save(c, d);
            draw(c);
            return true;
        } catch (IOException | JSONException e) {
            return false;
        }
    }

    private static void save(Context c, JSONObject d) {
        try { Store.put(c, "data", d); } catch (Exception e) { /* 못 담으면 예전 내용을 그대로 보여준다 */ }
    }

    static synchronized void mark(Context c, String id, boolean done) {
        JSONObject d = Store.data(c);
        JSONArray a = d.optJSONArray("todos");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject t = a.optJSONObject(i);
            if (t != null && id.equals(t.optString("id"))) try { t.put("done", done); } catch (JSONException e) { return; }
        }
        save(c, d);
        draw(c);
    }

    static void draw(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : ALL) for (int id : m.getAppWidgetIds(new ComponentName(c, k))) draw(c, m, k, id);
    }

    static void draw(Context c, AppWidgetManager m, Class<?> kind, int id) {
        int look = kind == AllWidget.class ? Cute.ALL : kind == CalendarWidget.class ? Cute.MONTH : kind == TodoWidget.class ? Cute.TODAY : Cute.MONEY;
        JSONObject d = Store.data(c);
        List<SizeF> sizes = sizes(c, m.getAppWidgetOptions(id), look);
        float room = Math.min(1700000f, 3400000f / sizes.size());   // 그림 크기 한도. 밝은 것·어두운 것 두 장씩 들어간다
        try { m.updateAppWidget(id, views(c, d, look, sizes, room)); }
        catch (IllegalArgumentException e) { m.updateAppWidget(id, views(c, d, look, sizes, 400000f)); }
    }

    /** 폴드는 접은 화면과 펼친 화면의 크기가 다르다. 둘 다 그려 두면 홈 화면이 맞는 것을 고른다 */
    private static RemoteViews views(Context c, JSONObject d, int look, List<SizeF> sizes, float room) {
        Map<SizeF, RemoteViews> all = new LinkedHashMap<>();
        for (SizeF z : sizes) all.put(z, view(c, d, look, Math.round(z.getWidth()), Math.round(z.getHeight()), room));
        return all.size() == 1 ? all.values().iterator().next() : new RemoteViews(all);
    }

    @SuppressWarnings("deprecation")
    static List<SizeF> sizes(Context c, Bundle o, int look) {
        List<SizeF> out = new ArrayList<>(), given = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
        if (given != null) for (SizeF z : given) {
            SizeF r = new SizeF(Math.round(z.getWidth()), Math.round(z.getHeight()));
            if (r.getWidth() > 0 && r.getHeight() > 0 && !out.contains(r) && out.size() < 4) out.add(r);
        }
        if (!out.isEmpty()) return out;
        boolean flat = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;   // 세로 화면은 최소 너비·최대 높이가 실제 크기다
        int w = o.getInt(flat ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), h = o.getInt(flat ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        out.add(new SizeF(w > 0 ? w : 330, h > 0 ? h : look == Cute.ALL ? 520 : look == Cute.MONTH ? 350 : 170));
        return out;
    }

    static RemoteViews view(Context c, JSONObject d, int look, int w, int h) { return view(c, d, look, w, h, 1700000f); }
    static RemoteViews view(Context c, JSONObject d, int look, int w, int h, float room) {
        w = Math.max(110, w); h = Math.max(50, h);
        // 자정이 지났는데 아직 못 받았으면 어제 할 일을 오늘 것처럼 보이지 않는다
        boolean fresh = LocalDate.now().toString().equals(d.optString("date"));
        Cute q = new Cute(c, d, fresh, look, w, h, LocalDate.now(), offset(c), false, room), night = new Cute(c, d, fresh, look, w, h, LocalDate.now(), offset(c), true, room);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setIcon(R.id.picture, "setImageIcon", Icon.createWithBitmap(q.image), Icon.createWithBitmap(night.image));   // 폰의 밝은·어두운 모드를 따라 저절로 바뀐다
        v.setContentDescription(R.id.picture, q.words);
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 1, new Intent(c, HomeActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.removeAllViews(R.id.taps);
        float s = c.getResources().getDisplayMetrics().density;
        for (Cute.Tap t : q.taps) {
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.tap);
            r.setViewPadding(R.id.place, px(t.at().left * s), px(t.at().top * s), px((w - t.at().right) * s), px((h - t.at().bottom) * s));
            r.setContentDescription(R.id.hit, t.words());
            r.setOnClickPendingIntent(R.id.hit, hit(c, t));
            v.addView(R.id.taps, r);
        }
        return v;
    }

    private static int px(float n) { return Math.max(0, Math.round(n)); }

    /** 줄마다 주소(data)를 다르게 해야 서로 덮어쓰지 않는다. 받는 곳은 이 앱 안으로 고정돼 있다 */
    private static PendingIntent hit(Context c, Cute.Tap t) {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        if (t.id() == null && t.step() == 0) return PendingIntent.getActivity(c, 3, new Intent(c, AddActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags);
        Intent i = new Intent(c, WidgetTap.class);
        if (t.id() == null) i.setData(Uri.fromParts("step", String.valueOf(t.step()), null)).putExtra("step", t.step());
        else i.setData(Uri.fromParts("todo", t.id(), String.valueOf(t.done()))).putExtra("id", t.id()).putExtra("done", t.done());
        return PendingIntent.getBroadcast(c, 2, i, flags);
    }

    /** 위젯 달력을 넘긴 만큼. 날이 바뀌면 이번 달로 돌아온다 */
    static int offset(Context c) {
        return LocalDate.now().toString().equals(Store.prefs(c).getString("monthDay", "")) ? Store.prefs(c).getInt("monthOff", 0) : 0;
    }
    static void step(Context c, int n) {
        Store.prefs(c).edit().putInt("monthOff", Math.max(-24, Math.min(36, offset(c) + n))).putString("monthDay", LocalDate.now().toString()).commit();
        draw(c);
    }
}
