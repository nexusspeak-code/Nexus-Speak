package com.nexusspeak.app;

import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.os.Build;
import android.os.IBinder;
import android.os.Vibrator;
import android.view.Display;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.OvershootInterpolator;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.app.NotificationCompat;

public class FloatingVoiceService extends Service {
    public static final String ACTION_BUBBLE_STOPPED = "com.nexusspeak.app.ACTION_BUBBLE_STOPPED";
    private static final String CHANNEL_ID = "nexus_floating_service_channel";
    private static final int NOTIFICATION_ID = 1001;

    private WindowManager windowManager;
    private View bubbleView;
    private View widgetView;
    private View dismissView;
    private FrameLayout dismissCircle;
    private View outsideBackdropView;
    private WindowManager.LayoutParams bubbleParams;
    private WindowManager.LayoutParams widgetParams;
    private WindowManager.LayoutParams dismissParams;
    private WindowManager.LayoutParams backdropParams;

    private boolean isWidgetOpen = false;
    private int savedBubbleX = 20;
    private int savedBubbleY = 400;

    private SpeechRecognitionHelper speechHelper;
    private ClipboardManager clipboardManager;
    private Vibrator vibrator;

    private int screenWidth = 1080;
    private int screenHeight = 1920;

    // Supported Languages
    private int currentLangIndex = 0;
    private final String[] langLabels = {
            "🇮🇳 தமிழ் (Tamil) ➔ 🇬🇧 English",
            "🇬🇧 English ➔ 🇮🇳 தமிழ் (Tamil)",
            "🇮🇳 ಕನ್ನಡ (Kannada) ➔ 🇬🇧 English",
            "🇮🇳 हिंदी (Hindi) ➔ 🇬🇧 English",
            "🇮🇳 తెలుగు (Telugu) ➔ 🇬🇧 English",
            "🇮🇳 മലയാളം (Malayalam) ➔ 🇬🇧 English",
            "🇪🇸 Español (Spanish) ➔ 🇬🇧 English"
    };
    private final String[] sourceCodes = {"ta-IN", "en-IN", "kn-IN", "hi-IN", "te-IN", "ml-IN", "es-ES"};
    private final String[] targetCodes = {"en", "ta", "en", "en", "en", "en", "en"};

    // Widget UI elements
    private TextView tvSpoken;
    private TextView tvTranslated;
    private TextView tvLangPill;
    private TextView tvTonePill;
    private TextView fwModeTranscribe, fwModeTranslate, fwModeRewrite;
    private TextView btnCopy;
    private FrameLayout btnMic;
    private ImageView imgMicIcon;

    private final String[] langShortLabels = {"TA➔EN", "EN➔TA", "KN➔EN", "HI➔EN", "TE➔EN", "ML➔EN", "ES➔EN"};
    private final String[] srcShortLabels = {"TA", "EN", "KN", "HI", "TE", "ML", "ES"};
    private final String[] toneKeys = {"natural", "professional", "friendly", "formal", "concise"};
    private final String[] toneShortLabels = {"✨Nat", "💼Prof", "😊Frnd", "🏛️Frml", "⚡Conc"};
    private int currentToneIndex = 0;

