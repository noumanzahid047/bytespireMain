// Minimal Supabase access over REST (no SDK). Server-side only: uses the secret key,
// which bypasses Row Level Security, so every query here must scope rows itself.

const base = () => {
  const u = process.env.SUPABASE_URL;
  if (!u) throw new Error('SUPABASE_URL is not set.');
  return u.replace(/\/$/, '');
};
const secret = () => {
  const k = process.env.SUPABASE_SECRET_KEY;
  if (!k) throw new Error('SUPABASE_SECRET_KEY is not set.');
  return k;
};

async function call(path, { method = 'GET', body, headers = {}, auth } = {}) {
  const res = await fetch(`${base()}${path}`, {
    method,
    headers: {
      apikey: auth ? process.env.SUPABASE_PUBLISHABLE_KEY : secret(),
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      'content-type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(`Supabase ${method} ${path.split('?')[0]} ${res.status}: ${data?.message || data?.msg || text}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** PostgREST: db('customers?email=eq.x') etc. */
export const db = (path, opts = {}) => call(`/rest/v1/${path}`, {
  ...opts,
  headers: { prefer: 'return=representation', ...(opts.headers || {}) },
});

export const enc = encodeURIComponent;

/** Returns the signed-in Supabase user for a request's bearer token, or null. */
export async function authUser(request) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try { return await call('/auth/v1/user', { auth: token }); } catch { return null; }
}

export async function findCustomerByEmail(email) {
  const rows = await db(`customers?email=eq.${enc(email.toLowerCase())}&select=*`);
  return rows[0] || null;
}

/** Customer row for a signed-in user, linking by email on first sign-in. */
export async function customerForUser(user) {
  let rows = await db(`customers?user_id=eq.${enc(user.id)}&select=*`);
  if (rows[0]) return rows[0];
  const byEmail = user.email && await findCustomerByEmail(user.email);
  if (byEmail && !byEmail.user_id) {
    rows = await db(`customers?id=eq.${byEmail.id}`, { method: 'PATCH', body: { user_id: user.id } });
    return rows[0];
  }
  return null;
}

/** All unexpired entitlements for a customer, newest expiry first. */
export async function activeEntitlements(customerId) {
  const now = new Date().toISOString();
  return db(`entitlements?customer_id=eq.${enc(customerId)}&expires_at=gt.${enc(now)}&order=expires_at.desc&select=*`);
}

export async function activeEntitlement(customerId, product) {
  const now = new Date().toISOString();
  const rows = await db(`entitlements?customer_id=eq.${customerId}&product=eq.${enc(product)}&expires_at=gt.${enc(now)}&order=expires_at.desc&limit=1&select=*`);
  return rows[0] || null;
}

/** Make sure an auth user exists for this email; returns its id. */
export async function ensureAuthUser(email) {
  try {
    const u = await call('/auth/v1/admin/users', { method: 'POST', body: { email, email_confirm: true } });
    return u.id;
  } catch (e) {
    if (e.status !== 422 && e.status !== 400) throw e;
  }
  // Already exists: look it up via a magic link (returns the user record).
  const link = await call('/auth/v1/admin/generate_link', { method: 'POST', body: { type: 'magiclink', email } });
  return link.id || link.user?.id;
}

/** One-time sign-in link that lands on redirectTo with the session in the URL hash. */
export async function magicLink(email, redirectTo) {
  const r = await call('/auth/v1/admin/generate_link', { method: 'POST', body: { type: 'magiclink', email, redirect_to: redirectTo } });
  return r.action_link || r.properties?.action_link;
}

/** Delete a sign-in account (used by the retention purge). */
export const deleteAuthUser = (id) => call(`/auth/v1/admin/users/${enc(id)}`, { method: 'DELETE' });
