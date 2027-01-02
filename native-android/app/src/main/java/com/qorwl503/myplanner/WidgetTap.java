package com.qorwl503.myplanner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 위젯의 ◀ ▶ 는 달을 넘긴다. 할 일을 누르면 화면을 먼저 바꾸고 서버에 알린다. 실패하면 되돌린다. */
public class WidgetTap extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        int step = i.getIntExtra("step", 0);
        if (step != 0) { Widgets.step(c, step); return; }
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
