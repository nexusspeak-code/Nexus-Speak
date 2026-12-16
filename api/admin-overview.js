// Vercel Serverless Function: GET /api/admin-overview
import {
  getSupabaseServerConfig,
  setCorsHeaders,
  supabaseAdminRequest,
  verifyAdminUser,
} from './_billing.js';

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authResult = await verifyAdminUser(req);
    if (authResult.error) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const { serviceRoleKey } = getSupabaseServerConfig();
    if (!serviceRoleKey) {
      return res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on Vercel.',
      });
    }

    const [profiles, subscriptions, orders, transcriptions, auditLogs, appSettings] = await Promise.all([
      supabaseAdminRequest(
        'profiles?select=id,email,full_name,source_language,target_language,created_at&order=created_at.desc&limit=250',
        { method: 'GET' }
      ).catch(() => []),
      supabaseAdminRequest('subscriptions?select=*&limit=500', { method: 'GET' }).catch(() => []),
      supabaseAdminRequest(
        'payment_orders?select=order_id,user_id,plan,billing_period,amount_inr,currency,cf_payment_id,status,created_at,paid_at&order=created_at.desc&limit=150',
        { method: 'GET' }
      ).catch(() => []),
      supabaseAdminRequest(
        'transcriptions?select=id,user_id,mode,source_language,created_at&order=created_at.desc&limit=500',
        { method: 'GET' }
      ).catch(() => []),
      supabaseAdminRequest(
        'admin_audit_logs?select=*&order=created_at.desc&limit=100',
        { method: 'GET' }
      ).catch(() => []),
      supabaseAdminRequest(
        'app_settings?key=eq.maintenance_mode&select=*',
        { method: 'GET' }
      ).catch(() => []),
    ]);

    const profileList = Array.isArray(profiles) ? profiles : [];
    const subList = Array.isArray(subscriptions) ? subscriptions : [];
    const orderList = Array.isArray(orders) ? orders : [];
    const txList = Array.isArray(transcriptions) ? transcriptions : [];
    const auditList = Array.isArray(auditLogs) ? auditLogs : [];
    const maintenanceRow = Array.isArray(appSettings) ? appSettings[0] : null;
    const maintenanceMode = {
      enabled: Boolean(maintenanceRow?.value?.enabled),
      message:
        typeof maintenanceRow?.value?.message === 'string' && maintenanceRow.value.message.trim()
          ? maintenanceRow.value.message
          : 'Server upgrade in progress. We will be back shortly.',
      updatedBy: maintenanceRow?.updated_by || null,
      updatedAt: maintenanceRow?.updated_at || null,
    };

    const subByUser = new Map();
    for (const sub of subList) {
      subByUser.set(sub.user_id, sub);
    }

    const emailByUser = new Map();
    for (const prof of profileList) {
      emailByUser.set(prof.id, prof.email);
    }

    const txStatsByUser = new Map();
    for (const t of txList) {
      if (!t.user_id) continue;
      const prev = txStatsByUser.get(t.user_id) || { count: 0, lastActiveAt: null };
      prev.count += 1;
      if (!prev.lastActiveAt || new Date(t.created_at).getTime() > new Date(prev.lastActiveAt).getTime()) {
        prev.lastActiveAt = t.created_at;
      }
      txStatsByUser.set(t.user_id, prev);
    }

    const users = profileList.map((prof) => {
      const sub = subByUser.get(prof.id);
      const txStats = txStatsByUser.get(prof.id);
      return {
        id: prof.id,
        email: prof.email,
        fullName: prof.full_name,
        sourceLanguage: prof.source_language,
        targetLanguage: prof.target_language,
        createdAt: prof.created_at,
        plan: sub?.plan || 'free',
        unitsRemaining: typeof sub?.units_remaining === 'number' ? sub.units_remaining : 15,
        totalUnits: typeof sub?.total_units === 'number' ? sub.total_units : 15,
        billingPeriod: sub?.billing_period || 'monthly',
        status: sub?.status || 'active',
        provider: sub?.provider || 'free',
        expiresAt: sub?.expires_at || null,
        resetDate: sub?.reset_date || 'Daily 12:00 AM IST',
        transcriptionsCount: txStats?.count || 0,
        lastActiveAt: txStats?.lastActiveAt || sub?.updated_at || prof.created_at,
      };
    });

    const paidOrders = orderList.filter((o) => o.status === 'PAID');
    const totalRevenueInr = paidOrders.reduce((acc, o) => acc + Number(o.amount_inr || 0), 0);

    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const planCounts = { free: 0, pro: 0, premium: 0 };
    let suspendedUsersCount = 0;
    let expiringSoonCount = 0;
    for (const u of users) {
      if (u.plan === 'premium') planCounts.premium += 1;
      else if (u.plan === 'pro') planCounts.pro += 1;
      else planCounts.free += 1;

      if (u.status === 'suspended') suspendedUsersCount += 1;
      if ((u.plan === 'pro' || u.plan === 'premium') && u.expiresAt) {
        const expMs = new Date(u.expiresAt).getTime();
        if (!Number.isNaN(expMs) && expMs > now && expMs - now <= sevenDaysMs) {
          expiringSoonCount += 1;
        }
      }
    }

    const modeBreakdown = { transcribe: 0, translate: 0, rewrite: 0 };
    const langCounts = new Map();
    for (const t of txList) {
      if (t.mode === 'transcribe') modeBreakdown.transcribe += 1;
      else if (t.mode === 'rewrite') modeBreakdown.rewrite += 1;
      else modeBreakdown.translate += 1;

      const lang = t.source_language || 'unknown';
      langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
    }

    const topLanguages = Array.from(langCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([language, count]) => ({ language, count }));

    // Last 7 days revenue (IST)
    const dailyRevenueMap = new Map();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000);
      const label = d.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
      });
      dailyRevenueMap.set(label, { date: label, amountInr: 0, count: 0 });
    }
    for (const o of paidOrders) {
      const dt = new Date(o.paid_at || o.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const label = dt.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
      });
      if (dailyRevenueMap.has(label)) {
        const entry = dailyRevenueMap.get(label);
        entry.amountInr += Number(o.amount_inr || 0);
        entry.count += 1;
      }
    }
    const dailyRevenue = Array.from(dailyRevenueMap.values());

    const enrichedOrders = orderList.map((o) => ({
      orderId: o.order_id,
      userId: o.user_id,
      userEmail: emailByUser.get(o.user_id) || o.user_id,
      plan: o.plan,
      billingPeriod: o.billing_period,
      amountInr: Number(o.amount_inr || 0),
      currency: o.currency || 'INR',
      cfPaymentId: o.cf_payment_id || null,
      status: o.status,
      createdAt: o.created_at,
      paidAt: o.paid_at || null,
    }));

    return res.status(200).json({
      adminEmail: authResult.user.email,
      stats: {
        totalUsers: users.length,
        freeUsers: planCounts.free,
        proUsers: planCounts.pro,
        premiumUsers: planCounts.premium,
        paidOrdersCount: paidOrders.length,
        totalRevenueInr,
        recentTranscriptionsCount: txList.length,
        suspendedUsersCount,
        expiringSoonCount,
        modeBreakdown,
        topLanguages,
        dailyRevenue,
      },
      users,
      orders: enrichedOrders,
      auditLogs: auditList.map((a) => ({
        id: a.id,
        adminEmail: a.admin_email,
        action: a.action,
        targetUserId: a.target_user_id || null,
        targetEmail: a.target_email || null,
        details: a.details || {},
        createdAt: a.created_at,
      })),
      maintenanceMode,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load admin overview' });
  }
}
