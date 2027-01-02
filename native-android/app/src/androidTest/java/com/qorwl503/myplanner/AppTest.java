package com.qorwl503.myplanner;

import static org.junit.Assert.*;

import android.appwidget.AppWidgetHostView;
import android.content.Context;
import android.content.res.Configuration;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.ParcelFileDescriptor;
import android.view.View;
import android.view.ViewGroup;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** 가상 안드로이드 폰에서 도는 시험. 연결 열쇠가 가짜라 서버는 401 로 거절해야 맞다. 이름·금액은 모두 지어낸 것이다 */
@RunWith(AndroidJUnit4.class)
public class AppTest {
    private final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private static final String TOKEN = "0123456789abcdef0123456789abcdef0123456789abcdef", UID = "testuser0001", KEY = "not-a-real-widget-key";

    @Before
    public void clean() { Store.prefs(c).edit().clear().commit(); }

    private void sh(String cmd) throws Exception {
        ParcelFileDescriptor p = InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand(cmd);
        try (FileInputStream in = new ParcelFileDescriptor.AutoCloseInputStream(p)) { while (in.read() >= 0) { } }
    }
    private void shot(String name) throws Exception {
        Thread.sleep(2500);
        save(InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot(), name);
    }
    private void save(Bitmap b, String name) throws Exception {
        File dir = new File(c.getExternalFilesDir(null), "shots");
        dir.mkdirs();
        try (FileOutputStream o = new FileOutputStream(new File(dir, name + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 100, o); }
    }

    @Test
    public void picksOnlyPayments() {
        int A = PayFilter.APP, K = PayFilter.CHAT, S = PayFilter.SMS;
        assertTrue(PayFilter.shouldSend(A, "토스", "4,500원 결제", "한빛상사"));
        assertTrue(PayFilter.shouldSend(A, "현대카드", "현대카드 승인", "12,000원 일시불 한빛마트"));
        assertTrue(PayFilter.shouldSend(A, "신한 SOL페이", "[신한카드] 결제 취소", "취소금액 9,900원"));
        assertTrue(PayFilter.shouldSend(A, "KB Pay", "승인", "USD 12.00 승인 AMAZON"));
        assertTrue(PayFilter.shouldSend(A, "삼성월렛", "결제", "5,600원 결제 완료"));
        assertTrue(PayFilter.shouldSend(A, "네이버", "네이버페이", "12,000원 결제완료"));
        assertTrue(PayFilter.shouldSend(K, "카카오톡", "신한카드", "승인 5,600원 한빛상사"));
        assertTrue(PayFilter.shouldSend(K, "카카오톡", "한국투자증권", "[체결안내] 매수체결 10주"));
        assertTrue(PayFilter.shouldSend(A, "미래에셋증권 M-STOCK", "입금 안내", "입금액 100원 잔액 200원"));
        assertTrue(PayFilter.shouldSend(S, "메시지", "15440000", "[Web발신]\n삼성카드 승인 9,900원 한빛상사"));
        assertFalse(PayFilter.shouldSend(K, "카카오톡", "민수", "어제 밥값 15,000원 결제했어"));
        assertFalse(PayFilter.shouldSend(K, "카카오톡", "민수", "키움증권 체결됐대"));
        assertFalse(PayFilter.shouldSend(S, "메시지", "엄마", "카드로 3만원 결제했다"));
        assertFalse(PayFilter.shouldSend(S, "메시지", "엄마", "카드 결제 30,000원 취소했어"));
        assertFalse(PayFilter.shouldSend(A, "토스", "인증번호 123456", "5,000원 결제 인증"));
        assertFalse(PayFilter.shouldSend(A, "네이버", "쇼핑", "5,000원 결제 혜택"));
        assertFalse(PayFilter.shouldSend(A, "Facebook 페이스북", "광고", "5,000원 결제"));
        assertFalse(PayFilter.shouldSend(A, "가나은행", "입금", "30,000원 입금"));
        assertFalse(PayFilter.shouldSend(A, "토스", "송금", "30,000원 받았어요"));
        assertFalse(PayFilter.shouldSend(A, "토스", "otp 123456", "5,000원 결제"));
        assertTrue("가게 이름 속 글자는 막지 않는다", PayFilter.shouldSend(A, "토스", "5,000원 결제", "HOTPOT"));
        assertEquals("토스\n4,500원 결제\n한빛상사", PayFilter.body("토스", "4,500원 결제", "한빛상사"));
    }

    @Test
    public void linkNeedsOneTimeNumber() throws Exception {
        assertFalse(Store.acceptLink(c, "", UID, KEY, TOKEN, TOKEN));
        String n = Store.newPair(c);
        assertFalse(Store.acceptLink(c, "다른번호", UID, KEY, TOKEN, TOKEN));
        assertFalse(Store.acceptLink(c, n, UID, KEY, "https://evil.example", TOKEN));
        assertTrue(Store.acceptLink(c, n, UID, KEY, TOKEN, TOKEN));
        assertFalse("한 번 쓴 번호는 다시 못 쓴다", Store.acceptLink(c, n, UID, KEY, TOKEN, TOKEN));
        assertEquals(TOKEN, Store.link(c, "pay"));
        assertFalse("열쇠가 그대로 적혀 있으면 안 된다", Store.prefs(c).getAll().toString().contains(TOKEN));
        String sealed = Store.seal("토스 4,500원 결제");
        assertFalse("보낼 글도 그대로 남지 않는다", sealed.contains("4,500"));
        assertEquals("토스 4,500원 결제", Store.open(sealed));
        assertEquals(null, Store.open("4,500원"));
        Store.newPair(c);
        Store.prefs(c).edit().putLong("pairAt", System.currentTimeMillis() - 11 * 60000).commit();
        assertFalse("10분이 지나면 못 쓴다", Store.acceptLink(c, Store.prefs(c).getString("pair", ""), UID, KEY, TOKEN, TOKEN));
    }

    @Test
    public void webPageLinksThePhone() throws Exception {
        String n = Store.newPair(c);
        sh("am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d myplanner://link?n=" + n + "&u=" + UID + "&w=" + KEY + "&p=" + TOKEN + "&s=" + TOKEN + " " + c.getPackageName());
        for (int i = 0; i < 20 && !Store.linked(c); i++) Thread.sleep(500);
        assertTrue(Store.linked(c));
        shot("setup-linked");
        sh("input keyevent KEYCODE_HOME");
    }

    @Test
    public void realNotificationReachesServer() throws Exception {
        assertTrue(Store.acceptLink(c, Store.newPair(c), UID, KEY, TOKEN, TOKEN));
        sh("cmd notification allow_listener " + c.getPackageName() + "/" + c.getPackageName() + ".PayListener");
        Thread.sleep(3000);
        sh("cmd notification post -t 오늘의혜택 ad 5,000원받기");
        Thread.sleep(5000);
        assertEquals("광고는 보내지 않아야 한다", "", Store.prefs(c).getString("last", ""));
        sh("cmd notification post -t 4,500원결제 pay 한빛상사");
        for (int i = 0; i < 60 && Store.prefs(c).getString("last", "").isEmpty(); i++) Thread.sleep(1000);
        assertEquals("연결이 끊겼어요. 다시 연결해 주세요", Store.prefs(c).getString("last", ""));
    }

    private JSONObject sample() throws Exception {
        LocalDate now = LocalDate.now();
        JSONArray todos = new JSONArray(), month = new JSONArray();
        String[] names = { "아침 스트레칭", "한빛상사 전화하기", "장보기", "책 30쪽 읽기", "빨래 널기", "가계부 확인" };
        for (int i = 0; i < names.length; i++) todos.put(Store.obj("id", "t" + i, "t", names[i], "at", i == 1 ? "14:00" : "", "done", i == 0));
        month.put(Store.obj("d", 1, "n", 2, "t", new JSONArray().put("📌 지어낸 일정").put("18:30 모임"))).put(Store.obj("d", 9, "n", 1, "wo", true, "t", new JSONArray().put("🧺 지어낸모임 약속")))
            .put(Store.obj("d", 14, "n", 5, "t", new JSONArray().put("🎂 생일").put("회의").put("저녁 약속"), "dd", "🎂"));
        for (int i = 24; i <= 28; i++) month.put(Store.obj("d", i, "n", 1, "t", new JSONArray().put("🏖️ 휴가")));
        String mon = now.toString().substring(0, 7);
        return Store.obj("date", now.toString(), "todos", todos, "mon", mon, "month", month, "months", Store.obj(now.plusMonths(1).toString().substring(0, 7), new JSONArray().put(Store.obj("d", 3, "n", 1, "t", new JSONArray().put("다음달 일정")))),
            "ddays", new JSONArray().put(Store.obj("t", "지어낸 생일", "e", "🎂", "n", 12)), "upcoming", new JSONArray().put(Store.obj("d", "7", "w", "목", "at", "18:30", "t", "18:30 지어낸 모임", "n", 3)),
            "spend", Store.obj("total", 2310000, "cats", new JSONArray().put(new JSONArray().put("식비").put("🍚").put(700000))),
            "living", Store.obj("left", -230000, "total", 1000000, "spent", 1230000, "perDay", 0, "daysLeft", 14), "workout", Store.obj("wDid", 2, "wTarget", 4, "mDone", 3, "done", true),
            "asset", Store.obj("net", 123450000, "debt", 0, "diff", 210000, "mix", new JSONArray().put(new JSONArray().put("현금").put(50000000)).put(new JSONArray().put("해외ETF").put(33000000)).put(new JSONArray().put("금").put(15000000)).put(new JSONArray().put("청약").put(13000000)).put(new JSONArray().put("펀드").put(12450000))),
            "hol", Store.obj(now.withDayOfMonth(1).toString(), Store.obj("n", "새해첫날", "h", 1)));
    }

    /** 커버 화면과 펼친 화면 크기로 위젯을 그려 본다 (그림은 시험이 끝난 뒤 눈으로 확인한다) */
    @Test
    public void widgetsDraw() throws Exception {
        JSONObject d = sample();
        Store.put(c, "link", Store.obj("uid", UID, "widget", KEY, "pay", TOKEN, "workout", TOKEN));
        Store.put(c, "data", d);
        int[][] all = { { Cute.ALL, 340, 540 }, { Cute.ALL, 430, 540 }, { Cute.ALL, 320, 430 }, { Cute.ALL, 380, 700 }, { Cute.ALL, 660, 430 }, { Cute.ALL, 250, 360 }, { Cute.MONTH, 340, 350 }, { Cute.MONTH, 660, 400 }, { Cute.MONTH, 200, 180 },
            { Cute.TODAY, 340, 160 }, { Cute.TODAY, 340, 330 }, { Cute.TODAY, 150, 150 }, { Cute.MONEY, 340, 90 }, { Cute.MONEY, 160, 150 } };
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            try {
                for (int[] z : all) {
                    View v = show(d, z, false);
                    Bitmap day = paint(v, z[1], z[2]), dark = paint(show(d, z, true), z[1], z[2]);
                    save(day, "w" + z[0] + "-" + z[1] + "x" + z[2]);
                    save(dark, "w" + z[0] + "-" + z[1] + "x" + z[2] + "-dark");
                    int p = day.getPixel(day.getWidth() / 2, 8), n = dark.getPixel(day.getWidth() / 2, 8);
                    assertTrue("밝은 모드는 밝고 어두운 모드는 어두워야 한다", Color.luminance(p) > .8f && Color.luminance(n) < .05f);
                    assertTrue("바탕이 살짝 비쳐야 한다", Color.alpha(p) > 200 && Color.alpha(p) < 250 && Color.alpha(n) > 200 && Color.alpha(n) < 250);
                    if (z[1] == 430) {   // 다섯 칸: 카드는 가운데, 양옆은 똑같이 빈다
                        int y = day.getHeight() / 3, W = day.getWidth(), a = 0, b = W - 1;
                        while (Color.alpha(day.getPixel(a, y)) == 0) a++;
                        while (Color.alpha(day.getPixel(b, y)) == 0) b--;
                        assertTrue("가운데여야 한다 " + a + " " + (W - 1 - b), a > 20 && Math.abs(a - (W - 1 - b)) <= 2);
                    }
                    ViewGroup taps = v.findViewById(R.id.taps);
                    if (z[0] != Cute.MONEY) assertTrue("누를 곳이 있어야 한다", taps.getChildCount() >= 2);
                    for (int i = 0; i < taps.getChildCount(); i++) {
                        View hit = taps.getChildAt(i).findViewById(R.id.hit);
                        assertTrue("누를 자리가 너무 작다: " + hit.getContentDescription(), hit.getWidth() > 30 && hit.getHeight() > 30 && hit.hasOnClickListeners());
                    }
                }
                View v = Widgets.view(c, d, Cute.ALL, 340, 540).apply(c, new AppWidgetHostView(c));
                String words = v.findViewById(R.id.picture).getContentDescription().toString();
                assertTrue(words, words.contains("오늘 할 일 1/6") && words.contains("23만 원 초과") && words.contains("총자산 1.23억 원"));
                Store.prefs(c).edit().putBoolean("hideMoney", true).commit();
                v = Widgets.view(c, d, Cute.ALL, 340, 540).apply(c, new AppWidgetHostView(c));
                words = v.findViewById(R.id.picture).getContentDescription().toString();
                assertFalse("가리면 금액이 없어야 한다", words.contains("만") || words.contains("억"));
                save(paint(v, 340, 540), "hidden");
                Store.prefs(c).edit().putBoolean("hideMoney", false).commit();
                Widgets.step(c, 1);
                assertEquals(1, Widgets.offset(c));
                save(paint(Widgets.view(c, d, Cute.MONTH, 340, 350).apply(c, new AppWidgetHostView(c)), 340, 350), "next-month");
                Widgets.step(c, -1);
                JSONObject old = new JSONObject(d.toString()).put("date", "2020-01-01");
                words = Widgets.view(c, old, Cute.TODAY, 340, 160).apply(c, new AppWidgetHostView(c)).findViewById(R.id.picture).getContentDescription().toString();
                assertFalse("어제 것을 오늘 것처럼 보이지 않는다", words.contains("1/6"));
            } catch (Exception e) { throw new AssertionError(e); }
        });
        Widgets.mark(c, "t2", true);
        assertTrue(Store.data(c).getJSONArray("todos").getJSONObject(2).getBoolean("done"));
        assertFalse("가짜 열쇠로는 체크되지 않는다", Widgets.send(c, Store.obj("op", "done", "id", "t2")));
        assertEquals("1.23억", Cute.manShort(123450000));
        assertEquals("1억 2,345만", Cute.man(123450000));
        assertEquals("3,000", Cute.man(-3000));
        assertEquals("모임", Cute.bare("🎉 18:30 모임"));
    }

    private View show(JSONObject d, int[] z, boolean dark) {
        Configuration k = new Configuration(c.getResources().getConfiguration());
        k.uiMode = k.uiMode & ~Configuration.UI_MODE_NIGHT_MASK | (dark ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        Context t = c.createConfigurationContext(k);
        return Widgets.view(c, d, z[0], z[1], z[2]).apply(t, new AppWidgetHostView(t));
    }

    private Bitmap paint(View v, int w, int h) {
        float s = c.getResources().getDisplayMetrics().density;
        int W = Math.round(w * s), H = Math.round(h * s);
        v.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(H, View.MeasureSpec.EXACTLY));
        v.layout(0, 0, W, H);
        Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        v.draw(new android.graphics.Canvas(b));
        return b;
    }

    private android.app.Notification shown(String tag) {
        for (android.service.notification.StatusBarNotification s : c.getSystemService(android.app.NotificationManager.class).getActiveNotifications())
            if (s.getTag() != null && s.getTag().startsWith(tag)) return s.getNotification();
        return null;
    }
    private boolean ringing() {
        for (android.media.AudioPlaybackConfiguration a : c.getSystemService(android.media.AudioManager.class).getActivePlaybackConfigurations())
            if (a.getAudioAttributes().getUsage() == android.media.AudioAttributes.USAGE_ALARM) return true;
        return false;
    }

    /** 예약한 시각에 진짜로 팝업이 뜨고, 폰이 진동 모드여도 알람 소리가 나는지 */
    @Test
    public void alarmRingsOnTime() throws Exception {
        sh("pm grant " + c.getPackageName() + " android.permission.POST_NOTIFICATIONS");
        sh("input keyevent KEYCODE_HOME");
        c.getSystemService(android.media.AudioManager.class).setRingerMode(android.media.AudioManager.RINGER_MODE_VIBRATE);
        Store.put(c, "link", Store.obj("uid", UID, "widget", KEY, "pay", TOKEN, "workout", TOKEN));
        java.time.ZonedDateTime at = java.time.ZonedDateTime.now(java.time.ZoneId.of("Asia/Seoul")).plusSeconds(75);
        String day = at.toLocalDate().toString(), clock = at.toLocalTime().toString().substring(0, 5);
        Store.put(c, "data", Store.obj("alerts", new JSONArray().put(Store.obj("on", day, "at", clock, "title", "한빛상사 전화하기", "note", "지어낸 메모", "id", "t1", "day", day))));
        Alarms.schedule(c);
        for (int i = 0; i < 100 && shown("todo") == null; i++) Thread.sleep(1000);
        android.app.Notification n = shown("todo");
        assertNotNull("시각이 되면 떠야 한다", n);
        long late = System.currentTimeMillis() - Alarms.time(Store.data(c).getJSONArray("alerts").getJSONObject(0));
        assertTrue("제때 울려야 한다: " + late, late >= 0 && late < 15000);
        assertEquals(Notice.LOUD, n.getChannelId());
        assertEquals(3, n.actions.length);
        boolean rang = false;
        for (int i = 0; i < 20 && !rang; i++) { rang = ringing(); Thread.sleep(250); }
        save(InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot(), "popup-alarm");
        assertTrue("진동 모드여도 알람 소리가 나야 한다", rang);
        n.actions[0].actionIntent.send();   // 끄기
        for (int i = 0; i < 20 && (shown("todo") != null || ringing()); i++) Thread.sleep(500);
        assertNull(shown("todo"));
        assertFalse("끄면 조용해야 한다", ringing());
        Thread.sleep(2000);
        Notice.result(c, Store.obj("notice", Store.obj("title", "💳 가계부에 기록했어요", "body", "한빛상사 4,500원")));
        Thread.sleep(1500);
        save(InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot(), "popup-pay");
        assertEquals(android.app.NotificationManager.IMPORTANCE_HIGH, c.getSystemService(android.app.NotificationManager.class).getNotificationChannel(Notice.RECORD).getImportance());
        assertNotNull(shown("r"));
        c.getSystemService(android.app.NotificationManager.class).cancelAll();
    }

    /** 권한이 없으면 조용히 넘어가고, 허용하면 진짜 헬스 커넥트를 오류 없이 읽는다 */
    @Test
    public void readsHealthConnect() throws Exception {
        assertEquals(0, Health.sync(c));
        Store.put(c, "link", Store.obj("uid", UID, "widget", KEY, "pay", TOKEN, "workout", TOKEN));
        for (String p : Health.PERMISSIONS) sh("pm grant " + c.getPackageName() + " " + p);
        assertTrue(Health.allowed(c));
        assertEquals(0, Health.sync(c));
        assertTrue("읽기 오류가 없어야 한다", Store.prefs(c).getString("health", "").startsWith("헬스 커넥트에 기록이 없어요"));
    }

    @Test
    public void screensOpen() throws Exception {
        c.startActivity(new Intent(c, SetupActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        shot("setup");
        android.graphics.drawable.Drawable icon = c.getPackageManager().getApplicationIcon(c.getPackageName());
        Bitmap b = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888);
        icon.setBounds(0, 0, 300, 300);
        icon.draw(new android.graphics.Canvas(b));
        save(b, "icon");
        Store.put(c, "link", Store.obj("uid", UID, "widget", KEY, "pay", TOKEN, "workout", TOKEN));
        c.startActivity(new Intent(c, AddActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        shot("add");
        sh("input keyevent KEYCODE_HOME");
        c.startActivity(HomeActivity.planner(c, ""));
        Thread.sleep(15000);
        shot("planner");
        sh("input keyevent KEYCODE_HOME");
    }
}
