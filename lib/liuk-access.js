// Turns a paid Stripe Checkout Session into 12 months of access, idempotently.
// Called by the Stripe webhook and, as a fallback, by the page buyers land on after paying.
import { stripe } from './stripe.js';
import { db, enc, ensureAuthUser, magicLink, findCustomerByEmail } from './supa.js';
import { sendAccessLink } from './liuk-email.js';
import { PRODUCT_LIUK } from './liuk.js';
import { siteUrl } from './http.js';

export class AccessError extends Error {}

export async function grantAccess(sessionId, { origin = siteUrl() } = {}) {
  const s = await stripe().checkout.sessions.retrieve(sessionId);
  if (s.metadata?.product !== PRODUCT_LIUK.id) throw new AccessError('Not a Life in the UK order.');
  if (s.payment_status !== 'paid') throw new AccessError('Payment not completed.');
  const email = (s.customer_details?.email || s.customer_email || '').toLowerCase();
  if (!email) throw new AccessError('No email on the order.');

  let customer = await findCustomerByEmail(email);
  if (!customer) {
    [customer] = await db('customers?on_conflict=email', {
      method: 'POST', body: { email }, headers: { prefer: 'return=representation,resolution=merge-duplicates' },
    });
  }

  const expiresAt = new Date(s.created * 1000 + PRODUCT_LIUK.days * 864e5).toISOString();
  await db('entitlements?on_conflict=stripe_session_id', {
    method: 'POST',
    body: { customer_id: customer.id, product: PRODUCT_LIUK.id, stripe_session_id: s.id, expires_at: expiresAt },
    headers: { prefer: 'return=minimal,resolution=ignore-duplicates' },
  });

  const userId = await ensureAuthUser(email);
  if (userId && !customer.user_id) await db(`customers?id=eq.${enc(customer.id)}`, { method: 'PATCH', body: { user_id: userId } });

  const link = await magicLink(email, `${origin}/auth/callback`);
  await sendAccessLink({ to: email, link, expiresAt, purchase: true, idempotencyKey: `liuk-access-${s.id}` });
  return { session: s, email, expiresAt };
}
