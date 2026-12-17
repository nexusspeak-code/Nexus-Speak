import { SubscriptionState } from '../types';
import { supabase } from './supabaseClient';

function cacheUserSubscriptionLocal(userId: string, sub: SubscriptionState): void {
  try {
    localStorage.setItem(`nexus_speak_sub_v2_${userId}`, JSON.stringify(sub));
  } catch {
    // Non-blocking storage fallback
  }
}

declare global {
  interface Window {
    Cashfree?: (config: { mode: 'sandbox' | 'production' }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget?: '_self' | '_blank' | '_top' | '_modal';
      }) => Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: any }>;
    };
  }
}

const DEFAULT_VERCEL_API = 'https://nexus-speaks.vercel.app';
const CASHFREE_SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';

export function resolveApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const customBackend = localStorage.getItem('nexus_speak_backend_url');
  if (customBackend && customBackend.trim()) {
    return customBackend.trim().replace(/\/$/, '');
  }
  const envBase = import.meta.env.VITE_API_BASE_URL;
  if (envBase && String(envBase).trim()) {
    return String(envBase).trim().replace(/\/$/, '');
  }
  const isNativeLocal =
    window.location.protocol === 'file:' ||
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'ionic:' ||
    window.location.hostname === 'appassets.androidplatform.net';
  if (isNativeLocal) {
    return DEFAULT_VERCEL_API;
  }
  return '';
}

export function mapSubscriptionRow(row: any): SubscriptionState {
  const expiresAt = row?.expires_at ? String(row.expires_at) : undefined;
  let resetLabel = row?.reset_date || 'Daily 12:00 AM IST';
  if ((row?.plan === 'pro' || row?.plan === 'premium') && expiresAt) {
    const expDate = new Date(expiresAt);
    if (!Number.isNaN(expDate.getTime())) {
      resetLabel = `Expires ${expDate.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`;
    }
  }

  return {
    plan: row?.plan === 'pro' || row?.plan === 'premium' ? row.plan : 'free',
    unitsRemaining: typeof row?.units_remaining === 'number' ? row.units_remaining : 15,
    totalUnits: typeof row?.total_units === 'number' ? row.total_units : 15,
    billingPeriod: row?.billing_period === 'yearly' ? 'yearly' : 'monthly',
    resetDate: resetLabel,
    status: row?.status ? String(row.status) : 'active',
    expiresAt,
    provider: row?.provider ? String(row.provider) : undefined,
    lastOrderId: row?.last_order_id ? String(row.last_order_id) : undefined,
  };
}

export interface PaymentOrderRecord {
  orderId: string;
  plan: 'pro' | 'premium';
  billingPeriod: 'monthly' | 'yearly';
  amountInr: number;
  currency: string;
  status: string;
  cfPaymentId?: string;
  createdAt: string;
  paidAt?: string;
}

export async function fetchPaymentHistory(): Promise<PaymentOrderRecord[]> {
  try {
    const { data, error } = await supabase
      .from('payment_orders')
      .select('order_id, plan, billing_period, amount_inr, currency, status, cf_payment_id, created_at, paid_at')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error || !Array.isArray(data)) {
      return [];
    }

    return data.map((row: any) => ({
      orderId: String(row.order_id || ''),
      plan: row.plan === 'premium' ? 'premium' : 'pro',
      billingPeriod: row.billing_period === 'yearly' ? 'yearly' : 'monthly',
      amountInr: Number(row.amount_inr || 0),
      currency: String(row.currency || 'INR'),
      status: String(row.status || 'CREATED'),
      cfPaymentId: row.cf_payment_id ? String(row.cf_payment_id) : undefined,
      createdAt: String(row.created_at || ''),
      paidAt: row.paid_at ? String(row.paid_at) : undefined,
    }));
  } catch {
    return [];
  }
}

async function ensureCashfreeSdkLoaded(): Promise<NonNullable<Window['Cashfree']>> {
  if (typeof window !== 'undefined' && window.Cashfree) {
    return window.Cashfree;
  }

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${CASHFREE_SDK_URL}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (window.Cashfree) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree SDK')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = CASHFREE_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Unable to load Cashfree payment SDK. Check your internet connection.'));
    document.head.appendChild(script);
  });

  if (!window.Cashfree) {
    throw new Error('Cashfree SDK unavailable in this browser.');
  }
  return window.Cashfree;
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Please sign in again before upgrading your subscription.');
  }
  return token;
}

