package com.qorwl503.myplanner;

import android.content.Context;
import android.net.Uri;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Scanner;
import org.json.JSONException;
import org.json.JSONObject;

/** MyPlanner 서버하고만 이야기한다. 주소는 여기 적힌 하나뿐이다. */
final class Api {
    static final String HOST = "https://myplanner-push.qorwl503.workers.dev";

    static final class Reply {
        final int code; final JSONObject body;
        Reply(int code, JSONObject body) { this.code = code; this.body = body; }
        boolean ok() { return code == 200; }
        /** 잠시 뒤 다시 보내면 될 수 있는 실패 */
        boolean later() { return code == 429 || code >= 500; }
    }

    private Api() {}

    static Reply relay(String path, String token, JSONObject body) throws IOException { return call(path, token, body); }

    static Reply widget(Context c, String path, JSONObject body) throws IOException {
        return call(path + "?uid=" + Uri.encode(Store.link(c, "uid")) + "&key=" + Uri.encode(Store.link(c, "widget")), null, body);
    }

    private static Reply call(String path, String token, JSONObject body) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(HOST + path).openConnection();
        try {
            h.setConnectTimeout(15000);
            h.setReadTimeout(25000);
            h.setInstanceFollowRedirects(false);
            h.setUseCaches(false);
            if (token != null) h.setRequestProperty("X-Relay-Token", token);
            if (body != null) {
                h.setRequestMethod("POST");
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                try (OutputStream o = h.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int code = h.getResponseCode();
            InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream();
            String s = "";
            if (in != null) try (Scanner r = new Scanner(in, "UTF-8").useDelimiter("\\A")) { if (r.hasNext()) s = r.next(); }
            JSONObject d;
            try { d = new JSONObject(s); } catch (JSONException e) { d = new JSONObject(); }
            return new Reply(code, d);
        } finally {
            h.disconnect();
        }
    }
}
