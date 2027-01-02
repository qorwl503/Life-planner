package com.qorwl503.myplanner;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.DistanceRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.ExerciseSessionType;
import android.health.connect.datatypes.TotalCaloriesBurnedRecord;
import android.health.connect.datatypes.units.Energy;
import android.health.connect.datatypes.units.Length;
import android.os.Build;
import android.os.OutcomeReceiver;
import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/** 갤럭시 워치 → 삼성 헬스 → 헬스 커넥트에 적힌 운동을 읽어 새것만 보낸다. 읽기만 한다. */
final class Health {
    static final String READ = "android.permission.health.READ_EXERCISE", BACK = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    static final String[] PERMISSIONS = { READ, "android.permission.health.READ_DISTANCE", "android.permission.health.READ_ACTIVE_CALORIES_BURNED", "android.permission.health.READ_TOTAL_CALORIES_BURNED", BACK };

    private Health() {}

    static boolean supported() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE; }
    static boolean has(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    static boolean allowed(Context c) { return supported() && has(c, READ); }

    /** 새로 보낸 운동 수. 서버가 잠시 안 되면 IOException */
    static int sync(Context c) throws IOException {
        if (Build.VERSION.SDK_INT < 34 || !allowed(c) || Store.link(c, "workout").isEmpty()) return 0;
        Set<String> sent = new HashSet<>(Store.prefs(c).getStringSet("sent", new HashSet<>()));
        JSONArray rows;
        try {
            rows = Api34.read(c, sent);
        } catch (Exception e) {
            Store.note(c, "health", "헬스 커넥트를 읽지 못했어요");
            return 0;
        }
        if (rows.length() == 0) return 0;
        Api.Reply r = Api.relay("/relay/workout?ev=health", Store.link(c, "workout"), Store.obj("sessions", rows));
        if (r.later()) throw new IOException("later");
        if (!r.ok()) {
            Store.note(c, "health", r.code == 401 ? "연결이 끊겼어요. 다시 연결해 주세요" : "서버가 받지 못했어요 (" + r.code + ")");
            return 0;
        }
        // 서버가 '처리했다'고 답한 것만 기억한다. 나머지는 다음에 다시 보낸다
        JSONArray done = r.body.optJSONArray("done");
        for (int i = 0; done != null && i < done.length(); i++) sent.add(done.optString(i));
        if (sent.size() > 400) sent = new HashSet<>(ids(rows));
        Store.prefs(c).edit().putStringSet("sent", sent).apply();
        int added = r.body.optInt("added");
        Store.note(c, "health", added > 0 ? "운동 " + added + "건을 기록했어요" : "새 운동이 없어요");
        return added;
    }

    private static Set<String> ids(JSONArray rows) {
        Set<String> s = new HashSet<>();
        for (int i = 0; i < rows.length(); i++) s.add(rows.optJSONObject(i).optString("id"));
        return s;
    }

    /** 안드로이드 14부터 폰에 들어 있는 헬스 커넥트 */
    @RequiresApi(34)
    private static final class Api34 {
        static final Set<Integer> WALK = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_WALKING)),
            RUN = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING, ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING_TREADMILL)),
            BIKE = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING, ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING_STATIONARY)),
            SWIM = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_POOL, ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_OPEN_WATER)),
            GYM = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_STRENGTH_TRAINING, ExerciseSessionType.EXERCISE_SESSION_TYPE_WEIGHTLIFTING, ExerciseSessionType.EXERCISE_SESSION_TYPE_CALISTHENICS)),
            YOGA = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_YOGA, ExerciseSessionType.EXERCISE_SESSION_TYPE_PILATES)),
            CARDIO = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_ELLIPTICAL, ExerciseSessionType.EXERCISE_SESSION_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING,
                ExerciseSessionType.EXERCISE_SESSION_TYPE_ROWING, ExerciseSessionType.EXERCISE_SESSION_TYPE_ROWING_MACHINE, ExerciseSessionType.EXERCISE_SESSION_TYPE_STAIR_CLIMBING,
                ExerciseSessionType.EXERCISE_SESSION_TYPE_STAIR_CLIMBING_MACHINE, ExerciseSessionType.EXERCISE_SESSION_TYPE_DANCING, ExerciseSessionType.EXERCISE_SESSION_TYPE_BOXING)),
            BALL = new HashSet<>(Arrays.asList(ExerciseSessionType.EXERCISE_SESSION_TYPE_BADMINTON, ExerciseSessionType.EXERCISE_SESSION_TYPE_BASKETBALL, ExerciseSessionType.EXERCISE_SESSION_TYPE_SOCCER,
                ExerciseSessionType.EXERCISE_SESSION_TYPE_TENNIS, ExerciseSessionType.EXERCISE_SESSION_TYPE_TABLE_TENNIS, ExerciseSessionType.EXERCISE_SESSION_TYPE_GOLF,
                ExerciseSessionType.EXERCISE_SESSION_TYPE_VOLLEYBALL, ExerciseSessionType.EXERCISE_SESSION_TYPE_BASEBALL, ExerciseSessionType.EXERCISE_SESSION_TYPE_SQUASH));

        /** 모르는 종목은 '기타' — 앱이 무슨 운동이었는지 묻는다 */
        static String sport(int t) {
            if (WALK.contains(t)) return "걷기";
            if (RUN.contains(t)) return "러닝";
            if (BIKE.contains(t)) return "자전거";
            if (SWIM.contains(t)) return "수영";
            if (t == ExerciseSessionType.EXERCISE_SESSION_TYPE_HIKING) return "등산";
            if (GYM.contains(t)) return "근력";
            if (YOGA.contains(t)) return "요가";
            if (t == ExerciseSessionType.EXERCISE_SESSION_TYPE_STRETCHING) return "스트레칭";
            if (CARDIO.contains(t)) return "유산소";
            return BALL.contains(t) ? "구기" : "기타";
        }

        static JSONArray read(Context c, Set<String> sent) throws Exception {
            HealthConnectManager m = c.getSystemService(HealthConnectManager.class);
            Instant now = Instant.now();
            CompletableFuture<ReadRecordsResponse<ExerciseSessionRecord>> f = new CompletableFuture<>();
            m.readRecords(new ReadRecordsRequestUsingFilters.Builder<>(ExerciseSessionRecord.class)
                .setTimeRangeFilter(new TimeInstantRangeFilter.Builder().setStartTime(now.minus(14, ChronoUnit.DAYS)).setEndTime(now).build())
                .setAscending(true).build(), Runnable::run, into(f));
            JSONArray out = new JSONArray();
            for (ExerciseSessionRecord r : f.get(20, TimeUnit.SECONDS).getRecords()) {
                String id = r.getMetadata().getId();
                long ms = r.getEndTime().toEpochMilli() - r.getStartTime().toEpochMilli();
                if (sent.contains(id) || ms < 60000 || out.length() >= 20) continue;
                TimeInstantRangeFilter span = new TimeInstantRangeFilter.Builder().setStartTime(r.getStartTime()).setEndTime(r.getEndTime()).build();
                Energy e = has(c, PERMISSIONS[2]) ? total(m, span, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL) : null;
                if (e == null && has(c, PERMISSIONS[3])) e = total(m, span, TotalCaloriesBurnedRecord.ENERGY_TOTAL);
                Length d = has(c, PERMISSIONS[1]) ? total(m, span, DistanceRecord.DISTANCE_TOTAL) : null;
                out.put(new JSONObject().put("id", id).put("sport", sport(r.getExerciseType())).put("from", r.getStartTime().toEpochMilli()).put("to", r.getEndTime().toEpochMilli())
                    .put("kcal", e == null ? 0 : Math.round(e.getInCalories() / 1000)).put("meters", d == null ? 0 : Math.round(d.getInMeters())));
            }
            return out;
        }

        private static <T> T total(HealthConnectManager m, TimeInstantRangeFilter span, AggregationType<T> type) {
            try {
                CompletableFuture<AggregateRecordsResponse<T>> f = new CompletableFuture<>();
                m.aggregate(new AggregateRecordsRequest.Builder<T>(span).addAggregationType(type).build(), Runnable::run, into(f));
                return f.get(10, TimeUnit.SECONDS).get(type);
            } catch (Exception e) {
                return null;   // 칼로리·거리를 못 읽어도 운동 시간은 적는다
            }
        }

        private static <T> OutcomeReceiver<T, HealthConnectException> into(CompletableFuture<T> f) {
            return new OutcomeReceiver<>() {
                @Override public void onResult(T r) { f.complete(r); }
                @Override public void onError(@NonNull HealthConnectException e) { f.completeExceptionally(e); }
            };
        }
    }
}
