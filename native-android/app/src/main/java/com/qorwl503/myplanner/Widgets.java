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

/** 위젯들의 내용과 그리기. 내용은 서버의 /widget 이 앱과 같은 계산으로 만들어 준다. */
final class Widgets {
    private static final Class<?>[] ALL = { AllWidget.class, TodoWidget.class, CalendarWidget.class, MoneyWidget.class };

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
        RemoteViews v = kind == AllWidget.class ? all(c, d, fresh, m.getAppWidgetOptions(id)) : kind == TodoWidget.class ? todo(c, d, fresh, width(m, id)) : kind == MoneyWidget.class ? money(c, d, width(m, id)) : calendar(c, d, m, id);
        v.setOnClickPendingIntent(android.R.id.background, page(c));
        m.updateAppWidget(id, v);
    }

    private static PendingIntent page(Context c) {
        return PendingIntent.getActivity(c, 1, new Intent(c, HomeActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static RemoteViews todo(Context c, JSONObject d, boolean fresh, int width) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_todo);
        todos(c, d, fresh, width, v, R.layout.row_todo);
        return v;
    }

    /** 예전 한눈에 위젯처럼 달력·할 일·생활비·자산을 한 장에. 넓으면(펼친 폴드) 달력을 왼쪽에 둔다 */
    static RemoteViews all(Context c, JSONObject d, boolean fresh, Bundle o) {
        return all(c, d, fresh, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 430));
    }

    static RemoteViews all(Context c, JSONObject d, boolean fresh, int w, int h) {
        boolean wide = w >= 480 && w > h;
        RemoteViews v = new RemoteViews(c.getPackageName(), wide ? R.layout.widget_all_wide : R.layout.widget_all);
        todos(c, d, fresh, 300, v, R.layout.row_todo_small);
        cash(c, d, 300, v);
        // 레이아웃의 비율과 같은 크기로 그려야 글자가 눌리지 않는다: 여백 24, 머리 44, 사이 8, 달력 안쪽 12, 달력 제목과 선 24
        int iw = Math.max(160, w - 24), ih = Math.max(160, h - 24 - 44);
        v.setImageViewBitmap(R.id.picture, month(c, d, LocalDate.now(), (wide ? Math.round((iw - 10) * .56f) : iw) - 12, (wide ? ih : Math.round((ih - 8) * .56f)) - 36, true));
        JSONObject wo = d.optJSONObject("workout"), as = d.optJSONObject("asset");
        v.setTextViewText(R.id.h_cal, LocalDate.now().getMonthValue() + "월 달력" + (wo != null && wo.optInt("mDone") > 0 ? "  ·  운동 " + wo.optInt("mDone") + "일" : ""));
        v.setTextViewText(R.id.l2, as != null && as.optDouble("debt", 0) > 0 ? "순자산" : "총자산");
        int more = !wide && h < 400 ? View.GONE : View.VISIBLE;   // 낮게 줄이면 제목과 금액만
        v.setViewVisibility(R.id.s1, more);
        v.setViewVisibility(R.id.s2, more);
        v.setViewVisibility(R.id.ln1, more);
        v.setViewVisibility(R.id.ln2, more);
        JSONArray dd = fresh ? d.optJSONArray("ddays") : null;
        JSONObject x = dd == null ? null : dd.optJSONObject(0);
        v.setViewVisibility(R.id.dday, x == null ? View.GONE : View.VISIBLE);
        if (x != null) {
            int n = x.optInt("n");
            v.setTextViewText(R.id.dday, (x.optString("e") + " " + (n == 0 ? "D-DAY" : n > 0 ? "D-" + n : "D+" + -n)).trim() + "\n" + x.optString("t"));
        }
        return v;
    }

    private static void todos(Context c, JSONObject d, boolean fresh, int width, RemoteViews v, int line) {
        LocalDate now = LocalDate.now();
        JSONArray a = fresh ? d.optJSONArray("todos") : null;
        int total = a == null ? 0 : a.length(), done = 0;
        RemoteViews.RemoteCollectionItems.Builder rows = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1);
        boolean leftFirst = line == R.layout.row_todo_small;   // 자리가 좁은 한눈에는 남은 일부터
        for (int k = 0; k < (leftFirst ? total * 2 : total); k++) {
            JSONObject t = a.optJSONObject(k % total);
            if (t == null) continue;
            boolean on = t.optBoolean("done");
            if (leftFirst && on != (k >= total)) continue;
            if (on) done++;
            RemoteViews r = new RemoteViews(c.getPackageName(), line);
            r.setImageViewResource(R.id.mark, on ? R.drawable.ic_check : R.drawable.ic_ring);
            r.setTextViewText(R.id.text, t.optString("t"));
            r.setTextColor(R.id.text, c.getColor(on ? R.color.soft : R.color.ink));
            r.setTextViewText(R.id.time, t.optString("at"));
            r.setContentDescription(R.id.row, t.optString("t") + (on ? ", 완료" : ", 아직"));
            r.setOnClickFillInIntent(R.id.row, new Intent().putExtra("id", t.optString("id")).putExtra("done", !on));
            rows.addItem(t.optString("id").hashCode(), r);
        }
        v.setTextViewText(R.id.title, width < 200 ? "할 일" + (total > 0 ? " " + done + "/" + total : "") : now.getMonthValue() + "월 " + now.getDayOfMonth() + "일 " + "월화수목금토일".charAt(now.getDayOfWeek().getValue() - 1) + (total > 0 ? "  " + done + "/" + total : ""));
        if (leftFirst) v.setTextViewText(R.id.h_todo, "할 일" + (total == 0 ? "" : done == total ? "  ·  다 했어요" : "  ·  남은 " + (total - done) + "개"));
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
            if (l != null && !hidden(c) && line == R.layout.row_todo) foot.add("생활비 " + won(l.optDouble("left")) + " 남음");
        }
        v.setTextViewText(R.id.foot, TextUtils.join("  ·  ", foot));
        v.setViewVisibility(R.id.foot, foot.isEmpty() ? View.GONE : View.VISIBLE);
    }

    static RemoteViews money(Context c, JSONObject d, int width) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_money);
        cash(c, d, width, v);
        return v;
    }

    private static void cash(Context c, JSONObject d, int width, RemoteViews v) {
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
        v.setImageViewBitmap(R.id.picture, month(c, d, LocalDate.now(), w, h, false));
        return v;
    }

    /** 좁은 칸에서는 앞의 그림과 시각을 빼고 제목만 */
    static String bare(String s) {
        String x = s.replaceFirst("^[^0-9A-Za-z가-힣]+", "").replaceFirst("^\\d{1,2}:\\d{2}\\s+", "");
        return x.isEmpty() ? s : x;
    }

    /** w·h 는 dp. tight = 다른 것과 함께 놓는 작은 달력 */
    static Bitmap month(Context c, JSONObject d, LocalDate today, int w, int h, boolean tight) {
        float s = Math.min(c.getResources().getDisplayMetrics().density, 1400f / Math.max(w, h));   // 위젯에 넣을 수 있는 그림 크기 한도
        Bitmap b = Bitmap.createBitmap(Math.round(w * s), Math.round(h * s), Bitmap.Config.ARGB_8888);
        Canvas g = new Canvas(b);
        g.scale(s, s);
        TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        int ink = c.getColor(R.color.ink), soft = c.getColor(R.color.soft), red = c.getColor(R.color.red), blue = c.getColor(R.color.blue);
        t.setColor(ink); t.setTextSize(16); t.setFakeBoldText(true);
        if (!tight) g.drawText(today.getYear() + "년 " + today.getMonthValue() + "월", 4, 18, t);
        t.setFakeBoldText(false); t.setTextSize(11); t.setTextAlign(Paint.Align.CENTER);
        float cw = w / 7f, top = tight ? 16 : 44;
        for (int i = 0; i < 7; i++) { t.setColor(i == 0 ? red : i == 6 ? blue : soft); g.drawText("일월화수목금토".substring(i, i + 1), cw * (i + .5f), tight ? 11 : 37, t); }

        LocalDate first = today.withDayOfMonth(1);
        int lead = first.getDayOfWeek() == DayOfWeek.SUNDAY ? 0 : first.getDayOfWeek().getValue(), len = first.lengthOfMonth(), weeks = (lead + len + 6) / 7;
        float ch = (h - top) / weeks;
        JSONArray days = first.toString().substring(0, 7).equals(d.optString("mon")) ? d.optJSONArray("month") : null;
        JSONObject hol = d.optJSONObject("hol");
        float big = tight ? 12 : 13, small = tight ? 8.5f : 9.5f, from = tight ? 21 : 26, step = tight ? 10 : 12;
        int lines = Math.max(0, (int) ((ch - (tight ? 13 : 19)) / step));
        if (tight) {   // 주와 주 사이 가는 선
            fill.setColor(c.getColor(R.color.l_cal));
            for (int i = 0; i < weeks; i++) g.drawRect(0, top + i * ch - 1.2f, w, top + i * ch - .6f, fill);
        }
        for (int n = 1; n <= len; n++) {
            int k = lead + n - 1;
            float x = k % 7 * cw, y = top + k / 7 * ch;
            JSONObject off = hol == null ? null : hol.optJSONObject(first.withDayOfMonth(n).toString());
            boolean rest = off != null && off.optInt("h") == 1;
            if (n == today.getDayOfMonth()) { fill.setColor(c.getColor(R.color.today)); g.drawRoundRect(x + 1, y, x + cw - 1, y + ch - 2, 8, 8, fill); }
            t.setTextAlign(Paint.Align.CENTER); t.setTextSize(big); t.setFakeBoldText(n == today.getDayOfMonth());
            t.setColor(rest || k % 7 == 0 ? red : k % 7 == 6 ? blue : ink);
            g.drawText(String.valueOf(n), x + cw / 2, y + big + 1 - (tight ? 1 : 0), t);
            t.setFakeBoldText(false);
            List<String> words = new ArrayList<>();
            if (rest) words.add(off.optString("n"));
            int count = 0;
            boolean moved = false;
            for (int i = 0; days != null && i < days.length(); i++) {
                JSONObject e = days.optJSONObject(i);
                if (e == null || e.optInt("d") != n) continue;
                moved = e.optBoolean("wo");
                JSONArray a = e.optJSONArray("t");
                for (int j = 0; a != null && j < a.length(); j++) words.add(tight ? bare(a.optString(j)) : a.optString(j));
                count = Math.max(e.optInt("n"), a == null ? 0 : a.length());
            }
            if (moved) { fill.setColor(c.getColor(R.color.green)); g.drawCircle(x + cw / 2 + 11, y + 8, 2.4f, fill); }   // 운동한 날
            if (lines == 0 || cw < 34) {   // 칸이 좁으면 글자 대신 점
                if (count > 0) { fill.setColor(c.getColor(R.color.accent)); g.drawCircle(ch < 19 ? x + cw / 2 - 11 : x + cw / 2, ch < 19 ? y + 8 : y + big + 5, 2.2f, fill); }
                continue;
            }
            t.setTextAlign(Paint.Align.LEFT); t.setTextSize(small);
            int all = (rest ? 1 : 0) + count;
            if (lines == 1 && all > 1 && !words.isEmpty()) {   // 한 줄뿐이면 제목 옆에 남은 개수를 붙인다
                String more = "+" + (all - 1);
                t.setColor(rest ? red : ink);
                g.drawText(TextUtils.ellipsize(words.get(0), t, cw - 6 - t.measureText(more), TextUtils.TruncateAt.END) + more, x + 3, y + from, t);
                continue;
            }
            int show = Math.min(all > lines ? lines - 1 : lines, words.size());   // 서버는 제목을 몇 개만 준다
            for (int i = 0; i < show; i++) {
                t.setColor(rest && i == 0 ? red : ink);
                g.drawText(TextUtils.ellipsize(words.get(i), t, cw - 5, TextUtils.TruncateAt.END).toString(), x + 3, y + from + i * step, t);
            }
            if (all > show) { t.setColor(soft); g.drawText("+" + (all - show), x + 3, y + from + show * step, t); }
        }
        return b;
    }
}
