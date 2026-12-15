// Vercel Serverless Function: POST /api/cashfree-create-order
import crypto from 'node:crypto';
import {
  PLAN_CATALOG,
  getCashfreeConfig,
  getSupabaseServerConfig,
  sanitizePhone,
  setCorsHeaders,
  supabaseAdminRequest,
  verifySupabaseBearerUser,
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
    const authResult = await verifySupabaseBearerUser(req);
    if (authResult.error) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const { user } = authResult;

    const { serviceRoleKey } = getSupabaseServerConfig();
    if (!serviceRoleKey) {
      return res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on Vercel yet.',
        code: 'SERVER_CONFIG_MISSING',
      });
    }

    const { appId, secretKey, mode, baseUrl, apiVersion } = getCashfreeConfig();
    if (!appId || !secretKey) {
      return res.status(503).json({
        error: 'Cashfree payment keys (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured on Vercel yet.',
        code: 'CASHFREE_NOT_CONFIGURED',
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const plan = body.plan === 'premium' ? 'premium' : body.plan === 'pro' ? 'pro' : null;
    const billingPeriod =
      body.billingPeriod === 'yearly' ? 'yearly' : body.billingPeriod === 'monthly' ? 'monthly' : null;

    if (!plan || !billingPeriod) {
      return res.status(400).json({ error: 'Invalid plan or billingPeriod' });
    }

    const planSpec = PLAN_CATALOG[plan]?.[billingPeriod];
    if (!planSpec) {
      return res.status(400).json({ error: 'Unsupported subscription tier' });
    }

    const orderId = `ns_${plan}_${billingPeriod}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const proto = req.headers['x-forwarded-proto'] || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'nexus-speaks.vercel.app';
    const serverOrigin = `${proto}://${host}`;
    const returnBase =
      typeof body.returnOrigin === 'string' && body.returnOrigin.startsWith('https://')
        ? body.returnOrigin.replace(/\/$/, '')
        : serverOrigin;

    const returnUrl = `${returnBase}/?cf_order_id=${encodeURIComponent(orderId)}`;
    const notifyUrl = `${serverOrigin}/api/cashfree-webhook`;

    const customerName =
      user.user_metadata?.full_name ||
      (user.email ? user.email.split('@')[0] : 'Nexus User');

    const cfPayload = {
      order_id: orderId,
      order_amount: planSpec.amountInr,
      order_currency: 'INR',
      customer_details: {
        customer_id: user.id,
        customer_name: String(customerName).slice(0, 80),
        customer_email: user.email || 'user@nexusspeak.ai',
        customer_phone: sanitizePhone(body.customerPhone || user.phone),
      },
      order_meta: {
        return_url: returnUrl,
        notify_url: notifyUrl,
      },
      order_tags: {
        plan,
        billing_period: billingPeriod,
        user_id: user.id,
      },
      order_note: planSpec.label,
    };

    const cfResponse = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': apiVersion,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
      body: JSON.stringify(cfPayload),
    });

    const cfData = await cfResponse.json();
    if (!cfResponse.ok || !cfData.payment_session_id) {
      const cfReason = cfData?.message || cfData?.code || 'Cashfree rejected order creation';
      return res.status(cfResponse.status >= 400 ? cfResponse.status : 502).json({
        error: `Cashfree (${mode}): ${cfReason}`,
        details: cfData,
      });
    }

    await supabaseAdminRequest('payment_orders', {
      method: 'POST',
      body: {
        order_id: orderId,
        user_id: user.id,
        plan,
        billing_period: billingPeriod,
        amount_inr: planSpec.amountInr,
        currency: 'INR',
        payment_session_id: cfData.payment_session_id,
        status: 'CREATED',
      },
    });

    return res.status(200).json({
      orderId,
      paymentSessionId: cfData.payment_session_id,
      mode,
      amount: planSpec.amountInr,
      currency: 'INR',
      plan,
      billingPeriod,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create Cashfree order' });
  }
}
