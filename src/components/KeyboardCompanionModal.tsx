import React, { useState } from 'react';
import {
  Smartphone,
  Download,
  Copy,
  Check,
  Sparkles,
  Mic,
  Languages,
  Wand2,
  ShieldCheck,
  ExternalLink,
  Layers,
  XCircle,
} from 'lucide-react';

const APK_DOWNLOAD_URL =
  'https://github.com/nexusspeak-code/Nexus-Speak/releases/download/v1.0.0-native/NexusSpeak-Floating-v1.0.apk';

interface KeyboardCompanionModalProps {
  onInsertToStudio?: (text: string) => void;
}

export const KeyboardCompanionModal: React.FC<KeyboardCompanionModalProps> = () => {
  const [copiedLink, setCopiedLink] = useState(false);

  const isInsideAndroidApk =
    typeof window !== 'undefined' &&
    (Boolean((window as any).AndroidAuthBridge) ||
      Boolean((window as any).AndroidSpeechBridge) ||
      window.location.protocol === 'file:' ||
      window.location.hostname === 'appassets.androidplatform.net');

  const handleCopyApkLink = async () => {
    try {
      await navigator.clipboard.writeText(APK_DOWNLOAD_URL);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Non-blocking clipboard fallback
    }
  };

  const bubbleSteps = [
    {
      num: '1',
      title: 'Enable Display Over Other Apps',
      desc: 'When launching the Floating Bubble inside the Android app for the first time, grant Microphone and "Display over other apps" permissions.',
      icon: <Layers size={15} style={{ color: 'var(--accent-primary)' }} />,
    },
    {
      num: '2',
      title: 'Tap "🚀 Floating Bubble"',
      desc: 'Use the floating toggle pill at the bottom of the Nexus Speak Android app to spawn the compact 46dp bubble over WhatsApp, Gmail, or Instagram.',
      icon: <Sparkles size={15} style={{ color: '#c084fc' }} />,
    },
    {
      num: '3',
      title: 'Speak, Translate & Copy Instantly',
      desc: 'Tap the bubble to open the Neon Pill popup: switch between Transcribe, Translate, and Rewrite, then tap Copy or Share right into your chat.',
      icon: <Mic size={15} style={{ color: 'var(--accent-emerald)' }} />,
    },
    {
      num: '4',
      title: 'Messenger-Style Quick Close',
      desc: 'Tap outside the popup area to minimize back to the bubble, or drag the bubble onto the bottom ✕ target to stop the floating service anytime.',
      icon: <XCircle size={15} style={{ color: '#fb7185' }} />,
    },
  ];

  return (
    <div style={{ padding: '16px 20px 28px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            padding: '8px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(99, 102, 241, 0.15)',
            color: 'var(--accent-primary)',
          }}
        >
          <Smartphone size={20} />
        </div>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '2px' }}>
            Android App &amp; Floating Bubble
          </h2>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Speak over WhatsApp, Instagram, Gmail &amp; any app with live cloud sync
          </p>
        </div>
      </div>

      {/* Primary Hero Card: Native Status (inside APK) OR APK Download (on Web/PWA) */}
      {isInsideAndroidApk ? (
        <div
          className="nexus-card"
          style={{
            padding: '18px',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-emerald)', fontWeight: 800, fontSize: '14px' }}>
            <ShieldCheck size={18} />
            <span>Nexus Speak Android App Active</span>
          </div>
          <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Live Cloud Auto-Update is enabled. All Voice Studio, Plan &amp; Cashfree updates sync automatically when you open the app. Tap the{' '}
            <strong style={{ color: 'var(--text-primary)' }}>🚀 Floating Bubble</strong> pill at the bottom of your screen to use Nexus Speak over other apps.
          </p>
        </div>
      ) : (
        <div
          className="nexus-card"
          style={{
            padding: '18px',
            background: 'var(--bg-card-pro)',
            border: '1px solid rgba(168, 85, 247, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)' }}>
                Download Nexus Speak Android APK
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Includes native WhatsApp Floating Bubble + Live Cloud Auto-Updates
              </div>
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
              }}
            >
              ANDROID 7+
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                flex: '1 1 auto',
                padding: '10px 14px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--grad-primary)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12px',
                whiteSpace: 'nowrap',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: 'var(--shadow-glow)',
              }}
            >
              <Download size={14} />
              <span>Download Android APK</span>
              <ExternalLink size={12} />
            </a>

            <button
              type="button"
              onClick={handleCopyApkLink}
              style={{
                flex: '1 1 auto',
                padding: '10px 14px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '12px',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              {copiedLink ? <Check size={14} style={{ color: 'var(--accent-emerald)' }} /> : <Copy size={14} />}
              <span>{copiedLink ? 'Link Copied' : 'Copy APK Link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Popup Features Overview */}
      <div
        className="nexus-card"
        style={{
          padding: '16px',
          background: 'var(--bg-surface-elevated)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
          What the Floating Neon Popup Supports
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '3px' }}>
              <Mic size={14} style={{ color: 'var(--accent-primary)' }} />
              <span>Transcribe</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Instant speech-to-text in Tamil &amp; 6 languages</div>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '3px' }}>
              <Languages size={14} style={{ color: '#c084fc' }} />
              <span>Translate</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Speak regionally &amp; output clean English or target text</div>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '3px' }}>
              <Wand2 size={14} style={{ color: 'var(--accent-emerald)' }} />
              <span>Rewrite</span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Natural, Professional, Formal &amp; Concise tones</div>
          </div>
        </div>
      </div>

      {/* Step-by-Step Floating Bubble Guide */}
      <div
        className="nexus-card"
        style={{
          padding: '16px',
          background: 'var(--bg-surface-elevated)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)' }}>
          How to Use Floating Bubble on Android
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {bubbleSteps.map((step) => (
            <div
              key={step.num}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: 'rgba(99, 102, 241, 0.16)',
                  color: 'var(--accent-primary)',
                  fontSize: '11px',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {step.num}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  {step.icon}
                  <span>{step.title}</span>
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {step.desc}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
