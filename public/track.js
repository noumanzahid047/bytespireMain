// Cookieless page and funnel counting. Sends the page path, the referring site's hostname and
// utm_source only. Nothing is stored on the device and no identifier is sent.
(() => {
  const send = (name, detail) => {
    try {
      const ref = document.referrer ? new URL(document.referrer).hostname : '';
      const utm = new URLSearchParams(location.search).get('utm_source') || '';
      const body = JSON.stringify({ name, detail, path: location.pathname, ref, utm });
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/liuk?a=event', new Blob([body], { type: 'application/json' })))) {
        fetch('/api/liuk?a=event', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
      }
    } catch {}
  };
  window.bsTrack = send;
  if (!/bot|crawl|spider|preview|headless/i.test(navigator.userAgent)) send('view');
})();
