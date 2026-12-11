// Speech Audio Engine - Web Audio & Golang Backend Transcription

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export interface AudioVisualizerCallback {
  (frequencyData: Uint8Array): void;
}

export interface TranscriptionBackendResult {
  transcript: string;
  confidence?: number;
  error?: string;
}

export class SpeechAudioEngine {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private recognition: any = null;
  private animFrameId: number | null = null;
  private visualizerCallback: AudioVisualizerCallback | null = null;
  private audioChunks: Float32Array[] = [];

  public isRecording = false;
  public isPaused = false;
  public livePreviewText = '';

  private nativeAccumulatedText = '';
  private webAccumulatedText = '';
  private nativeHasFinalForCurrent = false;
  private isStoppingNative = false;
  private nativeResultResolver: (() => void) | null = null;
  private webResultResolver: (() => void) | null = null;
  private activeSpeechCallback: ((text: string, isFinal: boolean) => void) | null = null;
  private activeLangCode = 'ta-IN';

  async requestPermission(): Promise<boolean> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return true;
    } catch (err) {
      console.warn('Microphone permission denied or unavailable:', err);
      return false;
    }
  }

  async startRecording(
    langCode: string,
    onSpeechResult: (text: string, isFinal: boolean) => void,
    onVisualizer: AudioVisualizerCallback,
    onError: (errMessage: string) => void
  ): Promise<boolean> {
    try {
      this.audioChunks = [];
      this.livePreviewText = '';
      this.nativeAccumulatedText = '';
      this.webAccumulatedText = '';
      this.nativeHasFinalForCurrent = false;
      this.isStoppingNative = false;
      this.nativeResultResolver = null;
      this.webResultResolver = null;
      this.activeSpeechCallback = onSpeechResult;
      this.activeLangCode = langCode;

      // 1. Check for Native Android Speech Bridge (Best on Android, avoids mic hardware locking)
      const androidBridge = (window as any).AndroidSpeechBridge;
      if (androidBridge && typeof androidBridge.startListening === 'function') {
        this.isRecording = true;
        this.isPaused = false;
        this.visualizerCallback = onVisualizer;

        (window as any).onNativeSpeechStart = () => {
          this.nativeHasFinalForCurrent = false;
        };

        (window as any).onNativeSpeechPartial = (partial: string) => {
          if (partial && partial.trim()) {
            const combined = this.nativeAccumulatedText
              ? `${this.nativeAccumulatedText} ${partial.trim()}`
              : partial.trim();
            this.livePreviewText = combined;
            this.activeSpeechCallback?.(this.livePreviewText, false);
          }
        };

        (window as any).onNativeSpeechComplete = (finalText: string) => {
          this.nativeHasFinalForCurrent = true;
          if (finalText && finalText.trim()) {
            this.nativeAccumulatedText = this.nativeAccumulatedText
              ? `${this.nativeAccumulatedText} ${finalText.trim()}`
              : finalText.trim();
            this.livePreviewText = this.nativeAccumulatedText;
            this.activeSpeechCallback?.(this.livePreviewText, true);
          }
          if (this.nativeResultResolver) {
            const resolve = this.nativeResultResolver;
            this.nativeResultResolver = null;
            resolve();
          } else if (this.isRecording && !this.isPaused && !this.isStoppingNative) {
            // Keep continuous multi-sentence dictation alive until user taps Stop
            try {
              androidBridge.startListening(this.activeLangCode);
            } catch (e) {}
          }
        };

        (window as any).onNativeSpeechError = (errMsg: string) => {
          console.warn('AndroidSpeechBridge error:', errMsg);
          if (this.nativeResultResolver) {
            const resolve = this.nativeResultResolver;
            this.nativeResultResolver = null;
            resolve();
          } else if (this.isRecording && !this.isPaused && !this.isStoppingNative) {
            // Auto-restart on transient timeout/busy while user is still speaking
            const lower = (errMsg || '').toLowerCase();
            if (lower.includes('timeout') || lower.includes('no speech') || lower.includes('busy')) {
              setTimeout(() => {
                if (this.isRecording && !this.isPaused && !this.isStoppingNative) {
                  try {
                    androidBridge.startListening(this.activeLangCode);
                  } catch (e) {}
                }
              }, 120);
            }
          }
        };

        (window as any).onNativeRmsChanged = (rmsdB: number) => {
          if (this.visualizerCallback && this.isRecording && !this.isPaused) {
            const val = Math.min(255, Math.max(15, Math.floor((rmsdB + 2) * 25)));
            const meter = new Uint8Array(32).fill(val);
            this.visualizerCallback(meter);
          }
        };

        try {
          androidBridge.startListening(langCode);
          return true;
        } catch (bridgeErr) {
          console.warn('AndroidSpeechBridge start failed, falling back to WebRTC:', bridgeErr);
        }
      }

      // 2. Web / PWA / Desktop WebRTC & SpeechRecognition fallback
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone requires HTTPS or localhost permission. Allow microphone access in your browser.');
      }

      // Initialize AudioContext synchronously inside user click gesture before awaiting getUserMedia
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioContext = new AudioCtx();
      if (this.audioContext.state === 'suspended') {
        try {
          await this.audioContext.resume();
        } catch (resumeErr) {
          console.warn('AudioContext resume warning:', resumeErr);
        }
      }

      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr: any) {
        console.warn('Advanced audio constraints failed, trying basic audio constraints:', constraintErr);
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      if (this.audioContext.state === 'suspended') {
        try {
          await this.audioContext.resume();
        } catch {}
      }

      const source = this.audioContext.createMediaStreamSource(this.mediaStream);

      // Setup AnalyserNode for live visualizer
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.8;
      source.connect(this.analyser);

      // Setup ScriptProcessorNode to collect actual PCM samples
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.processor.onaudioprocess = (e) => {
        if (!this.isRecording || this.isPaused) return;
        const channelData = e.inputBuffer.getChannelData(0);
        this.audioChunks.push(new Float32Array(channelData));
      };
      source.connect(this.processor);

      // Connect through a SILENT gain node (0 volume) to keep processor alive WITHOUT speaker feedback/echo suppression
      const silenceGain = this.audioContext.createGain();
      silenceGain.gain.value = 0;
      this.processor.connect(silenceGain);
      silenceGain.connect(this.audioContext.destination);

      this.visualizerCallback = onVisualizer;
      this.isRecording = true;
      this.isPaused = false;

      // Start animation loop for visualizer
      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateMeter = () => {
        if (!this.isRecording) return;
        if (!this.isPaused && this.analyser && this.visualizerCallback) {
          this.analyser.getByteFrequencyData(dataArray);
          this.visualizerCallback(dataArray);
        }
        this.animFrameId = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      // Setup live SpeechRecognition for Chrome, Edge, Safari, Android Chrome & PWA
      // NOTE: Do NOT abort audio recording if SpeechRecognition hits 'network' (common on Edge/Brave) —
      // WAV audio chunks still capture voice and /api/transcribe handles transcription reliably.
      const SpeechRec = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          this.recognition = new SpeechRec();
          this.recognition.continuous = true;
          this.recognition.interimResults = true;
          this.recognition.maxAlternatives = 1;
          this.recognition.lang = langCode;

          let speechFatal = false;

          this.recognition.onresult = (event: any) => {
            let interimTranscript = '';
            let segmentFinal = '';
            for (let i = 0; i < event.results.length; ++i) {
              const res = event.results[i];
              if (res.isFinal) {
                segmentFinal += res[0].transcript + ' ';
              } else {
                interimTranscript += res[0].transcript;
              }
            }
            const combined = [this.webAccumulatedText, segmentFinal.trim(), interimTranscript.trim()]
              .filter(Boolean)
              .join(' ')
              .trim();
            if (combined) {
              this.livePreviewText = combined;
              onSpeechResult(this.livePreviewText, Boolean(segmentFinal.trim()));
            }
          };

          this.recognition.onerror = (event: any) => {
            console.warn('SpeechRecognition error (keeping audio recorder active):', event.error);
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'network' || event.error === 'language-not-supported') {
              speechFatal = true;
            }
          };

          this.recognition.onend = () => {
            // Preserve current preview text across Chrome segment restarts
            if (this.livePreviewText.trim()) {
              this.webAccumulatedText = this.livePreviewText.trim();
            }
            if (this.webResultResolver) {
              const resolve = this.webResultResolver;
              this.webResultResolver = null;
              resolve();
              return;
            }
            // Auto-restart if user is still actively recording and recognizer didn't hit a fatal browser error
            if (this.isRecording && !this.isPaused && !speechFatal && this.recognition) {
              try {
                this.recognition.start();
              } catch (e) {}
            }
          };

          this.recognition.start();
        } catch (e) {
          console.warn('SpeechRecognition initialization error (falling back to WAV recorder):', e);
        }
      }

      return true;
    } catch (err: any) {
      this.cleanup();
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        onError('Microphone access blocked. Please allow microphone access in your app settings.');
      } else if (err.message && err.message.toLowerCase().includes('could not start audio source')) {
        onError('Microphone access blocked. Please enable Microphone permission in Settings > Apps > Nexus Speak > Permissions.');
      } else {
        onError('Microphone error: ' + (err.message || 'Device error'));
      }
      return false;
    }
  }

  pauseRecording() {
    this.isPaused = true;
    const androidBridge = (window as any).AndroidSpeechBridge;
    if (androidBridge && typeof androidBridge.stopListening === 'function') {
      try {
        androidBridge.stopListening();
      } catch (e) {}
    }
  }

  resumeRecording(langCode: string) {
    this.isPaused = false;
    this.activeLangCode = langCode;
    const androidBridge = (window as any).AndroidSpeechBridge;
    if (androidBridge && typeof androidBridge.startListening === 'function') {
      try {
        androidBridge.startListening(langCode);
      } catch (e) {}
    }
  }

  async finalizeNativeSpeechIfNeeded(maxWaitMs = 320): Promise<void> {
    const androidBridge = (window as any).AndroidSpeechBridge;
    if (androidBridge && typeof androidBridge.stopListening === 'function') {
      this.isStoppingNative = true;

      if (this.nativeHasFinalForCurrent && this.livePreviewText.trim()) {
        try {
          androidBridge.stopListening();
        } catch (e) {}
        return;
      }

      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          this.nativeResultResolver = null;
          resolve();
        }, maxWaitMs);

        this.nativeResultResolver = () => {
          clearTimeout(timer);
          resolve();
        };

        try {
          androidBridge.stopListening();
        } catch (e) {
          clearTimeout(timer);
          this.nativeResultResolver = null;
          resolve();
        }
      });
      return;
    }

    // Web SpeechRecognition finalization wait so last spoken words flush before reading livePreviewText
    if (this.recognition) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          this.webResultResolver = null;
          resolve();
        }, maxWaitMs);

        this.webResultResolver = () => {
          clearTimeout(timer);
          resolve();
        };

        try {
          this.recognition.stop();
        } catch (e) {
          clearTimeout(timer);
          this.webResultResolver = null;
          resolve();
        }
      });
    }
  }

  // Stops recording and returns recorded 16kHz mono WAV Blob
  stopAndGetAudioBlob(): Blob | null {
    const rawChunks = [...this.audioChunks];
    const originalSampleRate = this.audioContext?.sampleRate || 44100;

    // Preserve live preview text across cleanup
    const preservedPreview = this.livePreviewText;
    this.cleanup();
    this.livePreviewText = preservedPreview;

    if (rawChunks.length === 0) return null;

    // Merge chunks
    let totalLength = 0;
    for (const chunk of rawChunks) {
      totalLength += chunk.length;
    }

    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of rawChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    // Downsample to 16kHz
    const targetSampleRate = 16000;
    const downsampled = downsampleBuffer(merged, originalSampleRate, targetSampleRate);

    // Encode to WAV Blob
    return encodeWAV(downsampled, targetSampleRate);
  }

  // Sends audio to backend speech-to-text endpoint
  async transcribeAudioWithBackend(
    audioBlob: Blob,
    langCode: string
  ): Promise<TranscriptionBackendResult> {
    const customBackend = typeof window !== 'undefined' ? localStorage.getItem('nexus_speak_backend_url') : null;
    const isAndroidLocal =
      typeof window !== 'undefined' &&
      (window.location.protocol === 'file:' || window.location.hostname === 'appassets.androidplatform.net');
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    // 1. Try local Vite proxy, Vercel /api/transcribe, or user-configured backend URL
    if (!isAndroidLocal || (customBackend && customBackend.trim())) {
      try {
        let endpoint = `/api/transcribe?lang=${encodeURIComponent(langCode)}`;
        if (customBackend && customBackend.trim()) {
          endpoint = `${customBackend.trim().replace(/\/$/, '')}/api/transcribe?lang=${encodeURIComponent(langCode)}`;
        }

        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 6500);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: audioBlob,
          signal: controller.signal,
        });
        clearTimeout(tid);

        if (res.ok) {
          const data = await res.json();
          if (data.transcript && data.transcript.trim()) {
            return {
              transcript: data.transcript.trim(),
              confidence: data.confidence,
            };
          }
        }
      } catch (err: any) {
        console.warn('Vite / Vercel /api/transcribe error, trying alternative:', err);
      }
    }

    // 2. Try Go backend directly ONLY when running on localhost dev machine
    if (isLocalHost) {
      try {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'recording.wav');
        formData.append('lang', langCode);

        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 600);
        const res = await fetch(`http://localhost:8080/api/transcribe?lang=${encodeURIComponent(langCode)}`, {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });
        clearTimeout(tid);

        if (res.ok) {
          const data = await res.json();
          if (data.transcript && data.transcript.trim()) {
            return {
              transcript: data.transcript.trim(),
              confidence: data.confidence,
            };
          }
        }
      } catch (backendErr) {
        // Ignored
      }
    }

    // 3. Fallback: Direct Google Cloud Chromium Speech Recognition API
    try {
      const googleSpeechKey = 'AIzaSyBOti4mM-6x9WDnZIjIeyEU21OpBXqWBgw';
      const targetUrl = `https://www.google.com/speech-api/v2/recognize?client=chromium&lang=${encodeURIComponent(langCode)}&key=${googleSpeechKey}`;
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'audio/l16; rate=16000',
        },
        body: audioBlob,
        signal: controller.signal,
      });
      clearTimeout(tid);

      if (res.ok) {
        const textResp = await res.text();
        const lines = textResp.split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            if (parsed.result && parsed.result[0] && parsed.result[0].alternative && parsed.result[0].alternative[0]) {
              const text = parsed.result[0].alternative[0].transcript;
              if (text && text.trim()) {
                return {
                  transcript: text.trim(),
                  confidence: parsed.result[0].alternative[0].confidence || 0.9,
                };
              }
            }
          } catch (e) {}
        }
      }
    } catch (directErr) {
      console.warn('Direct Google speech API error:', directErr);
    }

    return {
      transcript: '',
      error: 'No speech recognized',
    };
  }

  cancelRecording(): void {
    this.cleanup();
  }

  private cleanup(): void {
    this.isRecording = false;
    this.isPaused = false;

    // Stop Native Android Speech Recognizer if active
    const androidBridge = (window as any).AndroidSpeechBridge;
    if (androidBridge && typeof androidBridge.stopListening === 'function') {
      try {
        androidBridge.stopListening();
      } catch (e) {}
    }

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
      this.recognition = null;
    }

    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch (e) {}
      this.processor = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch (e) {}
      this.audioContext = null;
    }

    this.analyser = null;
    this.visualizerCallback = null;
  }
}

// Linear downsampler
function downsampleBuffer(buffer: Float32Array, inputRate: number, outputRate: number): Float32Array {
  if (outputRate === inputRate) {
    return buffer;
  }
  const sampleRateRatio = inputRate / outputRate;
  const newLength = Math.round(buffer.length / sampleRateRatio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

// 16-bit Mono PCM WAV Encoder with automatic soft-mic gain normalization
function encodeWAV(samples: Float32Array, sampleRate: number): Blob {
  // Boost quiet laptop microphones smoothly without clipping
  let maxAmp = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > maxAmp) maxAmp = abs;
  }
  const gain = maxAmp > 0.002 && maxAmp < 0.35 ? Math.min(8, 0.65 / maxAmp) : 1;

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(view: DataView, offset: number, string: string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i] * gain));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([view], { type: 'audio/wav' });
}

export const speechAudioEngine = new SpeechAudioEngine();
