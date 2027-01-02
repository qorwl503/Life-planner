package com.qorwl503.myplanner;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.Bundle;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import android.widget.RemoteViews;
import java.io.IOException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 위젯 셋의 내용과 그리기. 내용은 서버의 /widget 이 앱과 같은 계산으로 만들어 준다. */
final class Widgets {
    private static final Class<?>[] ALL = { TodoWidget.class, CalendarWidget.class, MoneyWidget.class };

    private Widgets() {}

    static void fetch(Context c) throws IOException {
        Api.Reply r = Api.widget(c, "/widget", null);
        if (r.later()) throw new IOException("later");
        if (r.ok()) save(c, r.body);
    }

    /** 체크·추가. 서버가 돌려준 새 내용으로 바로 다시 그린다 */
    static boolean send(Context c, JSONObject body) {
        try {
            Api.Reply r = Api.widget(c, "/widget/todo", body);
            if (!r.ok()) return false;
            JSONObject d = Store.data(c);
            for (String k : new String[] { "todos", "count", "month", "mon" }) if (r.body.has(k)) d.put(k, r.body.get(k));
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
        JSONObject d = Store.data(c);
        // 자정이 지났는데 아직 못 받았으면 어제 할 일을 오늘 것처럼 보이지 않는다
        boolean fresh = LocalDate.now().toString().equals(d.optString("date"));
        RemoteViews v = kind == TodoWidget.class ? todo(c, d, fresh, width(m, id)) : kind == MoneyWidget.class ? money(c, d, width(m, id)) : calendar(c, d, m, id);
        v.setOnClickPendingIntent(android.R.id.background, page(c));
        m.updateAppWidget(id, v);
    }

    private static PendingIntent page(Context c) {
        return PendingIntent.getActivity(c, 1, new Intent(c, HomeActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static RemoteViews todo(Context c, JSONObject d, boolean fresh, int width) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_todo);
        LocalDate now = LocalDate.now();
        JSONArray a = fresh ? d.optJSONArray("todos") : null;
        int total = a == null ? 0 : a.length(), done = 0;
        RemoteViews.RemoteCollectionItems.Builder rows = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1);
        for (int i = 0; i < total; i++) {
            JSONObject t = a.optJSONObject(i);
            if (t == null) continue;
            boolean on = t.optBoolean("done");
            if (on) done++;
            RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.row_todo);
            r.setImageViewResource(R.id.mark, on ? R.drawable.ic_check : R.drawable.ic_ring);
            r.setTextViewText(R.id.text, t.optString("t"));
            r.setTextColor(R.id.text, c.getColor(on ? R.color.soft : R.color.ink));
            r.setTextViewText(R.id.time, t.optString("at"));
            r.setContentDescription(R.id.row, t.optString("t") + (on ? ", 완료" : ", 아직"));
            r.setOnClickFillInIntent(R.id.row, new Intent().putExtra("id", t.optString("id")).putExtra("done", !on));
            rows.addItem(t.optString("id").hashCode(), r);
        }
        v.setTextViewText(R.id.title, width < 200 ? "할 일" + (total > 0 ? " " + done + "/" + total : "") : now.getMonthValue() + "월 " + now.getDayOfMonth() + "일 " + "월화수목금토일".charAt(now.getDayOfWeek().getValue() - 1) + (total > 0 ? "  " + done + "/" + total : ""));
        v.setRemoteAdapter(R.id.list, rows.build());
        v.setViewVisibility(R.id.list, total > 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.empty, total > 0 ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.empty, !Store.linked(c) ? "눌러서 연결해 주세요" : fresh ? "오늘 할 일이 없어요" : "새로 받는 중이에요");
        // 줄마다 다른 번호를 채워 넣어야 해서 이 하나만 바꿀 수 있는 인텐트다. 받는 곳은 이 앱 안으로 고정돼 있다
        v.setPendingIntentTemplate(R.id.list, PendingIntent.getBroadcast(c, 2, new Intent(c, WidgetTap.class), PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        v.setOnClickPendingIntent(R.id.add, PendingIntent.getActivity(c, 3, new Intent(c, AddActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        List<String> foot = new ArrayList<>();
        if (fresh) {
            if (!d.optString("next").isEmpty()) foot.add("다음 " + d.optString("next"));
            JSONObject w = d.optJSONObject("workout"), l = d.optJSONObject("living");
            if (w != null && w.optInt("wTarget") > 0) foot.add("운동 " + w.optInt("wDid") + "/" + w.optInt("wTarget"));
            if (l != null && !hidden(c)) foot.add("생활비 " + won(l.optDouble("left")) + " 남음");
        }
        v.setTextViewText(R.id.foot, TextUtils.join("  ·  ", foot));
        v.setViewVisibility(R.id.foot, foot.isEmpty() ? View.GONE : View.VISIBLE);
        return v;
    }

    static RemoteViews money(Context c, JSONObject d, int width) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_money);
        JSONObject l = d.optJSONObject("living"), a = d.optJSONObject("asset");
        boolean hide = hidden(c);
        v.setTextViewText(R.id.l1, l != null ? "남은 생활비" : "이번 달 지출");
        JSONObject sp = d.optJSONObject("spend");
        double main = l != null ? l.optDouble("left") : sp != null ? sp.optDouble("total") : d.optDouble("spent", 0);
        v.setTextViewText(R.id.v1, !Store.linked(c) ? "연결 필요" : hide ? "••••" : won(main));
        v.setTextViewText(R.id.s1, l == null || hide ? "" : "하루 " + won(l.optDouble("perDay")) + " · " + l.optInt("daysLeft") + "일 남음");
        v.setViewVisibility(R.id.asset, a != null && width >= 220 ? View.VISIBLE : View.GONE);
        if (a != null) {
            v.setTextViewText(R.id.v2, hide ? "••••" : won(a.optDouble("net")));
            double diff = a.optDouble("diff", Double.NaN);
            v.setTextViewText(R.id.s2, hide || Double.isNaN(diff) ? "" : "지난달보다 " + (diff >= 0 ? "+" : "") + won(diff));
        }
        return v;
    }

    private static boolean hidden(Context c) { return Store.prefs(c).getBoolean("hideMoney", false); }

    static String won(double n) {
        if (Double.isNaN(n)) return "-";
        long x = Math.round(n), abs = Math.abs(x);
        if (abs >= 100000000) return (x < 0 ? "-" : "") + String.format(Locale.KOREA, "%.2f억", abs / 1e8);
        if (abs >= 10000000) return String.format(Locale.KOREA, "%,d만", x / 10000);
        return String.format(Locale.KOREA, "%,d원", x);
    }

    // ── 달력: 위젯에는 자유롭게 그리는 부품이 없어 그림으로 만들어 넣는다

    private static int width(AppWidgetManager m, int id) { return m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300); }

    private static RemoteViews calendar(Context c, JSONObject d, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calendar);
        Bundle o = m.getAppWidgetOptions(id);
        int w = Math.max(160, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300) - 20), h = Math.max(160, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 300) - 20);
        v.setImageViewBitmap(R.id.picture, month(c, d, LocalDate.now(), w, h));
        return v;
    }

    /** w·h 는 dp */
    static Bitmap month(Context c, JSONObject d, LocalDate today, int w, int h) {
        float s = Math.min(c.getResources().getDisplayMetrics().density, 1400f / Math.max(w, h));   // 위젯에 넣을 수 있는 그림 크기 한도
        Bitmap b = Bitmap.createBitmap(Math.round(w * s), Math.round(h * s), Bitmap.Config.ARGB_8888);
        Canvas g = new Canvas(b);
        g.scale(s, s);
        TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        int ink = c.getColor(R.color.ink), soft = c.getColor(R.color.soft), red = c.getColor(R.color.red), blue = c.getColor(R.color.blue);
        t.setColor(ink); t.setTextSize(16); t.setFakeBoldText(true);
        g.drawText(today.getYear() + "년 " + today.getMonthValue() + "월", 4, 18, t);
        t.setFakeBoldText(false); t.setTextSize(11); t.setTextAlign(Paint.Align.CENTER);
        float cw = w / 7f, top = 44;
        for (int i = 0; i < 7; i++) { t.setColor(i == 0 ? red : i == 6 ? blue : soft); g.drawText("일월화수목금토".substring(i, i + 1), cw * (i + .5f), 37, t); }

        LocalDate first = today.withDayOfMonth(1);
        int lead = first.getDayOfWeek() == DayOfWeek.SUNDAY ? 0 : first.getDayOfWeek().getValue(), len = first.lengthOfMonth(), weeks = (lead + len + 6) / 7;
        float ch = (h - top) / weeks;
        JSONArray days = first.toString().substring(0, 7).equals(d.optString("mon")) ? d.optJSONArray("month") : null;
        JSONObject hol = d.optJSONObject("hol");
        int lines = Math.max(0, (int) ((ch - 19) / 12));
        for (int n = 1; n <= len; n++) {
            int k = lead + n - 1;
            float x = k % 7 * cw, y = top + k / 7 * ch;
            JSONObject off = hol == null ? null : hol.optJSONObject(first.withDayOfMonth(n).toString());
            boolean rest = off != null && off.optInt("h") == 1;
            if (n == today.getDayOfMonth()) { fill.setColor(c.getColor(R.color.today)); g.drawRoundRect(x + 1, y, x + cw - 1, y + ch - 2, 8, 8, fill); }
            t.setTextAlign(Paint.Align.CENTER); t.setTextSize(13); t.setFakeBoldText(n == today.getDayOfMonth());
            t.setColor(rest || k % 7 == 0 ? red : k % 7 == 6 ? blue : ink);
            g.drawText(String.valueOf(n), x + cw / 2, y + 14, t);
            t.setFakeBoldText(false);
            List<String> words = new ArrayList<>();
            if (rest) words.add(off.optString("n"));
            int count = 0;
            for (int i = 0; days != null && i < days.length(); i++) {
                JSONObject e = days.optJSONObject(i);
                if (e == null || e.optInt("d") != n) continue;
                JSONArray a = e.optJSONArray("t");
                for (int j = 0; a != null && j < a.length(); j++) words.add(a.optString(j));
                count = Math.max(e.optInt("n"), a == null ? 0 : a.length());
            }
            if (lines == 0 || cw < 34) {   // 칸이 좁으면 글자 대신 점
                if (count > 0) { fill.setColor(c.getColor(R.color.accent)); g.drawCircle(x + cw / 2, y + 19, 2.2f, fill); }
                continue;
            }
            t.setTextAlign(Paint.Align.LEFT); t.setTextSize(9.5f);
            int all = (rest ? 1 : 0) + count, show = Math.min(all > lines ? lines - 1 : lines, words.size());   // 서버는 제목을 몇 개만 준다
            for (int i = 0; i < show; i++) {
                t.setColor(rest && i == 0 ? red : ink);
                g.drawText(TextUtils.ellipsize(words.get(i), t, cw - 5, TextUtils.TruncateAt.END).toString(), x + 3, y + 26 + i * 12, t);
            }
            if (all > show) { t.setColor(soft); g.drawText("+" + (all - show), x + 3, y + 26 + show * 12, t); }
        }
        return b;
    }
}
