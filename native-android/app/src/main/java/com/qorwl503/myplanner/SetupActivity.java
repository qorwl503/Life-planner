package com.qorwl503.myplanner;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.format.DateUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.app.NotificationManagerCompat;

/** 처음 한 번 누르는 화면: 연결 → 알림 읽기 → 운동 → 위젯. 허용은 사용자가 직접 누른다. */
public class SetupActivity extends Activity {
    private LinearLayout box;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        ScrollView s = new ScrollView(this);
        LinearLayout center = new LinearLayout(this);
        center.setGravity(Gravity.CENTER_HORIZONTAL);
        // 폴드를 펼쳤을 때 글줄이 너무 길어지지 않게
        center.addView(box, new LinearLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels, dp(560)), -2));
        s.addView(center, new ScrollView.LayoutParams(-1, -2));
        s.setOnApplyWindowInsetsListener((v, i) -> {
            android.graphics.Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(s);
    }

    @Override
    protected void onResume() { super.onResume(); draw(); }

    private void draw() {
        box.removeAllViews();
        int p = dp(18);
        box.setPadding(p, p, p, p);
        boolean linked = Store.linked(this);
        box.addView(text("MyPlanner 연결", 22, R.color.ink, true));
        box.addView(text(linked ? "필요한 것만 켜 두면 돼요. 언제든 바꿀 수 있어요." : "1번부터 차례로 한 번만 눌러 주세요.", 14, R.color.soft, false));

        step(linked, "1. 내 계정 연결", linked ? "연결돼 있어요" : "플래너가 열리면 로그인하고 [이 폰 연결하기]를 눌러 주세요", linked ? "다시 연결" : "연결", v ->
            startActivity(HomeActivity.planner(this, "#android-pair=" + Store.newPair(this))));

        boolean reads = NotificationManagerCompat.getEnabledListenerPackages(this).contains(getPackageName());
        step(reads, "2. 결제 알림 읽기", "카드·은행·증권 알림을 가계부와 자산에 적어요.\n대화, 인증번호, 다른 앱 알림은 폰 밖으로 나가지 않아요." + last("last"), reads ? "설정" : "허용", v -> {
            if (reads) { openListener(); return; }
            new AlertDialog.Builder(this).setTitle("결제 알림 읽기")
                .setMessage("다음 화면에서 MyPlanner를 켜 주세요.\n\n'제한된 설정'이라며 안 켜지면 [앱 정보]를 누르고, 오른쪽 위 ⋮ → '제한된 설정 허용'을 누른 뒤 다시 켜 주세요.")
                .setPositiveButton("설정 열기", (d, w) -> openListener()).setNeutralButton("앱 정보", (d, w) -> openInfo()).show();
        });

        boolean alerts = Notice.on(this);
        step(alerts, "3. 팝업과 할 일 알람", "결제·운동·수면을 적으면 팝업으로 알려주고, 할 일은 그 시각에 울려요", alerts ? "시험" : "허용", v -> {
            if (!alerts && Build.VERSION.SDK_INT >= 33 && !Store.prefs(this).getBoolean("askedAlerts", false)) {
                Store.prefs(this).edit().putBoolean("askedAlerts", true).apply();
                requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
            } else if (!alerts) open(Notice.settings(this));
            else Alarms.ring(this, "test", Store.obj("at", new java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).format(new java.util.Date()), "title", "팝업 시험", "note", "이렇게 떠요. 안 내려오면 알림 설정에서 팝업을 켜 주세요"), Alarms.loud(this));
        });
        if (alerts) {
            box.addView(check("할 일 시각에 알람 소리로 울리기 (진동·무음이어도)", "loud", true, () -> {}));
            TextView more = text("알림 소리·팝업 설정 ›", 14, R.color.soft, false);
            more.setMinHeight(dp(44));
            more.setGravity(Gravity.CENTER_VERTICAL);
            more.setPadding(dp(16), 0, 0, 0);
            more.setOnClickListener(v -> open(Notice.settings(this)));
            box.addView(more);
        }

        boolean health = Health.allowed(this), back = health && Health.has(this, Health.BACK), sleep = health && Health.has(this, Health.SLEEP), all = back && sleep;
        step(all, "4. 갤럭시 워치 운동·수면", !Health.supported() ? "안드로이드 14부터 쓸 수 있어요"
            : health && !back ? "'백그라운드 접근'도 허용해야 앱을 안 열어도 적혀요"
            : health && !sleep ? "'수면'도 허용하면 수면 시간이 저절로 적혀요" + last("health")
            : "먼저 삼성 헬스 → ⋮ → 설정 → 헬스 커넥트에서 운동과 수면 쓰기를 켜 주세요" + last("health"), all ? "지금 읽기" : "허용", v -> {
            if (!Health.supported()) return;
            if (all) { SyncWorker.now(this); Toast.makeText(this, "새 운동과 수면을 찾고 있어요", Toast.LENGTH_SHORT).show(); box.postDelayed(this::draw, 6000); }
            else requestPermissions(Health.PERMISSIONS, 2);
        });

        step(false, "5. 홈 화면 위젯", "한 장에 다 보거나, 달력과 오늘로 나눠 놓을 수 있어요", "추가", v -> new AlertDialog.Builder(this).setTitle("어떤 위젯을 놓을까요?")
            .setItems(new String[] { "한눈에 — 달력과 오늘을 한 장에", "달력", "오늘 — 할 일·생활비·자산", "생활비·자산" }, (d, i) -> pin(new Class<?>[] { AllWidget.class, CalendarWidget.class, TodoWidget.class, MoneyWidget.class }[i])).show());

        box.addView(check("위젯에서 금액 가리기", "hideMoney", false, () -> Widgets.draw(this)));

        Button go = new Button(this);
        go.setText("플래너 열기");
        go.setTextColor(getColor(R.color.card));
        go.setBackgroundResource(R.drawable.bg_button);
        go.setOnClickListener(v -> { Store.prefs(this).edit().putBoolean("seen", true).commit(); startActivity(HomeActivity.planner(this, "")); });
        box.addView(go, params(dp(52), dp(8)));
        if (linked) {
            TextView off = text("이 폰 연결 끊기", 14, R.color.soft, false);
            off.setGravity(Gravity.CENTER);
            off.setMinHeight(dp(48));
            off.setOnClickListener(v -> new AlertDialog.Builder(this).setTitle("이 폰 연결을 끊을까요?").setMessage("자동 기록과 위젯이 멈춰요. 플래너에 적힌 내용은 그대로예요.")
                .setPositiveButton("끊기", (d, w) -> { Store.unlink(this); Widgets.draw(this); draw(); }).setNegativeButton("취소", null).show());
            box.addView(off);
        }
    }

    private CheckBox check(String label, String key, boolean first, Runnable then) {
        CheckBox k = new CheckBox(this);
        k.setText(label);
        k.setTextColor(getColor(R.color.ink));
        k.setMinHeight(dp(48));
        k.setChecked(Store.prefs(this).getBoolean(key, first));
        k.setOnCheckedChangeListener((v, on) -> { Store.prefs(this).edit().putBoolean(key, on).commit(); then.run(); });
        return k;
    }

    private String last(String slot) {
        long at = Store.prefs(this).getLong(slot + "At", 0);
        return at == 0 ? "" : "\n최근: " + Store.prefs(this).getString(slot, "") + " · " + DateUtils.getRelativeTimeSpanString(at);
    }

    private void step(boolean done, String title, String sub, String label, View.OnClickListener tap) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundResource(R.drawable.bg_card);
        row.setPadding(dp(16), dp(12), dp(10), dp(12));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.addView(text((done ? "✅ " : "") + title, 16, R.color.ink, true));
        words.addView(text(sub, 13, R.color.soft, false));
        row.addView(words, new LinearLayout.LayoutParams(0, -2, 1));
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(label);
        b.setTextColor(getColor(R.color.accent));
        b.setContentDescription(title + " " + label);
        b.setOnClickListener(tap);
        row.addView(b);
        box.addView(row, params(-2, dp(12)));
    }

    private LinearLayout.LayoutParams params(int h, int top) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1, h);
        l.topMargin = top;
        return l;
    }
    private TextView text(String s, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(getColor(color));
        t.setLineSpacing(0, 1.2f);
        if (bold) t.setTypeface(null, android.graphics.Typeface.BOLD);
        return t;
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private void pin(Class<?> w) {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(this, w), null, null))
            Toast.makeText(this, "홈 화면을 길게 눌러 위젯 → MyPlanner에서 골라 주세요", Toast.LENGTH_LONG).show();
    }
    private void openListener() {
        open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(this, PayListener.class).flattenToString()));
    }
    private void openInfo() { open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); }
    private void open(Intent i) {
        try { startActivity(i); } catch (ActivityNotFoundException e) { Toast.makeText(this, "설정 화면을 열지 못했어요", Toast.LENGTH_LONG).show(); }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] got) {
        if (code == 2) {
            if (Health.allowed(this)) SyncWorker.now(this);
            else if (got.length > 0) Toast.makeText(this, "허용 화면이 안 뜨면 설정 → 보안 및 개인정보 보호 → 헬스 커넥트에서 켜 주세요", Toast.LENGTH_LONG).show();
        }
        draw();
    }
}
