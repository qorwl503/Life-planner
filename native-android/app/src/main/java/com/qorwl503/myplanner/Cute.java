package com.qorwl503.myplanner;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.icu.text.BreakIterator;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * 아이폰에서 쓰던 위젯 그림(index.html 의 buildCalendar·buildToday)을 옮긴 것.
 * 위젯 글상자에는 앱의 글씨체를 쓸 수 없어서 한 장으로 그리고, 누르는 곳(taps)만 위에 얹는다.
 */
final class Cute {
    static final int ALL = 0, MONTH = 1, TODAY = 2, MONEY = 3;
    private static final int WHITE = 0xFFFFFFFF;
    /** 밝은 화면은 미색, 어두운 화면은 먹색. 바탕(BG)은 배경 사진이 살짝 비친다 */
    private final int BG, FG, SUB, LINE, TRACK, GREEN, RED, BLUE, PURPLE, PINK, LILAC, LEAF, BRICK;
    private static final int[] HUE = { 0xFF6FA88B, 0xFF559DF5, 0xFF8A66E8, 0xFFF0A03C, 0xFFEE5A98 };
    private static final Map<String, String> HOL = Map.of("새해첫날", "신정", "부처님오신날", "석탄일", "크리스마스", "성탄절", "설날 연휴", "설 연휴", "국회의원선거일", "총선", "대통령 선거", "대선", "지방선거일", "지방선거", "크리스마스 이브", "이브", "국민주권의 날", "국민주권");

    /** 누르는 곳. id 가 있으면 할 일 체크, step 이 있으면 달 넘기기, 둘 다 없으면 할 일 추가 */
    record Tap(RectF at, String id, boolean done, int step, String words) {}

