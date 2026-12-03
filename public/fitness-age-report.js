(() => {
  const $ = (id) => document.getElementById(id);
  const id = new URLSearchParams(location.search).get('session_id');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function fail(msg) { $('loading').hidden = true; $('failed').hidden = false; $('fail-msg').textContent = msg; }

  async function load(attempt = 0) {
    if (!id) return fail('This link is missing its order reference.');
    try {
      const res = await fetch(`/api/report?session_id=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (res.status === 402 && attempt < 5) return setTimeout(() => load(attempt + 1), 2000); // payment still settling
      if (!res.ok) return fail(data.error || 'Unknown error.');
      render(data);
    } catch {
      if (attempt < 2) return setTimeout(() => load(attempt + 1), 1500);
      fail('Please check your connection and refresh the page.');
    }
  }

  function render({ report: r, email, emailed, orderRef, date }) {
    try { sessionStorage.removeItem('bytespire.fa'); } catch {}
    $('meta').textContent = `Prepared ${date}${email ? ` for ${email}` : ''}.`;
    $('ref').textContent = `Order ${orderRef}`;
    $('fa').textContent = r.fitnessAge;
    $('summary').textContent = r.summary;
    $('pin').style.left = `${r.percentile}%`;
    $('pdf').href = `/api/report-pdf?session_id=${encodeURIComponent(id)}`;
    $('emailed').textContent = emailed && email ? `We have emailed a copy to ${email}. Check your spam folder if it hasn't arrived in a few minutes.` : 'Your email copy is on its way. You can also download the PDF now.';

    const rows = [
      ['Cardio endurance', r.cardio.label, `Estimated VO2max ${r.vo2} ml/kg/min. Typical for your age: ${r.vo2Norm}. Higher than about ${r.percentile}% of people your age and sex.`],
      ['Strength', r.strength.label, r.strength.tested ? 'From your push-up test, against norms for your age and sex.' : 'Push-up test skipped.'],
      ['Flexibility', r.flexibility.label, r.flexibility.tested ? 'From your toe-touch reach test.' : 'Reach test skipped.'],
      ['Waist-to-height ratio', String(r.whtr.value), `${r.whtr.label}. NHS guidance is to keep your waist to less than half your height.`],
    ];
    const bd = $('bd');
    for (const [name, lvl, note] of rows) {
      const row = el('div', 'row');
      row.append(el('b', null, name), el('span', 'lvl', lvl), el('span', 'muted', note));
      bd.append(row);
    }
    const weeks = $('weeks');
    for (const w of r.plan) {
      const card = el('div', 'week');
      card.append(el('h3', null, `Week ${w.week}`));
      const ul = el('ul');
      w.items.forEach((t) => ul.append(el('li', null, t)));
      card.append(ul);
      if (w.tip) card.append(el('p', 'tip', w.tip));
      weeks.append(card);
    }
    if (r.notes.length) { $('notes-wrap').hidden = false; r.notes.forEach((n) => $('notes').append(el('li', null, n))); }
    $('loading').hidden = true;
    $('rep').hidden = false;
  }

  load();
})();
