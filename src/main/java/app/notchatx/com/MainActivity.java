package app.notchatx.com;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Open-source WebView host for NotChat.
 * Serves embedded client assets directly from assets/web/ over a trusted origin
 * and exposes auditable JavaScript bridges for DPoP keys, WebRTC, and file I/O.
 */
public final class MainActivity extends Activity {
    private static final String ENTRY = "/4.7.1.html";
    private static final Uri ORIGIN = Uri.parse(BuildConfig.SERVER);
    private static final String CSP = "default-src 'self'; connect-src 'self' blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        + "img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self'";
    private static final int PICK = 10, SAVE = 11, MIC = 12, FIRST_RUN_PERMS = 16;
    private static final String PREFS = "notchat_open_prefs";
    private static final String PREF_FIRST_RUN_PERMS = "first_run_perms_asked_v1";
    private boolean firstLaunchPermsScheduled = false;

    private WebView web;
    private FrameLayout content;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private int previousSystemUi;
    private int previousBarBehavior;
    private PermissionRequest micRequest;
    private ValueCallback<Uri[]> fileCallback;
    private volatile byte[] download;
    private volatile boolean trustedOriginReady;
    private SharedPreferences prefs;
    private HardwareKeyAuth hwAuth;
    private NativeDownloads nativeDownloads;
    private OnBackInvokedCallback appBackCallback;
    private final AtomicReference<String> notification = new AtomicReference<>();
    private final AtomicReference<String> pendingDeepLink = new AtomicReference<>();

    private boolean isEnglish() {
        if (prefs != null) {
            String saved = prefs.getString("lang", "");
            if ("en".equals(saved)) return true;
            if ("ru".equals(saved)) return false;
        }
        return !"ru".equals(java.util.Locale.getDefault().getLanguage());
    }

