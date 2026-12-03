(() => {
  const form = document.getElementById('quiz');
  const steps = [...form.querySelectorAll('.step-card')];
  const bar = document.getElementById('bar');
  const $ = (id) => document.getElementById(id);
  const val = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
  const units = { h: 'cm', w: 'cm' };
  let consentAt = 0;
  let current = 0;
  const KEY = 'bytespire.fa';

  const store = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } },
    set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} },
  };

  function show(i) {
    steps.forEach((s, j) => { s.hidden = j !== i; });
    current = i;
    bar.style.width = `${Math.round((Math.min(i, 5) / 5) * 100)}%`;
    const h = steps[i].querySelector('h1,h2');
    if (h && i > 0) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const err = (msg) => { const e = steps[current].querySelector('.err'); if (e) e.textContent = msg || ''; return !msg; };
  const num = (id) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? v : NaN; };

  function heightCm() {
    if (units.h === 'cm') return num('h-cm');
    const ft = num('h-ft'), inch = num('h-in') || 0;
    return Number.isFinite(ft) ? (ft * 12 + inch) * 2.54 : NaN;
  }
  const waistCm = () => (units.w === 'cm' ? num('waist') : num('waist') * 2.54);

  const checks = [
    () => {
      if (!$('c-health').checked || !$('c-adult').checked) return err('Please tick both boxes to continue. We cannot calculate a result without your consent.');
      consentAt = Math.floor(Date.now() / 1000);
      return err();
    },
    () => {
      const a = num('age'), h = heightCm(), w = waistCm();
      if (!(a >= 18 && a <= 90)) return err('Please enter an age between 18 and 90.');
      if (!val('sex')) return err('Please choose male or female.');
      if (!(h >= 120 && h <= 230)) return err('Please check your height.');
      if (!(w >= 50 && w <= 180)) return err('Please check your waist measurement.');
      return err();
    },
    () => {
      if ($('rhr-skip').checked) return err();
      const r = num('rhr');
      if (!(r >= 35 && r <= 120)) return err('Enter a resting heart rate between 35 and 120, or tick "I don\'t know".');
      return err();
    },
    () => {
      const f = val('freq');
      if (f === undefined) return err('Please choose how often you exercise.');
      if (f !== '0' && (val('dur') === undefined || val('int') === undefined)) return err('Please answer all three questions.');
      return err();
    },
    () => {
      if (!$('push-skip').checked) {
        const p = num('pushups');
        if (!(p >= 0 && p <= 150)) return err('Enter how many push-ups you did, or tick "Skip this test".');
      }
      if (val('flex') === undefined) return err('Please choose how far you can reach, or skip the test.');
      return err();
    },
  ];

  function answers() {
    const f = +val('freq');
    return {
      c: consentAt,
      a: Math.round(num('age')),
      s: val('sex'),
      h: Math.round(heightCm()),
      w: Math.round(waistCm()),
      r: $('rhr-skip').checked ? 0 : Math.round(num('rhr')),
      f,
      d: f === 0 ? 0 : +val('dur'),
      i: f === 0 ? 0 : +val('int'),
      p: $('push-skip').checked ? -1 : Math.round(num('pushups')),
      pt: val('pt') || 'f',
      fl: +val('flex'),
    };
  }

  function renderResult(r) {
    $('r-fa').textContent = r.fitnessAge;
    const d = r.difference;
    $('r-head').textContent = d <= -1 ? `${-d} year${d === -1 ? '' : 's'} younger than your age`
      : d >= 1 ? `${d} year${d === 1 ? '' : 's'} older than your age` : 'Right on your actual age';
    $('r-line').textContent = `You are ${r.age}. Based on your answers, your body's fitness is typical of someone aged about ${r.fitnessAge}. Your full report shows what is driving this and how to improve it.`;
    const arc = steps[5].querySelector('.arc');
    const pct = Math.max(0.08, Math.min(1, 1 - (r.fitnessAge - 18) / 72));
    arc.style.setProperty('--to', `${Math.round(283 * pct)} 400`);
    show(5);
  }

  form.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-next')) { if (checks[current]()) show(current + 1); }
    if (t.hasAttribute('data-back')) show(current - 1);
    const u = t.closest('.units');
    if (u && t.dataset.u) {
      const k = u.dataset.units;
      units[k] = t.dataset.u;
      u.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
      if (k === 'h') { form.querySelector('[data-show="h-cm"]').hidden = units.h !== 'cm'; form.querySelector('[data-show="h-ft"]').hidden = units.h === 'cm'; }
      if (k === 'w') $('waist').placeholder = units.w === 'cm' ? 'e.g. 86' : 'e.g. 34';
    }
  });

  form.querySelectorAll('input[name="freq"]').forEach((r) => r.addEventListener('change', () => {
    $('act-more').hidden = val('freq') === '0';
  }));
  $('rhr-skip').addEventListener('change', (e) => { $('rhr').disabled = e.target.checked; });
  $('push-skip').addEventListener('change', (e) => { $('pushups').disabled = e.target.checked; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!checks[4]()) return;
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Calculating…';
    try {
      const res = await fetch('/api/fitness/preview', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: answers() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      store.set(data);
      renderResult(data);
    } catch (ex) {
      err(ex.message || 'We could not calculate your result. Please try again.');
    } finally {
      btn.disabled = false; btn.textContent = 'See my fitness age';
    }
  });

  // Pop-up checkout: Stripe's embedded checkout inside a dialog on this page.
  // Falls back to the full Stripe page if the pop-up isn't available.
  const dialog = $('pay');
  let embedded = null;
  const loadStripeJs = () => new Promise((ok, no) => {
    if (window.Stripe) return ok();
    const sc = document.createElement('script');
    sc.src = 'https://js.stripe.com/v3/';
    sc.onload = ok; sc.onerror = () => no(new Error('Could not load Stripe.'));
    document.head.append(sc);
  });
  function closePay() {
    if (embedded) { try { embedded.destroy(); } catch {} embedded = null; }
    if (dialog.open) dialog.close();
    $('pay-loading').hidden = false;
  }
  $('pay-close').addEventListener('click', closePay);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closePay(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) closePay(); });

  $('buy').addEventListener('click', async () => {
    const saved = store.get();
    if (!saved?.token) return err('Your answers have expired. Please start again.');
    const btn = $('buy');
    btn.disabled = true; btn.textContent = 'Opening secure checkout…';
    try {
      const canEmbed = typeof dialog.showModal === 'function';
      const res = await fetch('/api/checkout', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: saved.token, embedded: canEmbed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start checkout.');
      if (data.url) { window.location.href = data.url; return; }
      dialog.showModal();
      await loadStripeJs();
      const stripe = window.Stripe(data.publishableKey);
      const create = stripe.createEmbeddedCheckoutPage || stripe.initEmbeddedCheckout;
      embedded = await create.call(stripe, { fetchClientSecret: async () => data.clientSecret });
      $('pay-loading').hidden = true;
      embedded.mount('#pay-mount');
      err();
    } catch (ex) {
      closePay();
      err(ex.message || 'Could not start checkout.');
    } finally {
      btn.disabled = false; btn.textContent = 'Get my full report – £3.99';
    }
  });

  $('restart').addEventListener('click', () => { store.clear(); form.reset(); $('act-more').hidden = false; $('rhr').disabled = false; $('pushups').disabled = false; show(0); });

  // Returning from a cancelled checkout: show the saved free result again.
  const saved = store.get();
  if (saved?.fitnessAge && new URLSearchParams(location.search).has('cancelled')) {
    renderResult(saved);
    err('Checkout was cancelled. You have not been charged.');
  } else {
    show(0);
  }
})();
