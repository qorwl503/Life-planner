package com.qorwl503.myplanner;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONObject;

/** 연결 열쇠와 위젯 내용을 폰의 보안 저장소 열쇠로 암호화해서 둔다. 열쇠는 비밀번호와 같다. */
final class Store {
    private static final String KEY = "myplanner.store";
    private static final long PAIR_MS = 10 * 60 * 1000;

    private Store() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("app", Context.MODE_PRIVATE); }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        SecretKey k = (SecretKey) ks.getKey(KEY, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }

    static synchronized String seal(String value) throws Exception {
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, key());
        byte[] body = x.doFinal(value.getBytes(StandardCharsets.UTF_8)), iv = x.getIV();
        byte[] all = Arrays.copyOf(iv, iv.length + body.length);
        System.arraycopy(body, 0, all, iv.length, body.length);
        return Base64.encodeToString(all, Base64.NO_WRAP);
    }

    /** 풀지 못하면 null */
    static synchronized String open(String s) {
        if (s == null) return null;
        try {
            byte[] all = Base64.decode(s, Base64.NO_WRAP);
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, 12));
            return new String(x.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    static void put(Context c, String name, JSONObject value) throws Exception { prefs(c).edit().putString(name, seal(value.toString())).commit(); }

    static JSONObject get(Context c, String name) {
        String s = open(prefs(c).getString(name, null));
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    /** 연결 정보: uid, widget, pay, workout. 없으면 빈 글자 */
    static String link(Context c, String what) {
        JSONObject o = get(c, "link");
        return o == null ? "" : o.optString(what);
    }
    static boolean linked(Context c) { return !link(c, "pay").isEmpty(); }

    /** 연결은 이 앱이 만든 일회용 번호로만 받는다 — 다른 사이트가 자기 계정으로 몰래 연결하지 못하게 */
    static String newPair(Context c) {
        byte[] b = new byte[16];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        prefs(c).edit().putString("pair", s.toString()).putLong("pairAt", System.currentTimeMillis()).commit();
        return s.toString();
    }

    static boolean acceptLink(Context c, String pair, String uid, String widget, String pay, String workout) {
        String want = prefs(c).getString("pair", "");
        long age = System.currentTimeMillis() - prefs(c).getLong("pairAt", 0);
        if (want.isEmpty() || !want.equals(pair) || age < 0 || age > PAIR_MS) return false;
        if (!ok(uid, "[A-Za-z0-9_-]{8,128}") || !ok(widget, "[A-Za-z0-9_-]{16,128}") || !ok(pay, "[0-9a-f]{40,128}") || !ok(workout, "[0-9a-f]{40,128}")) return false;
        try {
            put(c, "link", new JSONObject().put("uid", uid).put("widget", widget).put("pay", pay).put("workout", workout));
        } catch (Exception e) {
            return false;
        }
        prefs(c).edit().remove("pair").remove("pairAt").remove("data").remove("sent").remove("last").remove("lastAt").remove("health").remove("healthAt").commit();
        return true;
    }
    private static boolean ok(String s, String re) { return s != null && s.matches(re); }

    /** 아직 못 보낸 결제 알림도 함께 버린다 */
    static void unlink(Context c) {
        androidx.work.WorkManager.getInstance(c).cancelAllWork();
        prefs(c).edit().clear().commit();
    }

    /** 화면에 보여 줄 마지막 결과. 결제·운동 내용은 남기지 않는다. */
    static void note(Context c, String slot, String result) {
        prefs(c).edit().putString(slot, result).putLong(slot + "At", System.currentTimeMillis()).apply();
    }

    static JSONObject data(Context c) {
        JSONObject d = get(c, "data");
        return d == null ? new JSONObject() : d;
    }

    static JSONObject obj(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (JSONException e) { throw new IllegalArgumentException(e); }
        return o;
    }
}
