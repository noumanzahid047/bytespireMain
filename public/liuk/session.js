// Supabase sign-in session in the browser, without the SDK. Magic links land on
// /auth/callback with tokens in the URL hash; we keep them in localStorage and refresh
// the access token when it is close to expiry.
(() => {
  const KEY = 'bytespire.liuk.session';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const write = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} };
  let cfg;
  const config = async () => (cfg ||= await fetch('/api/liuk?a=config').then((r) => r.json()));

  function fromHash(hash) {
    const p = new URLSearchParams(hash.replace(/^#/, ''));
    if (p.get('error_description')) return { error: p.get('error_description') };
    const at = p.get('access_token'), rt = p.get('refresh_token');
    if (!at || !rt) return null;
    const s = { access_token: at, refresh_token: rt, expires_at: +p.get('expires_at') || Math.floor(Date.now() / 1000) + (+p.get('expires_in') || 3600) };
    write(s);
    return s;
  }

  async function token() {
    let s = read();
    if (!s) return null;
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    const c = await config();
    const r = await fetch(`${c.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST', headers: { apikey: c.supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!r.ok) { write(null); return null; }
    const j = await r.json();
    s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + j.expires_in };
    write(s);
    return s.access_token;
  }

  async function api(action, { method = 'GET', body, query = '' } = {}) {
    const t = await token();
    if (!t) { const e = new Error('Please sign in again.'); e.code = 'signin'; throw e; }
    const r = await fetch(`/api/liuk?a=${action}${query}`, {
      method, headers: { authorization: `Bearer ${t}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'Something went wrong.'); e.code = j.code; throw e; }
    return j;
  }

  // Forget everything this browser kept for the signed-in person (saved test in progress, answers),
  // so the next person on a shared computer sees nothing of theirs.
  function forgetLocal() {
    window.liukSignedOut = true; // stop an open test saving itself again as the page closes
    try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('bytespire.liuk.') || k.startsWith('bytespire.seru.')) sessionStorage.removeItem(k); } catch {}
  }

  async function signOut() {
    const s = read(); write(null); forgetLocal();
    if (s) { try { const c = await config(); await fetch(`${c.supabaseUrl}/auth/v1/logout`, { method: 'POST', headers: { apikey: c.supabaseKey, authorization: `Bearer ${s.access_token}` } }); } catch {} }
  }

  window.LiukSession = { fromHash, token, api, signOut, forgetLocal, authHeaders: async () => { const t = await token(); return t ? { authorization: `Bearer ${t}` } : {}; } };
})();
