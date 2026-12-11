// Free SERU mock: runs the test, scores it on the server, then shows the score, the score by
// topic, every answer with its explanation and sources, and the SERU pack offer.
(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'bytespire.seru.free';
  const RESULT = 'bytespire.seru.free.result';
  const Q = window.LiukQuiz;
  let pass = null, last = null;

  const show = (which) => ['intro', 'run', 'result'].forEach((s) => { $(s).hidden = s !== which; });

  async function start() {
    $('start').disabled = true;
    try {
      const r = await fetch('/api/liuk?a=seru-free');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      pass = data.pass;
      show('run');
      Q.run({ mount: $('run'), questions: data.questions, minutes: data.minutes, key: KEY, onFinish: finish });
      $('run').scrollIntoView();
    } catch { $('start-err').textContent = 'Sorry, the test could not load. Please try again.'; }
    finally { $('start').disabled = false; }
  }

  async function finish(answers, seconds, { timeUp }) {
    $('run').innerHTML = '<p class="muted">Marking your test…</p>';
    window.bsTrack?.('free_finish', 'seru');
    try {
      const r = await fetch('/api/liuk?a=seru-score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers, seconds }) });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      res.timeUp = timeUp; res.passMark = pass;
      try { sessionStorage.setItem(RESULT, JSON.stringify(res)); } catch {}
      render(res);
    } catch { $('run').innerHTML = '<p class="err">Sorry, we could not mark your test. Please try again.</p>'; }
  }

  function render(res) {
    last = res;
    const mark = res.passMark ?? Math.ceil(res.total * 0.75);
    $('r-score').textContent = `${res.right}/${res.total}`;
    $('r-verdict').textContent = res.pass ? 'Ready on this mock' : 'Not there yet';
    $('r-meta').textContent = `Our practice target is ${mark}/${res.total}.${res.seconds != null ? ` Time taken ${Q.fmt(res.seconds)}.` : ''}${res.timeUp ? ' Time ran out.' : ''}`;
    $('r-chaps').innerHTML = Q.chaptersHtml(res.byChapter);
    $('r-topics').textContent = res.topicsToReview?.length ? `Topics to review: ${res.topicsToReview.join(', ')}.` : 'You got every question right.';
    $('r-review').innerHTML = Q.reviewHtml(res.items);
    show('result');
    $('res-title').focus();
  }

  const shareUrl = 'https://lifeinukready.co.uk/seru-practice-test';
  $('share').addEventListener('click', async () => {
    const text = `I scored ${last.right}/${last.total} on a free SERU practice test`;
    if (navigator.share) { try { await navigator.share({ title: 'Free SERU practice test', text, url: shareUrl }); } catch {} }
    else { await navigator.clipboard?.writeText(`${text} ${shareUrl}`); $('share-msg').textContent = 'Copied to your clipboard.'; }
  });
  $('r-review').addEventListener('click', (e) => { const b = e.target.closest('[data-report]'); if (b) Q.reportQuestion(b.dataset.report); });
  $('start').addEventListener('click', () => { window.bsTrack?.('free_start', 'seru'); start(); });
  $('again').addEventListener('click', () => { try { sessionStorage.removeItem(RESULT); } catch {} show('intro'); $('intro').scrollIntoView(); });

  let saved = null; try { saved = JSON.parse(sessionStorage.getItem(RESULT) || 'null'); } catch {}
  let inProgress = null; try { inProgress = sessionStorage.getItem(KEY); } catch {}
  if (inProgress) start(); else if (saved) render(saved); else show('intro');
})();
