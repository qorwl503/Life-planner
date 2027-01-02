package com.qorwl503.myplanner;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** 앱 아이콘. 처음 한 번은 연결 화면을, 그다음부터는 바로 플래너를 연다. */
public class HomeActivity extends Activity {
    static final String SITE = "https://myplanner.pages.dev/";

    static Intent planner(Context c, String tail) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + tail), c, LauncherActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        boolean seen = Store.prefs(this).getBoolean("seen", false);
        if (Store.linked(this)) SyncWorker.now(this);   // 앱을 열 때 방금 끝난 운동도 바로
        startActivity(seen ? planner(this, "") : new Intent(this, SetupActivity.class));
        finish();
    }
}
