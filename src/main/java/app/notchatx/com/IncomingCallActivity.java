package app.notchatx.com;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class IncomingCallActivity extends Activity {
    private ImageView avatarView;
    private String callId = "";
    private String roomId = "";
    private String accountId = "";

    private final BroadcastReceiver dismissReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            String action = intent != null ? intent.getAction() : "";
            if (IncomingCallService.ACTION_AVATAR_READY.equals(action)) {
                Bitmap bmp = IncomingCallService.currentCallerAvatar;
                if (bmp != null && avatarView != null) avatarView.setImageBitmap(bmp);
                return;
            }
            if (IncomingCallService.ACTION_DISMISS.equals(action)) {
                String dismissedId = intent.getStringExtra(Notifications.CALL_ID);
                if (dismissedId == null || dismissedId.isEmpty() || dismissedId.equals(callId)) {
                    finish();
                }
            }
        }
    };

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @SuppressWarnings("deprecation")
    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xff000000);
        getWindow().setNavigationBarColor(0xff000000);

        Intent intent = getIntent();
        callId = safe(intent != null ? intent.getStringExtra(Notifications.CALL_ID) : null);
        roomId = safe(intent != null ? intent.getStringExtra(Notifications.ROOM) : null);
        accountId = safe(intent != null ? intent.getStringExtra(Notifications.ACCOUNT) : null);
        String callerName = safe(intent != null ? intent.getStringExtra("callerName") : null);
        if (callerName.isEmpty()) callerName = "NotChat";
        boolean isVideo = intent != null && intent.getBooleanExtra("video", false);
        boolean en = Notifications.isEnglishUi(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xff000000);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setPadding(dp(24), dp(52), dp(24), dp(48));

        View topSpacer = new View(this);
        root.addView(topSpacer, new LinearLayout.LayoutParams(1, 0, 1f));

        // Caller avatar
        avatarView = new ImageView(this);
        int avSize = dp(116);
        Bitmap bmp = IncomingCallService.currentCallerAvatar;
        if (bmp == null) bmp = Notifications.makeMonogramBitmap(callerName, "", 192);
        avatarView.setImageBitmap(bmp);
        LinearLayout.LayoutParams avLp = new LinearLayout.LayoutParams(avSize, avSize);
        avLp.bottomMargin = dp(22);
        root.addView(avatarView, avLp);

        TextView nameView = new TextView(this);
        nameView.setText(callerName);
        nameView.setTextColor(0xfff5f5f7);
        nameView.setTextSize(28f);
        nameView.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        nameView.setGravity(Gravity.CENTER);
        root.addView(nameView);

        TextView subView = new TextView(this);
        subView.setText(isVideo ? (en ? "Incoming video call" : "Входящий видеозвонок") : (en ? "Incoming audio call" : "Входящий аудиозвонок"));
        subView.setTextColor(0xff9499a6);
        subView.setTextSize(15f);
        subView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(-2, -2);
        subLp.topMargin = dp(8);
        root.addView(subView, subLp);

        View bottomSpacer = new View(this);
        root.addView(bottomSpacer, new LinearLayout.LayoutParams(1, 0, 1.3f));

        // Action row: Decline & Answer
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER);

        actions.addView(buildCallButton(false, en ? "Decline" : "Отклонить", () -> {
            CallActionReceiver.handleDecline(this, callId);
            finish();
        }));
        View gap = new View(this);
        actions.addView(gap, new LinearLayout.LayoutParams(dp(56), 1));
        actions.addView(buildCallButton(true, en ? "Answer" : "Принять", () -> {
            if (Build.VERSION.SDK_INT >= 26) {
                KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                if (km != null && km.isKeyguardLocked()) {
                    try { km.requestDismissKeyguard(this, null); } catch (Throwable ignored) {}
                }
            }
            CallActionReceiver.handleAnswer(this, callId, roomId, accountId);
            finish();
        }));

        root.addView(actions, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);

        IntentFilter filter = new IntentFilter();
        filter.addAction(IncomingCallService.ACTION_DISMISS);
        filter.addAction(IncomingCallService.ACTION_AVATAR_READY);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(dismissReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(dismissReceiver, filter);
        }
    }

    private LinearLayout buildCallButton(boolean accept, String label, Runnable onClick) {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);

        int size = dp(68);
        FrameLayout circle = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(accept ? 0xff30d158 : 0xffff453a);
        circle.setBackground(bg);
        circle.setClickable(true);
        circle.setFocusable(true);
        circle.setContentDescription(label);
        circle.setOnClickListener(v -> onClick.run());

        View glyph = new View(this) {
            @Override protected void onDraw(Canvas canvas) {
                super.onDraw(canvas);
                float w = getWidth(), h = getHeight();
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setColor(0xffffffff);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(dp(2));
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeJoin(Paint.Join.ROUND);
                if (accept) {
                    Path path = new Path();
                    path.moveTo(w * 0.29f, h * 0.25f);
                    path.lineTo(w * 0.42f, h * 0.25f);
                    path.lineTo(w * 0.46f, h * 0.39f);
                    path.lineTo(w * 0.38f, h * 0.46f);
                    path.quadTo(w * 0.45f, h * 0.56f, w * 0.54f, h * 0.62f);
                    path.lineTo(w * 0.61f, h * 0.54f);
                    path.lineTo(w * 0.75f, h * 0.58f);
                    path.lineTo(w * 0.75f, h * 0.71f);
                    path.quadTo(w * 0.50f, h * 0.78f, w * 0.22f, h * 0.50f);
                    path.quadTo(w * 0.22f, h * 0.32f, w * 0.29f, h * 0.25f);
                    canvas.drawPath(path, p);
                } else {
                    float d = w * 0.24f;
                    canvas.drawLine(w * 0.5f - d, h * 0.5f - d, w * 0.5f + d, h * 0.5f + d, p);
                    canvas.drawLine(w * 0.5f + d, h * 0.5f - d, w * 0.5f - d, h * 0.5f + d, p);
                }
            }
        };
        circle.addView(glyph, new FrameLayout.LayoutParams(-1, -1));
        col.addView(circle, new LinearLayout.LayoutParams(size, size));

        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(0xffe5e7eb);
        tv.setTextSize(13f);
        tv.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tvLp = new LinearLayout.LayoutParams(-2, -2);
        tvLp.topMargin = dp(10);
        col.addView(tv, tvLp);
        return col;
    }

    private static String safe(String s) {
        return s != null ? s : "";
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(dismissReceiver); } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