    private String rawTranslatedText = "";
    private String currentMode = "translate"; // transcribe | translate | rewrite
    private String currentTone = "natural";
    private boolean preferDirectMic = false;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                int fgsType = android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
                if (androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO)
                        == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    fgsType |= android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
                }
                startForeground(NOTIFICATION_ID, createNotification(), fgsType);
            } else {
                startForeground(NOTIFICATION_ID, createNotification());
            }
        } catch (Throwable e) {
            try {
                startForeground(NOTIFICATION_ID, createNotification());
            } catch (Throwable ignored) {}
        }

        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        clipboardManager = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        speechHelper = new SpeechRecognitionHelper(this);

        updateScreenDimensions();
        initDismissView();
        initBackdropView();
        initBubbleView();
        initWidgetView();
    }

    private int dpToPx(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    private int getOverlayLayoutFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void initDismissView() {
        LayoutInflater inflater = LayoutInflater.from(this);
        dismissView = inflater.inflate(R.layout.layout_bubble_dismiss, null);
        dismissCircle = dismissView.findViewById(R.id.dismiss_circle);

        dismissParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayLayoutFlag(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
                PixelFormat.TRANSLUCENT
        );
        dismissParams.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        dismissParams.y = dpToPx(28);
        dismissView.setVisibility(View.GONE);

        try {
            if (windowManager != null) {
                windowManager.addView(dismissView, dismissParams);
            }
        } catch (Throwable e) {
            android.util.Log.w("FloatingVoiceService", "Could not attach dismiss zone", e);
        }
    }

    private void initBackdropView() {
        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(0x1F000000);
        backdrop.setOnClickListener(v -> hideWidgetView());
        outsideBackdropView = backdrop;

        backdropParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                getOverlayLayoutFlag(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        backdropParams.gravity = Gravity.TOP | Gravity.START;
    }

    private void updateScreenDimensions() {
        if (windowManager != null) {
            Display display = windowManager.getDefaultDisplay();
            Point size = new Point();
            display.getSize(size);
            screenWidth = size.x;
            screenHeight = size.y;
        }
    }

    private void initBubbleView() {
        LayoutInflater inflater = LayoutInflater.from(this);
        bubbleView = inflater.inflate(R.layout.layout_floating_bubble, null);

        bubbleParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayLayoutFlag(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );

        bubbleParams.gravity = Gravity.TOP | Gravity.START;
        bubbleParams.x = 18;
        bubbleParams.y = Math.max(dpToPx(64), screenHeight / 2);
        savedBubbleX = bubbleParams.x;
        savedBubbleY = bubbleParams.y;

        // Facebook Messenger Chat Head: Drag + Bottom 'X' Dismiss + Click Icon to Toggle Open/Close
        bubbleView.setOnTouchListener(new View.OnTouchListener() {
            private int initialX, initialY, initialWidgetX, initialWidgetY;
            private float initialTouchX, initialTouchY;
            private boolean isDragging = false;
            private boolean hasEnteredDismissZone = false;
            private static final int CLICK_THRESHOLD = 14;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialX = bubbleParams.x;
                        initialY = bubbleParams.y;
                        initialWidgetX = widgetParams != null ? widgetParams.x : 0;
                        initialWidgetY = widgetParams != null ? widgetParams.y : 0;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        isDragging = false;
                        hasEnteredDismissZone = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - initialTouchX;
                        float dy = event.getRawY() - initialTouchY;
                        if (!isDragging && (Math.abs(dx) > CLICK_THRESHOLD || Math.abs(dy) > CLICK_THRESHOLD)) {
                            isDragging = true;
                            if (!isWidgetOpen) {
                                showDismissZone();
                            }
                        }
                        if (isDragging) {
                            int bw = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(52);
                            int bh = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(52);
                            int maxX = Math.max(0, screenWidth - bw);
                            int maxY = Math.max(0, screenHeight - bh);
                            bubbleParams.x = Math.max(0, Math.min(maxX, initialX + (int) dx));
                            bubbleParams.y = Math.max(0, Math.min(maxY, initialY + (int) dy));
                            if (bubbleView.getWindowToken() != null) {
                                windowManager.updateViewLayout(bubbleView, bubbleParams);
                            }

                            if (isWidgetOpen && widgetView != null && widgetView.getWindowToken() != null) {
                                // Move the open popup smoothly along with the Chat Head bubble!
                                int w = widgetView.getWidth() > 0 ? widgetView.getWidth() : dpToPx(340);
                                int h = widgetView.getHeight() > 0 ? widgetView.getHeight() : dpToPx(116);
                                widgetParams.x = Math.max(0, Math.min(Math.max(0, screenWidth - w), initialWidgetX + (int) dx));
                                widgetParams.y = Math.max(dpToPx(8), Math.min(Math.max(dpToPx(8), screenHeight - h - dpToPx(16)), initialWidgetY + (int) dy));
                                windowManager.updateViewLayout(widgetView, widgetParams);
                                savedBubbleY = bubbleParams.y;
                                return true;
                            }

                            float bubbleCenterX = bubbleParams.x + bw / 2f;
                            float bubbleCenterY = bubbleParams.y + bh / 2f;
                            float dismissCenterX = screenWidth / 2f;
                            float dismissCenterY = screenHeight - dpToPx(28 + 48);
                            double dist = Math.hypot(bubbleCenterX - dismissCenterX, bubbleCenterY - dismissCenterY);
                            boolean inZone = dist < dpToPx(74);

                            if (inZone && !hasEnteredDismissZone) {
                                hasEnteredDismissZone = true;
                                vibratePhone(28);
                                updateDismissCircleState(true);
                            } else if (!inZone && hasEnteredDismissZone) {
                                hasEnteredDismissZone = false;
                                updateDismissCircleState(false);
                            }
                        }
                        return true;

                    case MotionEvent.ACTION_UP:
                    case MotionEvent.ACTION_CANCEL:
                        hideDismissZone();
                        if (isWidgetOpen) {
                            if (!isDragging) {
                                hideWidgetView();
                            }
                            return true;
                        }
                        if (!isDragging) {
                            showWidgetView();
                        } else if (hasEnteredDismissZone) {
                            vibratePhone(38);
                            Toast.makeText(FloatingVoiceService.this, "Floating Bubble removed", Toast.LENGTH_SHORT).show();
                            stopSelf();
                        } else {
                            snapBubbleToEdge();
                        }
                        return true;
                }
                return false;
            }
        });

        try {
            if (windowManager != null && bubbleView != null) {
                windowManager.addView(bubbleView, bubbleParams);
            }
        } catch (Throwable e) {
            android.util.Log.e("FloatingVoiceService", "Error attaching bubble view", e);
            Toast.makeText(this, "Please enable 'Display over other apps' in Settings", Toast.LENGTH_LONG).show();
            stopSelf();
        }
    }

    private void showDismissZone() {
        if (dismissView != null) {
            dismissView.setVisibility(View.VISIBLE);
            dismissView.setAlpha(0f);
            dismissView.setTranslationY(dpToPx(24));
            dismissView.animate().alpha(1f).translationY(0f).setDuration(160).start();
            updateDismissCircleState(false);
        }
    }

    private void hideDismissZone() {
        if (dismissView != null) {
            dismissView.setVisibility(View.GONE);
            updateDismissCircleState(false);
        }
    }

    private void updateDismissCircleState(boolean active) {
        if (dismissCircle == null) return;
        dismissCircle.setBackgroundResource(active ? R.drawable.bg_dismiss_circle_active : R.drawable.bg_dismiss_circle);
        float scale = active ? 1.24f : 1.0f;
        dismissCircle.animate().scaleX(scale).scaleY(scale).setDuration(130).start();
    }

    private void snapBubbleToEdge() {
        int bubbleWidth = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(60);
        int bubbleHeight = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(60);
        int targetX = (bubbleParams.x + bubbleWidth / 2 < screenWidth / 2) ? dpToPx(8) : screenWidth - bubbleWidth - dpToPx(8);
        int clampedY = Math.max(dpToPx(32), Math.min(screenHeight - bubbleHeight - dpToPx(32), bubbleParams.y));
        savedBubbleX = targetX;
        savedBubbleY = clampedY;

        animateBubbleTo(targetX, clampedY, true);
    }

    private void animateBubbleTo(int targetX, int targetY, boolean overshoot) {
        final int startX = bubbleParams.x;
        final int startY = bubbleParams.y;
        ValueAnimator animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(220);
        if (overshoot) {
            animator.setInterpolator(new OvershootInterpolator(1.1f));
        }
        animator.addUpdateListener(animation -> {
            float t = (float) animation.getAnimatedValue();
            bubbleParams.x = Math.round(startX + (targetX - startX) * t);
            bubbleParams.y = Math.round(startY + (targetY - startY) * t);
            if (bubbleView != null && bubbleView.getWindowToken() != null && windowManager != null) {
                try {
                    windowManager.updateViewLayout(bubbleView, bubbleParams);
                } catch (Throwable ignored) {}
            }
        });
        animator.start();
    }

    private void initWidgetView() {
        LayoutInflater inflater = LayoutInflater.from(this);
        widgetView = inflater.inflate(R.layout.layout_floating_widget, null);

        int maxWidgetPx = dpToPx(368);
        int widgetWidth = screenWidth > 0 ? Math.min((int) (screenWidth * 0.94f), maxWidgetPx) : maxWidgetPx;

        widgetParams = new WindowManager.LayoutParams(
                widgetWidth,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayLayoutFlag(),
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );

        // Position cleanly near bubble (freely draggable anywhere on screen)
        widgetParams.gravity = Gravity.TOP | Gravity.START;
        widgetParams.x = Math.max(0, (screenWidth - widgetWidth) / 2);
        widgetParams.y = dpToPx(78);

        // Allow dragging the compact popup card anywhere (via top drag bar, output box, or card body)
        View dragHandleArea = widgetView.findViewById(R.id.drag_handle_area);
        View outputBox = widgetView.findViewById(R.id.layout_output_box);
        attachPopupDragListener(widgetView);
        attachPopupDragListener(dragHandleArea);
        attachPopupDragListener(outputBox);

        // Compact UI elements
        tvSpoken = widgetView.findViewById(R.id.tv_spoken_text);
        tvTranslated = widgetView.findViewById(R.id.tv_translated_text);
        tvLangPill = widgetView.findViewById(R.id.tv_lang_pill);
        tvTonePill = widgetView.findViewById(R.id.tv_tone_pill);
        btnMic = widgetView.findViewById(R.id.btn_floating_mic);
        imgMicIcon = widgetView.findViewById(R.id.img_widget_mic_icon);

        ImageButton btnMinimize = widgetView.findViewById(R.id.btn_minimize);
        ImageButton btnShare = widgetView.findViewById(R.id.btn_share_whatsapp);
        btnCopy = widgetView.findViewById(R.id.btn_copy_translation);
        TextView btnClear = widgetView.findViewById(R.id.btn_clear_text);

        // Mode switcher pills (Transcribe | Translate | Rewrite)
        fwModeTranscribe = widgetView.findViewById(R.id.fw_mode_transcribe);
        fwModeTranslate = widgetView.findViewById(R.id.fw_mode_translate);
        fwModeRewrite = widgetView.findViewById(R.id.fw_mode_rewrite);
        fwModeTranscribe.setOnClickListener(v -> setFloatingMode("transcribe"));
        fwModeTranslate.setOnClickListener(v -> setFloatingMode("translate"));
        fwModeRewrite.setOnClickListener(v -> setFloatingMode("rewrite"));

        // Language switcher pill
        updateLangLabels();
        tvLangPill.setOnClickListener(v -> {
            currentLangIndex = (currentLangIndex + 1) % langLabels.length;
            updateLangLabels();
            vibratePhone(25);
            Toast.makeText(this, langLabels[currentLangIndex], Toast.LENGTH_SHORT).show();
        });

        // Tone Cycle Pill (Natural -> Professional -> Friendly -> Formal -> Concise)
        tvTonePill.setOnClickListener(v -> {
            currentToneIndex = (currentToneIndex + 1) % toneKeys.length;
            setTone(toneKeys[currentToneIndex]);
            vibratePhone(20);
        });

        // Mic Button
        btnMic.setOnClickListener(v -> toggleListening());

        // Copy Button (Copies & minimizes cleanly)
        btnCopy.setOnClickListener(v -> {
            String textToCopy = tvTranslated.getText().toString();
            if (textToCopy.isEmpty() || textToCopy.startsWith("Output appears") || textToCopy.startsWith("Waiting for")) {
                textToCopy = tvSpoken.getText().toString();
            }

            if (!textToCopy.isEmpty() && !textToCopy.startsWith("Tap mic") && !textToCopy.startsWith("Listening")) {
                copyToClipboard(textToCopy);
                vibratePhone(40);
                Toast.makeText(FloatingVoiceService.this, "✓ Copied! Paste into your app", Toast.LENGTH_SHORT).show();
                hideWidgetView();
            } else {
                Toast.makeText(FloatingVoiceService.this, "Please speak something first", Toast.LENGTH_SHORT).show();
            }
        });

        setFloatingMode(currentMode);
        setTone(currentTone);

        // Share Button (Closes overlay cleanly first so System Share sheet opens in foreground)
        btnShare.setOnClickListener(v -> {
            String textToShare = tvTranslated.getText().toString();
            if (textToShare.isEmpty() || textToShare.startsWith("Output appears")
                    || textToShare.startsWith("Waiting for")
                    || textToShare.startsWith("Translating")
                    || textToShare.startsWith("Polishing")) {
                textToShare = tvSpoken.getText().toString();
            }
            if (!textToShare.isEmpty() && !textToShare.startsWith("Tap mic") && !textToShare.startsWith("⏳") && !textToShare.startsWith("🎙️") && !textToShare.startsWith("🔴")) {
                copyToClipboard(textToShare);
                hideWidgetView();
                shareToWhatsApp(textToShare);
            } else {
                Toast.makeText(FloatingVoiceService.this, "Speak a message before sharing", Toast.LENGTH_SHORT).show();
            }
        });

        // Retry / Clear Button
        btnClear.setOnClickListener(v -> {
            rawTranslatedText = "";
            tvSpoken.setText("Tap mic to speak...");
            tvTranslated.setText("Output appears here (auto-copied)");
            resetWaveform();
        });

        // Minimize Button
        btnMinimize.setOnClickListener(v -> hideWidgetView());
    }

    private void attachPopupDragListener(View target) {
        if (target == null) return;
        target.setOnTouchListener(new View.OnTouchListener() {
            private int startWidgetX, startWidgetY, startBubbleX, startBubbleY;
            private float touchX, touchY;
            private boolean draggingCard = false;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startWidgetX = widgetParams.x;
                        startWidgetY = widgetParams.y;
                        startBubbleX = bubbleParams.x;
                        startBubbleY = bubbleParams.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        draggingCard = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - touchX;
                        float dy = event.getRawY() - touchY;
                        if (!draggingCard && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
                            draggingCard = true;
                        }
                        if (draggingCard) {
                            int w = widgetView.getWidth() > 0 ? widgetView.getWidth() : dpToPx(340);
                            int h = widgetView.getHeight() > 0 ? widgetView.getHeight() : dpToPx(116);
                            int newWX = Math.max(0, Math.min(Math.max(0, screenWidth - w), startWidgetX + (int) dx));
                            int newWY = Math.max(dpToPx(8), Math.min(Math.max(dpToPx(8), screenHeight - h - dpToPx(16)), startWidgetY + (int) dy));
                            int appliedDx = newWX - startWidgetX;
                            int appliedDy = newWY - startWidgetY;
                            widgetParams.x = newWX;
                            widgetParams.y = newWY;
                            if (widgetView.getWindowToken() != null && windowManager != null) {
                                windowManager.updateViewLayout(widgetView, widgetParams);
                            }

                            if (bubbleView != null && bubbleView.getWindowToken() != null) {
                                int bw = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(52);
                                int bh = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(52);
                                bubbleParams.x = Math.max(0, Math.min(Math.max(0, screenWidth - bw), startBubbleX + appliedDx));
                                bubbleParams.y = Math.max(0, Math.min(Math.max(0, screenHeight - bh), startBubbleY + appliedDy));
                                windowManager.updateViewLayout(bubbleView, bubbleParams);
                                savedBubbleY = bubbleParams.y;
                            }
                        }
                        return true;
                }
                return false;
            }
        });
    }

    private void updateLangLabels() {
        if (tvLangPill == null) return;
        if ("transcribe".equals(currentMode)) {
            tvLangPill.setText(srcShortLabels[currentLangIndex]);
        } else {
            tvLangPill.setText(langShortLabels[currentLangIndex]);
        }
    }

    private void setFloatingMode(String mode) {
        currentMode = mode;
        styleModePill(fwModeTranscribe, "transcribe".equals(mode));
        styleModePill(fwModeTranslate, "translate".equals(mode));
        styleModePill(fwModeRewrite, "rewrite".equals(mode));
        updateLangLabels();
    }

    private void setTone(String tone) {
        currentTone = tone;
        if (tvTonePill != null) {
            tvTonePill.setText(toneShortLabels[currentToneIndex]);
        }
        if (!rawTranslatedText.isEmpty()) {
            applyToneToText(rawTranslatedText);
            copyToClipboard(tvTranslated.getText().toString());
        }
    }

    private void styleModePill(TextView tv, boolean active) {
        if (tv == null) return;
        if (active) {
            tv.setBackgroundResource(R.drawable.bg_action_gradient);
            tv.setTextColor(0xFFFFFFFF);
        } else {
            tv.setBackground(null);
            tv.setTextColor(0xFF94A3B8);
        }
    }

    private void applyToneToText(String baseText) {
        String targetCode = "transcribe".equals(currentMode) ? sourceCodes[currentLangIndex] : targetCodes[currentLangIndex];
        String effectiveTone = ("rewrite".equals(currentMode) && "natural".equals(currentTone)) ? "professional" : currentTone;
        String polished = TranslationHelper.polishTone(baseText, effectiveTone, targetCode);
        tvTranslated.setText(polished);
    }

    private void toggleListening() {
        if (speechHelper.isCurrentlyListening()) {
            speechHelper.stopListening();
            tvSpoken.setText("⏳ Processing speech...");
            resetWaveform();
            return;
        }

        String sourceLang = sourceCodes[currentLangIndex];
        String targetLang = targetCodes[currentLangIndex];

        tvSpoken.setText("⏳ Connecting mic...");
        tvTranslated.setText("Waiting for speech...");

        SpeechRecognitionHelper.SpeechCallback callback = new SpeechRecognitionHelper.SpeechCallback() {
            @Override
            public void onSpeechStart() {
                vibratePhone(25);
                tvSpoken.setText(speechHelper.isUsingDirectRecorder()
                        ? "🔴 Recording... Tap Mic to stop"
                        : "🎙️ Listening... Speak now");
            }

            @Override
            public void onSpeechPartial(String partial) {
                tvSpoken.setText(partial);
            }

            @Override
            public void onSpeechComplete(String finalText) {
                tvSpoken.setText(finalText);
                tvTranslated.setText("transcribe".equals(currentMode) ? "Polishing..." : "Translating...");
                resetWaveform();

                TranslationHelper.processSpeech(
                        finalText,
                        currentMode,
                        currentTone,
                        sourceLang,
                        targetLang,
                        new TranslationHelper.ProcessCallback() {
                            @Override
                            public void onSuccess(String coreText, String polishedText) {
                                rawTranslatedText = coreText;
                                tvTranslated.setText(polishedText);
                                copyToClipboard(polishedText);
                                vibratePhone(45);
                                Toast.makeText(FloatingVoiceService.this, "✓ Copied! Ready to paste", Toast.LENGTH_SHORT).show();
                            }

                            @Override
                            public void onError(String fallbackCore, String error) {
                                rawTranslatedText = fallbackCore;
                                tvTranslated.setText(fallbackCore);
                                copyToClipboard(fallbackCore);
                            }
                        }
                );
            }

            @Override
            public void onSpeechError(String error) {
                resetWaveform();
                if (!preferDirectMic && error != null && (error.contains("No speech") || error.contains("Client") || error.contains("Audio"))) {
                    preferDirectMic = true;
                    tvSpoken.setText("Direct Mic ready — tap Mic to speak!");
                } else {
                    tvSpoken.setText(error != null ? error : "Tap mic to try again");
                }
            }

            @Override
            public void onRmsdBChanged(float rmsdB) {
                animateWaveform(rmsdB);
            }
        };

        if (preferDirectMic) {
            speechHelper.startDirectRecording(sourceLang, callback);
        } else {
            speechHelper.startListening(sourceLang, true, callback);
        }
    }

    private void animateWaveform(float rmsdB) {
        if (btnMic == null) return;
        float normalized = Math.max(0f, Math.min(10f, rmsdB));
        float scale = 1.0f + (normalized / 10f) * 0.16f;
        btnMic.setScaleX(scale);
        btnMic.setScaleY(scale);
    }

    private void resetWaveform() {
        if (btnMic != null) {
            btnMic.animate().scaleX(1.0f).scaleY(1.0f).setDuration(120).start();
        }
    }

    private void shareToWhatsApp(String text) {
        try {
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, text);
            sendIntent.setType("text/plain");
            Intent chooser = Intent.createChooser(sendIntent, "Share via...");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(chooser);
        } catch (Throwable e) {
            Toast.makeText(this, "Could not open share sheet: " + e.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    private void copyToClipboard(String text) {
        ClipData clip = ClipData.newPlainText("Nexus Speak", text);
        clipboardManager.setPrimaryClip(clip);
    }

    private void vibratePhone(long ms) {
        try {
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(ms);
            }
        } catch (Exception ignored) {}
    }

    private void showWidgetView() {
        if (isWidgetOpen) return;
        try {
            updateScreenDimensions();
            savedBubbleX = bubbleParams.x;
            savedBubbleY = bubbleParams.y;

            // Z-order bottom-to-top: 1) Outside Tap Backdrop -> 2) Popup Card -> 3) Messenger Chat Head Icon
            if (outsideBackdropView != null && outsideBackdropView.getWindowToken() == null) {
                windowManager.addView(outsideBackdropView, backdropParams);
            }

            int bw = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(52);
            int bh = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(52);
            int maxWidgetPx = dpToPx(368);
            int widgetWidth = screenWidth > 0 ? Math.min((int) (screenWidth * 0.94f), maxWidgetPx) : maxWidgetPx;

            widgetView.measure(
                    View.MeasureSpec.makeMeasureSpec(widgetWidth, View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)
            );
            int widgetH = widgetView.getMeasuredHeight() > 0 ? widgetView.getMeasuredHeight() : dpToPx(112);

            widgetParams.width = widgetWidth;
            widgetParams.x = Math.max(0, (screenWidth - widgetWidth) / 2);

            // Open popup right next to where the bubble currently is (top, middle, or bottom!)
            int dockedBubbleX = (savedBubbleX + bw / 2 < screenWidth / 2)
                    ? dpToPx(12)
                    : Math.max(0, screenWidth - bw - dpToPx(12));
            int dockedBubbleY;
            if (savedBubbleY > screenHeight * 0.55f) {
                int targetWidgetY = Math.max(dpToPx(24), savedBubbleY - widgetH - dpToPx(6));
                widgetParams.y = targetWidgetY;
                dockedBubbleY = Math.min(screenHeight - bh - dpToPx(16), targetWidgetY + widgetH + dpToPx(6));
            } else {
                dockedBubbleY = Math.max(dpToPx(12), Math.min(screenHeight - bh - widgetH - dpToPx(24), savedBubbleY));
                widgetParams.y = dockedBubbleY + bh + dpToPx(6);
            }

            if (widgetView != null && widgetView.getWindowToken() == null) {
                windowManager.addView(widgetView, widgetParams);
            }

            if (bubbleView != null) {
                if (bubbleView.getWindowToken() != null) {
                    windowManager.removeView(bubbleView);
                }
                windowManager.addView(bubbleView, bubbleParams);
                animateBubbleTo(dockedBubbleX, dockedBubbleY, true);
            }
            isWidgetOpen = true;
        } catch (Throwable e) {
            e.printStackTrace();
        }
    }

    private void hideWidgetView() {
        if (!isWidgetOpen && (widgetView == null || widgetView.getWindowToken() == null)) return;
        try {
            isWidgetOpen = false;
            if (speechHelper != null && speechHelper.isCurrentlyListening()) {
                speechHelper.stopListening();
                resetWaveform();
            }
            if (widgetView != null && widgetView.getWindowToken() != null) {
                windowManager.removeView(widgetView);
            }
            if (outsideBackdropView != null && outsideBackdropView.getWindowToken() != null) {
                windowManager.removeView(outsideBackdropView);
            }
            if (bubbleView != null) {
                if (bubbleView.getWindowToken() == null) {
                    windowManager.addView(bubbleView, bubbleParams);
                }
                animateBubbleTo(savedBubbleX, savedBubbleY, true);
            }
        } catch (Throwable e) {
            e.printStackTrace();
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Nexus Speak Floating Service",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Floating Voice Bubble active over WhatsApp");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification createNotification() {
        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this,
                0,
                notificationIntent,
                PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Nexus Flow Active")
                .setContentText("Tap floating bubble anytime to speak & paste into WhatsApp")
                .setSmallIcon(R.drawable.ic_mic)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        try {
            if (speechHelper != null) {
                speechHelper.stopListening();
            }
        } catch (Throwable ignored) {}
        try {
            if (bubbleView != null && bubbleView.getWindowToken() != null && windowManager != null) {
                windowManager.removeView(bubbleView);
            }
        } catch (Throwable ignored) {}
        try {
            if (widgetView != null && widgetView.getWindowToken() != null && windowManager != null) {
                windowManager.removeView(widgetView);
            }
        } catch (Throwable ignored) {}
        try {
            if (outsideBackdropView != null && outsideBackdropView.getWindowToken() != null && windowManager != null) {
                windowManager.removeView(outsideBackdropView);
            }
        } catch (Throwable ignored) {}
        try {
            if (dismissView != null && dismissView.getWindowToken() != null && windowManager != null) {
                windowManager.removeView(dismissView);
            }
        } catch (Throwable ignored) {}
        try {
            Intent stoppedIntent = new Intent(ACTION_BUBBLE_STOPPED);
            stoppedIntent.setPackage(getPackageName());
            sendBroadcast(stoppedIntent);
        } catch (Throwable ignored) {}
    }
}
