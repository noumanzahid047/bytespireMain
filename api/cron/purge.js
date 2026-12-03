// Weekly: delete stored answers from orders older than 12 months (privacy policy retention).
import { stripe, PRODUCT } from '../../lib/stripe.js';
import { json } from '../../lib/http.js';

export default {
  async fetch(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'Unauthorised' }, 401);
    const cutoff = Math.floor(Date.now() / 1000) - 365 * 24 * 3600;
    let purged = 0;
    for await (const pi of stripe().paymentIntents.list({ created: { lt: cutoff }, limit: 100 })) {
      if (pi.metadata?.product === PRODUCT.id && pi.metadata?.answers) {
        await stripe().paymentIntents.update(pi.id, { metadata: { answers: '' } });
        purged++;
      }
    }
    return json({ purged });
  },
};
