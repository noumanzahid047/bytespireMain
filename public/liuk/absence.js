// ILR and citizenship absence calculators. Everything runs in the browser: trips are kept in this
// browser's localStorage only and nothing is sent anywhere. Only whole days abroad count: the day you
// leave and the day you come back are not counted.
(() => {
  const root = document.getElementById('calc');
  if (!root) return;
  const mode = root.dataset.mode; // 'ilr' or 'cit'
  const KEY = 'liuk.trips';
  const DAY = 864e5;
  const $ = (s) => root.querySelector(s);
  const dn = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY : null);
  const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const nice = (n) => new Date(n * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  // Same day N months earlier/later; 29 Feb falls back to 28 Feb.
  const addMonths = (n, m) => {
    const d = new Date(n * DAY), y = d.getUTCFullYear(), mo = d.getUTCMonth() + m, day = d.getUTCDate();
    const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return Date.UTC(y, mo, Math.min(day, last)) / DAY;
  };
  const today = Math.floor(Date.now() / DAY);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  let trips = [];
  try { trips = JSON.parse(localStorage.getItem(KEY) || '[]').filter((t) => t && typeof t === 'object'); } catch { trips = []; }
  if (!trips.length) trips = [{ out: '', back: '' }];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(trips)); } catch { /* private mode */ } };

  const list = $('.trips');
  function drawTrips() {
    list.innerHTML = trips.map((t, i) => `<div class="trip" data-i="${i}">
  <label>Left the UK<input type="date" data-k="out" value="${esc(t.out || '')}"></label>
  <label>Came back<input type="date" data-k="back" value="${esc(t.back || '')}"></label>
  <span class="trip-days small muted"></span>
  <button type="button" class="btn ghost" data-del aria-label="Remove trip ${i + 1}">Remove</button>
</div>`).join('');
  }
  list.addEventListener('input', (e) => {
    const row = e.target.closest('.trip'); if (!row || !e.target.dataset.k) return;
    trips[+row.dataset.i][e.target.dataset.k] = e.target.value; save(); calc();
  });
  list.addEventListener('click', (e) => {
    if (!e.target.closest('[data-del]')) return;
    trips.splice(+e.target.closest('.trip').dataset.i, 1);
    if (!trips.length) trips.push({ out: '', back: '' });
    save(); drawTrips(); calc();
  });
  $('[data-add]').addEventListener('click', () => { trips.push({ out: '', back: '' }); save(); drawTrips(); calc(); list.querySelector('.trip:last-child input').focus(); });
  $('[data-clear]')?.addEventListener('click', () => { trips = [{ out: '', back: '' }]; save(); drawTrips(); calc(); });

  // Valid trips as [first whole day abroad, last whole day abroad]; a same-day or next-day return has none.
  function parsed() {
    const rows = list.querySelectorAll('.trip'), good = [];
    trips.forEach((t, i) => {
      const o = dn(t.out), b = dn(t.back), note = rows[i]?.querySelector('.trip-days');
      let msg = '';
      if (o != null && b != null) {
        if (b < o) msg = 'Return date is before the leaving date';
        else { const d = Math.max(0, b - o - 1); msg = plural(d, 'whole day') + ' abroad'; if (d) good.push([o + 1, b - 1]); }
      }
      if (note) note.textContent = msg;
    });
    return good;
  }
  const daysIn = (spans, from, to) => spans.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to - 1) - Math.max(a, from) + 1), 0); // [from, to)
  const abroadOn = (spans, d) => spans.some(([a, b]) => d >= a && d <= b);
  const field = (name) => root.querySelector(`[name="${name}"]`);
  const out = $('.calc-out');
  const row = (ok, text) => `<li class="${ok ? 'ok' : 'bad'}"><span aria-hidden="true">${ok ? '✓' : '✗'}</span> ${text}</li>`;

  function ilr(spans) {
    const app = dn(field('app').value) ?? today, years = +field('years').value || 5;
    const start = addMonths(app, -12 * years);
    let worst = { n: 0, from: start, to: addMonths(start, 12) };
    for (let s = start; addMonths(s, 12) <= app; s++) {
      const e = addMonths(s, 12), n = daysIn(spans, s, e);
      if (n > worst.n) worst = { n, from: s, to: e };
    }
    const total = daysIn(spans, start, app), last12 = daysIn(spans, addMonths(app, -12), app);
    const ok = worst.n <= 180;
    out.innerHTML = `<h3>${ok ? 'Within the 180-day limit' : 'Over the 180-day limit'}</h3>
<ul class="checks">
${row(ok, `Most days outside the UK in any 12 months: <strong>${worst.n}</strong>${worst.n ? ` (${nice(worst.from)} to ${nice(worst.to - 1)})` : ''}. The usual limit is 180.`)}
${row(true, `Days outside the UK in the ${years}-year period (${nice(start)} to ${nice(app - 1)}): <strong>${total}</strong>.`)}
${row(true, `Days outside the UK in the last 12 months: <strong>${last12}</strong>.`)}
</ul>
${ok && worst.n > 150 ? '<p class="small">You are close to the limit. Check any trip you are planning before you book it.</p>' : ''}`;
  }

  // Does an application received on day d meet the residence and absence requirements?
  function citCheck(spans, d, spouse, arrived, ilrDate) {
    const years = spouse ? 3 : 5, max = spouse ? 270 : 450;
    const start = addMonths(d, -12 * years);
    const total = daysIn(spans, start, d), last12 = daysIn(spans, addMonths(d, -12), d);
    const r = {
      years, max, start, total, last12,
      lived: arrived != null && arrived <= start,
      present: !abroadOn(spans, start),
      totalOk: total <= max,
      last12Ok: last12 <= 90,
      ilrOk: ilrDate != null && (spouse ? ilrDate <= d : addMonths(ilrDate, 12) <= d),
    };
    r.ok = r.lived && r.present && r.totalOk && r.last12Ok && r.ilrOk;
    return r;
  }

  function cit(spans) {
    const spouse = field('route').value === 'spouse';
    const arrived = dn(field('arrived').value), ilrDate = dn(field('ilr').value);
    const app = dn(field('app').value) ?? today;
    if (arrived == null || ilrDate == null) { out.innerHTML = '<p class="small muted">Enter the date you started living in the UK and the date you got settlement to see your result.</p>'; return; }
    const r = citCheck(spans, app, spouse, arrived, ilrDate);
    let earliest = null;
    const from = Math.max(addMonths(arrived, 12 * r.years), spouse ? ilrDate : addMonths(ilrDate, 12));
    for (let d = from; d < from + 366 * 12; d++) if (citCheck(spans, d, spouse, arrived, ilrDate).ok) { earliest = d; break; }
    const earliestText = earliest == null
      ? 'We could not find a date in the next 12 years that meets every rule with the trips you entered.'
      : earliest <= today ? `Based on these dates you could already apply: the earliest date that met every rule was <strong>${nice(earliest)}</strong>.`
        : `Earliest date the Home Office could receive your application: <strong>${nice(earliest)}</strong>, if you make no more trips than those entered.`;
    out.innerHTML = `<h3>${r.ok ? `An application received on ${nice(app)} meets these rules` : `An application received on ${nice(app)} does not meet every rule`}</h3>
<ul class="checks">
${row(r.lived, `You had started living in the UK by ${nice(r.start)}, ${r.years} years before the application.`)}
${row(r.present, `You were in the UK on ${nice(r.start)}, exactly ${r.years} years before.`)}
${row(r.totalOk, `Days outside the UK in those ${r.years} years: <strong>${r.total}</strong> (limit ${r.max}).`)}
${row(r.last12Ok, `Days outside the UK in the last 12 months: <strong>${r.last12}</strong> (limit 90).`)}
${row(r.ilrOk, spouse ? 'You have settlement (ILR or settled status) by the application date.' : 'You have held settlement (ILR or settled status) for at least 12 months.')}
</ul>
<p>${earliestText}</p>`;
  }

  function calc() {
    const spans = parsed();
    if (mode === 'ilr') ilr(spans); else cit(spans);
  }
  root.addEventListener('change', (e) => { if (!e.target.closest('.trip')) calc(); });
  const appField = field('app'); if (appField && !appField.value) appField.value = iso(today);
  drawTrips(); calc();
  root.querySelector('[data-print]')?.addEventListener('click', () => window.print());
})();
