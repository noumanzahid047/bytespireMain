// £6.99 pop-up checkout (Stripe embedded checkout inside a dialog), with a fallback to
// Stripe's full page. Any element with data-liuk-buy opens it.
(() => {
  let dialog, embedded = null;
  const ensureDialog = () => {
    if (dialog) return dialog;
    document.body.insertAdjacentHTML('beforeend', `<dialog id="liuk-pay" class="pay" aria-labelledby="liuk-pay-title">
      <div class="pay-head"><div><strong id="liuk-pay-title">Life in the UK test practice</strong><span class="muted">£6.99 one-off · 12 months access · secure payment by Stripe</span></div>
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
      const canEmbed = typeof d.showModal === 'function';
      const res = await fetch('/api/liuk?a=checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ embedded: canEmbed }) });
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
