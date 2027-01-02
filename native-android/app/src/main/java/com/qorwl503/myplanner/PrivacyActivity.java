package com.qorwl503.myplanner;

import android.app.Activity;
import android.os.Bundle;

public class PrivacyActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        startActivity(HomeActivity.planner(this, "privacy.html"));
        finish();
    }
}
