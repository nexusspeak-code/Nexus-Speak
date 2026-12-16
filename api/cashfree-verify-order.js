// Vercel Serverless Function: POST /api/cashfree-verify-order
import {
  activatePaidOrder,
  getAllowedAdminEmails,
  getCashfreeConfig,
  logAdminAudit,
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

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!orderId) {
      return res.status(400).json({ error: 'Missing orderId' });
    }

    const orders = await supabaseAdminRequest(
      `payment_orders?order_id=eq.${encodeURIComponent(orderId)}&select=*`,
      { method: 'GET' }
    );
    const localOrder = Array.isArray(orders) ? orders[0] : null;
    if (!localOrder) {
      return res.status(404).json({ error: 'Payment order not found' });
    }

    const isAdmin = getAllowedAdminEmails().includes(String(user.email || '').toLowerCase());
    if (localOrder.user_id !== user.id && !isAdmin) {
      return res.status(403).json({ error: 'You are not authorized to verify this order' });
    }

    if (localOrder.status === 'PAID') {
      const subs = await supabaseAdminRequest(
        `subscriptions?user_id=eq.${encodeURIComponent(localOrder.user_id)}&select=*`,
        { method: 'GET' }
      );
      return res.status(200).json({
        paid: true,
        status: 'PAID',
        subscription: Array.isArray(subs) ? subs[0] : null,
      });
    }

    const { appId, secretKey, baseUrl, apiVersion } = getCashfreeConfig();
    if (!appId || !secretKey) {
      return res.status(503).json({ error: 'Cashfree gateway keys not configured on server' });
    }

    const cfRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: {
        'x-api-version': apiVersion,
        'x-client-id': appId,
        'x-client-secret': secretKey,
      },
    });

    const cfOrder = await cfRes.json();
    if (!cfRes.ok) {
      return res.status(cfRes.status >= 400 ? cfRes.status : 502).json({
        error: cfOrder.message || 'Unable to verify order with Cashfree',
      });
    }

    const orderStatus = String(cfOrder.order_status || '').toUpperCase();
    if (orderStatus === 'PAID') {
      const activated = await activatePaidOrder({
        orderId,
        cfPaymentId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : null,
        paidAmount: cfOrder.order_amount,
        rawEvent: cfOrder,
      });

      if (isAdmin) {
        await logAdminAudit({
          adminEmail: user.email,
          action: 'verify_order_paid',
          targetUserId: localOrder.user_id,
          details: { orderId, amountInr: localOrder.amount_inr },
        });
      }

      return res.status(200).json({
        paid: true,
        status: 'PAID',
        subscription: activated.subscription,
      });
    }

    if (orderStatus === 'EXPIRED' || orderStatus === 'TERMINATED') {
      await supabaseAdminRequest(
        `payment_orders?order_id=eq.${encodeURIComponent(orderId)}&status=neq.PAID`,
        {
          method: 'PATCH',
          body: { status: orderStatus, raw_event: cfOrder },
        }
      );
    }

    return res.status(200).json({
      paid: false,
      status: orderStatus || localOrder.status,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to verify payment order' });
  }
}