export async function verifyCashfreeOrder(orderId: string): Promise<{
  paid: boolean;
  status: string;
  subscription?: SubscriptionState;
}> {
  const token = await getAccessToken();
  const apiBase = resolveApiBaseUrl();

  const res = await fetch(`${apiBase}/api/cashfree-verify-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ orderId }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not verify payment status.');
  }

  if (data.paid && data.subscription) {
    const mapped = mapSubscriptionRow(data.subscription);
    if (data.subscription.user_id) {
      cacheUserSubscriptionLocal(data.subscription.user_id, mapped);
    }
    return { paid: true, status: 'PAID', subscription: mapped };
  }

  return { paid: false, status: data.status || 'ACTIVE' };
}

export async function refreshCloudSubscription(userId: string): Promise<SubscriptionState | null> {
  const rpcRes = await supabase.rpc('refresh_subscription_status');
  if (!rpcRes.error && rpcRes.data) {
    const mapped = mapSubscriptionRow(rpcRes.data);
    cacheUserSubscriptionLocal(userId, mapped);
    return mapped;
  }

  const rowRes = await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  if (!rowRes.error && rowRes.data) {
    const mapped = mapSubscriptionRow(rowRes.data);
    cacheUserSubscriptionLocal(userId, mapped);
    return mapped;
  }

  return null;
}

export async function startCashfreeSubscriptionCheckout(params: {
  plan: 'pro' | 'premium';
  billingPeriod: 'monthly' | 'yearly';
  customerPhone?: string;
}): Promise<{
  status: 'PAID' | 'CANCELLED' | 'PENDING';
  orderId: string;
  subscription?: SubscriptionState;
  message?: string;
}> {
  const token = await getAccessToken();
  const apiBase = resolveApiBaseUrl();

  const isAndroidLocal =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' ||
      window.location.hostname === 'appassets.androidplatform.net');
  const isAndroidWebView =
    typeof window !== 'undefined' &&
    (isAndroidLocal ||
      Boolean((window as any).AndroidAuthBridge) ||
      Boolean((window as any).AndroidSpeechBridge));
  const returnOrigin = isAndroidLocal ? DEFAULT_VERCEL_API : window.location.origin;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let createRes: Response;
  try {
    createRes = await fetch(`${apiBase}/api/cashfree-create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        plan: params.plan,
        billingPeriod: params.billingPeriod,
        customerPhone: params.customerPhone,
        returnOrigin,
      }),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      throw new Error('Payment server timed out. Please check your internet connection and retry.');
    }
    throw new Error(err?.message || 'Network error while reaching payment server.');
  }
  clearTimeout(timeoutId);

  const rawText = await createRes.text();
  let orderData: any = {};
  try {
    orderData = rawText ? JSON.parse(rawText) : {};
  } catch {
    orderData = {};
  }

  if (!createRes.ok || !orderData.paymentSessionId) {
    throw new Error(
      orderData?.error ||
        `Unable to start Cashfree checkout (HTTP ${createRes.status}). Check Vercel Cashfree keys & Redeploy.`
    );
  }

  const CashfreeConstructor = await ensureCashfreeSdkLoaded();
  const cashfree = CashfreeConstructor({
    mode: orderData.mode === 'production' ? 'production' : 'sandbox',
  });

  const checkoutResult = await cashfree.checkout({
    paymentSessionId: orderData.paymentSessionId,
    redirectTarget: isAndroidWebView ? '_self' : '_modal',
  });

  if (checkoutResult?.error) {
    // Still check backend once in case payment succeeded before modal error
    const fallbackVerify = await verifyCashfreeOrder(orderData.orderId).catch(() => null);
    if (fallbackVerify?.paid && fallbackVerify.subscription) {
      return {
        status: 'PAID',
        orderId: orderData.orderId,
        subscription: fallbackVerify.subscription,
      };
    }
    throw new Error(checkoutResult.error.message || 'Payment was cancelled or failed.');
  }

  const verifyResult = await verifyCashfreeOrder(orderData.orderId);
  if (verifyResult.paid && verifyResult.subscription) {
    return {
      status: 'PAID',
      orderId: orderData.orderId,
      subscription: verifyResult.subscription,
    };
  }

  if (verifyResult.status === 'ACTIVE' || verifyResult.status === 'CREATED') {
    return {
      status: 'CANCELLED',
      orderId: orderData.orderId,
      message: 'Checkout was closed before payment completed.',
    };
  }

  return {
    status: 'PENDING',
    orderId: orderData.orderId,
    message: `Payment status is ${verifyResult.status}. Click "Refresh Subscription Status" once UPI completes.`,
  };
}
