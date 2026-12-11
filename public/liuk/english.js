// Buyers' English pack: speaking tasks with AI feedback, and all listening tasks.
// Kept light: one API call on load, recordings are fetched only when played, listening.js
// loads only once the tasks are on the page, and answers are recorded at a low bitrate.
(() => {
  const $ = (id) => document.getElementById(id);
  const S = window.LiukSession;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LEVEL = { below_a1: 'Below A1', a1: 'A1', a2: 'A2', below_b1: 'Below B1', b1: 'B1', b2: 'B2', above_b2: 'Above B2' };
  let lvl = ''; try { lvl = localStorage.getItem('liuk.englvl') || ''; } catch { /* private mode */ }
  const atLvl = (t) => !lvl || t.level === lvl;
  const MAX_SEC = 150;
  let me, task, rec, chunks = [], timer, started = 0;

  const show = (v) => { $('loading').hidden = true; $('home').hidden = v !== 'home'; $('speak').hidden = v !== 'speak'; window.scrollTo(0, 0); };
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const left = () => Math.max(0, me.speakingAllowed - me.speakingUsed);

  function fail(e) {
    if (e.code === 'signin') { location.replace('/liuk/login'); return; }
    $('loading').hidden = true; $('fatal').hidden = false;
    $('fatal').innerHTML = e.code === 'noaccess'
      ? 'We could not find English practice access for this email. If you have just paid, wait a minute and refresh. Otherwise <a href="/english/listening-practice#buy">get the English pack</a> or write to <a href="mailto:hello@lifeinukready.co.uk">hello@lifeinukready.co.uk</a>.'
      : esc(e.message || 'Something went wrong. Please refresh.');
  }

  // Buyers' audio needs the sign-in header, so it is fetched as a blob when first played.
  window.LiukAudio = async (path) => {
    const r = await fetch(`/api/liuk?a=${path}`, { headers: await S.authHeaders() });
    if (!r.ok) throw new Error('audio');
    return URL.createObjectURL(await r.blob());
  };

  function feedbackHtml(t, a) {
    const f = a.feedback;
    const pts = t.points.map((p, i) => `<li>${f.covered_points[i] ? '✓' : '✗'} ${esc(p)}</li>`).join('');
    const imp = f.improvements.length
      ? `<div class="tbl"><table><thead><tr><th>You said</th><th>Better</th><th>Why</th></tr></thead><tbody>${f.improvements.map((x) => `<tr><td>${esc(x.you_said)}</td><td><strong>${esc(x.better)}</strong></td><td>${esc(x.why)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="small">No important mistakes found.</p>';
    return `<div class="card sp-fb">
      <p class="eyebrow">Estimated level: ${LEVEL[f.level] || esc(f.level)} <span class="muted small">(rough estimate, not an official result)</span></p>
      <p>${esc(f.summary)}</p>
      <h3>Points covered</h3><ul class="plain">${pts}</ul>
      ${f.strengths.length ? `<h3>What went well</h3><ul>${f.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <h3>Corrections</h3>${imp}
      ${f.useful_language.length ? `<h3>Useful language for this task</h3><ul>${f.useful_language.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
      <h3>Next time</h3><p>${esc(f.next_time)}</p>
      <details><summary>What we heard (transcript)</summary><p>${esc(a.transcript) || '<em>No speech detected.</em>'}</p></details>
    </div>`;
  }

  function home() {
    $('s-left').textContent = left();
    $('s-done').textContent = me.speakingUsed;
    const done = new Set(me.attempts.map((a) => a.task_id));
    $('sp-list').innerHTML = me.speaking.filter(atLvl).map((t) => `<button type="button" class="card sp-task" data-id="${t.id}"><span class="eyebrow">${t.level} · ${t.seconds === 90 ? '1½ min' : t.seconds % 60 ? `${t.seconds} sec` : `${t.seconds / 60} min`}${done.has(t.id) ? ' · done' : ''}</span><strong>${esc(t.title)}</strong><span class="small muted">${esc(t.prompt)}</span></button>`).join('');
    const recent = me.attempts.slice(0, 5);
    $('recent').innerHTML = recent.length ? `<h3 style="margin-top:22px">Your recent answers</h3><ul class="plain">${recent.map((a) => {
      const t = me.speaking.find((x) => x.id === a.task_id);
      return `<li><button type="button" class="linkbtn sp-old" data-att="${a.id}">${esc(t?.title || a.task_id)}: ${LEVEL[a.feedback?.level] || ''}, ${new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</button></li>`;
    }).join('')}</ul>` : '';
  }

  function listening() {
    const box = (t) => `<details class="lt-wrap"><summary>${t.level}: ${esc(t.title)}${t.free ? ' <span class="small muted">(also free)</span>' : ''}</summary><section class="card lt" id="${t.id}" aria-label="${esc(t.title)}">
      <p class="small muted">${esc(t.situation)}</p>
      <audio controls preload="none" data-auth-src="english-audio&id=${t.id}"></audio>
      <div class="lt-player" hidden><button type="button" class="btn lt-play">Play recording</button><span class="lt-bar" aria-hidden="true"><i></i></span><span class="lt-plays small muted" role="status">You can listen 2 times.</span></div>
      <ol class="lt-qs">${t.questions.map((q, qi) => `<li class="lt-q" data-a="${q.correct}"><p>${esc(q.q)}</p>${q.options.map((o, oi) => `<label class="check"><input type="radio" name="${t.id}-${qi}" value="${oi}"><span>${esc(o)}</span></label>`).join('')}</li>`).join('')}</ol>
      <p><button type="button" class="btn pri lt-check">Check my answers</button> <span class="lt-score" role="status"></span></p>
      <details class="lt-transcript"><summary>Show the transcript</summary>${t.lines.map(([who, text]) => `<p>${t.multi ? `<strong>${who === 'A' ? 'Speaker 1' : 'Speaker 2'}:</strong> ` : ''}${esc(text)}</p>`).join('')}</details>
    </section></details>`;
    $('s-lt').textContent = me.listening.length;
    $('lt-list').innerHTML = me.listening.filter(atLvl).map(box).join('');
    const s = document.createElement('script'); s.src = '/liuk/listening.js'; document.body.append(s);
  }

  function openTask(id, attempt) {
    task = me.speaking.find((t) => t.id === id);
    $('sp-level').textContent = `${task.level} speaking task`;
    $('sp-h').textContent = task.title;
    $('sp-prompt').textContent = task.prompt;
    $('sp-points').innerHTML = task.points.map((p) => `<li>${esc(p)}</li>`).join('');
    $('sp-aim').textContent = `Aim to speak for about ${task.seconds / 60} minute${task.seconds > 60 ? 's' : ''}. Recording stops on its own after 2½ minutes. Attempts left: ${left()}.`;
    $('sp-result').innerHTML = attempt ? feedbackHtml(task, attempt) : '';
    $('sp-status').textContent = '';
    $('sp-start').disabled = !left(); $('sp-start').hidden = false; $('sp-stop').hidden = true; $('sp-time').textContent = '0:00';
    if (!left()) $('sp-status').textContent = 'You have used all your speaking feedback attempts.';
    show('speak'); $('sp-h').focus();
  }

  async function start() {
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { $('sp-status').textContent = 'Your browser cannot record audio. Please try Chrome, Edge, Firefox or Safari.'; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { $('sp-status').textContent = 'We need permission to use your microphone. Allow it in your browser and try again.'; return; }
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m));
    rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); upload(); };
    rec.start(1000); started = Date.now();
    $('sp-start').hidden = true; $('sp-stop').hidden = false; $('sp-result').innerHTML = '';
    $('sp-status').textContent = 'Recording… speak clearly, then press Stop.';
    timer = setInterval(() => {
      const s = (Date.now() - started) / 1000;
      $('sp-time').textContent = mmss(s);
      if (s >= MAX_SEC) stop();
    }, 250);
  }

  function stop() { clearInterval(timer); if (rec?.state === 'recording') rec.stop(); $('sp-stop').hidden = true; }

  async function upload() {
    const secs = (Date.now() - started) / 1000;
    if (secs < 5) { $('sp-status').textContent = 'That was very short. Please record a longer answer.'; $('sp-start').hidden = false; return; }
    const type = (rec.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(chunks, { type });
    $('sp-status').textContent = 'Listening to your answer and writing feedback. This takes about 15 seconds…';
    try {
      const r = await fetch(`/api/liuk?a=english-speak&task=${task.id}`, { method: 'POST', headers: { ...(await S.authHeaders()), 'content-type': type }, body: blob });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(j.error || 'Something went wrong. Please try again.'); e.code = j.code; throw e; }
      me.speakingUsed = j.speakingUsed; me.attempts.unshift(j);
      $('sp-result').innerHTML = feedbackHtml(task, j);
      $('sp-status').textContent = `Feedback ready. Attempts left: ${left()}.`;
      window.bsTrack?.('speaking_feedback', task.id);
    } catch (e) {
      if (e.code === 'signin') { location.replace('/liuk/login'); return; }
      $('sp-status').textContent = e.message;
    }
    $('sp-start').hidden = false; $('sp-start').disabled = !left(); $('sp-start').textContent = 'Record again';
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('.sp-task'); if (t) return openTask(t.dataset.id);
    const o = e.target.closest('.sp-old'); if (o) { const a = me.attempts.find((x) => x.id === o.dataset.att); return openTask(a.task_id, a); }
  });
  $('sp-start').addEventListener('click', start);
  $('sp-stop').addEventListener('click', stop);
  $('sp-back').addEventListener('click', () => { if (rec?.state === 'recording') return; home(); show('home'); });
  $('signout')?.addEventListener('click', async () => { await S.signOut(); location.href = '/'; });

  S.api('english-me').then((m) => {
    me = m;
    $('who').textContent = `Signed in as ${me.email}. Access until ${new Date(me.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    if (me.liuk) $('nav-liuk').hidden = false;
    if (me.seru) $('nav-seru').hidden = false;
    $('lvl').value = lvl;
    $('lvl').addEventListener('change', () => { lvl = $('lvl').value; try { localStorage.setItem('liuk.englvl', lvl); } catch { /* private mode */ } home(); listening(); });
    home(); listening(); show('home');
  }).catch(fail);
})();