    final Bitmap image;
    final List<Tap> taps = new ArrayList<>();
    final StringBuilder words = new StringBuilder();
    private final Canvas g;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), pen = new Paint(Paint.ANTI_ALIAS_FLAG), plain = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final JSONObject d;
    private final boolean fresh, linked, hide;
    private final LocalDate now;

    /** w·h 는 dp, off 는 몇 달 뒤 달력인지 */
    Cute(Context c, JSONObject d, boolean fresh, int kind, int w, int h, LocalDate now, int off, boolean dark, float room) {
        BG = dark ? 0xDB2B2A2F : 0xE0FAF4E6; FG = dark ? 0xFFF8F5F0 : 0xFF2F2A25; SUB = dark ? 0xFFB9B7BD : 0xFF6B645A;
        LINE = dark ? 0x52A5A3AB : 0x4D8A7F6E; TRACK = dark ? 0x59A5A3AB : 0x3D8A7F6E;
        GREEN = dark ? 0xFF8CBFA3 : 0xFF47755E; RED = dark ? 0xFFE29A90 : 0xFFAB5045;
        LEAF = dark ? 0xFF4F836A : 0xFF5C8C74; BRICK = dark ? 0xFFAD6057 : 0xFFBC6A5F;   // 칠하는 색. 글씨색보다 한 단계 옅거나 짙다
        BLUE = dark ? 0xFF6AAAF8 : 0xFF2767BD;
        PURPLE = dark ? 0xFF8A66E8 : 0xFF7751D9; PINK = dark ? 0xFFEE5A98 : 0xFFCF3877; LILAC = dark ? 0xFFB79CFF : 0xFF7751D9;
        this.d = d; this.fresh = fresh; this.now = now;
        linked = Store.linked(c);
        hide = Store.prefs(c).getBoolean("hideMoney", false);
        font(c);
        float s = Math.min(c.getResources().getDisplayMetrics().density, (float) Math.sqrt(room / (w * h)));
        image = Bitmap.createBitmap(Math.round(w * s), Math.round(h * s), Bitmap.Config.ARGB_8888);
        g = new Canvas(image);
        g.scale(s, s);
        pen.setStyle(Paint.Style.STROKE); pen.setStrokeCap(Paint.Cap.ROUND); pen.setStrokeJoin(Paint.Join.ROUND);
        plain.setTypeface(Typeface.DEFAULT_BOLD);
        if (kind == MONTH) month(0, 0, w, h, off);
        else if (kind == TODAY) today(0, 0, w, h);
        else if (kind == MONEY) { panel(0, 0, w, h); money(13, 12, w - 26, h - 24, w > h * 1.9f); }
        else if (w >= 480 && w > h) {   // 펼친 폴드: 왼쪽 달력, 오른쪽 오늘
            float cw = Math.round((w - 8) * .6f);
            month(0, 0, cw, h, off);
            today(cw + 8, 0, w - cw - 8, h);
        } else {
            float bh = Math.max(146, Math.min(230, Math.round(h * .31f)));
            float cw = Math.min(w, Math.max(300, Math.round(h * .68f))), x = (w - cw) / 2;   // 칸이 넓어도 뚱뚱해지지 않게 가운데에 그린다
            month(x, 0, cw, h - bh - 8, off);
            today(x, h - bh, cw, bh);
        }
    }

    // ── 달력
    private void month(float x0, float y0, float w, float h, int off) {
        panel(x0, y0, w, h);
        LocalDate first = now.withDayOfMonth(1).plusMonths(off);
        String mk = first.toString().substring(0, 7);
        Map<Integer, JSONObject> days = days(mk);
        JSONObject wo = off == 0 ? d.optJSONObject("workout") : null, hol = d.optJSONObject("hol");
        boolean didToday = fresh && wo != null && wo.optBoolean("done");
        int woN = 0;
        for (JSONObject v : days.values()) if (v.optBoolean("wo")) woN++;
        if (wo != null) woN = wo.optInt("mDone");

        float iw = w - 24, S = h < 300 ? 48 : w < 310 ? 54 : 60, x = x0 + 12, y = y0 + 12;
        text(first.getYear() + "년", 12, SUB, x, y + S / 2 - 19, 0);
        float mw = text(first.getMonthValue() + "월", 27, FG, x, y + S / 2 + 6, 0);
        for (int step = -1; step <= 1; step += 2) {
            float ax = x + mw + (step < 0 ? 15 : 33), ay = y + S / 2 + 6;
            Path p = new Path();
            p.moveTo(ax - step * 3, ay - 4); p.lineTo(ax + step * 4, ay); p.lineTo(ax - step * 3, ay + 4); p.close();
            fill.setColor(SUB); g.drawPath(p, fill);
            taps.add(new Tap(new RectF(step < 0 ? ax - 12 : ax - 8, y, step < 0 ? ax + 9 : ax + 16, y + S), null, false, step, step < 0 ? "지난달" : "다음 달"));
        }
        plus(x0 + w - 22, y + S / 2);
        float right = x0 + w - 40;
        if (wo != null || woN > 0) {
            right -= S;
            square(right, y, S, GREEN, "swim", "운동 " + woN + "일", wo != null && wo.optInt("wTarget") > 0 ? "이번 주 " + wo.optInt("wDid") + "/" + wo.optInt("wTarget") : first.getMonthValue() + "월");
            right -= 7;
        }
        JSONArray dds = d.optJSONArray("ddays");
        JSONObject dd = !fresh || dds == null ? null : dds.optJSONObject(0);
        if (dd != null && right - S > x + mw + 48) {
            int n = dd.optInt("n");
            String t = dd.optString("t");
            square(right - S, y, S, PINK, t.matches(".*(생일|태어|탄생|돌잔치).*") ? "cake" : "heart", n == 0 ? "D-DAY" : n > 0 ? "D-" + n : "D+" + -n, t);
        }
        y += S + 7;

        int lead = first.getDayOfWeek().getValue() % 7, len = first.lengthOfMonth(), weeks = (lead + len + 6) / 7;
        float ih = y0 + h - 8 - y, cw = iw / 7, rh = (ih - 17) / weeks;
        for (int i = 0; i < 7; i++) center("일월화수목금토".substring(i, i + 1), 10.5f, i == 0 ? RED : i == 6 ? BLUE : FG, x + cw * (i + .5f), y + 6, cw);
        boolean chips = rh >= 26;
        float B = chips ? Math.min(20, rh - 14) : Math.min(20, rh - 3), P = Math.min(16, Math.max(12.6f, cw / 3.6f)), fs = cw < 40 ? 7.6f : Math.min(10.5f, cw / 5), num = Math.min(13.5f, B + 1);
        int rows = Math.max(1, (int) ((rh - B - 3) / P));
        for (int day = 1; day <= len; day++) {
            int k = lead + day - 1, col = k % 7;
            float cx = x + cw * (col + .5f), top = y + 17 + k / 7 * rh, cy = top + 2 + B / 2;
            if (col == 0 || day == 1) { fill.setColor(LINE); g.drawRect(x, top, x + iw, top + .8f, fill); }
            JSONObject v = days.get(day), hd = hol == null ? null : hol.optJSONObject(first.withDayOfMonth(day).toString());
            boolean isToday = off == 0 && day == now.getDayOfMonth(), rest = hd != null && hd.optInt("h") == 1;
            if (isToday) { fill.setColor(LEAF); g.drawCircle(cx, cy + .5f, B / 2, fill); }
            center(String.valueOf(day), num, isToday ? WHITE : col == 0 || rest ? RED : col == 6 ? BLUE : FG, cx, cy + .5f, cw);
            if (v != null && v.optBoolean("wo") || isToday && didToday) { fill.setColor(GREEN); g.drawCircle(cx + (isToday ? B / 2 + 4 : day > 9 ? 12.5f : 9), cy - 1.7f, 2.7f, fill); }   // 운동한 날
            List<String> tags = new ArrayList<>();
            List<Integer> tone = new ArrayList<>();
            if (rest) { tags.add(holiday(hd.optString("n"))); tone.add(BRICK); }
            JSONArray t = v == null ? null : v.optJSONArray("t");
            String mark = v == null ? "" : v.optString("dd");
            for (int i = 0; t != null && i < t.length(); i++) {
                String title = bare(t.optString(i));
                if (title.isEmpty()) continue;
                tags.add(title); tone.add(!mark.isEmpty() && t.optString(i).startsWith(mark) ? PINK : PURPLE);
            }
            int all = Math.max(tags.size(), (v == null ? 0 : v.optInt("n")) + (mark.isEmpty() ? 0 : 1) + (rest ? 1 : 0));
            if (hd != null && !rest && tags.size() < rows) { tags.add(holiday(hd.optString("n"))); tone.add(0); all = Math.max(all, tags.size()); }
            if (!chips) {
                if (!tags.isEmpty() && tone.get(0) != 0) { fill.setColor(tone.get(0)); g.drawCircle(cx - 12, cy, 2.2f, fill); }
                continue;
            }
            int show = Math.min(rows, tags.size());
            for (int q = 0; q < show; q++) {
                float ty = top + B + 3.5f + q * P;
                int more = q == show - 1 ? all - show : 0;
                if (tone.get(q) != 0) { fill.setColor(tone.get(q)); g.drawRoundRect(cx - cw / 2 + 1.2f, ty, cx + cw / 2 - 1.2f, ty + P - 1.6f, 4.5f, 4.5f, fill); }
                String s = fit(tags.get(q), cw - 6, fs, more > 0 ? "+" + more : "");
                center(s, fs, tone.get(q) != 0 ? WHITE : SUB, cx, ty + (P - 1.6f) / 2, 0);
            }
        }
    }

    private Map<Integer, JSONObject> days(String mk) {
        Map<Integer, JSONObject> out = new HashMap<>();
        JSONObject far = d.optJSONObject("far"), months = d.optJSONObject("months");
        JSONArray a = months == null ? null : months.optJSONArray(mk);
        if (a == null && mk.equals(d.optString("mon"))) a = d.optJSONArray("month");
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) out.put(a.optJSONObject(i).optInt("d"), a.optJSONObject(i));
        if (a != null) return out;
        a = far == null ? null : far.optJSONArray(mk);
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONArray x = a.optJSONArray(i);
            if (x != null) out.put(x.optInt(0), Store.obj("d", x.optInt(0), "n", x.optInt(1), "wo", x.optInt(2) == 1, "dd", x.optString(3), "t", x.optJSONArray(4) == null ? new JSONArray() : x.optJSONArray(4)));
        }
        return out;
    }

    private void square(float x, float y, float S, int tint, String icon, String main, String sub) {
        pen.setColor(tint); pen.setStrokeWidth(2);
        g.drawRoundRect(x + 1, y + 1, x + S - 1, y + S - 1, 17, 17, pen);
        float iw = S * .39f, all = iw * 28 / 32 + 1 + S * .41f, top = y + (S - all) / 2;
        icon(icon, x + (S - iw) / 2, top, iw, tint);
        top += iw * 28 / 32 + 1;
        center(main, S * .215f, FG, x + S / 2, top + S * .125f, S - 10);
        center(sub, S * .16f, SUB, x + S / 2, top + S * .32f, S - 16);
        words.append(main).append(' ').append(sub).append(". ");
    }

    /** 선으로 그린 아이콘 (32×28 칸 기준) — swim 수영, cake 케이크, heart 하트 */
    private void icon(String kind, float x, float y, float w, int color) {
        g.save();
        g.translate(x, y); g.scale(w / 32, w / 32);
        pen.setColor(color); pen.setStrokeWidth(2.5f); fill.setColor(color);
        if (kind.equals("swim")) {
            g.drawCircle(24.7f, 9.2f, 3.2f, pen);
            lines(8, 7.2f, 14.6f, 4.6f, 20.4f, 14.4f); lines(16.4f, 9, 6.5f, 14.6f);
            wave(19, 3, 29, 1.7f); wave(24.6f, 3, 29, 1.7f);
        } else if (kind.equals("cake")) {
            for (float cx : new float[] { 9.5f, 16, 22.5f }) { lines(cx, 8.2f, cx, 12.4f); g.drawCircle(cx, 4, 1.7f, fill); }
            lines(5, 25.5f, 5, 15.2f, 6.8f, 13, 25.2f, 13, 27, 15.2f, 27, 25.5f, 5, 25.5f);
            wave(18.8f, 5, 27, -1.8f);
        } else {
            float[] p = new float[58];
            for (int i = 0; i < 29; i++) {
                double t = Math.PI * 2 * i / 28;
                p[i * 2] = (float) (16 + 11.2 * Math.pow(Math.sin(t), 3));
                p[i * 2 + 1] = (float) (13.2 - (9.4 * Math.cos(t) - 3.8 * Math.cos(2 * t) - 1.4 * Math.cos(3 * t) - .7 * Math.cos(4 * t)));
            }
            lines(p);
        }
        g.restore();
    }
    private void lines(float... p) {
        Path q = new Path();
        q.moveTo(p[0], p[1]);
        for (int i = 2; i < p.length; i += 2) q.lineTo(p[i], p[i + 1]);
        g.drawPath(q, pen);
    }
    private void wave(float y, float a, float b, float amp) {
        float[] p = new float[58];
        for (int i = 0; i < 29; i++) { p[i * 2] = a + (b - a) * i / 28; p[i * 2 + 1] = (float) (y - amp * Math.sin(i / 28f * Math.PI * 4)); }
        lines(p);
    }

    // ── 오늘
    private void today(float x0, float y0, float w, float h) {
        panel(x0, y0, w, h);
        float x = x0 + 13, y = y0 + 12, iw = w - 26, ih = h - 24;
        if (w < 240 && h < 250) { todos(x, y, iw, ih); return; }   // 작게 놓으면 할 일만
        if (w < h * 1.25f) {   // 세로로 길면 위아래로
            float mh = Math.min(170, ih * .42f);
            todos(x, y, iw, ih - mh - 17);
            fill.setColor(LINE); g.drawRect(x, y + ih - mh - 9, x + iw, y + ih - mh - 8, fill);
            money(x, y + ih - mh, iw, mh, false);
            return;
        }
        float lw = (float) Math.floor((iw - 21) * .48), rw = iw - 21 - lw;
        todos(x, y, lw, ih);
        fill.setColor(LINE); g.drawRect(x + lw + 10, y, x + lw + 11, y + ih, fill);
        money(x + lw + 21, y, rw, ih, false);
    }

    private void todos(float x, float y, float w, float h) {
        JSONArray a = fresh ? d.optJSONArray("todos") : null;
        List<JSONObject> left = new ArrayList<>(), done = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) { JSONObject t = a.optJSONObject(i); if (t != null) (t.optBoolean("done") ? done : left).add(t); }
        int total = left.size() + done.size();
        String count = total > 0 ? done.size() + "/" + total : now.getMonthValue() + "/" + now.getDayOfMonth();
        float tw = text("오늘", 17, FG, x, y + 10, 0);
        text(count, 13, GREEN, x + tw + 7, y + 11, w - tw - 34);
        plus(x + w - 8, y + 10);
        gauge(x, y + 25, w, 5, total > 0 ? new float[] { done.size() / (float) total } : new float[0], LEAF);
        words.append("오늘 할 일 ").append(count).append(". ");
        float top = y + 37, pitch = h > 170 ? 29 : 24;
        int room = Math.max(1, (int) ((h - 37 + 6) / pitch));
        if (a == null || left.isEmpty()) {
            text(!linked ? "눌러서 연결해 주세요" : a == null ? "새로 받는 중이에요" : total > 0 ? "다 했어요 🎉" : "할 일이 없어요 🌱", 13, a == null ? SUB : FG, x, top + 8, w);
            top += pitch; room--;
        }
        JSONArray ups = fresh && d.optJSONArray("upcoming") != null ? d.optJSONArray("upcoming") : new JSONArray();
        int nLeft = Math.min(room, left.size());
        for (int i = 0; i < nLeft; i++, top += pitch) row(left.get(i), false, x, top, w, pitch, i == nLeft - 1 ? left.size() - nLeft : 0);
        room -= nLeft;
        int nDone = Math.min(Math.min(room, done.size()), Math.max(left.isEmpty() ? 2 : 1, room - ups.length())), nUp = Math.min(room - nDone, ups.length());
        if (nDone + nUp > 0) { fill.setColor(LINE); g.drawRect(x, top - 3, x + w, top - 2, fill); top += 2; }
        for (int i = 0; i < nDone; i++, top += pitch) row(done.get(i), true, x, top, w, pitch, 0);
        for (int i = 0; i < nUp; i++, top += pitch) {
            JSONObject u = ups.optJSONObject(i);
            if (u == null) continue;
            float dw = text(u.optInt("n") == 1 ? "내일" : u.optString("w") + " " + u.optString("d"), 11, LILAC, x, top + 8, 0);
            text(u.optString("t").replaceFirst("(^|\\s)\\d{1,2}:\\d{2}\\s+", "$1"), 12, FG, x + dw + 6, top + 8, w - dw - 6);
        }
    }

    private void row(JSONObject t, boolean done, float x, float y, float w, float pitch, int more) {
        float cy = y + 8;
        if (done) {
            fill.setColor(LEAF); g.drawCircle(x + 7.5f, cy, 7, fill);
            pen.setColor(WHITE); pen.setStrokeWidth(1.9f); lines(x + 4.2f, cy + .4f, x + 6.6f, cy + 2.8f, x + 10.8f, cy - 2.4f);
        } else { pen.setColor(SUB); pen.setStrokeWidth(1.7f); g.drawCircle(x + 7.5f, cy, 6.3f, pen); }
        String s = (t.optString("at").isEmpty() ? "" : t.optString("at") + " ") + t.optString("t");
        float mw = more > 0 ? width("+" + more, 11) + 5 : 0;
        text(s, 13, done ? SUB : FG, x + 21, cy, w - 22 - mw);
        if (more > 0) text("+" + more, 11, SUB, x + w - mw + 5, cy, 0);
        taps.add(new Tap(new RectF(x - 6, cy - pitch / 2, x + w, cy + pitch / 2), t.optString("id"), !done, 0, s + (done ? ", 완료" : ", 아직")));
    }

    // ── 돈
    private void money(float x, float y, float w, float h, boolean side) {
        float bw = side ? (w - 21) / 2 : w, bh = side ? h : (h - 15) / 2;
        JSONObject sp = d.optJSONObject("spend"), L = d.optJSONObject("living"), A = d.optJSONObject("asset");
        if (L != null && !(L.optDouble("total") > 0)) L = null;
        double spend = sp != null ? sp.optDouble("total") : d.optDouble("spent", 0);
        if (!linked) block(x, y, bw, bh, "이달 생활비", "", "–", "", "연결이 필요해요", SUB, "", SUB, new float[0]);
        else if (L != null) {
            double spent = L.optDouble("spent"), total = L.optDouble("total"), left = L.optDouble("left");
            boolean over = left < 0;
            block(x, y, bw, bh, "이달 생활비", sp != null && Math.abs(spend - spent) >= 10000 ? "전체 " + man(spend) : "", won(man(spent)), "목표 " + man(total), won(man(left)) + (over ? " 초과" : " 남음"), over ? RED : GREEN,
                Math.round(spent / total * 100) + "%", over ? RED : GREEN, over ? new float[] { (float) (total / spent), (float) (1 - total / spent) } : new float[] { (float) (spent / total) }, LEAF, BRICK);
        } else {
            JSONArray cats = sp == null ? null : sp.optJSONArray("cats"), best = null;
            for (int i = 0; cats != null && i < cats.length(); i++) { JSONArray q = cats.optJSONArray(i); if (q != null && (best == null || q.optDouble(2) > best.optDouble(2))) best = q; }
            block(x, y, bw, bh, "이달 지출", "", won(man(spend)), "", best == null ? "" : "많이 쓴 곳", SUB, best == null ? "" : best.optString(0).split("·")[0] + " " + man(best.optDouble(2)), FG, new float[0]);
        }
        fill.setColor(LINE);
        if (side) g.drawRect(x + bw + 10, y, x + bw + 11, y + h, fill); else g.drawRect(x, y + bh + 7, x + w, y + bh + 8, fill);
        float ax = side ? x + bw + 21 : x, ay = side ? y : y + bh + 15;
        if (A == null) { block(ax, ay, bw, bh, "총자산", "", "–", "", "", SUB, "", SUB, new float[0]); return; }
        List<JSONArray> mix = new ArrayList<>();
        double sum = 0;
        JSONArray m = A.optJSONArray("mix");
        for (int i = 0; m != null && i < m.length(); i++) { JSONArray q = m.optJSONArray(i); if (q != null && q.optDouble(1) > 0) { mix.add(q); sum += q.optDouble(1); } }
        mix.sort((p, q) -> Double.compare(q.optDouble(1), p.optDouble(1)));
        int n = Math.min(4, mix.size());
        float[] parts = new float[mix.size() > 4 ? 5 : n];
        int[] tones = new int[parts.length];
        float used = 0;
        for (int i = 0; i < n; i++) { parts[i] = (float) (mix.get(i).optDouble(1) / sum); used += parts[i]; tones[i] = HUE[i]; }
        if (parts.length == 5) { parts[4] = 1 - used; tones[4] = 0xFF8E90A0; }
        double net = A.optDouble("net"), diff = A.isNull("diff") ? 0 : A.optDouble("diff", 0);
        boolean moved = Math.abs(diff) >= 10000;
        block(ax, ay, bw, bh, A.optDouble("debt", 0) > 0 ? "순자산" : "총자산", "", won((net < 0 ? "−" : "") + manShort(net)), "", moved ? (diff > 0 ? "↗ " : "↘ ") + won(manShort(diff)) : "지난달과 비슷", moved ? diff > 0 ? GREEN : RED : SUB,
            n > 0 ? mix.get(0).optString(0) + " " + Math.round(parts[0] * 100) + "%" : "", GREEN, parts, tones);
    }

    private void block(float x, float y, float w, float h, String title, String titleR, String main, String mainR, String sub, int subColor, String right, int rightColor, float[] parts, int... tones) {
        if (hide && !main.equals("–")) { main = "••••"; titleR = mainR = sub = right = ""; parts = new float[0]; }
        float f = Math.max(.82f, Math.min(1.35f, Math.min(h / 60, w / 138)));
        y += Math.max(0, (h - 58 * f) / 2);
        text(title, 10.5f * f, SUB, x, y + 6.5f * f, w * .56f);
        right(titleR, 9 * f, SUB, x + w, y + 6.5f * f, w * .42f);
        if (hide && main.equals("••••")) { fill.setColor(FG); for (int i = 0; i < 4; i++) g.drawCircle(x + (5 + i * 11) * f, y + 25 * f, 3.2f * f, fill); }
        else text(main, 19 * f, FG, x, y + 24.5f * f, mainR.isEmpty() ? w : w * .58f);
        right(mainR, 11.5f * f, FG, x + w, y + 25.5f * f, w * .4f);
        if (sub.startsWith("↗") || sub.startsWith("↘")) {   // 화살표는 선으로 그린다
            float up = sub.startsWith("↗") ? 1 : -1, cy = y + 42 * f, q = 3 * f;
            pen.setColor(subColor); pen.setStrokeWidth(1.5f * f);
            lines(x + 1, cy + up * q, x + 1 + 2 * q, cy - up * q); lines(x + 1 + .4f * q, cy - up * q, x + 1 + 2 * q, cy - up * q, x + 1 + 2 * q, cy + up * .6f * q);
            text(sub.substring(2), 10 * f, subColor, x + 11 * f, cy, w * .5f - 11 * f);
        } else text(sub, 10 * f, subColor, x, y + 42 * f, right.isEmpty() ? w : w * .5f);
        right(right, 10 * f, rightColor, x + w, y + 42 * f, w * .47f);
        gauge(x, y + 51 * f, w, 6 * f, parts, tones);
        words.append(title).append(' ').append(main.equals("••••") ? "가림" : main + " " + sub).append(". ");
    }

    // ── 부품
    private void panel(float x, float y, float w, float h) { fill.setColor(BG); g.drawRoundRect(x, y, x + w, y + h, 24, 24, fill); }

    private void plus(float cx, float cy) {
        pen.setColor(FG); pen.setStrokeWidth(2.2f);
        lines(cx - 5, cy, cx + 5, cy); lines(cx, cy - 5, cx, cy + 5);
        taps.add(new Tap(new RectF(cx - 18, cy - 20, cx + 18, cy + 20), null, false, 0, "할 일 추가"));
    }

    private void gauge(float x, float y, float w, float h, float[] parts, int... tones) {
        fill.setColor(TRACK); g.drawRoundRect(x, y, x + w, y + h, h / 2, h / 2, fill);
        float at = 0;
        for (int i = 0; i < parts.length; i++) {
            float sw = Math.min(w - at, w * Math.max(0, Math.min(1, parts[i])));
            if (sw <= 1) continue;
            fill.setColor(tones[i]);
            g.drawRoundRect(x + at, y, x + at + Math.max(h, sw - (parts.length > 1 ? 2 : 0)), y + h, h / 2, h / 2, fill);
            at += sw;
        }
    }

    /** 앞의 그림과 시각을 빼고 제목만 */
    static String bare(String s) { return s.replaceFirst("(^|\\s)\\d{1,2}:\\d{2}\\s+", "$1").replaceFirst("^[^0-9A-Za-z가-힣]+", ""); }
    private static String holiday(String n) { return n.matches(".*(쉬는 날|대체).*") ? "대체휴일" : HOL.getOrDefault(n, n); }
    private static String won(String s) { return s + " 원"; }
    static String man(double n) {
        double v = Math.abs(Double.isNaN(n) ? 0 : n);
        long m = Math.round(v / 1e4);
        if (m >= 10000) return String.format("%,d억", m / 10000) + (m % 10000 > 0 ? String.format(" %,d만", m % 10000) : "");
        return v >= 10000 ? String.format("%,d만", m) : String.format("%,d", Math.round(v));
    }
    static String manShort(double n) {
        double v = Math.abs(n);
        if (v < 99995000) return man(v);
        String s = String.format("%,.2f", v / 1e8).replaceFirst("\\.?0+$", "");
        return s + "억";
    }

    // ── 주아체 (SIL OFL 1.1). 글자마다 너비 한 글자 + 선 좌표. 없는 글자(이모지 등)는 폰 글씨체로
    private static Map<String, String> glyphs;
    private static float em = 200;
    private static synchronized void font(Context c) {
        if (glyphs != null) return;
        Map<String, String> m = new HashMap<>();
        try (InputStream in = c.getAssets().open("widget-font.json")) {
            ByteArrayOutputStream all = new ByteArrayOutputStream(900000);
            byte[] part = new byte[65536];
            for (int n; (n = in.read(part)) > 0;) all.write(part, 0, n);
            JSONObject j = new JSONObject(new String(all.toByteArray(), StandardCharsets.UTF_8)), q = j.getJSONObject("g");
            em = (float) j.getDouble("em");
            for (Iterator<String> i = q.keys(); i.hasNext();) { String k = i.next(); m.put(k, q.getString(k)); }
        } catch (IOException | JSONException e) { m = Collections.emptyMap(); }   // 못 읽으면 폰 글씨체
        glyphs = m;
    }
    private static List<String> letters(String s) {
        List<String> out = new ArrayList<>();
        BreakIterator b = BreakIterator.getCharacterInstance();
        b.setText(s);
        for (int a = b.first(), e = b.next(); e != BreakIterator.DONE; a = e, e = b.next()) out.add(s.substring(a, e));
        return out;
    }
    private float width(String s, float size) {
        float n = 0, fs = size * 1.04f;
        plain.setTextSize(fs * .95f);
        for (String ch : letters(s.replace("…", "..."))) { String q = glyphs.get(ch); n += q != null && !q.isEmpty() ? (q.charAt(0) - 160) / em * fs : plain.measureText(ch); }
        return n;
    }
    private String fit(String s, float max, float size, String tail) {
        if (width(s + tail, size) <= max) return s + tail;
        List<String> a = letters(s);
        while (a.size() > 1 && width(String.join("", a) + "…" + tail, size) > max) a.remove(a.size() - 1);
        return String.join("", a).trim() + "…" + tail;
    }
    /** cy 는 글줄의 가운데. max 를 넘으면 조금 줄이고 그래도 넘으면 … */
    private float text(String s, float size, int color, float x, float cy, float max) {
        float w = width(s, size);
        if (max > 0 && w > max) { size = Math.max(size * .86f, size * max / w); s = fit(s, max + .5f, size, ""); w = width(s, size); }
        float fs = size * 1.04f, k = fs / em, base = cy + fs * .36f, at = x;
        fill.setColor(color); plain.setColor(color); plain.setTextSize(fs * .95f);
        for (String ch : letters(s.replace("…", "..."))) {
            String q = glyphs.get(ch);
            if (q == null || q.isEmpty()) { g.drawText(ch, at, base, plain); at += plain.measureText(ch); continue; }
            Path p = new Path();
            for (String con : q.substring(1).split(" ")) {
                if (con.length() < 6) continue;
                for (int i = 0; i + 1 < con.length(); i += 2) {
                    float px = at + (con.charAt(i) - 160) * k, py = base - (con.charAt(i + 1) - 160) * k;
                    if (i == 0) p.moveTo(px, py); else p.lineTo(px, py);
                }
                p.close();
            }
            g.drawPath(p, fill);
            at += (q.charAt(0) - 160) * k;
        }
        return w;
    }
    private void center(String s, float size, int color, float cx, float cy, float max) {
        if (max > 0 && width(s, size) > max) { size = Math.max(size * .86f, size * max / width(s, size)); s = fit(s, max + .5f, size, ""); }
        text(s, size, color, cx - width(s, size) / 2, cy, 0);
    }
    private void right(String s, float size, int color, float x, float cy, float max) {
        if (s.isEmpty()) return;
        if (width(s, size) > max) { size = Math.max(size * .86f, size * max / width(s, size)); s = fit(s, max + .5f, size, ""); }
        text(s, size, color, x - width(s, size), cy, 0);
    }
}
