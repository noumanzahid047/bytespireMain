// POST { token } -> Stripe Checkout URL for the £3.99 Fitness Age Report.
import { stripe, PRODUCT } from '../lib/stripe.js';
import { open } from '../lib/token.js';
import { normaliseAnswers } from '../lib/fitness.js';
import { json, readJson, originOf } from '../lib/http.js';

const CONSENT =
  'I agree to the [terms and conditions](https://bytespire.store/terms) and ask for my report to be delivered immediately. ' +
  'I understand that once delivery begins I lose my 14-day right to cancel.';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    let token, embedded;
    try {
      ({ token, embedded } = await readJson(request));
      normaliseAnswers(open(token)); // proves the token is ours and the answers are valid
    } catch {
      return json({ error: 'Your answers could not be read. Please retake the test.' }, 400);
    }
    const origin = originOf(request);
    const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
    // Pop-up (embedded) checkout when the browser asks for it and a publishable key is configured;
    // otherwise fall back to Stripe's full hosted page.
    const useEmbedded = Boolean(embedded && publishableKey);
    const returnUrl = `${origin}/fitness-age-report?session_id={CHECKOUT_SESSION_ID}`;
    try {
      const session = await stripe().checkout.sessions.create({
        ...(useEmbedded
          ? { ui_mode: 'embedded_page', return_url: returnUrl }
          : { success_url: returnUrl, cancel_url: `${origin}/fitness-age?cancelled=1` }),
        mode: 'payment',
        locale: 'en-GB',
        submit_type: 'pay',
        line_items: [{
          quantity: 1,
          price_data: {
            currency: PRODUCT.currency,
            unit_amount: PRODUCT.amount,
            product_data: {
              name: PRODUCT.name,
              description: 'Personalised digital report, delivered instantly on screen and by email as a PDF. One-off payment, price includes VAT.',
            },
          },
        }],
        consent_collection: { terms_of_service: 'required' },
        custom_text: { terms_of_service_acceptance: { message: CONSENT } },
        metadata: { product: PRODUCT.id },
        payment_intent_data: {
          description: PRODUCT.name,
          metadata: { product: PRODUCT.id, answers: token },
        },
      });
      if (useEmbedded) return json({ clientSecret: session.client_secret, publishableKey });
      return json({ url: session.url });
    } catch (e) {
      console.error('[checkout]', e?.message);
      return json({ error: 'We could not start checkout. Please try again in a moment.' }, 502);
    }
  },
};
