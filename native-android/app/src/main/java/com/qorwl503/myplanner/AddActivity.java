package com.qorwl503.myplanner;

import android.app.Activity;
import android.content.Context;
import android.os.Bundle;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONObject;

/** 위젯의 ＋ 와 앱 아이콘 길게 누르기: 플래너를 열지 않고 오늘 할 일을 넣는다. */
public class AddActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!Store.linked(this)) { startActivity(new android.content.Intent(this, SetupActivity.class)); finish(); return; }
        int p = Math.round(20 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(p, p, p, p);
        TextView t = new TextView(this);
        t.setText("오늘 할 일 추가");
        t.setTextSize(18);
        t.setTextColor(getColor(R.color.ink));
        EditText e = new EditText(this);
        e.setHint("무엇을 할까요?");
        e.setSingleLine();
        e.setFilters(new android.text.InputFilter[] { new android.text.InputFilter.LengthFilter(60) });
        e.setImeOptions(EditorInfo.IME_ACTION_DONE);
        Button b = new Button(this);
        b.setText("추가");
        b.setTextColor(getColor(R.color.card));
        b.setBackgroundResource(R.drawable.bg_button);
        box.addView(t);
        box.addView(e);
        box.addView(b);
        setContentView(box);
        e.requestFocus();
        b.setOnClickListener(v -> save(e, b));
        e.setOnEditorActionListener((v, a, k) -> { if (a == EditorInfo.IME_ACTION_DONE) save(e, b); return true; });
    }

    private void save(EditText e, Button b) {
        String s = e.getText().toString().trim();
        if (s.isEmpty() || !b.isEnabled()) return;
        b.setEnabled(false);
        Context c = getApplicationContext();
        JSONObject body = Store.obj("op", "add", "text", s);
        new Thread(() -> {
            boolean ok = Widgets.send(c, body);
            runOnUiThread(() -> {
                if (ok) { Toast.makeText(c, "추가했어요", Toast.LENGTH_SHORT).show(); finish(); }
                else { b.setEnabled(true); Toast.makeText(c, "저장하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요", Toast.LENGTH_LONG).show(); }
            });
        }).start();
    }
}
