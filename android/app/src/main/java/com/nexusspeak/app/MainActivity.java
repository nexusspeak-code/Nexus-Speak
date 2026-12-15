package com.nexusspeak.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends AppCompatActivity {
    // =========================================================================
    // AUTO-UPDATE CONFIGURATION (Live Cloud Web URL)
    // =========================================================================
    // If you have deployed your app to Vercel, set your live URL here.
    // Example: "https://nexus-speak.vercel.app"
    public static final String LIVE_AUTO_UPDATE_URL = "https://nexus-speaks.vercel.app";
    private static final String LOCAL_FALLBACK_URL = "https://appassets.androidplatform.net/assets/www/index.html";

    private static final int REQUEST_OVERLAY_CODE = 101;
    private static final int REQUEST_AUDIO_PERM_CODE = 102;
    private static final int REQUEST_NOTIF_PERM_CODE = 103;
    private static final int REQUEST_ALL_PERMS_CODE = 104;

    private WebView webView;
    private LinearLayout layoutFloatingPill;
    private TextView tvFloatingPillText;
    private boolean isServiceRunning = false;
    private PermissionRequest pendingWebPermissionRequest;
    private AndroidSpeechBridge speechBridge;
    private BroadcastReceiver bubbleStoppedReceiver;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        requestInitialPermissions();
        setupWebView();
        setupFloatingPill();
        registerBubbleStoppedReceiver();
    }

    private void registerBubbleStoppedReceiver() {
        bubbleStoppedReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                isServiceRunning = false;
                if (tvFloatingPillText != null) {
                    tvFloatingPillText.setText("🚀 Floating Bubble");
                }
            }
        };
        IntentFilter filter = new IntentFilter(FloatingVoiceService.ACTION_BUBBLE_STOPPED);
        ContextCompat.registerReceiver(this, bubbleStoppedReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void setupWebView() {
        webView = findViewById(R.id.main_webview);
        if (webView != null) {
            WebSettings ws = webView.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setAllowFileAccess(true);
            ws.setAllowContentAccess(true);
            ws.setAllowFileAccessFromFileURLs(true);
            ws.setAllowUniversalAccessFromFileURLs(true);
            ws.setMediaPlaybackRequiresUserGesture(false);
            ws.setJavaScriptCanOpenWindowsAutomatically(true);
            ws.setSupportMultipleWindows(false);
            ws.setUseWideViewPort(false);
            ws.setLoadWithOverviewMode(false);
            ws.setCacheMode(
                (LIVE_AUTO_UPDATE_URL != null && !LIVE_AUTO_UPDATE_URL.trim().isEmpty())
                    ? WebSettings.LOAD_DEFAULT
                    : WebSettings.LOAD_NO_CACHE
            );
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            }

            // Flush stale WebView HTTP/JS cache whenever APK versionCode updates (keeps localStorage auth intact)
            try {
                PackageInfo pInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
                long currentVer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                        ? pInfo.getLongVersionCode()
                        : pInfo.versionCode;
                SharedPreferences metaPrefs = getSharedPreferences("nexus_webview_meta", MODE_PRIVATE);
                long prevVer = metaPrefs.getLong("last_webview_ver", -1L);
                if (prevVer != currentVer) {
                    webView.clearCache(true);
                    metaPrefs.edit().putLong("last_webview_ver", currentVer).apply();
                }
            } catch (Exception ignored) {
            }

            final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                    .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                    .build();

            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            if (hasAudioPermission()) {
                                request.grant(request.getResources());
                            } else {
                                pendingWebPermissionRequest = request;
                                ActivityCompat.requestPermissions(MainActivity.this,
                                        new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.MODIFY_AUDIO_SETTINGS},
                                        REQUEST_AUDIO_PERM_CODE);
                            }
                        }
                    });
                }
            });

            webView.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse response = assetLoader.shouldInterceptRequest(request.getUrl());
                    if (response != null) {
                        return response;
                    }

                    // Fallback local file interceptor
                    Uri uri = request.getUrl();
                    String path = uri.getPath();
                    if (path != null && uri.getScheme() != null && uri.getScheme().equals("file")) {
                        try {
                            String assetPath = path;
                            if (assetPath.startsWith("/android_asset/")) {
                                assetPath = assetPath.substring("/android_asset/".length());
                            } else if (assetPath.startsWith("/")) {
                                assetPath = "www" + assetPath;
                            }

                            InputStream is = getAssets().open(assetPath);
                            String mime = "text/plain";
                            if (path.endsWith(".html")) mime = "text/html";
                            else if (path.endsWith(".js") || path.endsWith(".mjs")) mime = "application/javascript";
                            else if (path.endsWith(".css")) mime = "text/css";
                            else if (path.endsWith(".png")) mime = "image/png";
                            else if (path.endsWith(".jpg") || path.endsWith(".jpeg")) mime = "image/jpeg";
                            else if (path.endsWith(".svg")) mime = "image/svg+xml";
                            else if (path.endsWith(".json")) mime = "application/json";

                            return new WebResourceResponse(mime, "UTF-8", is);
                        } catch (Exception ignored) {
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    return handleExternalSchemes(view, request.getUrl() != null ? request.getUrl().toString() : null);
                }

                @Override
                @SuppressWarnings("deprecation")
                public boolean shouldOverrideUrlLoading(WebView view, String url) {
                    return handleExternalSchemes(view, url);
                }

                private boolean handleExternalSchemes(WebView view, String url) {
                    if (url == null || url.isEmpty()) return false;
                    if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("file://")) {
                        return false;
                    }
                    try {
                        if (url.startsWith("intent://")) {
                            Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                            if (intent != null) {
                                try {
                                    startActivity(intent);
                                } catch (Exception notFound) {
                                    String fallbackUrl = intent.getStringExtra("browser_fallback_url");
                                    if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                                        view.loadUrl(fallbackUrl);
                                    }
                                }
                                return true;
                            }
                        }
                        Intent externalIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(externalIntent);
                        return true;
                    } catch (Exception e) {
                        if (url.startsWith("upi:") || url.startsWith("tez:") || url.startsWith("phonepe:") || url.startsWith("paytmmp:") || url.startsWith("bhim:")) {
                            Toast.makeText(MainActivity.this, "No UPI app found to complete payment.", Toast.LENGTH_SHORT).show();
                        }
                        return true;
                    }
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request != null && request.isForMainFrame()) {
                        String failingUrl = request.getUrl() != null ? request.getUrl().toString() : "";
                        if (!failingUrl.contains("appassets.androidplatform.net")) {
                            view.loadUrl(LOCAL_FALLBACK_URL);
                        }
                    }
                }
            });

            // Register Native Speech, Auth & Export Bridges for Android
            speechBridge = new AndroidSpeechBridge();
            webView.addJavascriptInterface(speechBridge, "AndroidSpeechBridge");
            webView.addJavascriptInterface(new AndroidAuthBridge(), "AndroidAuthBridge");
            webView.addJavascriptInterface(new AndroidExportBridge(), "AndroidExportBridge");

            // If live auto-update URL is configured, load live; otherwise load local assets via secure WebViewAssetLoader
            if (LIVE_AUTO_UPDATE_URL != null && !LIVE_AUTO_UPDATE_URL.trim().isEmpty()) {
                webView.loadUrl(LIVE_AUTO_UPDATE_URL);
            } else {
                webView.loadUrl(LOCAL_FALLBACK_URL);
            }
        }
    }

    public class AndroidAuthBridge {
        @android.webkit.JavascriptInterface
        public void setLoggedIn(final boolean loggedIn) {
            runOnUiThread(() -> {
                if (layoutFloatingPill != null) {
                    layoutFloatingPill.setVisibility(loggedIn ? View.VISIBLE : View.GONE);
                }
                if (!loggedIn && isServiceRunning) {
                    stopFloatingService();
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void setTheme(final boolean isLight) {
            runOnUiThread(() -> {
                int barColor = isLight ? 0xFFFFFFFF : 0xFF080B11;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    getWindow().setStatusBarColor(barColor);
                    getWindow().setNavigationBarColor(barColor);
                }
                View root = findViewById(R.id.root_container);
                if (root != null) {
                    root.setBackgroundColor(barColor);
                }
                WindowInsetsControllerCompat insetsController =
                        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
                insetsController.setAppearanceLightStatusBars(isLight);
                insetsController.setAppearanceLightNavigationBars(isLight);
            });
        }
    }

    public class AndroidExportBridge {
        @android.webkit.JavascriptInterface
        public void saveFile(final String filename, final String mimeType, final String base64Data, final boolean openShare) {
            runOnUiThread(() -> {
                try {
                    String safeName = (filename == null || filename.trim().isEmpty())
                            ? "nexus_speak_export_" + System.currentTimeMillis() + ".pdf"
                            : filename.replaceAll("[^a-zA-Z0-9._-]", "_");
                    String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                            ? "application/pdf"
                            : mimeType;
                    byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);

                    boolean savedToDownloads = false;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        try {
                            ContentValues values = new ContentValues();
                            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                            values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/NexusSpeak");
                            values.put(MediaStore.Downloads.IS_PENDING, 1);

                            ContentResolver resolver = getContentResolver();
                            Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                            if (itemUri != null) {
                                try (OutputStream os = resolver.openOutputStream(itemUri)) {
                                    if (os != null) {
                                        os.write(bytes);
                                        os.flush();
                                        savedToDownloads = true;
                                    }
                                }
                                values.clear();
                                values.put(MediaStore.Downloads.IS_PENDING, 0);
                                resolver.update(itemUri, values, null, null);
                            }
                        } catch (Throwable ignored) {
                            savedToDownloads = false;
                        }
                    }

                    File exportDir = new File(getCacheDir(), "exports");
                    if (!exportDir.exists()) {
                        exportDir.mkdirs();
                    }
                    File cacheFile = new File(exportDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(cacheFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }

                    if (savedToDownloads) {
                        Toast.makeText(MainActivity.this, "Saved to Downloads/NexusSpeak/" + safeName, Toast.LENGTH_LONG).show();
                    }

                    if (openShare || !savedToDownloads) {
                        Uri contentUri = FileProvider.getUriForFile(
                                MainActivity.this,
                                getPackageName() + ".fileprovider",
                                cacheFile
                        );
                        Intent shareIntent = new Intent(Intent.ACTION_SEND);
                        shareIntent.setType(safeMime);
                        shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                        shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                        shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(shareIntent, "Save or Share " + safeName));
                    }
                } catch (Throwable e) {
                    e.printStackTrace();
                    Toast.makeText(MainActivity.this, "Export failed: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    public class AndroidSpeechBridge {
        private SpeechRecognitionHelper speechHelper;

        public AndroidSpeechBridge() {
            speechHelper = new SpeechRecognitionHelper(MainActivity.this);
        }

        @android.webkit.JavascriptInterface
        public boolean isAvailable() {
            return speechHelper != null && speechHelper.isAvailable();
        }

        @android.webkit.JavascriptInterface
        public void startListening(final String langCode) {
            runOnUiThread(() -> {
                if (!hasAudioPermission()) {
                    requestAudioPermission();
                    return;
                }
                if (speechHelper == null) {
                    speechHelper = new SpeechRecognitionHelper(MainActivity.this);
                }
                speechHelper.startListening(langCode, new SpeechRecognitionHelper.SpeechCallback() {
                    @Override
                    public void onSpeechStart() {
                        runOnUiThread(() -> {
                            if (webView != null) {
                                webView.evaluateJavascript("window.onNativeSpeechStart && window.onNativeSpeechStart();", null);
                            }
                        });
                    }

                    @Override
                    public void onSpeechPartial(String partial) {
                        runOnUiThread(() -> {
                            if (webView != null && partial != null) {
                                String safe = org.json.JSONObject.quote(partial);
                                webView.evaluateJavascript("window.onNativeSpeechPartial && window.onNativeSpeechPartial(" + safe + ");", null);
                            }
                        });
                    }

                    @Override
                    public void onSpeechComplete(String finalText) {
                        runOnUiThread(() -> {
                            if (webView != null && finalText != null) {
                                String safe = org.json.JSONObject.quote(finalText);
                                webView.evaluateJavascript("window.onNativeSpeechComplete && window.onNativeSpeechComplete(" + safe + ");", null);
                            }
                        });
                    }

                    @Override
                    public void onSpeechError(String error) {
                        runOnUiThread(() -> {
                            if (webView != null) {
                                String safe = org.json.JSONObject.quote(error != null ? error : "Error");
                                webView.evaluateJavascript("window.onNativeSpeechError && window.onNativeSpeechError(" + safe + ");", null);
                            }
                        });
                    }

                    @Override
                    public void onRmsdBChanged(float rmsdB) {
                        runOnUiThread(() -> {
                            if (webView != null) {
                                webView.evaluateJavascript("window.onNativeRmsChanged && window.onNativeRmsChanged(" + rmsdB + ");", null);
                            }
                        });
                    }
                });
            });
        }

        @android.webkit.JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> {
                if (speechHelper != null) {
                    speechHelper.stopListening();
                }
            });
        }

        public void destroy() {
            if (speechHelper != null) {
                speechHelper.cancelAndDestroy();
            }
        }
    }

    private void setupFloatingPill() {
        layoutFloatingPill = findViewById(R.id.layout_floating_pill);
        tvFloatingPillText = findViewById(R.id.tv_floating_pill_text);

        if (layoutFloatingPill != null) {
            layoutFloatingPill.setOnClickListener(v -> {
                if (!hasOverlayPermission()) {
                    Toast.makeText(this, "Please enable 'Display over other apps' to activate floating bubble", Toast.LENGTH_SHORT).show();
                    requestOverlayPermission();
                    return;
                }
                if (!hasAudioPermission()) {
                    requestAudioPermission();
                    return;
                }

                if (isServiceRunning) {
                    stopFloatingService();
                } else {
                    startFloatingService();
                }
            });
        }
    }

    private boolean hasOverlayPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            return Settings.canDrawOverlays(this);
        }
        return true;
    }

    private boolean hasAudioPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestOverlayPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(intent, REQUEST_OVERLAY_CODE);
        }
    }

    private void requestAudioPermission() {
        ActivityCompat.requestPermissions(this,
                new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.MODIFY_AUDIO_SETTINGS},
                REQUEST_AUDIO_PERM_CODE);
    }

    private void requestInitialPermissions() {
        java.util.List<String> list = new java.util.ArrayList<>();
        if (!hasAudioPermission()) {
            list.add(Manifest.permission.RECORD_AUDIO);
            list.add(Manifest.permission.MODIFY_AUDIO_SETTINGS);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                list.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!list.isEmpty()) {
            ActivityCompat.requestPermissions(this, list.toArray(new String[0]), REQUEST_ALL_PERMS_CODE);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_OVERLAY_CODE) {
            if (hasOverlayPermission()) {
                Toast.makeText(this, "Permission granted! Starting Floating Bubble...", Toast.LENGTH_SHORT).show();
                startFloatingService();
            } else {
                Toast.makeText(this, "Display over other apps permission is required for the floating bubble", Toast.LENGTH_LONG).show();
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_AUDIO_PERM_CODE || requestCode == REQUEST_ALL_PERMS_CODE) {
            boolean audioGranted = false;
            for (int i = 0; i < permissions.length; i++) {
                if (Manifest.permission.RECORD_AUDIO.equals(permissions[i]) && grantResults[i] == PackageManager.PERMISSION_GRANTED) {
                    audioGranted = true;
                    break;
                }
            }
            if (pendingWebPermissionRequest != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    if (audioGranted) {
                        pendingWebPermissionRequest.grant(pendingWebPermissionRequest.getResources());
                    } else {
                        pendingWebPermissionRequest.deny();
                    }
                }
                pendingWebPermissionRequest = null;
            }
        }
    }

    private void startFloatingService() {
        if (!hasOverlayPermission()) {
            requestOverlayPermission();
            return;
        }
        try {
            Intent serviceIntent = new Intent(this, FloatingVoiceService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
            isServiceRunning = true;
            if (tvFloatingPillText != null) {
                tvFloatingPillText.setText("🛑 Stop Bubble");
            }
            Toast.makeText(this, "Floating Bubble Activated! Look for the mic icon on your screen.", Toast.LENGTH_LONG).show();
        } catch (Throwable e) {
            e.printStackTrace();
            Toast.makeText(this, "Could not start bubble: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void stopFloatingService() {
        try {
            Intent serviceIntent = new Intent(this, FloatingVoiceService.class);
            stopService(serviceIntent);
            isServiceRunning = false;
            if (tvFloatingPillText != null) {
                tvFloatingPillText.setText("🚀 Floating Bubble");
            }
            Toast.makeText(this, "Floating Assistant Stopped", Toast.LENGTH_SHORT).show();
        } catch (Throwable e) {
            e.printStackTrace();
        }
    }

    @Override
    protected void onDestroy() {
        try {
            if (bubbleStoppedReceiver != null) {
                unregisterReceiver(bubbleStoppedReceiver);
            }
        } catch (Throwable ignored) {}
        if (speechBridge != null) {
            speechBridge.destroy();
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
