// Owner stats page: signs in with an emailed link, then reads /api/liuk?a=admin.
(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.LiukSession;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const gbp = (p) => `£${(p / 100).toFixed(2)}`;
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
  const only = (id) => ['loading', 'signin', 'stats', 'fatal'].forEach((x) => { $(x).hidden = x !== id; });

  const table = (rows, head) => rows.length
    ? `<table class="cmp mini">${head ? `<thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table>`
    : '<p class="small muted">Nothing yet in this period.</p>';
  const bars = (items, label, value) => {
    if (!items.length) return '<p class="small muted">Nothing yet in this period.</p>';
    const max = Math.max(...items.map(value), 1);
    return `<ul class="hbars">${items.map((x) => `<li><span>${esc(label(x))}</span><b>${value(x)}</b><i style="width:${Math.max(2, (100 * value(x)) / max)}%"></i></li>`).join('')}</ul>`;
  };

  function daily(s) {
    const byDay = new Map(s.daily.map((d) => [d.day, { ...d, sales: 0 }]));
    for (const p of s.dailyPurchases) byDay.set(p.day, { ...(byDay.get(p.day) || { day: p.day, views: 0, free_starts: 0, checkouts: 0 }), sales: Number(p.n) });
    const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
    if (!days.length) return '<p class="small muted">Nothing yet in this period.</p>';
    const max = Math.max(...days.map((d) => Number(d.views)), 1);
    return `<div class="chart daily" role="img" aria-label="Page views per day">${days.map((d) => `<i style="height:${Math.max(2, (100 * d.views) / max)}%" title="${d.day}: ${d.views} views, ${d.free_starts} free mocks, ${d.checkouts} checkouts, ${d.sales} sales">${d.sales ? `<em>${d.sales}</em>` : ''}</i>`).join('')}</div>
      <p class="small muted">Bars: page views per day (hover for details). Yellow numbers: sales that day. ${esc(days[0].day)} to ${esc(days[days.length - 1].day)}.</p>`;
  }

  function render(s) {
    const f = s.funnel;
    $('kpis').innerHTML = [
      [gbp(s.sales.revenuePence), 'Revenue incl. VAT'], [s.funnel.purchases, 'Purchases'],
      [f.conversion === null ? '–' : `${f.conversion}%`, 'Views to purchase'], [s.activeCustomers, 'Customers with active access'],
    ].map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
    $('funnel').innerHTML = table([
      ['Page views', f.views, ''], ['Free mocks started', f.freeStarts, pct(f.freeStarts, f.views)],
      ['Free mocks finished', f.freeFinishes, pct(f.freeFinishes, f.freeStarts)], ['Chapter quizzes started', f.quizStarts, ''],
      ['Chapter quizzes finished', f.quizFinishes, pct(f.quizFinishes, f.quizStarts)], ['Checkouts opened', f.checkoutOpens, pct(f.checkoutOpens, f.views)],
      ['Purchases', f.purchases, pct(f.purchases, f.checkoutOpens)],
    ], ['Step', 'Count', 'Rate']) + '<p class="small muted">Rate: compared with the step above it (views for checkouts).</p>';
    $('sales').innerHTML = table([
      ['Just me (£6.99)', s.sales.solo, `checkouts opened: ${s.checkoutsByPlan.solo}`],
      ['Me + partner (£9.99)', s.sales.duo, `checkouts opened: ${s.checkoutsByPlan.duo}`],
      ['Extra 10 mocks (£2.99)', s.sales.topups, `checkouts opened: ${s.checkoutsByPlan.mocks10}`],
      ['English pack (£5.99)', s.sales.english, `checkouts opened: ${s.checkoutsByPlan.english}`],
      ['Partners added', s.sales.partnersAdded, ''],
      ['English speaking feedback used', s.speaking.attempts, `by ${s.speaking.customers} people · ${s.englishActive} with active English access`],
      ['New email subscribers', s.subscribers, `${s.unsubscribes} unsubscribed`],
    ], ['Item', 'Count', '']);
    $('daily').innerHTML = daily(s);
    $('sources').innerHTML = bars(s.viewsBySource, (x) => x.source, (x) => Number(x.n));
    $('csources').innerHTML = bars(s.checkoutsBySource, (x) => x.source, (x) => Number(x.n));
    $('pages').innerHTML = bars(s.topPages, (x) => x.path || '/', (x) => Number(x.n));
    $('mocks').innerHTML = table([
      ['Mocks taken', s.mocks.taken ?? 0], ['Average score', s.mocks.avg == null ? '–' : `${s.mocks.avg}/24`],
      ['Pass rate', s.mocks.passRate == null ? '–' : `${s.mocks.passRate}%`],
      ['Average first mock', s.firstMocks.avg == null ? '–' : `${s.firstMocks.avg}/24 (${s.firstMocks.n} customers)`],
    ]);
    $('missed').innerHTML = s.missedTopics.length
      ? table(s.missedTopics.map((t) => [esc(t.topic), `${t.pct}%`, `${t.missed} of ${t.seen}`]), ['Topic', 'Missed', 'Answers'])
      : '<p class="small muted">Shown once a topic has been answered at least 3 times.</p>';
    const fb = s.feedback;
    $('feedback').innerHTML = fb.n
      ? `<p><strong>${fb.avg} / 5</strong> average from ${fb.n} rating${fb.n === 1 ? '' : 's'}.</p>`
        + table(fb.latest.map((x) => [`${'★'.repeat(x.rating)}${'☆'.repeat(5 - x.rating)}`, x.score == null ? '–' : `${x.score}/24`, esc(x.comment || ''), x.can_quote ? `Yes${x.first_name ? ` (${esc(x.first_name)})` : ''}` : 'No', esc(String(x.created_at).slice(0, 10))]), ['Rating', 'Score', 'Comment', 'Can quote', 'Date'])
      : '<p class="small muted">No feedback yet.</p>';
    $('reports').innerHTML = s.openReports.length
      ? table(s.openReports.map((r) => [esc(r.question_id), r.n]), ['Question', 'Open reports']) + '<p class="small muted">Check them in Supabase (question_reports) and set resolved_at when fixed.</p>'
      : '<p class="small muted">No open reports.</p>';
    only('stats'); $('signout').hidden = false;
  }

  async function load() {
    try {
      render(await S.api('admin', { query: `&days=${$('days').value}` }));
      try { localStorage.setItem('bs.notrack', '1'); } catch {} // the owner's own visits are not counted
    } catch (e) {
      if (e.code === 'signin') { only('signin'); return; }
      only('fatal'); $('fatal').textContent = e.message; $('signout').hidden = false;
    }
  }

  $('signin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true; $('signin-err').textContent = '';
    try {
      const r = await fetch('/api/liuk?a=login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: $('email').value, to: 'admin' }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      $('signin-done').hidden = false;
    } catch (ex) { $('signin-err').textContent = ex.message || 'Sorry, something went wrong.'; btn.disabled = false; }
  });
  $('days').addEventListener('change', () => { $('loading').hidden = false; load(); });
  $('signout').addEventListener('click', async () => { await S.signOut(); location.reload(); });
  load();
})();
