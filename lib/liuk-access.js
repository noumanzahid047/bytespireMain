// Turns a paid Stripe Checkout Session into access (or extra mocks), idempotently.
// Called by the Stripe webhook and, as a fallback, by the page buyers land on after paying.
import { stripe } from './stripe.js';
import { db, enc, ensureAuthUser, magicLink, findCustomerByEmail, activeEntitlements } from './supa.js';
import { sendAccessLink } from './liuk-email.js';
import { PRODUCT_LIUK, ACCESS_PRODUCTS, PARTNER_PRODUCT, ENGLISH_PRODUCT, SERU_PRODUCT, planByProduct } from './liuk.js';
import { liukSiteUrl } from './http.js';

export class AccessError extends Error {}

/** Where a sign-in link should land for a product bought on its own. */
export const nextFor = (product) => (product === ENGLISH_PRODUCT ? '?next=/liuk/english' : product === SERU_PRODUCT ? '?next=/liuk/seru' : '');

/** Find or create the customer row for an email. */
export async function customerFor(email) {
  const clean = email.toLowerCase();
  let customer = await findCustomerByEmail(clean);
  if (!customer) {
    [customer] = await db('customers?on_conflict=email', {
      method: 'POST', body: { email: clean }, headers: { prefer: 'return=representation,resolution=merge-duplicates' },
    });
  }
  return customer;
}

/** Make sure the customer can sign in, then email them a one-time sign-in link. */
async function linkAndEmail(customer, { origin, expiresAt, idempotencyKey, purchase, invitedBy }) {
  const userId = await ensureAuthUser(customer.email);
  if (userId && !customer.user_id) await db(`customers?id=eq.${enc(customer.id)}`, { method: 'PATCH', body: { user_id: userId } });
  const link = await magicLink(customer.email, `${origin}/auth/callback${nextFor(purchase?.id)}`);
  await sendAccessLink({ to: customer.email, link, expiresAt, purchase, invitedBy, idempotencyKey });
}

const insertEntitlement = (row) => db('entitlements?on_conflict=stripe_session_id', {
  method: 'POST', body: row, headers: { prefer: 'return=representation,resolution=ignore-duplicates' },
});

/** The entitlement that gives this customer app access (latest expiry), or null. */
export const accessEntitlement = (rows) => rows.find((r) => ACCESS_PRODUCTS.includes(r.product)) || null;
/** The English pack entitlement (separate from Life in the UK access), or null. */
export const englishEntitlement = (rows) => rows.find((r) => r.product === ENGLISH_PRODUCT) || null;
/** The SERU pack entitlement (separate from Life in the UK access), or null. */
export const seruEntitlement = (rows) => rows.find((r) => r.product === SERU_PRODUCT) || null;

export async function grantAccess(sessionId, { origin = liukSiteUrl() } = {}) {
  const s = await stripe().checkout.sessions.retrieve(sessionId);
  const plan = planByProduct(s.metadata?.product);
  if (!plan) throw new AccessError('Not a Life in the UK order.');
  if (s.payment_status !== 'paid') throw new AccessError('Payment not completed.');
  const email = (s.customer_details?.email || s.customer_email || '').toLowerCase();
  if (!email) throw new AccessError('No email on the order.');

  // Extra mocks: added to the account that bought them, ending when its access ends.
  if (plan.topup) {
    const [customer] = await db(`customers?id=eq.${enc(s.metadata.customer_id || '')}&select=*`);
    if (!customer) throw new AccessError('Account not found for this order.');
    const base = accessEntitlement(await activeEntitlements(customer.id));
    const expiresAt = base?.expires_at || new Date(s.created * 1000 + PRODUCT_LIUK.days * 864e5).toISOString();
    await insertEntitlement({ customer_id: customer.id, product: plan.id, stripe_session_id: s.id, expires_at: expiresAt, mocks: plan.mocks, seats: 1 });
    return { session: s, plan, email: customer.email, expiresAt, topup: true };
  }

  const customer = await customerFor(email);
  const expiresAt = new Date(s.created * 1000 + PRODUCT_LIUK.days * 864e5).toISOString();
  await insertEntitlement({ customer_id: customer.id, product: plan.id, stripe_session_id: s.id, expires_at: expiresAt, mocks: plan.mocks, seats: plan.seats });
  await linkAndEmail(customer, { origin, expiresAt, purchase: plan, idempotencyKey: `liuk-access-${s.id}` });
  return { session: s, plan, email, expiresAt };
}

/** Give the second place on a 2-person order to someone else. One partner per order. */
export async function addPartner(buyerEnt, buyer, partnerEmail, { origin = liukSiteUrl() } = {}) {
  if (buyerEnt.product !== 'liuk_duo' || buyerEnt.seats < 2) throw new AccessError('Your order does not include a second person.');
  const clean = partnerEmail.trim().toLowerCase();
  if (clean === buyer.email) throw new AccessError('Please enter the other person’s email address, not your own.');
  const existing = await db(`entitlements?granted_by=eq.${enc(buyerEnt.id)}&select=id`);
  if (existing.length) throw new AccessError('You have already added someone to this order.');
  const partner = await customerFor(clean);
  const plan = planByProduct('liuk_duo');
  await db('entitlements', {
    method: 'POST', headers: { prefer: 'return=minimal' },
    body: { customer_id: partner.id, product: PARTNER_PRODUCT, stripe_session_id: `${buyerEnt.stripe_session_id}:partner`, expires_at: buyerEnt.expires_at, mocks: plan.mocks, seats: 1, granted_by: buyerEnt.id },
  });
  await linkAndEmail(partner, { origin, expiresAt: buyerEnt.expires_at, purchase: null, invitedBy: buyer.email, idempotencyKey: `liuk-partner-${buyerEnt.id}` });
  return { email: clean };
}
