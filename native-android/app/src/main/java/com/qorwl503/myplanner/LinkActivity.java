package com.qorwl503.myplanner;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/** 플래너 화면이 부르는 곳: link(연결) · setup(설정 화면 열기) */
public class LinkActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Uri u = getIntent().getData();
        if (u != null && "link".equals(u.getHost())) {
            boolean ok = Store.acceptLink(this, u.getQueryParameter("n"), u.getQueryParameter("u"), u.getQueryParameter("w"), u.getQueryParameter("p"), u.getQueryParameter("s"));
            if (ok) { SyncWorker.schedule(this); SyncWorker.now(this); }
            Toast.makeText(this, ok ? "연결했어요" : "연결 시간이 지났어요. 아래 [연결]을 다시 눌러 주세요", Toast.LENGTH_LONG).show();
        }
        startActivity(new Intent(this, SetupActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
