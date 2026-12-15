// Vercel Serverless Function: POST /api/admin-update-subscription
import {
  formatIstDateLabel,
  setCorsHeaders,
  supabaseAdminRequest,
  verifyAdminUser,
} from './_billing.js';

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authResult = await verifyAdminUser(req);
    if (authResult.error) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const plan =
      body.plan === 'premium' ? 'premium' : body.plan === 'pro' ? 'pro' : body.plan === 'free' ? 'free' : null;
    const billingPeriod = body.billingPeriod === 'yearly' ? 'yearly' : 'monthly';

    if (!userId || !plan) {
      return res.status(400).json({ error: 'Missing valid userId or plan' });
    }

    const now = new Date();
    const istToday = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const todayStr = `${istToday.getFullYear()}-${String(istToday.getMonth() + 1).padStart(2, '0')}-${String(istToday.getDate()).padStart(2, '0')}`;

    const defaultUnits = plan === 'premium' ? 9999 : plan === 'pro' ? 500 : 50;
    const totalUnits =
      typeof body.totalUnits === 'number' && body.totalUnits > 0 ? Math.floor(body.totalUnits) : defaultUnits;
    const unitsRemaining =
      typeof body.unitsRemaining === 'number' && body.unitsRemaining >= 0
        ? Math.floor(body.unitsRemaining)
        : totalUnits;

    let expiresAt = null;
    let resetDate = 'Daily 12:00 AM IST';
    if (plan === 'pro' || plan === 'premium') {
      const days =
        typeof body.durationDays === 'number' && body.durationDays > 0
          ? body.durationDays
          : billingPeriod === 'yearly'
          ? 365
          : 30;
      const expDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      expiresAt = expDate.toISOString();
      resetDate = `Expires ${formatIstDateLabel(expDate)}`;
    }

    const updated = await supabaseAdminRequest('subscriptions?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: {
        user_id: userId,
        plan,
        total_units: totalUnits,
        units_remaining: unitsRemaining,
        billing_period: billingPeriod,
        reset_date: resetDate,
        status: 'active',
        expires_at: expiresAt,
        provider: plan === 'free' ? 'free' : 'admin',
        last_daily_reset: todayStr,
        updated_at: now.toISOString(),
      },
    });

    return res.status(200).json({
      ok: true,
      subscription: Array.isArray(updated) ? updated[0] : updated,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update subscription' });
  }
}
