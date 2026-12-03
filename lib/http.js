export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

export const siteUrl = () => (process.env.SITE_URL || 'https://bytespire.store').replace(/\/$/, '');
/** Life in the UK practice runs on its own domain. */
export const liukSiteUrl = () => (process.env.LIUK_SITE_URL || 'https://lifeinukready.co.uk').replace(/\/$/, '');

/** Origin of the current request, so preview deployments redirect back to themselves. */
export function originOf(request) {
  try {
    const u = new URL(request.url);
    if (u.host) return `${u.protocol}//${u.host}`;
  } catch {}
  return siteUrl();
}

export async function readJson(request, limit = 4096) {
  const text = await request.text();
  if (text.length > limit) throw new Error('Request too large.');
  return JSON.parse(text || '{}');
}
