package app.notchatx.com;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.webkit.CookieManager;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class CallActionReceiver extends BroadcastReceiver {
    static final String ACTION_DECLINE = "app.notchatx.com.ACTION_CALL_DECLINE";
    static final String ACTION_ANSWER = "app.notchatx.com.ACTION_CALL_ANSWER";

    @Override public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        String callId = intent.getStringExtra(Notifications.CALL_ID);
        String roomId = intent.getStringExtra(Notifications.ROOM);
        String accountId = intent.getStringExtra(Notifications.ACCOUNT);
        if (ACTION_DECLINE.equals(action)) {
            handleDecline(context.getApplicationContext(), callId);
        } else if (ACTION_ANSWER.equals(action)) {
            handleAnswer(context.getApplicationContext(), callId, roomId, accountId);
        }
    }

    static void handleDecline(Context context, String callId) {
        try { context.stopService(new Intent(context, IncomingCallService.class)); } catch (Throwable ignored) {}
        Intent dismiss = new Intent(IncomingCallService.ACTION_DISMISS).setPackage(context.getPackageName());
        if (callId != null) dismiss.putExtra(Notifications.CALL_ID, callId);
        context.sendBroadcast(dismiss);

        if (callId == null || callId.isEmpty()) return;
        final String cleanCallId = callId;
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String cookies = CookieManager.getInstance().getCookie(BuildConfig.SERVER);
                if (cookies == null || cookies.isEmpty()) return;
                String payload = new JSONObject().put("action", "end").put("id", cleanCallId).toString();
                String dpop = new HardwareKeyAuth(context).signProofForBody("POST", "/api/calls", payload);

                conn = (HttpURLConnection) new URL(BuildConfig.SERVER + "/api/calls").openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Origin", BuildConfig.SERVER);
                conn.setRequestProperty("Cookie", cookies);
                conn.setRequestProperty("Content-Type", "application/json");
                if (dpop != null && !dpop.isEmpty()) conn.setRequestProperty("X-DPoP", dpop);
                try (OutputStream out = conn.getOutputStream()) {
                    out.write(payload.getBytes(StandardCharsets.UTF_8));
                }
                conn.getResponseCode();
            } catch (Throwable ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    static void handleAnswer(Context context, String callId, String roomId, String accountId) {
        try { context.stopService(new Intent(context, IncomingCallService.class)); } catch (Throwable ignored) {}
        Intent dismiss = new Intent(IncomingCallService.ACTION_DISMISS).setPackage(context.getPackageName());
        if (callId != null) dismiss.putExtra(Notifications.CALL_ID, callId);
        context.sendBroadcast(dismiss);

        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(Notifications.CALL_ID, callId != null ? callId : "")
            .putExtra(Notifications.CALL_ACTION, "accept");
        if (roomId != null && !roomId.isEmpty()) open.putExtra(Notifications.ROOM, roomId);
        if (accountId != null && !accountId.isEmpty()) open.putExtra(Notifications.ACCOUNT, accountId);
        context.startActivity(open);
    }
}
