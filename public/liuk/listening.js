// Listening tasks (free page and buyers' page), run like a test: read the questions, then play the recording up to
// 2 times with no pausing or seeking, answering while you listen. Only one recording plays
// on the page at a time. Answers are checked in the browser (these tasks
// are public), then the transcript is revealed. Without JS the plain audio player remains.
(() => {
  const MAX = 2;
  const boxes = [...document.querySelectorAll('.lt')];
  let playing = null;
  const lockOthers = (on) => boxes.forEach((b) => { if (b !== playing) b.querySelector('.lt-play').disabled = on || b.dataset.done === '1'; });

  for (const box of boxes) {
    const audio = box.querySelector('audio'), player = box.querySelector('.lt-player');
    const play = box.querySelector('.lt-play'), bar = box.querySelector('.lt-bar i'), note = box.querySelector('.lt-plays');
    const btn = box.querySelector('.lt-check'), out = box.querySelector('.lt-score');
    const transcript = box.querySelector('.lt-transcript'), inputs = box.querySelectorAll('.lt-qs input');
    let plays = 0;
    audio.removeAttribute('controls'); audio.preload = 'none'; player.hidden = false;
    transcript.hidden = true;

    play.addEventListener('click', async () => {
      if (playing || plays >= MAX) return;
      plays++; playing = box;
      lockOthers(true); play.disabled = true;
      try {
        // Buyers' recordings are fetched with their sign-in (the page provides LiukAudio).
        if (audio.dataset.authSrc && !audio.src) { play.textContent = 'Loading…'; audio.src = await window.LiukAudio(audio.dataset.authSrc); }
        audio.currentTime = 0;
        play.textContent = 'Playing…'; note.textContent = `Listen ${plays} of ${MAX}. You can answer while you listen.`;
        await audio.play();
      } catch { plays--; done(); note.textContent = 'The recording could not play. Please try again.'; }
    });
    // No seeking: jump back if someone scrubs with media keys or the OS media panel.
    let last = 0;
    audio.addEventListener('timeupdate', () => {
      if (audio.currentTime - last > 1.5) audio.currentTime = last; else last = audio.currentTime;
      bar.style.width = `${(audio.currentTime / (audio.duration || 1)) * 100}%`;
    });
    audio.addEventListener('pause', () => { if (playing === box && !audio.ended) audio.play().catch(() => {}); });
    const done = () => {
      playing = null; last = 0; lockOthers(false);
      const left = MAX - plays;
      play.disabled = left <= 0; play.textContent = left > 0 ? 'Play again' : 'No listens left';
      note.textContent = left > 0 ? `You can listen ${left} more time.` : 'You have used both listens.';
    };
    audio.addEventListener('ended', () => { bar.style.width = '100%'; done(); });

    btn.addEventListener('click', () => {
      if (playing === box) { out.textContent = 'Check your answers when the recording ends.'; return; }
      const qs = [...box.querySelectorAll('.lt-q')];
      if (!plays) { out.textContent = 'Play the recording first.'; return; }
      let right = 0, answered = 0;
      for (const q of qs) if (q.querySelector('input:checked')) answered++;
      if (answered < qs.length) { out.textContent = 'Choose an answer for each question first.'; return; }
      for (const q of qs) {
        const picked = q.querySelector('input:checked'), ok = Number(q.dataset.a);
        q.querySelectorAll('label').forEach((l, i) => l.classList.toggle('ok', i === ok));
        if (Number(picked.value) === ok) right++; else picked.closest('label').classList.add('no');
      }
      out.textContent = `You got ${right} out of ${qs.length}.`;
      transcript.hidden = false; transcript.open = true;
      inputs.forEach((i) => { i.disabled = true; }); btn.hidden = true;
      window.bsTrack?.('quiz_finish', `listening-${box.id}`);
    });
  }
})();
