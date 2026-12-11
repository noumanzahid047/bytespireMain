// Paid app: dashboard, mocks, topic practice, mistakes review and the study sheet.
(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.LiukSession, Q = window.LiukQuiz;
  const CH = { values: 'Values and principles of the UK', 'what-is-uk': 'What is the UK', history: 'A long and illustrious history', society: 'A modern, thriving society', government: 'The UK government, the law and your role' };
  const views = ['dash', 'run', 'res'];
  const show = (v) => { $('loading').hidden = true; views.forEach((x) => { $(x).hidden = x !== v; }); window.scrollTo(0, 0); };

  function fail(e) {
    if (e.code === 'signin') { location.replace('/liuk/login'); return; }
    // No Life in the UK access: customers with only the English or SERU pack go to that app.
    if (e.code === 'noaccess' && !fail.tried) { fail.tried = true; S.api('english-me').then(() => location.replace('/liuk/english')).catch(() => S.api('seru-me').then(() => location.replace('/liuk/seru'))).catch(() => fail(e)); return; }
    $('loading').hidden = true;
    $('fatal').hidden = false;
    $('fatal').innerHTML = e.code === 'noaccess'
      ? 'We could not find active access for this email. If you have just paid, wait a minute and refresh. Otherwise <a href="/#pricing">get access</a> or write to <a href="mailto:hello@lifeinukready.co.uk">hello@lifeinukready.co.uk</a>.'
      : Q.esc(e.message || 'Something went wrong. Please refresh.');
  }

  function chart(history) {
    if (!history.length) return '<p class="small muted">Your mock scores will appear here after your first mock.</p>';
    const bars = history.map((h) => `<i class="${h.score >= 18 ? 'pass' : ''}" style="height:${Math.max(4, (h.score / 24) * 100)}%" title="${h.score}/24"></i>`).join('');
    return `<div class="chart" role="img" aria-label="Mock scores, oldest first: ${history.map((h) => h.score).join(', ')} out of 24">${bars}<span class="line" style="bottom:${(18 / 24) * 100}%"></span></div><p class="small muted">Dashed line: pass mark (18/24). Yellow bars are passes.</p>`;
  }

  async function dashboard() {
    const me = await S.api('me');
    if (me.seru && !$('seru-card')) $('who').insertAdjacentHTML('afterend', '<p id="seru-card" class="card small"><strong>SERU test practice:</strong> <a href="/liuk/seru">open your SERU practice</a></p>');
    if (me.english && !$('eng-card')) $('who').insertAdjacentHTML('afterend', '<p id="eng-card" class="card small"><strong>English speaking and listening practice:</strong> <a href="/liuk/english">open your English pack</a></p>');
    const until = new Date(me.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    $('who').textContent = `Signed in as ${me.email}. Access until ${until}.`;
    $('s-ready').textContent = me.readiness === null ? '–' : `${me.readiness}%`;
    $('s-mocks').textContent = me.mocksTaken;
    $('s-seen').textContent = `${me.seenCount}`;
    $('chart').innerHTML = chart(me.history);
    const scored = me.chapters.filter((c) => c.total);
    $('chaps').innerHTML = scored.length
      ? Q.chaptersHtml(scored.map((c) => ({ name: c.name + (me.weak.includes(c.chapter) ? ' (weak topic)' : ''), right: c.right, total: c.total })))
      : '<p class="small muted">Take a mock or practise a topic to see your chapter scores.</p>';
    $('topic').innerHTML = `<option value="weak">My weak topics${me.weak[0] ? ` (${CH[me.weak[0]]})` : ''}</option>` + Object.entries(CH).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('mist-l').textContent = me.mistakesCount ? `${me.mistakesCount} question${me.mistakesCount === 1 ? '' : 's'} you got wrong last time you saw ${me.mistakesCount === 1 ? 'it' : 'them'}.` : 'No mistakes to review yet.';
    $('go-mist').disabled = !me.mistakesCount;
    const left = Math.max(0, me.mocksAllowed - me.mocksUsed);
    $('mocks-left').textContent = left ? `${left} of ${me.mocksAllowed} mock tests left.` : `You have used all ${me.mocksAllowed} of your mock tests.`;
    $('go-mock').hidden = !left;
    // Offer more mocks once they are running low, and always when none are left.
    $('topup').hidden = left > 2;
    $('topup-btn').textContent = `Add ${me.topup.mocks} more mock tests – £${(me.topup.amount / 100).toFixed(2)}`;
    $('partner').hidden = !me.partner;
    if (me.partner) {
      $('partner-f').hidden = Boolean(me.partner.email);
      if (me.partner.email) $('partner-l').textContent = `You have shared your order with ${me.partner.email}. They sign in with their own email.`;
    }
    show('dash');
    $('dash-h').focus();
  }

  const RUN = 'bytespire.liuk.app.current';
  const keep = { get() { try { return JSON.parse(sessionStorage.getItem(RUN) || 'null'); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(RUN, JSON.stringify(v)) : sessionStorage.removeItem(RUN); } catch {} } };

  async function startRun(mode, action, query = '', resume = null) {
    try {
      const data = resume || await S.api(action, { query });
      keep.set({ mode, data });
      if (!data.questions.length) { alert('There are no questions to show here yet.'); return; }
      show('run');
      Q.run({
        mount: $('run'), questions: data.questions, minutes: mode === 'mock' ? data.minutes : null,
        key: `bytespire.liuk.app.${mode}`, authHeaders: await S.authHeaders(),
        onFinish: async (answers, seconds, { timeUp }) => {
          keep.set(null);
          $('run').innerHTML = '<p class="muted">Marking…</p>';
          try {
            const r = await S.api('submit', { method: 'POST', body: { mode, ids: data.questions.map((q) => q.id), answers, seconds } });
            results(r, mode, seconds, timeUp);
          } catch (e) { fail(e); }
        },
      });
    } catch (e) { if (e.code === 'nomocks') { keep.set(null); await dashboard().catch(fail); flash(e.message); } else fail(e); }
  }

  function results(r, mode, seconds, timeUp) {
    $('r-score').textContent = `${r.right}/${r.total}`;
    $('r-verdict').textContent = r.pass === null ? (mode === 'topic' ? 'Topic practice' : 'Mistakes review') : r.pass ? 'Pass' : 'Not a pass yet';
    $('r-meta').textContent = mode === 'mock' ? `Pass mark 18/24. Time taken ${Q.fmt(seconds)}.${timeUp ? ' Time ran out.' : ''}` : '';
    $('r-chaps').innerHTML = Q.chaptersHtml(r.byChapter);
    $('r-review').innerHTML = Q.reviewHtml(r.items);
    show('res');
    $('res-h').focus();
  }

  $('r-review').addEventListener('click', async (e) => { const b = e.target.closest('[data-report]'); if (b) Q.reportQuestion(b.dataset.report, await S.authHeaders()); });
  $('go-mock').addEventListener('click', () => startRun('mock', 'mock'));
  $('go-topic').addEventListener('click', () => startRun('topic', 'practice', `&chapter=${encodeURIComponent($('topic').value)}`));
  $('go-mist').addEventListener('click', () => startRun('mistakes', 'mistakes'));
  $('back').addEventListener('click', () => dashboard().catch(fail));
  $('nav-dash').addEventListener('click', (e) => { e.preventDefault(); dashboard().catch(fail); });
  $('sheet').addEventListener('click', async (e) => {
    e.target.disabled = true; $('sheet-msg').textContent = 'Preparing your PDF…';
    try { const r = await S.api('study-sheet', { method: 'POST', body: {} }); $('sheet-msg').textContent = `Sent to ${r.email}.`; }
    catch (ex) { $('sheet-msg').textContent = ex.message; }
    finally { e.target.disabled = false; }
  });
  $('partner').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    $('partner-err').textContent = '';
    btn.disabled = true;
    try {
      const r = await S.api('partner', { method: 'POST', body: { email: $('partner-email').value } });
      flash(`Done. We have emailed ${r.email} their sign-in link.`);
      await dashboard();
    } catch (ex) { $('partner-err').textContent = ex.message; }
    finally { btn.disabled = false; }
  });
  function flash(msg) { $('flash').textContent = msg; $('flash').hidden = !msg; }

  $('signout').addEventListener('click', async () => { await S.signOut(); location.href = '/'; });

  // After a refresh mid-test, carry on with the same questions and timer.
  // Back from buying extra mocks: confirm the payment, then show the new total.
  async function afterTopup(id) {
    history.replaceState(null, '', '/liuk/app');
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`/api/liuk?a=session-status&session_id=${encodeURIComponent(id)}`).then((x) => x.json()).catch(() => ({}));
      if (r.paid) { flash('Thank you. Your extra mock tests have been added.'); return; }
      await new Promise((ok) => setTimeout(ok, 1500));
    }
    flash('Your payment is still being confirmed. Refresh in a minute to see your extra mock tests.');
  }

  (async () => {
    // Signed out (or the session expired): never show a saved test from the last person.
    if (!(await S.token())) { S.forgetLocal(); location.replace('/liuk/login'); return; }
    const topupId = new URLSearchParams(location.search).get('topup');
    const current = keep.get();
    if (topupId) afterTopup(topupId).then(dashboard).catch(fail);
    else if (current) startRun(current.mode, null, '', current.data); else dashboard().catch(fail);
  })();
})();
