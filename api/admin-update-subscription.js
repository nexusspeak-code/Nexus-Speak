// Vercel Serverless Function: POST /api/admin-update-subscription
import {
  formatIstDateLabel,
  logAdminAudit,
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
    const targetEmail = typeof body.targetEmail === 'string' ? body.targetEmail.trim() : null;
    const action = typeof body.action === 'string' ? body.action.trim() : 'set_plan';
    const adminEmail = authResult.user?.email || 'admin';

    const now = new Date();
    const istToday = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const todayStr = `${istToday.getFullYear()}-${String(istToday.getMonth() + 1).padStart(2, '0')}-${String(istToday.getDate()).padStart(2, '0')}`;

    if (action === 'set_maintenance') {
      const enabled = Boolean(body.enabled);
      const message =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : 'Server upgrade in progress. We will be back shortly.';

      const saved = await supabaseAdminRequest('app_settings?on_conflict=key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: {
          key: 'maintenance_mode',
          value: { enabled, message },
          updated_by: adminEmail,
          updated_at: now.toISOString(),
        },
      });

      await logAdminAudit({
        adminEmail,
        action: enabled ? 'maintenance_enabled' : 'maintenance_disabled',
        details: { enabled, message },
      });

      return res.status(200).json({
        ok: true,
        maintenanceMode: {
          enabled,
          message,
          updatedBy: adminEmail,
          updatedAt: Array.isArray(saved) ? saved[0]?.updated_at : now.toISOString(),
        },
      });
    }

    if (!userId) {
      return res.status(400).json({ error: 'Missing valid userId' });
    }

    if (action === 'add_bonus') {
      const bonusUnits = typeof body.bonusUnits === 'number' ? Math.floor(body.bonusUnits) : 0;
      if (!Number.isFinite(bonusUnits) || bonusUnits <= 0 || bonusUnits > 10000) {
        return res.status(400).json({ error: 'bonusUnits must be between 1 and 10000' });
      }

      const existingRows = await supabaseAdminRequest(
        `subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=*`,
        { method: 'GET' }
      ).catch(() => []);
      const existing = Array.isArray(existingRows) ? existingRows[0] : null;
      const prevRemaining = typeof existing?.units_remaining === 'number' ? existing.units_remaining : 15;
      const prevTotal = typeof existing?.total_units === 'number' ? existing.total_units : 15;
      const nextRemaining = prevRemaining + bonusUnits;
      const nextTotal = Math.max(prevTotal, nextRemaining);

      const updated = await supabaseAdminRequest('subscriptions?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: {
          user_id: userId,
          plan: existing?.plan || 'free',
          total_units: nextTotal,
          units_remaining: nextRemaining,
          billing_period: existing?.billing_period || 'monthly',
          reset_date: existing?.reset_date || 'Daily 12:00 AM IST',
          status: existing?.status || 'active',
          expires_at: existing?.expires_at || null,
          provider: existing?.provider || 'free',
          last_daily_reset: existing?.last_daily_reset || todayStr,
          updated_at: now.toISOString(),
        },
      });

      await logAdminAudit({
        adminEmail,
        action: 'add_bonus_units',
        targetUserId: userId,
        targetEmail,
        details: { bonusUnits, nextRemaining },
      });

      return res.status(200).json({
        ok: true,
        subscription: Array.isArray(updated) ? updated[0] : updated,
      });
    }

    if (action === 'set_status') {
      const nextStatus = body.status === 'suspended' ? 'suspended' : 'active';
      const updated = await supabaseAdminRequest(
        `subscriptions?user_id=eq.${encodeURIComponent(userId)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: {
            status: nextStatus,
            updated_at: now.toISOString(),
          },
        }
      );

      if (!Array.isArray(updated) || updated.length === 0) {
        const created = await supabaseAdminRequest('subscriptions?on_conflict=user_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
          body: {
            user_id: userId,
            plan: 'free',
            total_units: 15,
            units_remaining: 15,
            billing_period: 'monthly',
            reset_date: 'Daily 12:00 AM IST',
            status: nextStatus,
            provider: 'free',
            last_daily_reset: todayStr,
            updated_at: now.toISOString(),
          },
        });
        return res.status(200).json({
          ok: true,
          subscription: Array.isArray(created) ? created[0] : created,
        });
      }

      await logAdminAudit({
        adminEmail,
        action: nextStatus === 'suspended' ? 'suspend_user' : 'unblock_user',
        targetUserId: userId,
        targetEmail,
        details: { status: nextStatus },
      });

      return res.status(200).json({
        ok: true,
        subscription: updated[0],
      });
    }

    const plan =
      body.plan === 'premium' ? 'premium' : body.plan === 'pro' ? 'pro' : body.plan === 'free' ? 'free' : null;
    const billingPeriod = body.billingPeriod === 'yearly' ? 'yearly' : 'monthly';

    if (!plan) {
      return res.status(400).json({ error: 'Missing valid plan' });
    }

    const defaultUnits = plan === 'premium' ? 9999 : plan === 'pro' ? 500 : 15;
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

    await logAdminAudit({
      adminEmail,
      action: 'update_plan',
      targetUserId: userId,
      targetEmail,
      details: { plan, billingPeriod, totalUnits },
    });

    return res.status(200).json({
      ok: true,
      subscription: Array.isArray(updated) ? updated[0] : updated,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update subscription' });
  }
}
