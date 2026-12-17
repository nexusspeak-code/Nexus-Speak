import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  ActiveScreen,
  ProcessingMode,
  WritingTone,
  TranscriptionRecord,
  UserPreferences,
  SubscriptionState,
  UserProfile,
  isNativeAndroidApp,
} from './types';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_SUBSCRIPTION,
  DEFAULT_USER,
} from './services/storageService';
import {
  loadUserPreferencesLocal,
  saveUserPreferencesLocal,
  loadUserSubscriptionLocal,
  saveUserSubscriptionLocal,
  loadUserHistoryLocal,
  saveUserHistoryLocal,
  fetchUserCloudState,
  syncPreferencesToCloud,
  syncSubscriptionToCloud,
  consumeCloudCreditUnit,
  syncTranscriptionUpsert,
  syncTranscriptionDelete,
  syncTranscriptionsClear,
} from './services/cloudSyncService';
import {
  refreshCloudSubscription,
  verifyCashfreeOrder,
} from './services/billingService';
import { supabase } from './services/supabaseClient';
import { speechAudioEngine } from './services/speechService';
import { translateText, rewriteTextTone, SampleSpeechPrompt } from './services/aiLanguageService';

import { HeaderIsland } from './components/HeaderIsland';
import { DesktopSidebar } from './components/DesktopSidebar';
import { BottomNav } from './components/BottomNav';
import { AuthScreen } from './components/AuthScreen';
import { HomeVoiceStudio } from './components/HomeVoiceStudio';
import { RecordingOverlay } from './components/RecordingOverlay';
import { ProcessingOverlay } from './components/ProcessingOverlay';
import { ResultEditor } from './components/ResultEditor';
import {
  LegalPageSlug,
  LEGAL_PATH_MAP,
  resolveLegalSlug,
} from './components/LegalPages';

