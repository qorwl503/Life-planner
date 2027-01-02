package com.qorwl503.myplanner;

import android.app.Notification;
import android.app.NotificationManager;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** 플래너 웹 알림(아침 정리·목표가 등)도 팝업으로 내려오게 한다. 라이브러리는 소리만 나는 단계로 띄운다. */
public class WebNotice extends DelegationService {
    @Override
    public boolean onNotifyNotificationWithChannel(String tag, int id, Notification n, String channel) {
        if (!Notice.on(this)) return false;
        Notice.channels(this);
        getSystemService(NotificationManager.class).notify(tag, id, Notification.Builder.recoverBuilder(this, n).setChannelId(Notice.WEB).build());
        return true;
    }
}
