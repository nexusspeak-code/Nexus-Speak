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
    private TextView tvStatus;
    private TextView tvSpoken;
    private TextView tvTranslated;
    private TextView tvSourceLabel;
    private TextView tvTargetLabel;
    private TextView tvOriginalLabel;
    private TextView tvTranslatedLabel;
    private TextView tvAutoCopyBadge;
    private TextView fwModeTranscribe, fwModeTranslate, fwModeRewrite;
    private TextView chipNatural, chipProfessional, chipFriendly, chipFormal, chipConcise;
    private Button btnCopy;
    private FrameLayout btnMic;
    private ImageView imgMicIcon;
    private View[] waveBars;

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
        backdrop.setBackgroundColor(0x38000000);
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
        bubbleParams.y = Math.max(dpToPx(48), screenHeight / 3);
        savedBubbleX = bubbleParams.x;
        savedBubbleY = bubbleParams.y;

        // Facebook Messenger Chat Head: Drag + Bottom 'X' Dismiss + Click Icon to Toggle Open/Close
        bubbleView.setOnTouchListener(new View.OnTouchListener() {
            private int initialX, initialY;
            private float initialTouchX, initialTouchY;
            private boolean isDragging = false;
            private boolean hasEnteredDismissZone = false;
            private static final int CLICK_THRESHOLD = 16;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialX = bubbleParams.x;
                        initialY = bubbleParams.y;
                        initialTouchX = event.getRawX();
                        initialTouchY = event.getRawY();
                        isDragging = false;
                        hasEnteredDismissZone = false;
                        return true;

                    case MotionEvent.ACTION_MOVE:
                        if (isWidgetOpen) {
                            return true;
                        }
                        float dx = event.getRawX() - initialTouchX;
                        float dy = event.getRawY() - initialTouchY;
                        if (!isDragging && (Math.abs(dx) > CLICK_THRESHOLD || Math.abs(dy) > CLICK_THRESHOLD)) {
                            isDragging = true;
                            showDismissZone();
                        }
                        if (isDragging) {
                            int bw = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(60);
                            int bh = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(60);
                            int maxX = Math.max(0, screenWidth - bw);
                            int maxY = Math.max(0, screenHeight - bh);
                            bubbleParams.x = Math.max(0, Math.min(maxX, initialX + (int) dx));
                            bubbleParams.y = Math.max(0, Math.min(maxY, initialY + (int) dy));
                            if (bubbleView.getWindowToken() != null) {
                                windowManager.updateViewLayout(bubbleView, bubbleParams);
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
                            // Clicking docked Messenger Chat Head closes the popup cleanly
                            hideWidgetView();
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

        int maxWidgetPx = dpToPx(356);
        int widgetWidth = screenWidth > 0 ? Math.min((int) (screenWidth * 0.92f), maxWidgetPx) : maxWidgetPx;

        widgetParams = new WindowManager.LayoutParams(
                widgetWidth,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayLayoutFlag(),
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );

        // Dock card cleanly right beneath the Messenger Chat Head icon at top-center
        widgetParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        widgetParams.y = dpToPx(106);

        // UI elements
        tvStatus = widgetView.findViewById(R.id.tv_widget_status);
        tvSpoken = widgetView.findViewById(R.id.tv_spoken_text);
        tvTranslated = widgetView.findViewById(R.id.tv_translated_text);
        tvSourceLabel = widgetView.findViewById(R.id.tv_source_lang_label);
        tvTargetLabel = widgetView.findViewById(R.id.tv_target_lang_label);
        tvOriginalLabel = widgetView.findViewById(R.id.tv_original_label);
        tvTranslatedLabel = widgetView.findViewById(R.id.tv_translated_label);
        tvAutoCopyBadge = widgetView.findViewById(R.id.tv_auto_copy_badge);
        btnMic = widgetView.findViewById(R.id.btn_floating_mic);
        imgMicIcon = widgetView.findViewById(R.id.img_widget_mic_icon);

        // Waveform bars
        waveBars = new View[]{
                widgetView.findViewById(R.id.wave_bar_1),
                widgetView.findViewById(R.id.wave_bar_2),
                widgetView.findViewById(R.id.wave_bar_3),
                widgetView.findViewById(R.id.wave_bar_4),
                widgetView.findViewById(R.id.wave_bar_5),
                widgetView.findViewById(R.id.wave_bar_6),
                widgetView.findViewById(R.id.wave_bar_7)
        };

        ImageButton btnMinimize = widgetView.findViewById(R.id.btn_minimize);
        ImageButton btnShare = widgetView.findViewById(R.id.btn_share_whatsapp);
        btnCopy = widgetView.findViewById(R.id.btn_copy_translation);
        Button btnClear = widgetView.findViewById(R.id.btn_clear_text);
        LinearLayout layoutLang = widgetView.findViewById(R.id.layout_lang_capsule);

        // Mode switcher pills (Transcribe | Translate | Rewrite)
        fwModeTranscribe = widgetView.findViewById(R.id.fw_mode_transcribe);
        fwModeTranslate = widgetView.findViewById(R.id.fw_mode_translate);
        fwModeRewrite = widgetView.findViewById(R.id.fw_mode_rewrite);
        fwModeTranscribe.setOnClickListener(v -> setFloatingMode("transcribe"));
        fwModeTranslate.setOnClickListener(v -> setFloatingMode("translate"));
        fwModeRewrite.setOnClickListener(v -> setFloatingMode("rewrite"));

        // Tone chips
        chipNatural = widgetView.findViewById(R.id.chip_tone_natural);
        chipProfessional = widgetView.findViewById(R.id.chip_tone_professional);
        chipFriendly = widgetView.findViewById(R.id.chip_tone_friendly);
        chipFormal = widgetView.findViewById(R.id.chip_tone_formal);
        chipConcise = widgetView.findViewById(R.id.chip_tone_concise);

        // Language switcher toggle
        updateLangLabels();
        layoutLang.setOnClickListener(v -> {
            currentLangIndex = (currentLangIndex + 1) % langLabels.length;
            updateLangLabels();
            vibratePhone(25);
            Toast.makeText(this, "Language: " + langLabels[currentLangIndex], Toast.LENGTH_SHORT).show();
        });

        // Tone Selector
        chipNatural.setOnClickListener(v -> setTone("natural"));
        chipProfessional.setOnClickListener(v -> setTone("professional"));
        chipFriendly.setOnClickListener(v -> setTone("friendly"));
        chipFormal.setOnClickListener(v -> setTone("formal"));
        chipConcise.setOnClickListener(v -> setTone("concise"));

        // Mic Button
        btnMic.setOnClickListener(v -> toggleListening());

        if (tvAutoCopyBadge != null) {
            tvAutoCopyBadge.setText("AUTO-COPY ON");
            tvAutoCopyBadge.setTextColor(0xFFA7F3D0);
        }

        // Copy Button (Copies & Auto-Minimizes so WhatsApp/target app is immediately open)
        btnCopy.setText("📋 Copy & Paste in App");
        btnCopy.setOnClickListener(v -> {
            String textToCopy = tvTranslated.getText().toString();
            if (textToCopy.isEmpty() || textToCopy.startsWith("Translated") || textToCopy.startsWith("Waiting for")) {
                textToCopy = tvSpoken.getText().toString();
            }

            if (!textToCopy.isEmpty() && !textToCopy.startsWith("Speak now") && !textToCopy.startsWith("Listening")) {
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

        // Share to WhatsApp Button
        btnShare.setOnClickListener(v -> {
            String textToShare = tvTranslated.getText().toString();
            if (!textToShare.isEmpty() && !textToShare.startsWith("Translated English")) {
                shareToWhatsApp(textToShare);
            } else {
                Toast.makeText(FloatingVoiceService.this, "Speak a message before sharing", Toast.LENGTH_SHORT).show();
            }
        });

        // Retry / Clear Button
        btnClear.setOnClickListener(v -> {
            rawTranslatedText = "";
            tvSpoken.setText("Speak now to see real-time transcription...");
            tvTranslated.setText("Translated English text will appear here");
            tvStatus.setText("Tap mic to speak");
            resetWaveform();
        });

        // Minimize Button
        btnMinimize.setOnClickListener(v -> hideWidgetView());
    }

    private void updateLangLabels() {
        String src;
        String tgt;
        String origTag;
        if (currentLangIndex == 0) {
            src = "🇮🇳 தமிழ் (Tamil)"; tgt = "🇬🇧 English"; origTag = "தமிழ்";
        } else if (currentLangIndex == 1) {
            src = "🇬🇧 English"; tgt = "🇮🇳 தமிழ் (Tamil)"; origTag = "ENGLISH";
        } else if (currentLangIndex == 2) {
            src = "🇮🇳 ಕನ್ನಡ (Kannada)"; tgt = "🇬🇧 English"; origTag = "ಕನ್ನಡ";
        } else if (currentLangIndex == 3) {
            src = "🇮🇳 हिंदी (Hindi)"; tgt = "🇬🇧 English"; origTag = "हिंदी";
        } else if (currentLangIndex == 4) {
            src = "🇮🇳 తెలుగు (Telugu)"; tgt = "🇬🇧 English"; origTag = "తెలుగు";
        } else if (currentLangIndex == 5) {
            src = "🇮🇳 മലയാളം (Malayalam)"; tgt = "🇬🇧 English"; origTag = "മലയാളം";
        } else {
            src = "🇪🇸 Español (Spanish)"; tgt = "🇬🇧 English"; origTag = "ESPAÑOL";
        }

        tvSourceLabel.setText(src);
        if ("transcribe".equals(currentMode)) {
            tvTargetLabel.setText("Same Language");
            if (tvTranslatedLabel != null) tvTranslatedLabel.setText("TRANSCRIBED OUTPUT (" + origTag + ")");
        } else {
            tvTargetLabel.setText(tgt);
            String outTag = "en".equals(targetCodes[currentLangIndex]) ? "EN" : "தமிழ்";
            String modeTag = "rewrite".equals(currentMode) ? "AI REWRITE" : "READY TO PASTE";
            if (tvTranslatedLabel != null) tvTranslatedLabel.setText(modeTag + " (" + outTag + ")");
        }
        if (tvOriginalLabel != null) tvOriginalLabel.setText("ORIGINAL SPEECH (" + origTag + ")");
    }

    private void setFloatingMode(String mode) {
        currentMode = mode;
        stylePill(fwModeTranscribe, "transcribe".equals(mode), false);
        stylePill(fwModeTranslate, "translate".equals(mode), false);
        stylePill(fwModeRewrite, "rewrite".equals(mode), false);
        updateLangLabels();
    }

    private void setTone(String tone) {
        currentTone = tone;
        stylePill(chipNatural, "natural".equals(tone), true);
        stylePill(chipProfessional, "professional".equals(tone), true);
        stylePill(chipFriendly, "friendly".equals(tone), true);
        stylePill(chipFormal, "formal".equals(tone), true);
        stylePill(chipConcise, "concise".equals(tone), true);

        if (!rawTranslatedText.isEmpty()) {
            applyToneToText(rawTranslatedText);
            copyToClipboard(tvTranslated.getText().toString());
        }
    }

    private void stylePill(TextView tv, boolean active, boolean isChip) {
        if (tv == null) return;
        if (active) {
            tv.setBackgroundResource(R.drawable.bg_action_gradient);
            tv.setTextColor(0xFFFFFFFF);
        } else {
            if (isChip) {
                tv.setBackgroundResource(R.drawable.bg_chip_tone);
            } else {
                tv.setBackground(null);
            }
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
            tvStatus.setText("⏳ Processing speech...");
            resetWaveform();
            return;
        }

        String sourceLang = sourceCodes[currentLangIndex];
        String targetLang = targetCodes[currentLangIndex];

        tvStatus.setText("⏳ Connecting mic...");
        tvSpoken.setText("Listening...");
        tvTranslated.setText("Waiting for speech to finish...");

        SpeechRecognitionHelper.SpeechCallback callback = new SpeechRecognitionHelper.SpeechCallback() {
            @Override
            public void onSpeechStart() {
                vibratePhone(25);
                if (speechHelper.isUsingDirectRecorder()) {
                    tvStatus.setText("🔴 Recording! Tap Mic again when done");
                } else {
                    tvStatus.setText("🎙️ Mic Ready! Speak now...");
                }
            }

            @Override
            public void onSpeechPartial(String partial) {
                tvSpoken.setText(partial);
            }

            @Override
            public void onSpeechComplete(String finalText) {
                tvSpoken.setText(finalText);
                tvStatus.setText("transcribe".equals(currentMode) ? "Polishing speech..." : "Translating speech...");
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
                                tvStatus.setText("✓ Ready! Auto-copied to clipboard.");
                                copyToClipboard(polishedText);
                                vibratePhone(45);
                                Toast.makeText(FloatingVoiceService.this, "✓ Copied! Ready to paste", Toast.LENGTH_SHORT).show();
                            }

                            @Override
                            public void onError(String fallbackCore, String error) {
                                rawTranslatedText = fallbackCore;
                                tvTranslated.setText(fallbackCore);
                                tvStatus.setText("Direct speech copied.");
                                copyToClipboard(fallbackCore);
                            }
                        }
                );
            }

            @Override
            public void onSpeechError(String error) {
                resetWaveform();
                // If OS SpeechRecognizer fails over WhatsApp, automatically switch to Direct Mic Mode for next tap
                if (!preferDirectMic && error != null && (error.contains("No speech") || error.contains("Client") || error.contains("Audio"))) {
                    preferDirectMic = true;
                    tvStatus.setText("Switched to Direct Mic! Tap Mic to speak, tap again to stop.");
                } else {
                    tvStatus.setText(error);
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
        float normalized = Math.max(0, Math.min(10, rmsdB));
        int baseHeight = 12;
        int maxExtra = 26;

        for (int i = 0; i < waveBars.length; i++) {
            if (waveBars[i] != null) {
                float multiplier = (float) Math.sin((i + 1) * 0.8f);
                int h = (int) (baseHeight + (normalized / 10f) * maxExtra * Math.abs(multiplier));
                LinearLayout.LayoutParams lp = (LinearLayout.LayoutParams) waveBars[i].getLayoutParams();
                lp.height = Math.max(6, h);
                waveBars[i].setLayoutParams(lp);
            }
        }
    }

    private void resetWaveform() {
        for (View bar : waveBars) {
            if (bar != null) {
                LinearLayout.LayoutParams lp = (LinearLayout.LayoutParams) bar.getLayoutParams();
                lp.height = 10;
                bar.setLayoutParams(lp);
            }
        }
    }

    private void shareToWhatsApp(String text) {
        try {
            Intent sendIntent = new Intent();
            sendIntent.setAction(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, text);
            sendIntent.setType("text/plain");
            sendIntent.setPackage("com.whatsapp");
            sendIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(sendIntent);
        } catch (Exception e) {
            // Fallback to generic chooser
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, text);
            sendIntent.setType("text/plain");
            Intent chooser = Intent.createChooser(sendIntent, "Send text to...");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(chooser);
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
            int bw = bubbleView.getWidth() > 0 ? bubbleView.getWidth() : dpToPx(60);
            int bh = bubbleView.getHeight() > 0 ? bubbleView.getHeight() : dpToPx(60);
            int dockedBubbleY = dpToPx(38);
            int dockedBubbleX = Math.max(0, (screenWidth - bw) / 2);

            widgetParams.y = dockedBubbleY + bh + dpToPx(8);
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
