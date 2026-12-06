// Cookieless page and funnel counting. Sends the page path, the referring site's hostname and
// campaign source only. A campaign label from ?ref= or ?utm_source= (e.g. facebook, partner-name) is
// kept in this tab's sessionStorage until the tab closes, so a later purchase can be credited to it.
// No identifier is sent. Nothing is counted on preview or local copies, or in a browser the owner
// has opted out with ?notrack=1 (undo with ?notrack=0), so the stats show real visitors only.
(() => {
  const off = (() => {
    try {
      const n = new URLSearchParams(location.search).get('notrack');
      if (n === '1') localStorage.setItem('bs.notrack', '1');
      if (n === '0') localStorage.removeItem('bs.notrack');
      return localStorage.getItem('bs.notrack') === '1';
    } catch { return false; }
  })() || /\.vercel\.app$|^localhost$|^127\./.test(location.hostname);
  const src = (() => {
    try {
      const q = new URLSearchParams(location.search), v = (q.get('ref') || q.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30);
      if (v) sessionStorage.setItem('bs.src', v);
      return v || sessionStorage.getItem('bs.src') || '';
    } catch { return ''; }
  })();
  window.bsSource = src;
  const send = (name, detail) => {
    if (off) return;
    try {
      const ref = document.referrer ? new URL(document.referrer).hostname : '';
      const utm = src;
      const body = JSON.stringify({ name, detail, path: location.pathname, ref, utm });
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/liuk?a=event', new Blob([body], { type: 'application/json' })))) {
        fetch('/api/liuk?a=event', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
      }
    } catch {}
  };
  window.bsTrack = send;
  if (!/bot|crawl|spider|preview|headless/i.test(navigator.userAgent)) send('view');
})();
