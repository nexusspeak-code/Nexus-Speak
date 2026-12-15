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

    const [profiles, subscriptions, orders, transcriptions] = await Promise.all([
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
        'transcriptions?select=id,mode,source_language,created_at&order=created_at.desc&limit=500',
        { method: 'GET' }
      ).catch(() => []),
    ]);

    const profileList = Array.isArray(profiles) ? profiles : [];
    const subList = Array.isArray(subscriptions) ? subscriptions : [];
    const orderList = Array.isArray(orders) ? orders : [];
    const txList = Array.isArray(transcriptions) ? transcriptions : [];

    const subByUser = new Map();
    for (const sub of subList) {
      subByUser.set(sub.user_id, sub);
    }

    const emailByUser = new Map();
    for (const prof of profileList) {
      emailByUser.set(prof.id, prof.email);
    }

    const users = profileList.map((prof) => {
      const sub = subByUser.get(prof.id);
      return {
        id: prof.id,
        email: prof.email,
        fullName: prof.full_name,
        sourceLanguage: prof.source_language,
        targetLanguage: prof.target_language,
        createdAt: prof.created_at,
        plan: sub?.plan || 'free',
        unitsRemaining: typeof sub?.units_remaining === 'number' ? sub.units_remaining : 50,
        totalUnits: typeof sub?.total_units === 'number' ? sub.total_units : 50,
        billingPeriod: sub?.billing_period || 'monthly',
        status: sub?.status || 'active',
        provider: sub?.provider || 'free',
        expiresAt: sub?.expires_at || null,
        resetDate: sub?.reset_date || 'Daily 12:00 AM IST',
      };
    });

    const paidOrders = orderList.filter((o) => o.status === 'PAID');
    const totalRevenueInr = paidOrders.reduce((acc, o) => acc + Number(o.amount_inr || 0), 0);

    const planCounts = { free: 0, pro: 0, premium: 0 };
    for (const u of users) {
      if (u.plan === 'premium') planCounts.premium += 1;
      else if (u.plan === 'pro') planCounts.pro += 1;
      else planCounts.free += 1;
    }

    const modeBreakdown = { transcribe: 0, translate: 0, rewrite: 0 };
    for (const t of txList) {
      if (t.mode === 'transcribe') modeBreakdown.transcribe += 1;
      else if (t.mode === 'rewrite') modeBreakdown.rewrite += 1;
      else modeBreakdown.translate += 1;
    }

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
        modeBreakdown,
      },
      users,
      orders: enrichedOrders,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load admin overview' });
  }
}
