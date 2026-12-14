import { supabase } from './supabaseClient';
import {
  TranscriptionRecord,
  UserPreferences,
  SubscriptionState,
  ProcessingMode,
  WritingTone,
} from '../types';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_SUBSCRIPTION,
} from './storageService';
import { mapSubscriptionRow } from './billingService';

const userKey = (base: string, userId: string) => `${base}_${userId}`;

export function loadUserPreferencesLocal(userId: string): UserPreferences {
  try {
    const raw = localStorage.getItem(userKey('nexus_speak_prefs_v2', userId));
    if (raw) {
      return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
    }
    const currentTheme = localStorage.getItem('nexus_speak_theme_v1');
    return {
      ...DEFAULT_PREFERENCES,
      theme: currentTheme === 'light' ? 'light' : DEFAULT_PREFERENCES.theme,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveUserPreferencesLocal(userId: string, prefs: UserPreferences): void {
  localStorage.setItem(userKey('nexus_speak_prefs_v2', userId), JSON.stringify(prefs));
}

export function loadUserSubscriptionLocal(userId: string): SubscriptionState {
  try {
    const raw = localStorage.getItem(userKey('nexus_speak_sub_v2', userId));
    return raw ? { ...DEFAULT_SUBSCRIPTION, ...JSON.parse(raw) } : DEFAULT_SUBSCRIPTION;
  } catch {
    return DEFAULT_SUBSCRIPTION;
  }
}

export function saveUserSubscriptionLocal(userId: string, sub: SubscriptionState): void {
  localStorage.setItem(userKey('nexus_speak_sub_v2', userId), JSON.stringify(sub));
}

export function loadUserHistoryLocal(userId: string): TranscriptionRecord[] {
  try {
    const raw = localStorage.getItem(userKey('nexus_speak_history_v2', userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveUserHistoryLocal(userId: string, records: TranscriptionRecord[]): void {
  localStorage.setItem(userKey('nexus_speak_history_v2', userId), JSON.stringify(records));
}

export async function fetchUserCloudState(
  userId: string,
  email: string,
  fullName: string
): Promise<{
  preferences?: UserPreferences;
  subscription?: SubscriptionState;
  history?: TranscriptionRecord[];
}> {
  const result: {
    preferences?: UserPreferences;
    subscription?: SubscriptionState;
    history?: TranscriptionRecord[];
  } = {};

  try {
    const [profileRes, rpcSubRes, subRes, histRes] = await Promise.allSettled([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.rpc('refresh_subscription_status'),
      supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle(),
      supabase
        .from('transcriptions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (profileRes.status === 'fulfilled' && !profileRes.value.error) {
      const row = profileRes.value.data;
      if (row) {
        const prefs: UserPreferences = {
          ...DEFAULT_PREFERENCES,
          sourceLanguage: row.source_language || DEFAULT_PREFERENCES.sourceLanguage,
          targetLanguage: row.target_language || DEFAULT_PREFERENCES.targetLanguage,
          defaultTone: (row.default_tone as WritingTone) || DEFAULT_PREFERENCES.defaultTone,
          historyEnabled:
            typeof row.history_enabled === 'boolean'
              ? row.history_enabled
              : DEFAULT_PREFERENCES.historyEnabled,
          theme: row.theme === 'light' ? 'light' : 'dark',
        };
        result.preferences = prefs;
        saveUserPreferencesLocal(userId, prefs);
      } else {
        // Seed initial profile row if trigger hasn't created one
        void syncPreferencesToCloud(userId, email, fullName, loadUserPreferencesLocal(userId));
      }
    }

    if (rpcSubRes.status === 'fulfilled' && !rpcSubRes.value.error && rpcSubRes.value.data) {
      const sub = mapSubscriptionRow(rpcSubRes.value.data);
      result.subscription = sub;
      saveUserSubscriptionLocal(userId, sub);
    } else if (subRes.status === 'fulfilled' && !subRes.value.error && subRes.value.data) {
      const sub = mapSubscriptionRow(subRes.value.data);
      result.subscription = sub;
      saveUserSubscriptionLocal(userId, sub);
    }

    if (histRes.status === 'fulfilled' && !histRes.value.error && Array.isArray(histRes.value.data)) {
      const rows = histRes.value.data;
      const mapped: TranscriptionRecord[] = rows.map((r: any) => ({
        id: r.id,
        userId: r.user_id,
        mode: (r.mode as ProcessingMode) || 'translate',
        sourceLanguage: r.source_language || 'ta-IN',
        targetLanguage: r.target_language || undefined,
        transcript: r.transcript || '',
        output: r.output || '',
        tone: (r.tone as WritingTone) || undefined,
        audioSeconds: r.audio_seconds || 0,
        createdAt: r.created_at || new Date().toISOString(),
        isFavourite: Boolean(r.is_favourite),
        title: r.title || 'Transcript',
      }));
      result.history = mapped;
      saveUserHistoryLocal(userId, mapped);
    }
  } catch (err) {
    // Cloud tables may not be initialized yet; local cache keeps app working smoothly
    console.warn('Cloud sync skipped:', err);
  }

  return result;
}

export async function syncPreferencesToCloud(
  userId: string,
  email: string,
  fullName: string,
  prefs: UserPreferences
): Promise<void> {
  saveUserPreferencesLocal(userId, prefs);
  try {
    await supabase.from('profiles').upsert({
      id: userId,
      email,
      full_name: fullName,
      source_language: prefs.sourceLanguage,
      target_language: prefs.targetLanguage,
      default_tone: prefs.defaultTone,
      history_enabled: prefs.historyEnabled,
      theme: prefs.theme,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncSubscriptionToCloud(
  userId: string,
  sub: SubscriptionState
): Promise<void> {
  // Under strict SaaS RLS, subscriptions table is read-only from client browsers;
  // cache locally and let verified Cashfree webhooks / RPCs mutate cloud entitlements.
  saveUserSubscriptionLocal(userId, sub);
}

export async function consumeCloudCreditUnit(
  userId: string,
  currentSub: SubscriptionState
): Promise<{ allowed: boolean; subscription: SubscriptionState }> {
  try {
    const { data, error } = await supabase.rpc('consume_credit_unit');
    if (!error && data) {
      const nextSub = mapSubscriptionRow(data);
      saveUserSubscriptionLocal(userId, nextSub);
      return { allowed: Boolean(data.allowed), subscription: nextSub };
    }
  } catch {
    // Fallback to local calculation if RPC is not installed yet
  }

  if (currentSub.plan === 'premium') {
    return { allowed: true, subscription: currentSub };
  }
  if (currentSub.unitsRemaining <= 0) {
    return { allowed: false, subscription: currentSub };
  }
  const updated: SubscriptionState = {
    ...currentSub,
    unitsRemaining: Math.max(0, currentSub.unitsRemaining - 1),
  };
  saveUserSubscriptionLocal(userId, updated);
  return { allowed: true, subscription: updated };
}

export async function syncTranscriptionUpsert(
  userId: string,
  rec: TranscriptionRecord
): Promise<void> {
  try {
    await supabase.from('transcriptions').upsert({
      id: rec.id,
      user_id: userId,
      mode: rec.mode,
      source_language: rec.sourceLanguage,
      target_language: rec.targetLanguage || null,
      transcript: rec.transcript,
      output: rec.output,
      tone: rec.tone || null,
      audio_seconds: rec.audioSeconds,
      is_favourite: rec.isFavourite,
      title: rec.title,
      created_at: rec.createdAt,
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncTranscriptionDelete(userId: string, id: string): Promise<void> {
  try {
    await supabase.from('transcriptions').delete().eq('user_id', userId).eq('id', id);
  } catch {
    // Non-blocking fallback
  }
}

export async function syncTranscriptionsClear(userId: string): Promise<void> {
  try {
    await supabase.from('transcriptions').delete().eq('user_id', userId);
  } catch {
    // Non-blocking fallback
  }
}
