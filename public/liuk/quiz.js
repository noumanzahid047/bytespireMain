// Shared test runner for the free mock, chapter quizzes and the paid app.
// One question per screen, real radio/checkbox inputs with labels, progress dots,
// flag for review, an optional pausable timer, and state that survives a refresh.
(() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { sessionStorage.removeItem(k); } catch {} },
  };
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  /** Report-a-question dialog, shared by the runner and result pages. */
  async function reportQuestion(id, authHeaders = {}) {
    const comment = window.prompt('What looks wrong with this question? (We read every report.)');
    if (!comment || comment.trim().length < 3) return;
    try {
      const r = await fetch('/api/liuk?a=report', { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders }, body: JSON.stringify({ id, comment }) });
      window.alert(r.ok ? 'Thank you. We will check this question and fix it if needed.' : 'Sorry, we could not send your report. Email hello@lifeinukready.co.uk instead.');
    } catch { window.alert('Sorry, we could not send your report. Email hello@lifeinukready.co.uk instead.'); }
  }

  /**
   * run({ mount, questions, minutes, key, title, onFinish(answers, seconds), authHeaders })
   * minutes = null for untimed practice.
   */
  function run(opts) {
    const { mount, questions, minutes = null, key, onFinish } = opts;
    const ids = questions.map((q) => q.id);
    let st = store.get(key);
    if (!st || JSON.stringify(st.ids) !== JSON.stringify(ids)) st = { ids, answers: {}, flags: [], idx: 0, elapsed: 0, paused: false };
    let last = Date.now();
    let finished = false;
    const limit = minutes ? minutes * 60 : null;
    const save = () => store.set(key, st);

    mount.innerHTML = `<div class="lq">
      <div class="lq-bar"><span id="lq-count"></span>
        <span class="lq-tools">${limit ? '<span>Time left <span class="lq-timer" id="lq-time" role="timer" aria-live="off"></span></span><button type="button" class="btn" id="lq-pause"></button>' : ''}
        <button type="button" class="btn" id="lq-flag" aria-pressed="false">Flag for review</button></span></div>
      <ol class="lq-dots" id="lq-dots" aria-label="Questions"></ol>
      <div id="lq-body"></div>
      <p class="err" id="lq-err" role="alert"></p>
      <div class="lq-nav"><button type="button" class="btn" id="lq-back">Back</button>
        <span class="row"><button type="button" class="btn" id="lq-next">Next</button><button type="button" class="btn pri" id="lq-finish">Finish test</button></span></div>
      <p><button type="button" class="linkbtn" id="lq-report">Report this question</button></p>
      ${limit ? '<p class="small muted">You can pause the timer here if you need a break. The real test cannot be paused.</p>' : ''}
    </div>`;
    const $ = (id) => mount.querySelector(`#${id}`);

    function tick() {
      if (!limit || finished) return;
      const now = Date.now();
      if (!st.paused) st.elapsed += (now - last) / 1000;
      last = now;
      const left = Math.max(0, limit - st.elapsed);
      $('lq-time').textContent = fmt(left);
      $('lq-time').classList.toggle('low', left < 300);
      if (left <= 0) { finish(true); return; }
      save();
    }

    function renderDots() {
      $('lq-dots').innerHTML = questions.map((q, i) => {
        const cls = [st.answers[q.id]?.length ? 'done' : '', st.flags.includes(q.id) ? 'flag' : ''].join(' ');
        const label = `Question ${i + 1}${st.answers[q.id]?.length ? ', answered' : ''}${st.flags.includes(q.id) ? ', flagged' : ''}`;
        return `<li><button type="button" class="${cls}" data-i="${i}" aria-label="${label}"${i === st.idx ? ' aria-current="step"' : ''}>${i + 1}</button></li>`;
      }).join('');
    }

    function render() {
      const q = questions[st.idx];
      $('lq-count').textContent = `Question ${st.idx + 1} of ${questions.length}`;
      $('lq-flag').setAttribute('aria-pressed', String(st.flags.includes(q.id)));
      $('lq-flag').textContent = st.flags.includes(q.id) ? 'Flagged' : 'Flag for review';
      $('lq-back').disabled = st.idx === 0;
      $('lq-next').hidden = st.idx === questions.length - 1;
      if (limit) $('lq-pause').textContent = st.paused ? 'Resume' : 'Pause';
      if (st.paused) {
        $('lq-body').innerHTML = '<div class="lq-paused"><p><strong>Paused.</strong> The question is hidden while the timer is paused.</p></div>';
      } else {
        const multi = q.style === 'multi2';
        const chosen = st.answers[q.id] || [];
        $('lq-body').innerHTML = `<fieldset><legend id="lq-q">${esc(q.question)}</legend>
          <p class="hint">${multi ? 'Choose TWO answers.' : 'Choose ONE answer.'}</p>
          <div class="opts">${q.options.map((o, i) => `<label><input type="${multi ? 'checkbox' : 'radio'}" name="opt" value="${i}"${chosen.includes(i) ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`;
      }
      renderDots();
      $('lq-err').textContent = '';
    }

    function go(i) { st.idx = Math.max(0, Math.min(questions.length - 1, i)); save(); render(); mount.querySelector('#lq-q, .lq-paused')?.focus?.(); window.scrollTo({ top: mount.offsetTop - 80, behavior: 'smooth' }); }

    function finish(timeUp = false) {
      if (finished) return;
      const unanswered = questions.filter((q) => !st.answers[q.id]?.length).length;
      if (!timeUp && unanswered && !window.confirm(`You have ${unanswered} unanswered question${unanswered === 1 ? '' : 's'}. Finish anyway?`)) return;
      if (!timeUp && st.flags.length && !unanswered && !window.confirm(`You flagged ${st.flags.length} question${st.flags.length === 1 ? '' : 's'} for review. Finish anyway?`)) return;
      finished = true;
      tick();
      clearInterval(timer);
      const out = { ...st.answers };
      const secs = Math.round(limit ? Math.min(st.elapsed, limit) : st.elapsed);
      store.del(key);
      onFinish(out, secs, { timeUp });
    }

    mount.addEventListener('change', (e) => {
      if (e.target.name !== 'opt') return;
      const q = questions[st.idx];
      const boxes = [...mount.querySelectorAll('input[name=opt]')];
      let picked = boxes.filter((b) => b.checked).map((b) => +b.value);
      if (q.style === 'multi2' && picked.length > 2) { e.target.checked = false; picked = picked.filter((v) => v !== +e.target.value); $('lq-err').textContent = 'Choose only TWO answers. Untick one first.'; }
      st.answers[q.id] = picked; save(); renderDots();
    });
    mount.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i) go(+b.dataset.i);
      else if (b.id === 'lq-back') go(st.idx - 1);
      else if (b.id === 'lq-next') go(st.idx + 1);
      else if (b.id === 'lq-finish') finish(false);
      else if (b.id === 'lq-pause') { tick(); st.paused = !st.paused; last = Date.now(); save(); render(); }
      else if (b.id === 'lq-flag') { const id = questions[st.idx].id; st.flags = st.flags.includes(id) ? st.flags.filter((x) => x !== id) : [...st.flags, id]; save(); render(); }
      else if (b.id === 'lq-report') reportQuestion(questions[st.idx].id, opts.authHeaders);
    });
    // Elapsed time counts real time, so a hidden tab or a refresh doesn't stop the clock (unless paused).
    st.elapsed += st.savedAt && !st.paused ? Math.max(0, (Date.now() - st.savedAt) / 1000) : 0;
    const origSave = save;
    const timer = limit ? setInterval(tick, 1000) : null;
    window.addEventListener('beforeunload', () => { if (finished || window.liukSignedOut) return; st.savedAt = Date.now(); origSave(); });
    delete st.savedAt;
    render();
    tick();
  }

  const esc2 = esc;
  /** Paid review list: each question with the right answer and explanation. */
  function reviewHtml(items) {
    return `<ol class="review">${items.map((it) => `<li>
      <p class="q">${esc2(it.question)}</p>
      <p class="ans"><span class="${it.right ? 'ok' : 'no'}">${it.right ? 'Correct' : 'Not quite'}</span>.
        ${it.right ? '' : `You chose: ${it.given.length ? it.given.map((i) => esc2(it.options[i])).join(' and ') : 'no answer'}. `}
        Answer: <strong>${it.correct.map((i) => esc2(it.options[i])).join(' and ')}</strong></p>
      <p class="exp">${esc2(it.explanation)}</p>
      ${it.sources?.length ? `<p class="small muted">Checked against: ${it.sources.map((s) => `<a href="${esc2(s.url)}" target="_blank" rel="noopener">${esc2(s.title)}</a>`).join(' · ')}</p>` : ''}
      <button type="button" class="linkbtn" data-report="${esc2(it.id)}">Report this question</button></li>`).join('')}</ol>`;
  }

  function chaptersHtml(byChapter) {
    return `<ul class="chaps">${byChapter.map((c) => `<li><span>${esc2(c.name)}</span><strong>${c.right}/${c.total}</strong>
      <span class="meter" aria-hidden="true"><span style="width:${c.total ? Math.round((c.right / c.total) * 100) : 0}%"></span></span></li>`).join('')}</ul>`;
  }

  window.LiukQuiz = { run, reportQuestion, reviewHtml, chaptersHtml, fmt, esc };
})();