const OnboardingModal = lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const HistoryScreen = lazy(() =>
  import('./components/HistoryScreen').then((m) => ({ default: m.HistoryScreen }))
);
const SubscriptionScreen = lazy(() =>
  import('./components/SubscriptionScreen').then((m) => ({ default: m.SubscriptionScreen }))
);
const SettingsScreen = lazy(() =>
  import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const KeyboardCompanionModal = lazy(() =>
  import('./components/KeyboardCompanionModal').then((m) => ({ default: m.KeyboardCompanionModal }))
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal }))
);
const LegalPages = lazy(() =>
  import('./components/LegalPages').then((m) => ({ default: m.LegalPages }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const InAppFloatingBubble = lazy(() =>
  import('./components/InAppFloatingBubble').then((m) => ({ default: m.InAppFloatingBubble }))
);

function isAdminPath(pathname: string, search = ''): boolean {
  const clean = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/admin') return true;
  if (search) {
    const params = new URLSearchParams(search);
    if ((params.get('page') || '').toLowerCase() === 'admin') return true;
  }
  return false;
}

export const App: React.FC = () => {
  // Authentication States (Mandatory Login)
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const hydrateUserRef = useRef<((supaUser: any) => Promise<void>) | null>(null);
  const lastHydratedUidRef = useRef<string | null>(null);

  // Persistence States
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    try {
      const savedTheme = localStorage.getItem('nexus_speak_theme_v1');
      return {
        ...DEFAULT_PREFERENCES,
        theme: savedTheme === 'light' ? 'light' : 'dark',
      };
    } catch {
      return DEFAULT_PREFERENCES;
    }
  });
  const [subscription, setSubscription] = useState<SubscriptionState>(DEFAULT_SUBSCRIPTION);
  const [user, setUser] = useState<UserProfile>(DEFAULT_USER);
  const [historyRecords, setHistoryRecords] = useState<TranscriptionRecord[]>([]);

  // Navigation & Shell States
  const [legalPage, setLegalPage] = useState<LegalPageSlug | null>(() => {
    if (typeof window === 'undefined') return null;
    return resolveLegalSlug(window.location.pathname, window.location.search);
  });
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isAdminPath(window.location.pathname, window.location.search);
  });
  const [maintenanceState, setMaintenanceState] = useState<{ enabled: boolean; message: string }>({
    enabled: false,
    message: 'Server upgrade in progress. We will be back shortly.',
  });
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('studio');
  const [isPhonePreview, setIsPhonePreview] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [shareText, setShareText] = useState<string | null>(null);

  // Active Studio States
  const [currentMode, setCurrentMode] = useState<ProcessingMode>('translate');
  const [sourceLang, setSourceLang] = useState<string>(preferences.sourceLanguage || 'ta-IN');
  const [targetLang, setTargetLang] = useState<string>(preferences.targetLanguage || 'en-IN');
  const [currentRecord, setCurrentRecord] = useState<TranscriptionRecord | null>(null);

  // Recording & Processing States
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [stepMessage, setStepMessage] = useState('');
  const [isApplyingTone, setIsApplyingTone] = useState(false);

  // Sync theme to root DOM and Android native status/nav bars
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preferences.theme);
    try {
      localStorage.setItem('nexus_speak_theme_v1', preferences.theme);
      (window as any).AndroidAuthBridge?.setTheme?.(preferences.theme === 'light');
    } catch {}
  }, [preferences.theme]);

  // Mandatory Supabase Auth Listener & Cloud Hydration
  useEffect(() => {
    let isMounted = true;

    const notifyAndroidAuth = (loggedIn: boolean) => {
      try {
        (window as any).AndroidAuthBridge?.setLoggedIn?.(loggedIn);
      } catch {}
    };

    const hydrateAuthenticatedUser = async (supaUser: any) => {
      const uid = supaUser.id;
      const email = supaUser.email || 'user@nexusspeak.ai';
      const displayName =
        supaUser.user_metadata?.full_name ||
        email.split('@')[0] ||
        'Nexus User';

      const profile: UserProfile = {
        id: uid,
        email,
        name: displayName,
        isGuest: false,
      };

      // Instant 0ms hydration from per-user local cache
      const localPrefs = loadUserPreferencesLocal(uid);
      const localSub = loadUserSubscriptionLocal(uid);
      const localHist = loadUserHistoryLocal(uid);

      if (!isMounted) return;
      setUser(profile);
      setPreferences(localPrefs);
      setSourceLang(localPrefs.sourceLanguage || 'ta-IN');
      setTargetLang(localPrefs.targetLanguage || 'en-IN');
      setSubscription(localSub);
      setHistoryRecords(localHist);
      setIsAuthenticated(true);
      setAuthLoading(false);
      notifyAndroidAuth(true);

      if (lastHydratedUidRef.current === uid) {
        return;
      }
      lastHydratedUidRef.current = uid;

      // Non-blocking background cloud sync
      try {
        const cloud = await fetchUserCloudState(uid, email, displayName);
        if (!isMounted) return;
        if (cloud.preferences) {
          setPreferences(cloud.preferences);
          setSourceLang(cloud.preferences.sourceLanguage || 'ta-IN');
          setTargetLang(cloud.preferences.targetLanguage || 'en-IN');
        }
        if (cloud.subscription) {
          setSubscription(cloud.subscription);
        }
        if (cloud.history) {
          setHistoryRecords(cloud.history);
        }
      } catch {
        // Non-blocking fallback to local state
      }

      // Check if returning from Cashfree checkout redirect (?cf_order_id=...)
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const cfOrderId = params.get('cf_order_id');
        if (cfOrderId) {
          try {
            const verifyRes = await verifyCashfreeOrder(cfOrderId);
            if (isMounted && verifyRes.paid && verifyRes.subscription) {
              setSubscription(verifyRes.subscription);
              setActiveScreen('subscription');
            }
          } catch {
            // Non-blocking if user cancelled or order expired
          } finally {
            params.delete('cf_order_id');
            const nextQuery = params.toString();
            const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
            window.history.replaceState({}, '', cleanUrl);
          }
        }
      }
    };

    hydrateUserRef.current = hydrateAuthenticatedUser;

    const clearToLoginScreen = () => {
      if (!isMounted) return;
      lastHydratedUidRef.current = null;
      setIsAuthenticated(false);
      setUser(DEFAULT_USER);
      setHistoryRecords([]);
      setCurrentRecord(null);
      setActiveScreen('studio');
      setAuthLoading(false);
      notifyAndroidAuth(false);
    };

    // Preload lazy screen chunks after initial mount for instant, smooth sidebar switching
    const preloadTimer = setTimeout(() => {
      void import('./components/HistoryScreen');
      void import('./components/SubscriptionScreen');
      void import('./components/SettingsScreen');
      void import('./components/KeyboardCompanionModal');
    }, 600);

    // Check global maintenance mode flag from Supabase app_settings
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'maintenance_mode')
      .maybeSingle()
      .then(
        ({ data }) => {
          if (!isMounted || !data?.value) return;
          const val = data.value as { enabled?: boolean; message?: string };
          setMaintenanceState({
            enabled: Boolean(val.enabled),
            message:
              typeof val.message === 'string' && val.message.trim()
                ? val.message
                : 'Server upgrade in progress. We will be back shortly.',
          });
        },
        () => {
          // Non-blocking if app_settings table is not yet created
        }
      );

    const sessionFailsafeTimer = setTimeout(() => {
      if (isMounted) {
        setAuthLoading(false);
      }
    }, 4500);

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        clearTimeout(sessionFailsafeTimer);
        if (!isMounted) return;
        if (session?.user) {
          void hydrateAuthenticatedUser(session.user);
        } else {
          clearToLoginScreen();
        }
      })
      .catch(() => {
        clearTimeout(sessionFailsafeTimer);
        clearToLoginScreen();
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      clearTimeout(sessionFailsafeTimer);
      if (!isMounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setIsAuthenticated(false);
        setAuthLoading(false);
        notifyAndroidAuth(false);
        return;
      }
      if (event === 'SIGNED_OUT' || !session?.user) {
        setIsPasswordRecovery(false);
        clearToLoginScreen();
      } else if (session?.user) {
        setIsPasswordRecovery(false);
        void hydrateAuthenticatedUser(session.user);
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(preloadTimer);
      clearTimeout(sessionFailsafeTimer);
      hydrateUserRef.current = null;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLegalPage(resolveLegalSlug(window.location.pathname, window.location.search));
      setIsAdminRoute(isAdminPath(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const closeAdminRoute = () => {
    setIsAdminRoute(false);
    if (typeof window !== 'undefined') {
      const targetUrl = isNativeAndroidApp() ? window.location.pathname : '/';
      window.history.pushState({}, '', targetUrl);
    }
  };

  const openLegalPage = (slug: LegalPageSlug) => {
    setLegalPage(slug);
    if (typeof window !== 'undefined') {
      const isAndroidLocal =
        window.location.protocol === 'file:' ||
        window.location.hostname === 'appassets.androidplatform.net';
      const targetUrl = isAndroidLocal ? `?page=${slug}` : LEGAL_PATH_MAP[slug];
      window.history.pushState({}, '', targetUrl);
    }
  };

  const closeLegalPage = () => {
    setLegalPage(null);
    if (typeof window !== 'undefined') {
      const isAndroidLocal =
        window.location.protocol === 'file:' ||
        window.location.hostname === 'appassets.androidplatform.net';
      const targetUrl = isAndroidLocal ? window.location.pathname : '/';
      window.history.pushState({}, '', targetUrl);
    }
  };

  // Handle Preferences updates
  const handleUpdatePreferences = (newPrefs: UserPreferences) => {
    setPreferences(newPrefs);
    if (isAuthenticated && user.id) {
      void syncPreferencesToCloud(user.id, user.email, user.name, newPrefs);
    }
  };

  // Quota & Subscription updater (after verified server checkout or cloud refresh)
  const handleSubscriptionActivated = (nextSub: SubscriptionState) => {
    setSubscription(nextSub);
    if (isAuthenticated && user.id) {
      void syncSubscriptionToCloud(user.id, nextSub);
    }
  };

  const handleRefreshSubscription = async (): Promise<SubscriptionState | null> => {
    if (!isAuthenticated || !user.id) return null;
    const latest = await refreshCloudSubscription(user.id);
    if (latest) {
      setSubscription(latest);
    }
    return latest;
  };

  // Recording controls
  const handleStartRecording = async () => {
    if (subscription.status === 'suspended') {
      alert('Your account is currently suspended. Please contact support@thenexuslab.in.');
      return;
    }
    // Quota check
    if ((subscription.plan === 'free' || subscription.plan === 'pro') && subscription.unitsRemaining <= 0) {
      alert(`You have reached your daily limit of ${subscription.totalUnits} credits. Please upgrade your plan for additional transcription.`);
      setActiveScreen('subscription');
      return;
    }

    setInterimTranscript('');
    setIsRecording(true);
    setIsPaused(false);

    const started = await speechAudioEngine.startRecording(
      sourceLang,
      (text) => {
        setInterimTranscript(text);
      },
      (freq) => {
        setFrequencyData(new Uint8Array(freq));
      },
      (errorMsg) => {
        setIsRecording(false);
        alert(errorMsg);
      }
    );

    if (!started) {
      setIsRecording(false);
    }
  };

  const handlePauseToggle = () => {
    if (isPaused) {
      speechAudioEngine.resumeRecording(sourceLang);
      setIsPaused(false);
    } else {
      speechAudioEngine.pauseRecording();
      setIsPaused(true);
    }
  };

  const handleCancelRecording = () => {
    speechAudioEngine.cancelRecording();
    setIsRecording(false);
    setIsPaused(false);
    setInterimTranscript('');
  };

  const handleStopRecordingAndProcess = async () => {
    setIsRecording(false);
    setIsPaused(false);

    // Finalize native Android speech immediately when ready (no fixed artificial sleep)
    await speechAudioEngine.finalizeNativeSpeechIfNeeded(280);

    // 1. Capture live speech text before stopping audio engine
    const liveText = speechAudioEngine.livePreviewText.trim() || interimTranscript.trim();

    // 2. Stop and get real recorded WAV audio from microphone
    const audioBlob = speechAudioEngine.stopAndGetAudioBlob();

    setIsProcessing(true);
    setStepMessage('Transcribing speech...');

    let recognizedText = liveText;

    // 3. If live browser speech recognition didn't get text (or in Android WebView),
    // transcribe the recorded audio via backend
    if (!recognizedText && audioBlob && audioBlob.size > 400) {
      setStepMessage('Transcribing audio from microphone...');
      const result = await speechAudioEngine.transcribeAudioWithBackend(audioBlob, sourceLang);
      if (result.transcript && result.transcript.trim()) {
        recognizedText = result.transcript.trim();
      }
    }

    if (!recognizedText) {
      setIsProcessing(false);
      alert('No speech was detected in your recording. Please speak clearly into your microphone or use the direct input box below.');
      return;
    }

    await processAudioResult(recognizedText, 4);
  };

  // Simulate Instant Speech Sample Test
  const handleSimulateSpeechSample = async (sample: SampleSpeechPrompt) => {
    setSourceLang(sample.langCode);
    await processAudioResult(sample.speechText, 5);
  };

  // Core Processing Pipeline
  const processAudioResult = async (spokenText: string, durationSecs: number) => {
    setIsProcessing(true);
    setStepMessage('Transcribing speech...');

    // Authoritative server-side credit deduction (with local fallback)
    if (user.id) {
      const creditResult = await consumeCloudCreditUnit(user.id, subscription);
      setSubscription(creditResult.subscription);
      if (!creditResult.allowed) {
        setIsProcessing(false);
        alert(`You have reached your daily limit of ${creditResult.subscription.totalUnits} credits. Please upgrade your plan to continue.`);
        setActiveScreen('subscription');
        return;
      }
    } else if (subscription.plan === 'free' || subscription.plan === 'pro') {
      const updatedSub = {
        ...subscription,
        unitsRemaining: Math.max(0, subscription.unitsRemaining - 1),
      };
      setSubscription(updatedSub);
    }

    try {
      let finalOutput = spokenText;

      if (currentMode === 'translate') {
        setStepMessage(`Translating to ${targetLang}...`);
        finalOutput = await translateText(spokenText, sourceLang, targetLang);
      } else if (currentMode === 'rewrite') {
        setStepMessage(`Rewriting & formatting in ${targetLang}...`);
        finalOutput = await rewriteTextTone(
          spokenText,
          preferences.defaultTone,
          undefined,
          targetLang,
          sourceLang
        );
      }

      const newRecord: TranscriptionRecord = {
        id: 'rec_' + Date.now(),
        userId: user.id,
        mode: currentMode,
        sourceLanguage: sourceLang,
        targetLanguage: currentMode !== 'transcribe' ? targetLang : undefined,
        transcript: spokenText,
        output: finalOutput,
        tone: currentMode === 'rewrite' ? preferences.defaultTone : undefined,
        audioSeconds: durationSecs,
        createdAt: new Date().toISOString(),
        isFavourite: false,
        title: finalOutput.slice(0, 36) + (finalOutput.length > 36 ? '...' : ''),
      };

      setCurrentRecord(newRecord);

      // Save to history if history is enabled
      if (preferences.historyEnabled) {
        const updatedHistory = [newRecord, ...historyRecords];
        setHistoryRecords(updatedHistory);
        saveUserHistoryLocal(user.id, updatedHistory);
        void syncTranscriptionUpsert(user.id, newRecord);
      }
    } catch (err) {
      alert('An error occurred during speech synthesis. Please retry.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Result Editor Tone application
  const handleApplyTone = async (tone: WritingTone, customPrompt?: string) => {
    if (!currentRecord) return;
    setIsApplyingTone(true);
    try {
      const outLang = currentRecord.targetLanguage || currentRecord.sourceLanguage;
      const baseText = currentRecord.output || currentRecord.transcript;
      const rewritten = await rewriteTextTone(
        baseText,
        tone,
        customPrompt,
        outLang,
        currentRecord.sourceLanguage
      );
      const updated = {
        ...currentRecord,
        output: rewritten,
        tone,
      };
      setCurrentRecord(updated);

      if (preferences.historyEnabled) {
        const updatedList = historyRecords.map((r) => (r.id === updated.id ? updated : r));
        setHistoryRecords(updatedList);
        saveUserHistoryLocal(user.id, updatedList);
        void syncTranscriptionUpsert(user.id, updated);
      }
    } finally {
      setIsApplyingTone(false);
    }
  };

  // Result Editor Text change
  const handleUpdateCurrentText = (newText: string) => {
    if (!currentRecord) return;
    const updated = {
      ...currentRecord,
      output: newText,
    };
    setCurrentRecord(updated);
    if (preferences.historyEnabled) {
      const updatedList = historyRecords.map((r) => (r.id === updated.id ? updated : r));
      setHistoryRecords(updatedList);
      saveUserHistoryLocal(user.id, updatedList);
      void syncTranscriptionUpsert(user.id, updated);
    }
  };

  // Explicit Save button in Result Editor
  const handleSaveCurrentRecord = () => {
    if (!currentRecord) return;
    const exists = historyRecords.some((r) => r.id === currentRecord.id);
    if (!exists) {
      const updated = [currentRecord, ...historyRecords];
      setHistoryRecords(updated);
      saveUserHistoryLocal(user.id, updated);
      void syncTranscriptionUpsert(user.id, currentRecord);
    }
  };

  // Sign Out
  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  // Account Data Purge & Sign Out
  const handleDeleteAccount = async () => {
    if (user.id) {
      saveUserHistoryLocal(user.id, []);
      await syncTranscriptionsClear(user.id);
    }
    setHistoryRecords([]);
    await supabase.auth.signOut();
    alert('Your saved transcripts and session have been cleared.');
  };

  return (
    <div className="app-container">
      {/* Atmosphere Orbs */}
      <div className="bg-glow-orb-1" />
      <div className="bg-glow-orb-2" />

      {/* Main Shell: Full-Screen SaaS Web App on Desktop, Edge-to-Edge on Mobile/APK, Phone Frame if toggled */}
      <div className={`shell-wrapper ${isPhonePreview ? 'phone-preview-mode' : 'desktop-full-shell'}`}>
        {maintenanceState.enabled && !isAdminRoute ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
            }}
          >
            <div
              className="nexus-card"
              style={{
                maxWidth: '420px',
                width: '100%',
                padding: '28px 24px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '14px',
              }}
            >
              <img
                src="./logo.png"
                alt="Nexus Speak"
                style={{ width: '52px', height: '52px', borderRadius: '14px', objectFit: 'cover' }}
              />
              <h2 style={{ fontSize: '20px', fontWeight: 800 }}>Scheduled Maintenance</h2>
              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {maintenanceState.message}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  padding: '10px 20px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--grad-primary)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '13px',
                }}
              >
                Check Again
              </button>
              <button
                type="button"
                onClick={() => {
                  window.history.pushState({}, '', '/admin');
                  setIsAdminRoute(true);
                }}
                style={{
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '11.5px',
                  textDecoration: 'underline',
                }}
              >
                Admin Login
              </button>
            </div>
          </div>
        ) : legalPage ? (
          <Suspense fallback={null}>
            <LegalPages
              activePage={legalPage}
              onSelectPage={openLegalPage}
              onBack={closeLegalPage}
              theme={preferences.theme}
              onToggleTheme={() =>
                handleUpdatePreferences({
                  ...preferences,
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
            />
          </Suspense>
        ) : authLoading ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '24px',
            }}
          >
            <img
              src="./logo.png"
              alt="Nexus Speak"
              style={{
                width: '58px',
                height: '58px',
                borderRadius: '16px',
                objectFit: 'cover',
                boxShadow: 'var(--shadow-glow)',
              }}
            />
            <div style={{ fontWeight: 800, fontSize: '18px', color: 'var(--text-primary)' }}>
              Nexus Speak
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Checking session...</div>
          </div>
        ) : !isAuthenticated || isPasswordRecovery ? (
          <div className="auth-stage-wrapper">
            <AuthScreen
              theme={preferences.theme}
              onToggleTheme={() =>
                handleUpdatePreferences({
                  ...preferences,
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              recoveryMode={isPasswordRecovery}
              onRecoveryComplete={() => {
                setIsPasswordRecovery(false);
                setIsAuthenticated(true);
                try {
                  (window as any).AndroidAuthBridge?.setLoggedIn?.(true);
                } catch {}
              }}
              onAuthSuccess={(supaUser) => {
                if (hydrateUserRef.current && supaUser) {
                  void hydrateUserRef.current(supaUser);
                }
              }}
              onOpenLegalPage={openLegalPage}
            />
          </div>
        ) : isAdminRoute ? (
          <Suspense fallback={null}>
            <AdminDashboard
              currentUserEmail={user.email}
              onBackToApp={closeAdminRoute}
              onSignOut={handleSignOut}
            />
          </Suspense>
        ) : (
          <div className="desktop-workspace">
            {/* Desktop Left Sidebar (Automatically hidden on Mobile / APK / Phone Preview) */}
            <DesktopSidebar
              activeScreen={activeScreen}
              onSelectScreen={(screen) => setActiveScreen(screen)}
              historyCount={historyRecords.length}
              user={user}
              subscription={subscription}
            />

            <div className="workspace-main">
              {/* Top Header */}
              <HeaderIsland
                theme={preferences.theme}
                onToggleTheme={() =>
                  handleUpdatePreferences({
                    ...preferences,
                    theme: preferences.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                isPhonePreview={isPhonePreview}
                onTogglePhonePreview={() => setIsPhonePreview(!isPhonePreview)}
                user={user}
                subscription={subscription}
                onOpenSubscription={() => setActiveScreen('subscription')}
                activeScreen={activeScreen}
                currentMode={currentMode}
              />

              {/* Scrollable Screen Content */}
              <main className="screen-scroll-container">
                <div className="desktop-content-inner">
                  <div key={activeScreen} className="screen-transition-panel">
                  {activeScreen === 'studio' && (
                    <>
                      {currentRecord ? (
                        <ResultEditor
                          currentRecord={currentRecord}
                          onUpdateText={handleUpdateCurrentText}
                          onApplyTone={handleApplyTone}
                          onSaveRecord={handleSaveCurrentRecord}
                          onShare={(txt) => setShareText(txt)}
                          onReset={() => setCurrentRecord(null)}
                          historyEnabled={preferences.historyEnabled}
                          isApplyingTone={isApplyingTone}
                        />
                      ) : (
                        <HomeVoiceStudio
                          currentMode={currentMode}
                          onChangeMode={setCurrentMode}
                          sourceLang={sourceLang}
                          onChangeSourceLang={setSourceLang}
                          targetLang={targetLang}
                          onChangeTargetLang={setTargetLang}
                          onStartRecording={handleStartRecording}
                          onSimulateSpeechSample={handleSimulateSpeechSample}
                          onDirectTextInput={(txt) => processAudioResult(txt, 2)}
                          subscription={subscription}
                          recentRecords={historyRecords}
                          onSelectRecord={(rec) => setCurrentRecord(rec)}
                          onOpenSubscription={() => setActiveScreen('subscription')}
                        />
                      )}
                    </>
                  )}

                  {activeScreen === 'history' && (
                    <Suspense fallback={null}>
                      <HistoryScreen
                        records={historyRecords}
                        historyEnabled={preferences.historyEnabled}
                        onSelectRecord={(rec) => {
                          setCurrentRecord(rec);
                          setActiveScreen('studio');
                        }}
                        onToggleFavourite={(id) => {
                          const updated = historyRecords.map((r) =>
                            r.id === id ? { ...r, isFavourite: !r.isFavourite } : r
                          );
                          setHistoryRecords(updated);
                          saveUserHistoryLocal(user.id, updated);
                          const toggled = updated.find((r) => r.id === id);
                          if (toggled) void syncTranscriptionUpsert(user.id, toggled);
                        }}
                        onDeleteRecord={(id) => {
                          const updated = historyRecords.filter((r) => r.id !== id);
                          setHistoryRecords(updated);
                          saveUserHistoryLocal(user.id, updated);
                          void syncTranscriptionDelete(user.id, id);
                        }}
                        onClearAll={() => {
                          setHistoryRecords([]);
                          saveUserHistoryLocal(user.id, []);
                          void syncTranscriptionsClear(user.id);
                        }}
                        onNavigateStudio={() => setActiveScreen('studio')}
                      />
                    </Suspense>
                  )}

                  {activeScreen === 'subscription' && (
                    <Suspense fallback={null}>
                      <SubscriptionScreen
                        subscription={subscription}
                        onSubscriptionActivated={handleSubscriptionActivated}
                        onRefreshSubscription={handleRefreshSubscription}
                        onOpenLegalPage={openLegalPage}
                      />
                    </Suspense>
                  )}

                  {activeScreen === 'keyboard-demo' && !isNativeAndroidApp() && (
                    <Suspense fallback={null}>
                      <KeyboardCompanionModal />
                    </Suspense>
                  )}

                  {activeScreen === 'settings' && (
                    <Suspense fallback={null}>
                      <SettingsScreen
                        preferences={preferences}
                        onUpdatePreferences={handleUpdatePreferences}
                        user={user}
                        onOpenPrivacyModal={() => setShowOnboarding(true)}
                        onOpenLegalPage={openLegalPage}
                        onSignOut={handleSignOut}
                        onDeleteAccount={handleDeleteAccount}
                      />
                    </Suspense>
                  )}
                  </div>
                </div>
              </main>

              {/* Bottom Nav Tabs (Visible on Mobile / APK / Phone Preview) */}
              <BottomNav
                activeScreen={activeScreen}
                onSelectScreen={(screen) => {
                  setActiveScreen(screen);
                }}
                historyCount={historyRecords.length}
              />

              {/* Recording Screen Overlay */}
              <RecordingOverlay
                isRecording={isRecording}
                isPaused={isPaused}
                frequencyData={frequencyData}
                interimTranscript={interimTranscript}
                sourceLang={sourceLang}
                onPauseToggle={handlePauseToggle}
                onStop={handleStopRecordingAndProcess}
                onCancel={handleCancelRecording}
              />

              {/* Processing Neural Overlay */}
              <ProcessingOverlay
                isProcessing={isProcessing}
                mode={currentMode}
                stepMessage={stepMessage}
                sourceLang={sourceLang}
                targetLang={targetLang}
                onCancel={() => setIsProcessing(false)}
              />

              {/* Welcome / Privacy Policy Modal */}
              {showOnboarding && (
                <Suspense fallback={null}>
                  <OnboardingModal
                    isOpen={showOnboarding}
                    onClose={() => {
                      setShowOnboarding(false);
                    }}
                    onCompleteGuest={() => {
                      setShowOnboarding(false);
                    }}
                    onSignInUser={() => {
                      setShowOnboarding(false);
                    }}
                  />
                </Suspense>
              )}

              {/* iOS In-App Messenger-style Floating Bubble */}
              {typeof window !== 'undefined' &&
                (window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:') && (
                  <Suspense fallback={null}>
                    <InAppFloatingBubble
                      sourceLang={sourceLang}
                      targetLang={targetLang}
                      onQuickProcess={async (txt, m) => {
                        setCurrentMode(m);
                        await processAudioResult(txt, 2);
                      }}
                      onStartVoice={handleStartRecording}
                    />
                  </Suspense>
                )}

              {/* Share Modal */}
              {shareText && (
                <Suspense fallback={null}>
                  <ShareModal
                    isOpen={!!shareText}
                    onClose={() => setShareText(null)}
                    textToShare={shareText}
                    record={currentRecord}
                  />
                </Suspense>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
