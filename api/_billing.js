// Shared server-side billing utilities for Vercel Serverless Functions
import crypto from 'node:crypto';

export const PLAN_CATALOG = {
  pro: {
    monthly: { amountInr: 199, totalUnits: 500, durationDays: 30, label: 'Nexus Speak Pro (Monthly)' },
    yearly: { amountInr: 1799, totalUnits: 500, durationDays: 365, label: 'Nexus Speak Pro (Yearly)' },
  },
  premium: {
    monthly: { amountInr: 399, totalUnits: 9999, durationDays: 30, label: 'Nexus Speak Premium (Monthly)' },
    yearly: { amountInr: 3499, totalUnits: 9999, durationDays: 365, label: 'Nexus Speak Premium (Yearly)' },
  },
};

export function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function getSupabaseServerConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    'https://aiakdwljfngnmqodbiql.supabase.co'
  ).replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    'sb_publishable_Js9TvlQ1U-BYvGV7dNk0mw_BjR252AL';

  return { url, serviceRoleKey, publishableKey };
}

export function getCashfreeConfig() {
  const appId = (process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const envRaw = (process.env.CASHFREE_ENV || 'sandbox').trim().toLowerCase();
  const mode = envRaw === 'production' || envRaw === 'prod' ? 'production' : 'sandbox';
  const baseUrl = mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

  return { appId, secretKey, mode, baseUrl, apiVersion: '2023-08-01' };
}

export function sanitizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return '9999999999';
}

