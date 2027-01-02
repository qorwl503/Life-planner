package com.qorwl503.myplanner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

public class CalendarWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) Widgets.draw(c, m, CalendarWidget.class, id);
        SyncWorker.schedule(c);
        SyncWorker.now(c);
    }
    /** 크기를 바꾸거나 폴드를 펼쳤을 때 */
    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { Widgets.draw(c, m, CalendarWidget.class, id); }
}
