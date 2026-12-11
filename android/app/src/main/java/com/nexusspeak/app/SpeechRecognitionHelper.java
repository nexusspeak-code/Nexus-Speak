package com.nexusspeak.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

public class SpeechRecognitionHelper {
    private static final String TAG = "NexusSpeech";
    private static final int SAMPLE_RATE = 16000;

    public interface SpeechCallback {
        void onSpeechStart();
        void onSpeechPartial(String partial);
        void onSpeechComplete(String finalText);
        void onSpeechError(String error);
        default void onRmsdBChanged(float rmsdB) {}
    }

    private final Context context;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer speechRecognizer;
    private boolean isListening = false;
    private String lastPartialText = "";

    // Direct AudioRecord fallback state (works over any app even if OEM restricts SpeechRecognizer)
    private AudioRecord audioRecord;
    private volatile boolean isDirectRecording = false;
    private ByteArrayOutputStream pcmBuffer;
    private Thread recordingThread;
    private String directLangCode = "ta-IN";
    private SpeechCallback directCallback;

    public SpeechRecognitionHelper(Context context) {
        this.context = context;
    }

    public boolean isAvailable() {
        return SpeechRecognizer.isRecognitionAvailable(context);
    }

    public void startListening(String languageCode, SpeechCallback callback) {
        startListening(languageCode, false, callback);
    }

