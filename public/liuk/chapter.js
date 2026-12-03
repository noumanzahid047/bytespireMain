// Free chapter mini quiz on the guide pages: no timer, scored on the server (answers stay secret).
(() => {
  const $ = (id) => document.getElementById(id);
  const box = $('quiz-box'); if (!box) return;
  const chapter = box.dataset.chapter;
  const KEY = `bytespire.liuk.quiz.${chapter}`;
  const Q = window.LiukQuiz;
  const show = (w) => ['quiz-intro', 'quiz-run', 'quiz-res'].forEach((s) => { $(s).hidden = s !== w; });

  async function start() {
    $('quiz-start').disabled = true; $('quiz-err').textContent = '';
    try {
      const r = await fetch(`/api/liuk?a=quiz&chapter=${encodeURIComponent(chapter)}`);
      const data = await r.json();
      if (!r.ok || !data.questions?.length) throw new Error();
      show('quiz-run');
      Q.run({ mount: $('quiz-run'), questions: data.questions, minutes: null, key: KEY, onFinish: finish });
    } catch { $('quiz-err').textContent = 'Sorry, the quiz could not load. Please try again.'; }
    finally { $('quiz-start').disabled = false; }
  }

  async function finish(answers) {
    $('quiz-run').innerHTML = '<p class="muted">Marking your quiz…</p>';
    window.bsTrack?.('quiz_finish', chapter);
    try {
      const r = await fetch('/api/liuk?a=score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'quiz', chapter, answers }) });
      const res = await r.json();
      if (!r.ok) throw new Error();
      $('quiz-score').textContent = `${res.right}/${res.total}`;
      const pct = res.total ? res.right / res.total : 0;
      $('quiz-msg').textContent = (pct >= 0.8 ? 'Well done, this chapter is looking strong.' : 'This chapter needs more work.')
        + (res.topicsToReview?.length ? ` Topics to review: ${res.topicsToReview.join(', ')}.` : '')
        + ' Full access shows every answer explained and lets you practise this chapter as often as you like.';
      show('quiz-res');
      box.scrollIntoView({ block: 'start' });
    } catch { $('quiz-run').innerHTML = '<p class="err">Sorry, we could not mark your quiz. Please try again.</p>'; }
  }

  $('quiz-start').addEventListener('click', () => { window.bsTrack?.('quiz_start', chapter); start(); });
  $('quiz-again').addEventListener('click', () => show('quiz-intro'));
  let inProgress = null; try { inProgress = sessionStorage.getItem(KEY); } catch {}
  if (inProgress) start();
})();
