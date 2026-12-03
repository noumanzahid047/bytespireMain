// Paid app: dashboard, mocks, topic practice, mistakes review and the study sheet.
(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.LiukSession, Q = window.LiukQuiz;
  const CH = { values: 'Values and principles of the UK', 'what-is-uk': 'What is the UK', history: 'A long and illustrious history', society: 'A modern, thriving society', government: 'The UK government, the law and your role' };
  const views = ['dash', 'run', 'res'];
  const show = (v) => { $('loading').hidden = true; views.forEach((x) => { $(x).hidden = x !== v; }); window.scrollTo(0, 0); };

  function fail(e) {
    if (e.code === 'signin') { location.replace('/liuk/login'); return; }
    $('loading').hidden = true;
    $('fatal').hidden = false;
    $('fatal').innerHTML = e.code === 'noaccess'
      ? 'We could not find active access for this email. If you have just paid, wait a minute and refresh. Otherwise <a href="/life-in-the-uk-test#pricing">get access</a> or write to <a href="mailto:info@bytespire.store">info@bytespire.store</a>.'
      : Q.esc(e.message || 'Something went wrong. Please refresh.');
  }

  function chart(history) {
    if (!history.length) return '<p class="small muted">Your mock scores will appear here after your first mock.</p>';
    const bars = history.map((h) => `<i class="${h.score >= 18 ? 'pass' : ''}" style="height:${Math.max(4, (h.score / 24) * 100)}%" title="${h.score}/24"></i>`).join('');
    return `<div class="chart" role="img" aria-label="Mock scores, oldest first: ${history.map((h) => h.score).join(', ')} out of 24">${bars}<span class="line" style="bottom:${(18 / 24) * 100}%"></span></div><p class="small muted">Dashed line: pass mark (18/24). Yellow bars are passes.</p>`;
  }

  async function dashboard() {
    const me = await S.api('me');
    const until = new Date(me.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    $('who').textContent = `Signed in as ${me.email}. Access until ${until}.`;
    $('s-ready').textContent = me.readiness === null ? '–' : `${me.readiness}%`;
    $('s-mocks').textContent = me.mocksTaken;
    $('s-seen').textContent = `${me.seenCount}`;
    $('s-seen-l').textContent = `Questions seen in mocks, out of ${me.bankSize}`;
    $('chart').innerHTML = chart(me.history);
    $('chaps').innerHTML = Q.chaptersHtml(me.chapters.filter((c) => c.total).map((c) => ({ name: c.name + (me.weak.includes(c.chapter) ? ' (weak topic)' : ''), right: c.right, total: c.total })))
      || '<p class="small muted">Take a mock or practise a topic to see your chapter scores.</p>';
    $('topic').innerHTML = `<option value="weak">My weak topics${me.weak[0] ? ` (${CH[me.weak[0]]})` : ''}</option>` + Object.entries(CH).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('mist-l').textContent = me.mistakesCount ? `${me.mistakesCount} question${me.mistakesCount === 1 ? '' : 's'} you got wrong last time you saw ${me.mistakesCount === 1 ? 'it' : 'them'}.` : 'No mistakes to review yet.';
    $('go-mist').disabled = !me.mistakesCount;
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
    } catch (e) { fail(e); }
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
  $('signout').addEventListener('click', async () => { await S.signOut(); location.href = '/life-in-the-uk-test'; });

  // After a refresh mid-test, carry on with the same questions and timer.
  const current = keep.get();
  if (current) startRun(current.mode, null, '', current.data); else dashboard().catch(fail);
})();
