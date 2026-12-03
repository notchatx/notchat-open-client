package app.notchatx.com;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Notification channel setup, avatar rendering, and call metadata helpers.
 * Google FCM dependencies are excluded from the open-source client build.
 */
final class Notifications {
    static final String ROOM = "app.notchatx.com.notification.room";
    static final String ACCOUNT = "app.notchatx.com.notification.account";
    static final String CALL_ID = "app.notchatx.com.notification.callId";
    static final String CALL_ACTION = "app.notchatx.com.notification.callAction";
    static final String CHANNEL_MESSAGES = "messages_v2";
    static final String CHANNEL_CALLS = "calls_v2";
    private static final String LEGACY_CHANNEL_MESSAGES = "messages";
    private static final String LEGACY_CHANNEL_CALLS = "calls";

    private Notifications() {}

    static void channel(Context context) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager == null) return;
            manager.createNotificationChannel(new NotificationChannel(
                LEGACY_CHANNEL_MESSAGES, context.getString(R.string.channel_messages), NotificationManager.IMPORTANCE_DEFAULT));
            manager.createNotificationChannel(new NotificationChannel(
                LEGACY_CHANNEL_CALLS, context.getString(R.string.channel_calls), NotificationManager.IMPORTANCE_HIGH));

            NotificationChannel msgCh = new NotificationChannel(
                CHANNEL_MESSAGES, context.getString(R.string.channel_messages), NotificationManager.IMPORTANCE_HIGH);
            msgCh.enableVibration(true);
            manager.createNotificationChannel(msgCh);

            NotificationChannel callCh = new NotificationChannel(
                CHANNEL_CALLS, context.getString(R.string.channel_calls), NotificationManager.IMPORTANCE_HIGH);
            callCh.setSound(null, null);
            callCh.enableVibration(false);
            callCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(callCh);
        }
    }

    static boolean isEnglishUi(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("notchat_open_prefs", Context.MODE_PRIVATE);
        String saved = prefs.getString("lang", "");
        if ("en".equals(saved)) return true;
        if ("ru".equals(saved)) return false;
        String sys = Locale.getDefault().getLanguage();
        return sys != null && !sys.toLowerCase(Locale.US).startsWith("ru");
    }

    static Bitmap fetchAvatarBitmap(String avToken) {
        if (avToken == null || avToken.isEmpty() || avToken.length() > 512) return null;
        HttpURLConnection conn = null;
        try {
            URL url = new URL(BuildConfig.SERVER + "/api/push-avatar?t=" + Uri.encode(avToken));
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(2500);
            conn.setReadTimeout(2500);
            conn.setUseCaches(false);
            if (conn.getResponseCode() != 200) return null;
            try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int total = 0, n;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > 262144) return null;
                    out.write(buf, 0, n);
                }
                byte[] raw = out.toByteArray();
                Bitmap decoded = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                if (decoded == null) return null;
                Bitmap circular = toCircularBitmap(decoded, 128);
                if (circular != decoded) decoded.recycle();
                return circular;
            }
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    static Bitmap toCircularBitmap(Bitmap src, int sizePx) {
        int sw = src.getWidth(), sh = src.getHeight();
        int side = Math.min(sw, sh);
        if (side <= 0) return src;
        int x0 = (sw - side) / 2, y0 = (sh - side) / 2;
        Bitmap square = Bitmap.createBitmap(src, x0, y0, side, side);
        Bitmap scaled = side == sizePx ? square : Bitmap.createScaledBitmap(square, sizePx, sizePx, true);
        if (scaled != square) square.recycle();
        Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        float r = sizePx / 2f;
        canvas.drawCircle(r, r, r, paint);
        scaled.recycle();
        return out;
    }

    static Bitmap makeMonogramBitmap(String name, String tone, int sizePx) {
        Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        int bgColor = 0xff2563eb;
        int fgColor = 0xffffffff;
        if ("black".equals(tone)) bgColor = 0xff1c1c20;
        else if ("graphite".equals(tone)) bgColor = 0xff3a3b42;
        else if ("silver".equals(tone)) bgColor = 0xff6e7380;
        else if ("white".equals(tone)) { bgColor = 0xffe4e6eb; fgColor = 0xff111318; }
        else if ("blue".equals(tone)) bgColor = 0xff2563eb;
        else if ("ice".equals(tone)) { bgColor = 0xff7dd3fc; fgColor = 0xff0c1a2a; }

        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(bgColor);
        float r = sizePx / 2f;
        canvas.drawCircle(r, r, r, bg);

        String clean = name != null ? name.trim() : "";
        String letter = "?";
        if (!clean.isEmpty()) {
            int cp = clean.codePointAt(0);
            letter = new String(Character.toChars(Character.toUpperCase(cp)));
        }
        Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setColor(fgColor);
        txt.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        txt.setTextSize(sizePx * 0.44f);
        txt.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics fm = txt.getFontMetrics();
        float y = r - (fm.ascent + fm.descent) / 2f;
        canvas.drawText(letter, r, y, txt);
        return out;
    }
}
