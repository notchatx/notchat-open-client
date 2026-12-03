package app.notchatx.com;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class IncomingCallService extends Service {
    static final String ACTION_START = "app.notchatx.com.CALL_START";
    static final String ACTION_STOP = "app.notchatx.com.CALL_STOP";
    static final String ACTION_DISMISS = "app.notchatx.com.CALL_DISMISS";
    static final String ACTION_AVATAR_READY = "app.notchatx.com.CALL_AVATAR_READY";
    static final int CALL_NOTIF_ID = 47001;

    static volatile Bitmap currentCallerAvatar = null;
    static volatile String currentCallId = "";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private MediaPlayer ringPlayer;
    private Vibrator vibrator;
    private Runnable timeoutTask;

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopRingingAndSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(intent.getAction())) {
            String callId = safeStr(intent.getStringExtra(Notifications.CALL_ID));
            String roomId = safeStr(intent.getStringExtra(Notifications.ROOM));
            String accountId = safeStr(intent.getStringExtra(Notifications.ACCOUNT));
            String callerName = safeStr(intent.getStringExtra("callerName"));
            if (callerName.isEmpty()) callerName = "NotChat";
            boolean isVideo = intent.getBooleanExtra("video", false);
            String avToken = safeStr(intent.getStringExtra("avToken"));
            String avatarTone = safeStr(intent.getStringExtra("avatarTone"));

            currentCallId = callId;
            Bitmap fallbackBmp = Notifications.makeMonogramBitmap(callerName, avatarTone, 192);
            currentCallerAvatar = fallbackBmp;

            Notification initial = buildCallNotification(callId, roomId, accountId, callerName, isVideo, fallbackBmp);
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(CALL_NOTIF_ID, initial, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE);
            } else {
                startForeground(CALL_NOTIF_ID, initial);
            }

            startRinging();
            launchFullScreenUi(callId, roomId, accountId, callerName, isVideo);
            scheduleTimeout();

            if (!avToken.isEmpty()) {
                final String cId = callId, rId = roomId, aId = accountId, cName = callerName, tok = avToken;
                final boolean vid = isVideo;
                executor.execute(() -> {
                    Bitmap loaded = Notifications.fetchAvatarBitmap(tok);
                    if (loaded != null && cId.equals(currentCallId)) {
                        currentCallerAvatar = loaded;
                        Notification updated = buildCallNotification(cId, rId, aId, cName, vid, loaded);
                        NotificationManager nm = getSystemService(NotificationManager.class);
                        if (nm != null) {
                            try { nm.notify(CALL_NOTIF_ID, updated); } catch (SecurityException ignored) {}
                        }
                        sendBroadcast(new Intent(ACTION_AVATAR_READY).setPackage(getPackageName()).putExtra(Notifications.CALL_ID, cId));
                    }
                });
            }
        }
        return START_NOT_STICKY;
    }

    private static String safeStr(String s) {
        return s != null ? s : "";
    }

    private void launchFullScreenUi(String callId, String roomId, String accountId, String callerName, boolean isVideo) {
        Intent ui = new Intent(this, IncomingCallActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra(Notifications.CALL_ID, callId)
            .putExtra(Notifications.ROOM, roomId)
            .putExtra(Notifications.ACCOUNT, accountId)
            .putExtra("callerName", callerName)
            .putExtra("video", isVideo);
        try {
            startActivity(ui);
        } catch (Throwable ignored) {}
    }

    private Notification buildCallNotification(String callId, String roomId, String accountId, String callerName, boolean isVideo, Bitmap avatarBmp) {
        Notifications.channel(this);
        boolean en = Notifications.isEnglishUi(this);

        Intent fullIntent = new Intent(this, IncomingCallActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra(Notifications.CALL_ID, callId)
            .putExtra(Notifications.ROOM, roomId)
            .putExtra(Notifications.ACCOUNT, accountId)
            .putExtra("callerName", callerName)
            .putExtra("video", isVideo);
        PendingIntent fullPi = PendingIntent.getActivity(this, 47100, fullIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent declineIntent = new Intent(this, CallActionReceiver.class)
            .setAction(CallActionReceiver.ACTION_DECLINE)
            .putExtra(Notifications.CALL_ID, callId);
        PendingIntent declinePi = PendingIntent.getBroadcast(this, 47101, declineIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent answerIntent = new Intent(this, CallActionReceiver.class)
            .setAction(CallActionReceiver.ACTION_ANSWER)
            .putExtra(Notifications.CALL_ID, callId)
            .putExtra(Notifications.ROOM, roomId)
            .putExtra(Notifications.ACCOUNT, accountId);
        PendingIntent answerPi = PendingIntent.getBroadcast(this, 47102, answerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder nb = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, Notifications.CHANNEL_CALLS)
            : new Notification.Builder(this);

        String sub = isVideo
            ? (en ? "Incoming video call" : "Входящий видеозвонок")
            : (en ? "Incoming audio call" : "Входящий аудиозвонок");

        nb.setSmallIcon(R.drawable.notchat_icon)
            .setContentTitle(callerName)
            .setContentText(sub)
            .setCategory(Notification.CATEGORY_CALL)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setColor(getColor(R.color.notification_accent))
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullPi)
            .setFullScreenIntent(fullPi, true);

        if (avatarBmp != null) nb.setLargeIcon(avatarBmp);

        if (Build.VERSION.SDK_INT >= 31) {
            Person.Builder pb = new Person.Builder().setName(callerName).setImportant(true);
            if (avatarBmp != null) pb.setIcon(Icon.createWithBitmap(avatarBmp));
            nb.setStyle(Notification.CallStyle.forIncomingCall(pb.build(), declinePi, answerPi));
        } else {
            String declineLbl = en ? "Decline" : "Отклонить";
            String answerLbl = en ? "Answer" : "Ответить";
            nb.addAction(new Notification.Action.Builder(null, declineLbl, declinePi).build());
            nb.addAction(new Notification.Action.Builder(null, answerLbl, answerPi).build());
        }
        return nb.build();
    }

    @SuppressWarnings("deprecation")
    private void startRinging() {
        stopRingingOnly();
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        int mode = am != null ? am.getRingerMode() : AudioManager.RINGER_MODE_NORMAL;
        if (mode == AudioManager.RINGER_MODE_NORMAL) {
            try {
                MediaPlayer mp = new MediaPlayer();
                mp.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
                Uri resUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.ringtone);
                mp.setDataSource(this, resUri);
                mp.setLooping(true);
                mp.prepare();
                mp.start();
                ringPlayer = mp;
            } catch (Throwable ignored) {}
        }
        if (mode != AudioManager.RINGER_MODE_SILENT) {
            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    if (vm != null) vibrator = vm.getDefaultVibrator();
                } else {
                    vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (vibrator != null && vibrator.hasVibrator()) {
                    long[] pattern = { 0L, 450L, 280L, 450L, 1800L };
                    if (Build.VERSION.SDK_INT >= 26) {
                        vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                    } else {
                        vibrator.vibrate(pattern, 0);
                    }
                }
            } catch (Throwable ignored) {}
        }
    }

    private void stopRingingOnly() {
        if (ringPlayer != null) {
            try { ringPlayer.stop(); } catch (Throwable ignored) {}
            try { ringPlayer.release(); } catch (Throwable ignored) {}
            ringPlayer = null;
        }
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (Throwable ignored) {}
            vibrator = null;
        }
    }

    private void scheduleTimeout() {
        if (timeoutTask != null) handler.removeCallbacks(timeoutTask);
        timeoutTask = () -> {
            sendBroadcast(new Intent(ACTION_DISMISS).setPackage(getPackageName()));
            stopRingingAndSelf();
        };
        handler.postDelayed(timeoutTask, 60000L);
    }

    private void stopRingingAndSelf() {
        if (timeoutTask != null) { handler.removeCallbacks(timeoutTask); timeoutTask = null; }
        currentCallId = "";
        currentCallerAvatar = null;
        stopRingingOnly();
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Throwable ignored) {}
        stopSelf();
    }

    @Override public void onDestroy() {
        if (timeoutTask != null) { handler.removeCallbacks(timeoutTask); timeoutTask = null; }
        stopRingingOnly();
        executor.shutdownNow();
        super.onDestroy();
    }
}
