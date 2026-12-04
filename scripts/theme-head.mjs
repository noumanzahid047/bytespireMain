// Light theme by default for everyone; /theme.js adds a header switch and remembers a dark
// choice in localStorage. The inline script applies that choice before the CSS paints, so
// returning dark-mode users don't see a white flash. Idempotent.
const INLINE = `<script>try{if(localStorage.getItem('theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>`;
export function themeify(html) {
  if (html.includes('src="/theme.js"')) return html;
  return html
    .replace('<html lang="en-GB">', '<html lang="en-GB" data-theme="light">')
    .replace(/<link rel="stylesheet" href="\/?style\.css">/, (m) => `${INLINE}<script src="/theme.js" defer></script>\n${m}`);
}
