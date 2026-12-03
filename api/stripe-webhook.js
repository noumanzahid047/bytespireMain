// Stripe webhook: emails the report as soon as a Checkout Session is paid.
import { stripe } from '../lib/stripe.js';
import { loadOrder, ensureEmailed, OrderError } from '../lib/orders.js';
import { json } from '../lib/http.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) return json({ error: 'Webhook not configured' }, 500);
    const body = await request.text();
    let event;
    try {
      event = stripe().webhooks.constructEvent(body, request.headers.get('stripe-signature'), secret);
    } catch (e) {
      return json({ error: 'Bad signature' }, 400);
    }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const s = event.data.object;
      if (s.metadata?.product && s.payment_status === 'paid') {
        try {
          await ensureEmailed(await loadOrder(s.id));
        } catch (e) {
          if (e instanceof OrderError) return json({ ignored: e.message });
          console.error('[webhook]', e);
          return json({ error: 'Delivery failed, will retry' }, 500); // Stripe retries
        }
      }
    }
    return json({ received: true });
  },
};
