// Vercel Serverless Function: POST /api/cashfree-webhook
import {
  activatePaidOrder,
  getCashfreeConfig,
  setCorsHeaders,
  supabaseAdminRequest,
  verifyCashfreeWebhookSignature,
} from './_billing.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (req.body && Buffer.isBuffer(req.body)) return req.body.toString('utf8');

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const rawBody = await readRawBody(req);
    const signature = req.headers['x-webhook-signature'] || '';
    const timestamp = req.headers['x-webhook-timestamp'] || '';
    const { secretKey } = getCashfreeConfig();

    if (!secretKey) {
      return res.status(503).json({ error: 'CASHFREE_SECRET_KEY not configured' });
    }

    const isValid = verifyCashfreeWebhookSignature(rawBody, signature, timestamp, secretKey);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid Cashfree webhook signature' });
    }

    const payload = JSON.parse(rawBody || '{}');
    const eventType = String(payload.type || '').toUpperCase();
    const orderData = payload.data?.order || {};
    const paymentData = payload.data?.payment || {};

    const orderId = orderData.order_id;
    if (!orderId) {
      // Cashfree dashboard test webhook ping
      return res.status(200).json({ ok: true, message: 'Webhook verified' });
    }

    const paymentStatus = String(paymentData.payment_status || '').toUpperCase();
    const isPaidEvent =
      eventType === 'PAYMENT_SUCCESS_WEBHOOK' ||
      paymentStatus === 'SUCCESS' ||
      String(orderData.order_status || '').toUpperCase() === 'PAID';

    if (isPaidEvent) {
      const result = await activatePaidOrder({
        orderId,
        cfPaymentId: paymentData.cf_payment_id ? String(paymentData.cf_payment_id) : null,
        paidAmount: paymentData.payment_amount ?? orderData.order_amount ?? null,
        rawEvent: payload,
      });

      return res.status(200).json({
        ok: true,
        activated: result.found,
        alreadyPaid: result.alreadyPaid,
      });
    }

    if (eventType === 'PAYMENT_FAILED_WEBHOOK' || paymentStatus === 'FAILED') {
      await supabaseAdminRequest(
        `payment_orders?order_id=eq.${encodeURIComponent(orderId)}&status=neq.PAID`,
        {
          method: 'PATCH',
          body: {
            status: 'FAILED',
            cf_payment_id: paymentData.cf_payment_id ? String(paymentData.cf_payment_id) : null,
            raw_event: payload,
          },
        }
      );
    }

    return res.status(200).json({ ok: true, ignored: true, eventType });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Webhook processing error' });
  }
}