    public void startListening(String languageCode, boolean extendedTimeout, SpeechCallback callback) {
        cancelAndDestroy();
        lastPartialText = "";

        if (!isAvailable()) {
            startDirectRecording(languageCode, callback);
            return;
        }

        try {
            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context);
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageCode);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, languageCode);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, extendedTimeout ? 2200L : 900L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, extendedTimeout ? 1500L : 650L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, extendedTimeout ? 4000L : 800L);

            speechRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onReadyForSpeech(Bundle params) {
                    isListening = true;
                    callback.onSpeechStart();
                }

                @Override
                public void onBeginningOfSpeech() {
                    Log.d(TAG, "Speech started");
                }

                @Override
                public void onRmsChanged(float rmsdB) {
                    callback.onRmsdBChanged(rmsdB);
                }

                @Override
                public void onBufferReceived(byte[] buffer) {
                }

                @Override
                public void onEndOfSpeech() {
                    isListening = false;
                }

                @Override
                public void onError(int error) {
                    isListening = false;
                    // If partial text was already captured before timeout/no-match, use it cleanly
                    if ((error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                            && lastPartialText != null && !lastPartialText.trim().isEmpty()) {
                        String recovered = lastPartialText.trim();
                        lastPartialText = "";
                        callback.onSpeechComplete(recovered);
                        cancelAndDestroy();
                        return;
                    }
                    String message = getErrorMessage(error);
                    Log.e(TAG, "SpeechRecognizer error: " + message + " (code " + error + ")");
                    callback.onSpeechError(message);
                    cancelAndDestroy();
                }

                @Override
                public void onResults(Bundle results) {
                    isListening = false;
                    ArrayList<String> matches = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    String recognized = (matches != null && !matches.isEmpty()) ? matches.get(0) : lastPartialText;
                    if (recognized != null && !recognized.trim().isEmpty()) {
                        lastPartialText = "";
                        callback.onSpeechComplete(recognized.trim());
                    } else {
                        callback.onSpeechError("No speech detected. Please tap mic and try again.");
                    }
                    cancelAndDestroy();
                }

                @Override
                public void onPartialResults(Bundle partialResults) {
                    ArrayList<String> matches = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                    if (matches != null && !matches.isEmpty()) {
                        String partial = matches.get(0);
                        if (partial != null && !partial.trim().isEmpty()) {
                            lastPartialText = partial.trim();
                            callback.onSpeechPartial(lastPartialText);
                        }
                    }
                }

                @Override
                public void onEvent(int eventType, Bundle params) {
                }
            });

            speechRecognizer.startListening(intent);
        } catch (Exception e) {
            isListening = false;
            Log.e(TAG, "SpeechRecognizer failed, falling back to direct AudioRecord", e);
            startDirectRecording(languageCode, callback);
        }
    }

    @SuppressLint("MissingPermission")
    public void startDirectRecording(String languageCode, SpeechCallback callback) {
        cancelAndDestroy();
        directLangCode = languageCode;
        directCallback = callback;

        try {
            int minBuf = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
            );
            int bufferSize = Math.max(minBuf * 2, 4096);

            try {
                audioRecord = new AudioRecord(
                        MediaRecorder.AudioSource.VOICE_RECOGNITION,
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufferSize
                );
                if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) {
                    audioRecord.release();
                    audioRecord = null;
                }
            } catch (Exception ignored) {}

            if (audioRecord == null) {
                audioRecord = new AudioRecord(
                        MediaRecorder.AudioSource.MIC,
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufferSize
                );
            }

            if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) {
                callback.onSpeechError("Microphone access unavailable. Check Microphone permission.");
                return;
            }

            pcmBuffer = new ByteArrayOutputStream();
            isDirectRecording = true;
            isListening = true;
            audioRecord.startRecording();
            callback.onSpeechStart();

            recordingThread = new Thread(() -> {
                byte[] buf = new byte[2048];
                while (isDirectRecording && audioRecord != null) {
                    int read = audioRecord.read(buf, 0, buf.length);
                    if (read > 0) {
                        pcmBuffer.write(buf, 0, read);
                        // Compute RMS dB for live waveform visualization
                        long sumSq = 0;
                        for (int i = 0; i + 1 < read; i += 2) {
                            short sample = (short) ((buf[i] & 0xff) | (buf[i + 1] << 8));
                            sumSq += (long) sample * sample;
                        }
                        double rms = Math.sqrt(sumSq / Math.max(1.0, read / 2.0));
                        final float db = (float) Math.max(0.0, Math.min(10.0, (rms / 2500.0) * 10.0));
                        mainHandler.post(() -> {
                            if (isDirectRecording && directCallback != null) {
                                directCallback.onRmsdBChanged(db);
                            }
                        });
                    }
                }
            });
            recordingThread.start();
        } catch (Exception e) {
            isDirectRecording = false;
            isListening = false;
            Log.e(TAG, "Direct AudioRecord error", e);
            callback.onSpeechError("Mic error: " + e.getMessage());
        }
    }

    public void stopListening() {
        if (isDirectRecording) {
            stopDirectRecordingAndTranscribe();
            return;
        }
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
            } catch (Exception ignored) {
            }
        }
        isListening = false;
    }

    private void stopDirectRecordingAndTranscribe() {
        isDirectRecording = false;
        isListening = false;

        try {
            if (audioRecord != null) {
                audioRecord.stop();
                audioRecord.release();
                audioRecord = null;
            }
        } catch (Exception ignored) {}

        final byte[] rawPcm = pcmBuffer != null ? pcmBuffer.toByteArray() : new byte[0];
        final String lang = directLangCode;
        final SpeechCallback cb = directCallback;

        if (cb == null) return;
        if (rawPcm.length < 800) {
            mainHandler.post(() -> cb.onSpeechError("Recording too short. Hold/tap mic and speak clearly."));
            return;
        }

        new Thread(() -> {
            try {
                // Boost quiet mic audio cleanly before uploading
                byte[] normalized = boostQuietPcm(rawPcm);
                String googleSpeechKey = "AIzaSyBOti4mM-6x9WDnZIjIeyEU21OpBXqWBgw";
                String targetUrl = "https://www.google.com/speech-api/v2/recognize?client=chromium&lang="
                        + URLEncoder.encode(lang, StandardCharsets.UTF_8.toString())
                        + "&key=" + googleSpeechKey;

                URL url = new URL(targetUrl);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("Content-Type", "audio/l16; rate=16000");
                conn.setRequestProperty("User-Agent", "Mozilla/5.0");

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(normalized);
                    os.flush();
                }

                if (conn.getResponseCode() == 200) {
                    BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    String transcript = "";
                    while ((line = reader.readLine()) != null) {
                        if (line.trim().isEmpty()) continue;
                        try {
                            JSONObject obj = new JSONObject(line);
                            JSONArray res = obj.optJSONArray("result");
                            if (res != null && res.length() > 0) {
                                JSONObject first = res.getJSONObject(0);
                                JSONArray alts = first.optJSONArray("alternative");
                                if (alts != null && alts.length() > 0) {
                                    transcript = alts.getJSONObject(0).optString("transcript", "");
                                    if (first.optBoolean("final", false)) break;
                                }
                            }
                        } catch (Exception ignored) {}
                    }
                    reader.close();

                    final String finalRes = transcript.trim();
                    mainHandler.post(() -> {
                        if (!finalRes.isEmpty()) {
                            cb.onSpeechComplete(finalRes);
                        } else {
                            cb.onSpeechError("No speech detected. Please speak clearly into microphone.");
                        }
                    });
                    return;
                }
            } catch (Exception e) {
                Log.e(TAG, "Direct speech recognition HTTP error", e);
            }
            mainHandler.post(() -> cb.onSpeechError("Could not recognize speech. Check internet connection."));
        }).start();
    }

    private byte[] boostQuietPcm(byte[] pcm) {
        int maxAbs = 0;
        for (int i = 0; i + 1 < pcm.length; i += 2) {
            short s = (short) ((pcm[i] & 0xff) | (pcm[i + 1] << 8));
            int a = Math.abs(s);
            if (a > maxAbs) maxAbs = a;
        }
        if (maxAbs < 80 || maxAbs > 12000) {
            return pcm;
        }
        double gain = Math.min(8.0, 20000.0 / maxAbs);
        byte[] out = new byte[pcm.length];
        for (int i = 0; i + 1 < pcm.length; i += 2) {
            short s = (short) ((pcm[i] & 0xff) | (pcm[i + 1] << 8));
            int boosted = (int) Math.max(-32768, Math.min(32767, s * gain));
            out[i] = (byte) (boosted & 0xff);
            out[i + 1] = (byte) ((boosted >> 8) & 0xff);
        }
        return out;
    }

    public boolean isUsingDirectRecorder() {
        return isDirectRecording;
    }

    public void cancelAndDestroy() {
        isDirectRecording = false;
        if (audioRecord != null) {
            try {
                audioRecord.stop();
                audioRecord.release();
            } catch (Exception ignored) {}
            audioRecord = null;
        }
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
                speechRecognizer.destroy();
            } catch (Exception ignored) {
            }
            speechRecognizer = null;
        }
        isListening = false;
    }

    public boolean isCurrentlyListening() {
        return isListening;
    }

    private String getErrorMessage(int errorCode) {
        switch (errorCode) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "Audio recording error";
            case SpeechRecognizer.ERROR_CLIENT:
                return "Client error. Check microphone permission.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Microphone permission required";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "Network connection issue for voice typing";
            case SpeechRecognizer.ERROR_NO_MATCH:
                return "No speech detected. Please tap mic and try again.";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "Recognizer is busy. Retrying...";
            case SpeechRecognizer.ERROR_SERVER:
                return "Voice recognition server error";
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "No speech heard within time limit";
            default:
                return "Voice recognition error (code " + errorCode + ")";
        }
    }
}
