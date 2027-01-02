package com.qorwl503.myplanner;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/** 고른 결제 알림을 서버로 보낸다. 인터넷이 끊겨 있으면 폰이 연결될 때 다시 부른다. */
public class PaySender extends Worker {
    public PaySender(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        String token = Store.link(c, "pay"), text = Store.open(getInputData().getString("sealed"));
        if (token.isEmpty() || text == null) return Result.failure();
        // 늦게 보내면 서버가 오늘 결제로 적으므로 알림이 온 날짜를 붙인다
        SimpleDateFormat day = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String when = day.format(new Date(getInputData().getLong("at", System.currentTimeMillis())));
        if (!when.equals(day.format(new Date()))) text += "\n" + when;
        try {
            Api.Reply r = Api.relay("/relay/expense", token, Store.obj("src", "noti", "text", text, "native", Notice.on(c) ? 1 : 0));
            if (r.ok()) {
                Store.note(c, "last", message(r.body));
                Notice.result(c, r.body);
                SyncWorker.now(c);   // 위젯의 남은 생활비도 바로 바뀌게
                return Result.success();
            }
            if (!r.later()) {
                Store.note(c, "last", r.code == 401 ? "연결이 끊겼어요. 다시 연결해 주세요" : "서버가 받지 못했어요 (" + r.code + ")");
                failed(c);
                return Result.failure();
            }
        } catch (IOException e) {
            // 아래에서 다시 시도
        }
        if (getRunAttemptCount() < 8) return Result.retry();
        Store.note(c, "last", "서버에 보내지 못한 결제가 있어요");
        failed(c);
        return Result.failure();
    }

    private static void failed(Context c) { Notice.show(c, Notice.RECORD, "pay-failed", "⚠️ 결제를 기록하지 못했어요", "가계부에 직접 적어 주세요. 계속 이러면 앱에서 다시 연결해 주세요", ""); }

    static String message(JSONObject d) {
        if (!d.optString("skipped").isEmpty()) return "기록하지 않음: " + d.optString("skipped");
        if (!d.optBoolean("recorded")) return "앱을 열면 확인해요";
        String r = String.valueOf(d.optJSONArray("results"));
        if (r.contains("\"failed\"")) return "일부를 기록하지 못했어요";
        if (r.contains("\"pending\"")) return "앱에서 승인하면 기록돼요";
        return r.contains("\"duplicate\"") && !r.contains("\"added\"") ? "이미 기록된 결제예요" : "기록했어요";
    }
}
