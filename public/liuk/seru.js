// SERU pack app: dashboard, unlimited mocks, topic practice and mistakes review.
(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.LiukSession, Q = window.LiukQuiz;
  const views = ['dash', 'run', 'res'];
  const show = (v) => { $('loading').hidden = true; views.forEach((x) => { $(x).hidden = x !== v; }); window.scrollTo(0, 0); };
  let me;

  function fail(e) {
    if (e.code === 'signin') { location.replace('/liuk/login'); return; }
    $('loading').hidden = true;
    $('fatal').hidden = false;
    $('fatal').innerHTML = e.code === 'noaccess'
      ? 'We could not find SERU practice for this email. If you have just paid, wait a minute and refresh. Otherwise <a href="/seru-practice-test#buy">get SERU practice</a> or write to <a href="mailto:hello@lifeinukready.co.uk">hello@lifeinukready.co.uk</a>.'
      : Q.esc(e.message || 'Something went wrong. Please refresh.');
  }

  function chart(history, { size, pass }) {
    if (!history.length) return '<p class="small muted">Your mock scores will appear here after your first mock.</p>';
    const bars = history.map((h) => `<i class="${h.score >= pass ? 'pass' : ''}" style="height:${Math.max(4, (h.score / size) * 100)}%" title="${h.score}/${size}"></i>`).join('');
    return `<div class="chart" role="img" aria-label="Mock scores, oldest first: ${history.map((h) => h.score).join(', ')} out of ${size}">${bars}<span class="line" style="bottom:${(pass / size) * 100}%"></span></div><p class="small muted">Dashed line: our practice pass mark (${pass}/${size}). Yellow bars are passes.</p>`;
  }

  async function dashboard() {
    me = await S.api('seru-me');
    const until = new Date(me.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    $('who').textContent = `Signed in as ${me.email}. Access until ${until}.`;
    $('nav-liuk').hidden = !me.liuk; $('nav-eng').hidden = !me.english;
    $('s-ready').textContent = me.readiness === null ? '–' : `${me.readiness}%`;
    $('s-mocks').textContent = me.mocksTaken;
    $("s-seen").textContent = me.seenCount;
    $('chart').innerHTML = chart(me.history, me.mock);
    $('mock-l').textContent = `${me.mock.size} questions, ${me.mock.minutes}-minute timer, practice pass mark ${me.mock.pass}. Unlimited mocks. New questions first until you have seen them all.`;
    const scored = me.chapters.filter((c) => c.total);
    $('chaps').innerHTML = scored.length
      ? Q.chaptersHtml(scored.map((c) => ({ name: c.name + (me.weak.includes(c.chapter) ? ' (weak topic)' : ''), right: c.right, total: c.total })))
      : '<p class="small muted">Take a mock or practise a topic to see your scores by topic.</p>';
    const weakName = me.categories.find((c) => c.id === me.weak[0])?.name;
    $('topic').innerHTML = `<option value="weak">My weak topics${weakName ? ` (${Q.esc(weakName)})` : ''}</option>` + me.categories.map((c) => `<option value="${c.id}">${Q.esc(c.name)}</option>`).join('');
    $('mist-l').textContent = me.mistakesCount ? `${me.mistakesCount} question${me.mistakesCount === 1 ? '' : 's'} you got wrong last time you saw ${me.mistakesCount === 1 ? 'it' : 'them'}.` : 'No mistakes to review yet.';
    $('go-mist').disabled = !me.mistakesCount;
    show('dash');
    $('dash-h').focus();
  }

  const RUN = 'bytespire.seru.app.current';
  const keep = { get() { try { return JSON.parse(sessionStorage.getItem(RUN) || 'null'); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(RUN, JSON.stringify(v)) : sessionStorage.removeItem(RUN); } catch {} } };

  async function startRun(mode, action, query = '', resume = null) {
    try {
      const data = resume || await S.api(action, { query });
      if (!data.questions.length) { alert('There are no questions to show here yet.'); return; }
      keep.set({ mode, data });
      show('run');
      Q.run({
        mount: $('run'), questions: data.questions, minutes: mode === 'mock' ? data.minutes : null,
        key: `bytespire.seru.app.${mode}`, authHeaders: await S.authHeaders(),
        onFinish: async (answers, seconds, { timeUp }) => {
          keep.set(null);
          $('run').innerHTML = '<p class="muted">Marking…</p>';
          try {
            const r = await S.api('seru-submit', { method: 'POST', body: { mode, ids: data.questions.map((q) => q.id), answers, seconds } });
            results(r, mode, seconds, timeUp, data);
          } catch (e) { fail(e); }
        },
      });
    } catch (e) { fail(e); }
  }

  function results(r, mode, seconds, timeUp, data) {
    $('r-score').textContent = `${r.right}/${r.total}`;
    $('r-verdict').textContent = r.pass === null ? (mode === 'topic' ? 'Topic practice' : 'Mistakes review') : r.pass ? 'Pass' : 'Not a pass yet';
    $('r-meta').textContent = mode === 'mock' ? `Practice pass mark ${data.pass}/${r.total}. Time taken ${Q.fmt(seconds)}.${timeUp ? ' Time ran out.' : ''}` : '';
    $('r-chaps').innerHTML = Q.chaptersHtml(r.byChapter);
    $('r-review').innerHTML = Q.reviewHtml(r.items);
    show('res');
    $('res-h').focus();
  }

  $('r-review').addEventListener('click', async (e) => { const b = e.target.closest('[data-report]'); if (b) Q.reportQuestion(b.dataset.report, await S.authHeaders()); });
  $('go-mock').addEventListener('click', () => startRun('mock', 'seru-mock'));
  $('go-topic').addEventListener('click', () => startRun('topic', 'seru-practice', `&topic=${encodeURIComponent($('topic').value)}`));
  $('go-mist').addEventListener('click', () => startRun('mistakes', 'seru-mistakes'));
  $('back').addEventListener('click', () => dashboard().catch(fail));
  $('nav-dash').addEventListener('click', (e) => { e.preventDefault(); dashboard().catch(fail); });
  $('signout').addEventListener('click', async () => { await S.signOut(); location.href = '/'; });

  (async () => {
    if (!(await S.token())) { S.forgetLocal(); location.replace('/liuk/login'); return; }
    const current = keep.get();
    if (current) startRun(current.mode, null, '', current.data); else dashboard().catch(fail);
  })();
})();