    private String tr(String ru, String en) {
        return isEnglish() ? en : ru;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        hwAuth = new HardwareKeyAuth(this);
        if (state != null) {
            notification.set(state.getString("pendingNotification"));
            pendingDeepLink.set(state.getString("pendingDeepLink"));
        }
        captureNotification(getIntent());
        captureDeepLink(getIntent());
        Notifications.channel(this);

        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        nativeDownloads = new NativeDownloads(this, SAVE, value -> event("notchat-save-result", value));

        content = new FrameLayout(this);
        content.setBackgroundColor(0xff000000);
        getWindow().getDecorView().setBackgroundColor(0xff000000);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController initCtrl = getWindow().getInsetsController();
            if (initCtrl != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                initCtrl.setSystemBarsAppearance(0, mask);
            }
        }
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(0xff000000);
            getWindow().setNavigationBarColor(0xff000000);
        } else {
            content.setOnApplyWindowInsetsListener((view, insets) -> {
                int handled = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                android.graphics.Insets space = insets.getInsets(handled);
                view.setPadding(space.left, space.top, space.right, space.bottom);
                return new WindowInsets.Builder(insets).setInsets(handled, android.graphics.Insets.NONE).build();
            });
        }
        content.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);

        if (Build.VERSION.SDK_INT >= 33 && appBackCallback == null) {
            appBackCallback = this::handleSystemBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, appBackCallback);
        }

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSaveFormData(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

        web.addJavascriptInterface(new Bridge(), "NotChatAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
                Uri parsed = url != null ? Uri.parse(url) : null;
                trustedOriginReady = parsed != null && trusted(parsed) && ENTRY.equals(parsed.getPath());
            }

            @Override public void onPageFinished(WebView view, String url) {
                Uri parsed = url != null ? Uri.parse(url) : null;
                trustedOriginReady = parsed != null && trusted(parsed) && ENTRY.equals(parsed.getPath());
                if (trustedOriginReady) {
                    view.postDelayed(MainActivity.this::maybeRequestFirstLaunchPermissions, 350L);
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && trusted(url) && isPublicSitePath(url.getPath())) {
                    openSitePage(url.getPath());
                    return true;
                }
                return !request.isForMainFrame() || !trusted(url) || !ENTRY.equals(url.getPath());
            }

            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String scheme = url.getScheme();
                if (("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) && !trusted(url)) {
                    return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
                }
                if (!trusted(url) || !"GET".equals(request.getMethod())) return null;
                String path = url.getPath();
                if (path == null || !isEmbeddedAssetPath(path)) return null;
                try {
                    InputStream stream = getAssets().open("web" + path);
                    HashMap<String, String> headers = new HashMap<>();
                    headers.put("Content-Security-Policy", CSP);
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("X-Frame-Options", "DENY");
                    headers.put("Referrer-Policy", "no-referrer");
                    headers.put("Cache-Control", "no-store");
                    return new WebResourceResponse(mimeType(path), "UTF-8", 200, "OK", headers, stream);
                } catch (IOException ignored) {
                    return null;
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
                fullscreenView = view;
                fullscreenCallback = callback;
                view.setBackgroundColor(0xff000000);
                content.addView(view, new FrameLayout.LayoutParams(-1, -1));
                web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                fullscreenBars(true);
            }

            @Override public void onHideCustomView() {
                removeFullscreenView();
            }

            @Override public void onPermissionRequest(PermissionRequest request) {
                String[] req = request.getResources();
                if (!trusted(request.getOrigin()) || req == null || req.length == 0) {
                    request.deny();
                    return;
                }
                boolean wantAudio = false, wantVideo = false;
                for (String res : req) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) wantAudio = true;
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) wantVideo = true;
                    else { request.deny(); return; }
                }
                List<String> missing = new ArrayList<>();
                if (wantAudio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    missing.add(Manifest.permission.RECORD_AUDIO);
                }
                if (wantVideo && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    missing.add(Manifest.permission.CAMERA);
                }
                if (missing.isEmpty()) {
                    request.grant(req);
                } else if (micRequest == null) {
                    micRequest = request;
                    requestPermissions(missing.toArray(new String[0]), MIC);
                } else {
                    request.deny();
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (micRequest == request) micRequest = null;
            }

            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                if (params != null && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                try {
                    startActivityForResult(Intent.createChooser(intent, tr("Выберите файл", "Select file")), PICK);
                } catch (RuntimeException error) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });

        web.loadUrl(BuildConfig.SERVER + ENTRY);
    }

    private static boolean isEmbeddedAssetPath(String path) {
        if ("/4.7.1.html".equals(path)) return true;
        return path.startsWith("/4.7.1/") && !path.contains("..");
    }

    private static String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".wav")) return "audio/wav";
        return "application/octet-stream";
    }

    private void handleSystemBack() {
        if (fullscreenView != null) {
            exitFullscreen();
            return;
        }
        if (web != null && trustedOriginReady && !isDestroyed()) {
            web.evaluateJavascript(
                "(function(){try{return typeof window.__ncBack==='function'&&window.__ncBack()?'1':'0';}catch(e){return '0';}})()",
                val -> { if (!isDestroyed() && !"\"1\"".equals(val)) moveTaskToBack(true); }
            );
            return;
        }
        moveTaskToBack(true);
    }

    @SuppressWarnings("deprecation")
    private void fullscreenBars(boolean hide) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller == null) return;
            if (hide) {
                previousBarBehavior = controller.getSystemBarsBehavior();
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            } else {
                controller.setSystemBarsBehavior(previousBarBehavior);
                controller.show(WindowInsets.Type.systemBars());
            }
        } else {
            View decor = getWindow().getDecorView();
            if (hide) {
                previousSystemUi = decor.getSystemUiVisibility();
                decor.setSystemUiVisibility(previousSystemUi | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            } else {
                decor.setSystemUiVisibility(previousSystemUi);
            }
        }
    }

    private void removeFullscreenView() {
        if (fullscreenView == null) return;
        content.removeView(fullscreenView);
        fullscreenView = null;
        fullscreenCallback = null;
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        fullscreenBars(false);
    }

    private void exitFullscreen() {
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        removeFullscreenView();
        if (callback != null) callback.onCustomViewHidden();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        handleSystemBack();
    }

    private static boolean isPublicSitePath(String path) {
        return "/terms".equals(path) || "/privacy".equals(path) || "/consent".equals(path)
            || "/consent-public".equals(path) || "/abuse".equals(path) || "/download".equals(path);
    }

    private void openSitePage(String path) {
        if (!isPublicSitePath(path)) return;
        runOnUiThread(() -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.SERVER + path))); }
            catch (android.content.ActivityNotFoundException ignored) {}
        });
    }

    private static boolean trusted(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && ORIGIN.getHost().equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private void event(String name, String value) {
        if (web != null && !isDestroyed()) {
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent(" + JSONObject.quote(name)
                + ",{detail:" + JSONObject.quote(value) + "}))", null);
        }
    }

    private void captureNotification(Intent intent) {
        if (intent == null) return;
        String room = intent.getStringExtra(Notifications.ROOM), account = intent.getStringExtra(Notifications.ACCOUNT);
        String callId = intent.getStringExtra(Notifications.CALL_ID);
        String callAction = intent.getStringExtra(Notifications.CALL_ACTION);
        intent.removeExtra(Notifications.ROOM);
        intent.removeExtra(Notifications.ACCOUNT);
        intent.removeExtra(Notifications.CALL_ID);
        intent.removeExtra(Notifications.CALL_ACTION);
        if (callId != null && !callId.isEmpty()) {
            try { stopService(new Intent(this, IncomingCallService.class)); } catch (Throwable ignored) {}
            sendBroadcast(new Intent(IncomingCallService.ACTION_DISMISS).setPackage(getPackageName()).putExtra(Notifications.CALL_ID, callId));
        }
        if (room == null || account == null || !room.matches("[a-zA-Z0-9_-]{1,80}") || !account.matches("[a-zA-Z0-9_-]{1,80}")) return;
        String extraCall = (callId != null && callId.matches("[a-zA-Z0-9_-]{1,80}") && "accept".equals(callAction))
            ? ",\"callId\":" + JSONObject.quote(callId) + ",\"callAction\":\"accept\""
            : "";
        notification.set("{\"roomId\":" + JSONObject.quote(room) + ",\"accountId\":" + JSONObject.quote(account)
            + ",\"tap\":" + JSONObject.quote(UUID.randomUUID().toString()) + extraCall + "}");
        if (web != null) event("notchat-open-notification", "");
    }

    private void captureDeepLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri data = intent.getData();
        if (data == null || !"https".equalsIgnoreCase(data.getScheme())) return;
        String host = data.getHost() != null ? data.getHost().toLowerCase() : "";
        String path = data.getPath() != null ? data.getPath() : "";
        String frag = data.getFragment() != null ? data.getFragment() : "";
        String token = null;
        if (host.endsWith(".notchatx.com") && !host.equals("www.notchatx.com") && !host.equals("app.notchatx.com")) {
            String sub = host.substring(0, host.length() - ".notchatx.com".length());
            if (sub.matches("[a-z0-9]{3,32}")) token = "u:" + sub;
        } else if (host.equals("notchatx.com")) {
            if (path.matches("/@[a-zA-Z0-9_]{3,32}/?")) token = "u:" + path.replaceAll("^/@|/$", "").toLowerCase();
            else if (ENTRY.equals(path)) {
                if (frag.matches("id=(?:[1-9][0-9]{8}|user_[a-f0-9-]{36})")) token = "id:" + frag.substring(3);
                else if (frag.matches("(?:u=|@)[a-zA-Z0-9_]{3,32}")) token = "u:" + frag.replaceFirst("^(?:u=|@)", "").toLowerCase();
            }
        }
        if (token != null) {
            pendingDeepLink.set(token);
            if (web != null) event("notchat-deep-link", "");
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNotification(intent);
        captureDeepLink(intent);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putString("pendingNotification", notification.get());
        state.putString("pendingDeepLink", pendingDeepLink.get());
        super.onSaveInstanceState(state);
    }

    private boolean bridgeAllowed() {
        return trustedOriginReady && !isDestroyed();
    }

    private boolean isSystemDialogOpen() {
        return nativeDownloads != null && nativeDownloads.isSelecting();
    }

    private final class Bridge {
        @JavascriptInterface public boolean isSystemDialog() { return bridgeAllowed() && isSystemDialogOpen(); }
        @JavascriptInterface public void persistSession() { if (bridgeAllowed()) CookieManager.getInstance().flush(); }
        @JavascriptInterface public String pendingNotification() { return bridgeAllowed() ? notification.get() : null; }
        @JavascriptInterface public void finishNotification(String token) {
            if (bridgeAllowed()) notification.updateAndGet(cur -> Objects.equals(cur, token) ? null : cur);
        }
        @JavascriptInterface public String consumeDeepLink() { return bridgeAllowed() ? pendingDeepLink.getAndSet(null) : null; }
        @JavascriptInterface public void openPage(String path) { if (bridgeAllowed()) openSitePage(path); }
        @JavascriptInterface public void enablePush() {
            if (bridgeAllowed()) {
                event("notchat-push-error", tr("Push-уведомления (FCM) отключены в открытой сборке", "Push notifications (FCM) are disabled in the open-source build"));
            }
        }
        @JavascriptInterface public void save(String name, String base64) {
            if (!bridgeAllowed() || name == null || base64 == null || base64.length() > 12 * 1024 * 1024) return;
            runOnUiThread(() -> {
                if (download != null || nativeDownloads.busy()) return;
                try {
                    download = Base64.decode(base64, Base64.DEFAULT);
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name.replace('/', '_').replace('\\', '_'));
                    startActivityForResult(intent, SAVE);
                } catch (RuntimeException error) {
                    download = null;
                    Toast.makeText(MainActivity.this, tr("Не удалось сохранить файл", "Failed to save file"), Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public String beginSave(String name, int size, String token) {
            if (!bridgeAllowed()) return "";
            return download != null ? "Busy" : nativeDownloads.begin(name, size, token);
        }
        @JavascriptInterface public String appendSave(String token, int sequence, String base64) {
            return bridgeAllowed() ? nativeDownloads.append(token, sequence, base64) : "";
        }
        @JavascriptInterface public String finishSave(String token) {
            return bridgeAllowed() ? nativeDownloads.finish(token) : "";
        }
        @JavascriptInterface public void cancelSave(String token) {
            if (bridgeAllowed()) nativeDownloads.cancel(token);
        }
        @JavascriptInterface public void setTheme(String theme) {
            if (!bridgeAllowed() || (!"light".equals(theme) && !"dark".equals(theme))) return;
            runOnUiThread(() -> {
                if (web == null || content == null || isDestroyed()) return;
                boolean light = "light".equals(theme);
                int bg = light ? 0xffffffff : 0xff000000;
                web.setBackgroundColor(bg);
                content.setBackgroundColor(bg);
                getWindow().getDecorView().setBackgroundColor(bg);
                if (Build.VERSION.SDK_INT < 35) {
                    getWindow().setStatusBarColor(bg);
                    getWindow().setNavigationBarColor(Build.VERSION.SDK_INT < 26 ? 0xff000000 : bg);
                }
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController controller = getWindow().getInsetsController();
                    if (controller != null) {
                        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        controller.setSystemBarsAppearance(light ? mask : 0, mask);
                    }
                }
            });
        }
        @JavascriptInterface public String appDpopJwk() {
            return bridgeAllowed() && hwAuth != null ? hwAuth.publicJwkJson() : "";
        }
        @JavascriptInterface public String appDpopSign(String method, String pathWithQuery, String rawBody) {
            return bridgeAllowed() && hwAuth != null ? hwAuth.signProofForBody(method, pathWithQuery, rawBody) : "";
        }
        @JavascriptInterface public String appDpopSignHash(String method, String pathWithQuery, String bodySha256B64Url) {
            return bridgeAllowed() && hwAuth != null ? hwAuth.signProof(method, pathWithQuery, bodySha256B64Url) : "";
        }
        @JavascriptInterface public String securityPrefs() {
            if (!bridgeAllowed()) return "{}";
            JSONObject obj = new JSONObject();
            try {
                obj.put("notifShowText", prefs == null || prefs.getBoolean("notif_show_text", true));
                obj.put("notifShowAvatar", prefs == null || prefs.getBoolean("notif_show_avatar", true));
                obj.put("lang", isEnglish() ? "en" : "ru");
            } catch (Throwable ignored) {}
            return obj.toString();
        }
        @JavascriptInterface public String setSecurityPrefs(String json) {
            if (!bridgeAllowed() || prefs == null) return "{}";
            try {
                JSONObject in = new JSONObject(json != null ? json : "{}");
                SharedPreferences.Editor ed = prefs.edit();
                if (in.has("notifShowText")) ed.putBoolean("notif_show_text", in.optBoolean("notifShowText", true));
                if (in.has("notifShowAvatar")) ed.putBoolean("notif_show_avatar", in.optBoolean("notifShowAvatar", true));
                if (in.has("lang")) ed.putString("lang", "en".equals(in.optString("lang", "ru")) ? "en" : "ru");
                ed.apply();
            } catch (Throwable ignored) {}
            return securityPrefs();
        }
        @JavascriptInterface public void openFullScreenIntentSettings() {
            if (!bridgeAllowed()) return;
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                try {
                    Intent i = Build.VERSION.SDK_INT >= 34
                        ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName()))
                        : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                } catch (Throwable ignored) {}
            });
        }
    }

    private void maybeRequestFirstLaunchPermissions() {
        if (isDestroyed() || isFinishing() || prefs == null || firstLaunchPermsScheduled) return;
        if (prefs.getBoolean(PREF_FIRST_RUN_PERMS, false)) return;
        firstLaunchPermsScheduled = true;
        prefs.edit().putBoolean(PREF_FIRST_RUN_PERMS, true).apply();

        ArrayList<String> missing = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.RECORD_AUDIO);
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            missing.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!missing.isEmpty()) {
            requestPermissions(missing.toArray(new String[0]), FIRST_RUN_PERMS);
        } else {
            maybePromptFullScreenIntent();
        }
    }

    private void maybePromptFullScreenIntent() {
        if (Build.VERSION.SDK_INT < 34 || isDestroyed() || isFinishing()) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.canUseFullScreenIntent()) return;
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(tr("Входящие звонки", "Incoming calls"))
            .setMessage(tr(
                "Разрешите полноэкранные уведомления, чтобы входящие звонки открывались поверх экрана блокировки.",
                "Allow full-screen notifications so incoming calls can appear over the lock screen."
            ))
            .setPositiveButton(tr("Открыть настройки", "Open settings"), (d, w) -> {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
                } catch (Throwable ignored) {}
            })
            .setNegativeButton(tr("Позже", "Later"), null)
            .show();
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (request == MIC && micRequest != null) {
            List<String> granted = new ArrayList<>();
            for (String res : micRequest.getResources()) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    granted.add(res);
                } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    granted.add(res);
                }
            }
            if (!granted.isEmpty()) micRequest.grant(granted.toArray(new String[0]));
            else micRequest.deny();
            micRequest = null;
        } else if (request == FIRST_RUN_PERMS) {
            maybePromptFullScreenIntent();
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK && fileCallback != null) {
            Uri[] uris = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    List<Uri> collected = new ArrayList<>();
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        Uri itemUri = clip.getItemAt(i).getUri();
                        if (itemUri != null) collected.add(itemUri);
                    }
                    if (!collected.isEmpty()) uris = collected.toArray(new Uri[0]);
                } else if (data.getData() != null) {
                    uris = new Uri[]{ data.getData() };
                }
                if (uris == null) uris = WebChromeClient.FileChooserParams.parseResult(result, data);
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        }
        if (request == SAVE) {
            if (nativeDownloads.result(result, data)) return;
            byte[] bytes = download;
            download = null;
            if (result != RESULT_OK || data == null || data.getData() == null || bytes == null) return;
            new Thread(() -> {
                try (OutputStream target = getContentResolver().openOutputStream(data.getData())) {
                    if (target == null) throw new IOException("No output");
                    target.write(bytes);
                } catch (IOException error) {
                    runOnUiThread(() -> Toast.makeText(this, tr("Не удалось сохранить файл", "Failed to save file"), Toast.LENGTH_SHORT).show());
                }
            }).start();
        }
    }

    @Override protected void onPause() {
        exitFullscreen();
        if (web != null && !isSystemDialogOpen()) event("notchat-background", "");
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            event("notchat-foreground", "");
            event("notchat-open-notification", "");
        }
    }

    @Override protected void onDestroy() {
        trustedOriginReady = false;
        exitFullscreen();
        if (Build.VERSION.SDK_INT >= 33 && appBackCallback != null) {
            try { getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(appBackCallback); } catch (Throwable ignored) {}
            appBackCallback = null;
        }
        if (nativeDownloads != null) nativeDownloads.destroy();
        if (micRequest != null) micRequest.deny();
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
