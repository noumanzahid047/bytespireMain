// Pop-up checkout (Stripe embedded checkout inside a dialog), with a fallback to Stripe's
// full page. Any element with data-liuk-buy opens it; data-plan picks solo (default), duo
// or mocks10 (extra mocks, signed-in customers only).
const LIUK_PLAN_TEXT = {
  solo: ['Life in the UK test practice', '£6.99 one-off · 12 months access · secure payment by Stripe'],
  duo: ['Life in the UK test practice for 2 people', '£9.99 one-off · two accounts · 12 months access · secure payment by Stripe'],
  english: ['English speaking and listening practice', '£5.99 one-off · 12 months access · secure payment by Stripe'],
  seru: ['SERU test practice', '£7.99 one-off · 12 months access · secure payment by Stripe'],
  mocks10: ['10 extra mock tests', '£2.99 one-off · added to your account · secure payment by Stripe'],
};
(() => {
  let dialog, embedded = null;
  const ensureDialog = () => {
    if (dialog) return dialog;
    document.body.insertAdjacentHTML('beforeend', `<dialog id="liuk-pay" class="pay" aria-labelledby="liuk-pay-title">
      <div class="pay-head"><div><strong id="liuk-pay-title"></strong><span class="muted" id="liuk-pay-sub"></span></div>
      <button type="button" class="pay-close" aria-label="Close payment">&times;</button></div>
      <div class="pay-body"><p class="pay-loading muted">Loading secure checkout…</p><div id="liuk-pay-mount"></div></div></dialog>`);
    dialog = document.getElementById('liuk-pay');
    const close = () => { if (embedded) { try { embedded.destroy(); } catch {} embedded = null; } if (dialog.open) dialog.close(); dialog.querySelector('.pay-loading').hidden = false; };
    dialog.querySelector('.pay-close').addEventListener('click', close);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    dialog.closePay = close;
    return dialog;
  };
  const loadStripe = () => new Promise((ok, no) => {
    if (window.Stripe) return ok();
    const s = document.createElement('script'); s.src = 'https://js.stripe.com/v3/'; s.onload = ok; s.onerror = () => no(new Error('Could not load Stripe.')); document.head.append(s);
  });

  async function buy(btn) {
    const label = btn.textContent;
    const errEl = btn.closest('section, .card, main')?.querySelector('.buy-err');
    btn.disabled = true; btn.textContent = 'Opening secure checkout…';
    try {
      const d = ensureDialog();
      const plan = LIUK_PLAN_TEXT[btn.dataset.plan] ? btn.dataset.plan : 'solo';
      [d.querySelector('#liuk-pay-title').textContent, d.querySelector('#liuk-pay-sub').textContent] = LIUK_PLAN_TEXT[plan];
      window.bsTrack?.('checkout_open', plan);
      const canEmbed = typeof d.showModal === 'function';
      const auth = plan === 'mocks10' && window.LiukSession ? await window.LiukSession.authHeaders() : {};
      const res = await fetch('/api/liuk?a=checkout', { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify({ embedded: canEmbed, plan, source: window.bsSource || '' }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start checkout.');
      if (data.url) { location.href = data.url; return; }
      d.showModal();
      await loadStripe();
      const stripe = window.Stripe(data.publishableKey);
      const create = stripe.createEmbeddedCheckoutPage || stripe.initEmbeddedCheckout;
      embedded = await create.call(stripe, { fetchClientSecret: async () => data.clientSecret });
      d.querySelector('.pay-loading').hidden = true;
      embedded.mount('#liuk-pay-mount');
      if (errEl) errEl.textContent = '';
    } catch (e) {
      dialog?.closePay?.();
      if (errEl) errEl.textContent = e.message || 'Could not start checkout.'; else alert(e.message || 'Could not start checkout.');
    } finally { btn.disabled = false; btn.textContent = label; }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-liuk-buy]'); if (b) { e.preventDefault(); buy(b); } });
})();
