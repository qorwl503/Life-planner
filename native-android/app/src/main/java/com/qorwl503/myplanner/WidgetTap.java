package com.qorwl503.myplanner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 할 일 위젯의 줄을 눌렀을 때: 화면을 먼저 바꾸고 서버에 알린다. 실패하면 되돌린다. */
public class WidgetTap extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String id = i.getStringExtra("id");
        boolean done = i.getBooleanExtra("done", false);
        if (id == null) return;
        PendingResult r = goAsync();
        Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                Widgets.mark(app, id, done);
                if (!Widgets.send(app, Store.obj("op", done ? "done" : "undo", "id", id))) Widgets.mark(app, id, !done);
            } finally { r.finish(); }
        }).start();
    }
}
