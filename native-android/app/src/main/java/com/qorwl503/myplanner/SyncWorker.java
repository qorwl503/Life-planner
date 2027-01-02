package com.qorwl503.myplanner;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.IOException;
import java.util.concurrent.TimeUnit;

/** 15분마다(안드로이드가 허용하는 가장 짧은 간격) 워치 운동을 보내고 위젯을 새로 그린다. */
public class SyncWorker extends Worker {
    public SyncWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    private static Constraints online() { return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build(); }

    static void schedule(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.UPDATE,
            new PeriodicWorkRequest.Builder(SyncWorker.class, 15, TimeUnit.MINUTES).setConstraints(online()).build());
    }
    static void now(Context c) {
        WorkManager.getInstance(c).enqueueUniqueWork("sync-now", ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(SyncWorker.class).setConstraints(online()).build());
    }

    /** 삼성 헬스가 기록을 넘길 틈을 주고 읽는다. 알림이 잇따라도 예약은 겹치지 않는다 */
    static void soon(Context c) {
        for (int sec : new int[] { 10, 60, 180 }) WorkManager.getInstance(c).enqueueUniqueWork("sync-soon" + sec, ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(SyncWorker.class).setInitialDelay(sec, TimeUnit.SECONDS).setConstraints(online()).build());
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        if (!Store.linked(c)) return Result.success();
        boolean again = false;
        try { synchronized (SyncWorker.class) { Health.sync(c); } }   // 겹쳐 돌면 같은 운동을 두 번 알린다
        catch (IOException e) { again = true; }
        try { Widgets.fetch(c); } catch (IOException e) { again = true; }
        Widgets.draw(c);
        return again && getRunAttemptCount() < 3 ? Result.retry() : Result.success();
    }
}
