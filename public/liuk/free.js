// Free mock page: runs the 24-question test, scores it on the server, then shows score,
// chapter breakdown, every answer with its explanation and sources, upgrade, email sign-up and share.
(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'bytespire.liuk.free';
  const RESULT = 'bytespire.liuk.free.result';
  const DONE = 'bytespire.liuk.free.done'; // remembered across visits: this browser has finished the free mock
  const done = { get() { try { return JSON.parse(localStorage.getItem(DONE) || 'null'); } catch { return null; } }, set(v) { try { localStorage.setItem(DONE, JSON.stringify(v)); } catch {} } };
  const Q = window.LiukQuiz;
  let lastResult = null;

  const show = (which) => ['intro', 'run', 'result'].forEach((s) => { $(s).hidden = s !== which; });

  async function start() {
    $('start').disabled = true;
    try {
      const r = await fetch('/api/liuk?a=free-mock');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      show('run');
      Q.run({ mount: $('run'), questions: data.questions, minutes: data.minutes, key: KEY, onFinish: finish });
    } catch { $('start-err').textContent = 'Sorry, the test could not load. Please try again.'; }
    finally { $('start').disabled = false; }
  }

  async function finish(answers, seconds, { timeUp }) {
    $('run').innerHTML = '<p class="muted">Marking your test…</p>';
    window.bsTrack?.('free_finish');
    try {
      const r = await fetch('/api/liuk?a=score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'free', answers, seconds }) });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      res.timeUp = timeUp;
      try { sessionStorage.setItem(RESULT, JSON.stringify(res)); } catch {}
      done.set({ right: res.right, total: res.total, at: new Date().toISOString() });
      render(res);
    } catch { $('run').innerHTML = '<p class="err">Sorry, we could not mark your test. Please try again.</p>'; }
  }

  function render(res) {
    lastResult = res;
    $('r-score').textContent = `${res.right}/${res.total}`;
    $('r-verdict').textContent = res.pass ? 'Pass' : 'Not a pass yet';
    $('r-meta').textContent = `Pass mark 18/24.${res.seconds != null ? ` Time taken ${Q.fmt(res.seconds)}.` : ''}${res.timeUp ? ' Time ran out.' : ''}`;
    $('r-chaps').innerHTML = Q.chaptersHtml(res.byChapter);
    const short = 18 - res.right;
    $('up-h').textContent = res.pass
      ? 'You passed this one. Make sure it wasn’t luck'
      : `You needed ${short} more correct answer${short === 1 ? '' : 's'} to pass`;
    $('up-p').textContent = (res.pass
      ? 'One pass can be luck. Try 10 more timed mocks with new questions, '
      : 'Check your answers below, then try 10 more timed mocks with new questions, ')
      + 'practise your weakest chapters without limits and get a weak-topics study sheet. 12 months of access, no subscription.';
    $('r-review').innerHTML = res.items ? Q.reviewHtml(res.items) : '<p class="small muted">Take the test again to see every answer explained.</p>';
    $('r-topics').textContent = res.topicsToReview?.length ? `Topics to review: ${res.topicsToReview.join(', ')}.` : 'You got every question right.';
    const text = `I scored ${res.right}/${res.total} on a Life in the UK practice test`;
    $('share-text').textContent = `“${text}”`;
    show('result');
    $('res-title').focus();
  }

  const shareUrl = 'https://lifeinukready.co.uk/free-practice-test';
  $('share').addEventListener('click', async () => {
    const text = `I scored ${lastResult.right}/${lastResult.total} on a Life in the UK practice test`;
    if (navigator.share) { try { await navigator.share({ title: 'Life in the UK practice test', text, url: shareUrl }); } catch {} }
    else { await navigator.clipboard?.writeText(`${text} ${shareUrl}`); $('share-msg').textContent = 'Copied to your clipboard.'; }
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(shareUrl); $('share-msg').textContent = 'Link copied.'; } catch { $('share-msg').textContent = shareUrl; }
  });

  // Feedback on the free mock: stars light up to the chosen rating; the name box appears only when quoting is allowed.
  const stars = [...document.querySelectorAll('#fb .fb-stars label')];
  $('fb').addEventListener('change', (e) => {
    if (e.target.name === 'fb-r') { const v = Number(e.target.value); stars.forEach((l, i) => l.classList.toggle('on', i < v)); }
    if (e.target.id === 'fb-q') $('fb-n-row').hidden = !e.target.checked;
  });
  $('fb').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    const rating = Number(document.querySelector('#fb input[name=fb-r]:checked')?.value || 0);
    $('fb-err').textContent = '';
    if (!rating) { $('fb-err').textContent = 'Please choose a star rating.'; return; }
    btn.disabled = true;
    try {
      const r = await fetch('/api/liuk?a=feedback', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rating, comment: $('fb-c').value, canQuote: $('fb-q').checked, firstName: $('fb-n').value, score: lastResult?.right }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error);
      e.target.innerHTML = '<h3 style="margin-top:0">Thank you</h3><p>Your feedback helps us improve the questions.</p>';
    } catch (ex) { $('fb-err').textContent = ex.message || 'Sorry, something went wrong.'; btn.disabled = false; }
  });

  $('sub').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    $('sub-err').textContent = '';
    if (!$('sub-consent').checked) { $('sub-err').textContent = 'Please tick the box so we can email you.'; return; }
    btn.disabled = true;
    try {
      const r = await fetch('/api/liuk?a=subscribe', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: $('sub-email').value, consent: true, source: 'liuk-free-mock', result: lastResult ? { right: lastResult.right, total: lastResult.total } : null }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      e.target.innerHTML = '<h3>Check your inbox</h3><p>We have emailed your result and 7-day study plan.</p>';
    } catch (ex) { $('sub-err').textContent = ex.message || 'Sorry, something went wrong.'; btn.disabled = false; }
  });

  $('r-review').addEventListener('click', (e) => { const b = e.target.closest('[data-report]'); if (b) Q.reportQuestion(b.dataset.report); });
  $('start').addEventListener('click', () => { window.bsTrack?.('free_start'); start(); });
  // Returning visitors who already finished: lead with the upgrade, keep the retake as a small link.
  function intro() {
    const d = done.get();
    $('taken').hidden = !d; $('start-row').hidden = Boolean(d);
    if (d) {
      const when = new Date(d.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
      $('taken-p').textContent = `Your score on ${when} was ${d.right}/${d.total}${d.right >= 18 ? ', a pass' : `, ${18 - d.right} short of the pass mark of 18`}.`;
    }
    show('intro');
  }
  $('retake').addEventListener('click', () => { window.bsTrack?.('free_start', 'retake'); start(); });
  $('again').addEventListener('click', () => { try { sessionStorage.removeItem(RESULT); } catch {} intro(); });

  // Back from a refresh: resume an unfinished test or show the last result.
  let saved = null; try { saved = JSON.parse(sessionStorage.getItem(RESULT) || 'null'); } catch {}
  let inProgress = null; try { inProgress = sessionStorage.getItem(KEY); } catch {}
  // ?start=1 (homepage buttons) starts the test straight away, without the extra click.
  const autostart = new URLSearchParams(location.search).get('start') === '1';
  if (autostart) history.replaceState(null, '', location.pathname);
  if (inProgress) start();
  else if (autostart) { intro(); window.bsTrack?.('free_start', 'direct'); start(); }
  else if (saved) render(saved); else intro();
})();
