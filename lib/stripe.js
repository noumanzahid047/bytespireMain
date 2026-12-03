import Stripe from 'stripe';

let client;
export function stripe() {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('STRIPE_SECRET_KEY is not set.');
    const opts = { maxNetworkRetries: 2, appInfo: { name: 'Bytespire' } };
    // Local testing only: point the SDK at a mock server.
    if (process.env.STRIPE_MOCK_URL) {
      const u = new URL(process.env.STRIPE_MOCK_URL);
      Object.assign(opts, { host: u.hostname, port: u.port, protocol: u.protocol.replace(':', '') });
    }
    client = new Stripe(key, opts);
  }
  return client;
}

export const PRODUCT = {
  id: 'fitness_age_v1',
  name: 'Fitness Age Report',
  amount: 399, // pence, VAT inclusive
  currency: 'gbp',
};