export async function verifySupabaseBearerUser(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { error: 'Missing Authorization Bearer token', status: 401 };
  }

  const { url, publishableKey, serviceRoleKey } = getSupabaseServerConfig();
  const apiKey = publishableKey || serviceRoleKey;

  const userRes = await fetch(`${url}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!userRes.ok) {
    return { error: 'Invalid or expired Supabase session. Please sign in again.', status: 401 };
  }

  const user = await userRes.json();
  if (!user || !user.id) {
    return { error: 'Unable to resolve authenticated user', status: 401 };
  }

  return { user, token };
}

export async function supabaseAdminRequest(path, options = {}) {
  const { url, serviceRoleKey } = getSupabaseServerConfig();
  const key = serviceRoleKey.trim();
  if (!key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured in Vercel environment variables');
  }

  // New Supabase Secret keys (`sb_secret_...`) are opaque API keys passed via `apikey` ONLY;
  // sending them as `Authorization: Bearer` causes PostgREST JWT validation errors.
  // Legacy JWT `service_role` keys (`eyJ...`) use both headers.
  const headers = {
    apikey: key,
    ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!response.ok) {
    const errMsg = (json && (json.message || json.error || json.hint)) || `Supabase error (${response.status})`;
    const err = new Error(errMsg);
    err.status = response.status;
    throw err;
  }

  return json;
}

export function formatIstDateLabel(date) {
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function verifyCashfreeWebhookSignature(rawBody, signatureHeader, timestampHeader, secretKey) {
  if (!rawBody || !signatureHeader || !timestampHeader || !secretKey) {
    return false;
  }

  const signedPayload = `${timestampHeader}${rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', secretKey)
    .update(signedPayload)
    .digest('base64');

  const sigBuf = Buffer.from(String(signatureHeader).trim(), 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Atomically marks a payment_order as PAID (idempotent) and upgrades user's subscription.
 */
export async function activatePaidOrder({
  orderId,
  cfPaymentId = null,
  paidAmount = null,
  rawEvent = null,
}) {
  const orders = await supabaseAdminRequest(
    `payment_orders?order_id=eq.${encodeURIComponent(orderId)}&select=*`,
    { method: 'GET' }
  );

  const order = Array.isArray(orders) ? orders[0] : null;
  if (!order) {
    return { found: false, alreadyPaid: false };
  }

  if (paidAmount !== null && paidAmount !== undefined) {
    const expected = Number(order.amount_inr);
    const actual = Number(paidAmount);
    if (Number.isFinite(actual) && Math.abs(expected - actual) > 1) {
      throw new Error(`Payment amount mismatch for order ${orderId}: expected ₹${expected}, got ₹${actual}`);
    }
  }

  // Atomically flip status from non-PAID -> PAID to prevent duplicate extensions
  const updatedOrders = await supabaseAdminRequest(
    `payment_orders?order_id=eq.${encodeURIComponent(orderId)}&status=neq.PAID`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        status: 'PAID',
        cf_payment_id: cfPaymentId || order.cf_payment_id || null,
        raw_event: rawEvent || order.raw_event || null,
        paid_at: new Date().toISOString(),
      },
    }
  );

  const existingSubs = await supabaseAdminRequest(
    `subscriptions?user_id=eq.${encodeURIComponent(order.user_id)}&select=*`,
    { method: 'GET' }
  );
  const existingSub = Array.isArray(existingSubs) ? existingSubs[0] : null;

  const transitionedNow = Array.isArray(updatedOrders) && updatedOrders.length > 0;
  if (!transitionedNow && existingSub) {
    return { found: true, alreadyPaid: true, order, subscription: existingSub };
  }

  const planSpec = PLAN_CATALOG[order.plan]?.[order.billing_period];
  if (!planSpec) {
    throw new Error(`Invalid plan/period in order ${orderId}: ${order.plan}/${order.billing_period}`);
  }

  const now = new Date();
  let baseDate = now;
  if (
    existingSub &&
    existingSub.plan === order.plan &&
    existingSub.expires_at &&
    new Date(existingSub.expires_at).getTime() > now.getTime()
  ) {
    baseDate = new Date(existingSub.expires_at);
  }

  const expiresAt = new Date(baseDate.getTime() + planSpec.durationDays * 24 * 60 * 60 * 1000);
  const istToday = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const todayStr = `${istToday.getFullYear()}-${String(istToday.getMonth() + 1).padStart(2, '0')}-${String(istToday.getDate()).padStart(2, '0')}`;

  const upsertedSubs = await supabaseAdminRequest(
    'subscriptions?on_conflict=user_id',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: {
        user_id: order.user_id,
        plan: order.plan,
        total_units: planSpec.totalUnits,
        units_remaining: planSpec.totalUnits,
        billing_period: order.billing_period,
        reset_date: `Expires ${formatIstDateLabel(expiresAt)}`,
        status: 'active',
        expires_at: expiresAt.toISOString(),
        provider: 'cashfree',
        last_order_id: order.order_id,
        last_daily_reset: todayStr,
        updated_at: now.toISOString(),
      },
    }
  );

  const subscription = Array.isArray(upsertedSubs) ? upsertedSubs[0] : upsertedSubs;
  return { found: true, alreadyPaid: false, order, subscription };
}

export function getAllowedAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || 'nexusspeak@gmail.com';
  return raw
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export async function verifyAdminUser(req) {
  const authResult = await verifySupabaseBearerUser(req);
  if (authResult.error) {
    return authResult;
  }

  const email = String(authResult.user?.email || '').trim().toLowerCase();
  const allowed = getAllowedAdminEmails();
  if (!email || !allowed.includes(email)) {
    return {
      error: 'Access denied. Admin privileges required.',
      status: 403,
    };
  }

  return authResult;
}

export async function logAdminAudit({
  adminEmail,
  action,
  targetUserId = null,
  targetEmail = null,
  details = {},
}) {
  try {
    await supabaseAdminRequest('admin_audit_logs', {
      method: 'POST',
      body: {
        admin_email: String(adminEmail || '').toLowerCase(),
        action: String(action || 'unknown'),
        target_user_id: targetUserId || null,
        target_email: targetEmail || null,
        details: details || {},
      },
    });
  } catch {
    // Non-blocking: never fail primary admin action if audit table is not yet migrated
  }
}

