// Light/dark switch in the site header. Light is the default; a dark choice is remembered
// on this device (the inline script in each page's head applies it before paint).
(() => {
  const root = document.documentElement, wrap = document.querySelector('header.top .wrap');
  if (!wrap) return;
  const MOON = '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>';
  const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'theme-btn';
  const paint = () => {
    const dark = root.dataset.theme === 'dark';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.title = btn.getAttribute('aria-label');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dark ? SUN : MOON}</svg>`;
  };
  btn.addEventListener('click', () => {
    const dark = root.dataset.theme !== 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    try { if (dark) localStorage.setItem('theme', 'dark'); else localStorage.removeItem('theme'); } catch {}
    paint();
    window.bsTrack?.('theme', dark ? 'dark' : 'light');
  });
  paint();
  wrap.querySelector('.brand')?.after(btn);
})();
