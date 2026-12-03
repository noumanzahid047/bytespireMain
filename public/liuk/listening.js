// Free listening tasks: answers are checked in the browser (these tasks are public), then the
// transcript is revealed so people can see what they missed.
(() => {
  for (const box of document.querySelectorAll('.lt')) {
    const btn = box.querySelector('.lt-check'), out = box.querySelector('.lt-score');
    btn.addEventListener('click', () => {
      const qs = [...box.querySelectorAll('.lt-q')];
      let right = 0, answered = 0;
      for (const q of qs) {
        const picked = q.querySelector('input:checked'), ok = Number(q.dataset.a);
        q.querySelectorAll('label').forEach((l, i) => l.classList.toggle('ok', i === ok));
        if (picked) { answered++; if (Number(picked.value) === ok) right++; else picked.closest('label').classList.add('no'); }
      }
      if (!answered) { out.textContent = 'Choose an answer for each question first.'; return; }
      out.textContent = `You got ${right} out of ${qs.length}.`;
      box.querySelector('.lt-transcript').open = true;
      box.querySelectorAll('input').forEach((i) => { i.disabled = true; });
      btn.hidden = true;
      window.bsTrack?.('quiz_finish', `listening-${box.id}`);
    });
  }
})();
