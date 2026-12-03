#!/usr/bin/env node
// Builds the social share images (1200x630 PNG) in public/og/ and adds the og:image and
// large Twitter card tags to each public page. Renders with the local Google Chrome, so
// run it on a Mac after changing a page title, then commit the PNGs (Vercel builds do
// not run it). Re-running is safe: tags are replaced, not duplicated.
// Usage: node scripts/build-og.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TOPICS } from './liuk-topics.mjs';
import { ENGLISH_PAGES, ENGLISH_HUB } from './liuk-english.mjs';
import { isLiukPath, publicUrl, LIUK, LIUK_NAME, LIUK_MARK } from './liuk-domain.mjs';

const SITE = 'https://bytespire.store';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const pub = new URL('../public/', import.meta.url).pathname;
export const ogName = (path) => (path === '/' ? 'home' : path.replace(/^\//, '').replace(/\//g, '--'));

const LIUK_CHIPS = ['24 questions', '45 minutes', 'Pass mark 18'];
const chapter = (slug, name) => ({
  path: `/life-in-the-uk-test/${slug}`, eyebrow: 'Life in the UK test · Chapter guide', title: name,
  sub: 'What this chapter covers, with a free quiz to check what you know.', chips: LIUK_CHIPS, art: 'bars',
});

// One image per public page. Pages listed under `uses` share another page's image.
const IMAGES = [
  { path: '/', eyebrow: 'Life in the UK · Fitness Age', title: 'Online practice tests and assessments', sub: 'Life in the UK test practice and a Fitness Age report. One clear price, no subscriptions.', chips: ['UK company', 'One-off prices', 'No subscriptions'], art: 'home', uses: ['/about'] },
  { path: '/life-in-the-uk-test', eyebrow: 'Life in the UK test practice', title: 'Prepare to pass your Life in the UK test first time', sub: 'Try a full free mock. Then 10 timed mocks and explanations for £6.99 once.', chips: LIUK_CHIPS, art: 'score' },
  { path: '/life-in-the-uk-test/free-practice-test', eyebrow: 'Free · No sign-up', title: 'Free Life in the UK practice test', sub: 'A full-length mock with a timer. See your score and weakest topics instantly.', chips: LIUK_CHIPS, art: 'score' },
  { path: '/life-in-the-uk-test/format-and-pass-mark', eyebrow: 'Life in the UK test · Guide', title: 'Test format, pass mark and cost', sub: 'How the test works, what it costs and what to bring on the day.', chips: LIUK_CHIPS, art: 'bars' },
  { path: '/life-in-the-uk-test/how-to-pass', eyebrow: 'Life in the UK test · Guide', title: 'How to pass the Life in the UK test', sub: 'A simple study plan, the topics people miss, and how to use mock tests.', chips: LIUK_CHIPS, art: 'bars' },
  { path: '/life-in-the-uk-test/how-we-write-questions', eyebrow: 'Life in the UK test · Guide', title: 'How we write our questions', sub: 'Every question is checked against official public sources before it goes live.', chips: ['Two sources each', 'Blind-checked', 'Report a mistake'], art: 'bars' },
  chapter('values-and-principles', 'Values and principles of the UK'),
  chapter('what-is-the-uk', 'What is the UK'),
  chapter('history', 'A long and illustrious history'),
  chapter('modern-society', 'A modern, thriving society'),
  chapter('government-and-law', 'The UK government, the law and your role'),
  { path: '/life-in-the-uk-test/questions', eyebrow: 'Life in the UK test · Free questions', title: 'Practice questions by topic', sub: 'Free questions with answers and plain-English explanations, checked against official sources.', chips: LIUK_CHIPS, art: 'bars' },
  { path: ENGLISH_HUB, eyebrow: 'English for ILR and citizenship', title: 'Which English test do I need?', sub: 'B1 and B2 explained, the approved speaking and listening tests compared, exemptions and validity.', chips: ['B1 citizenship', 'B2 ILR from Mar 2027', 'Speaking & listening'], art: 'bars' },
  { path: `${ENGLISH_HUB}/listening-practice`, eyebrow: 'Free · English for ILR and citizenship', title: 'B1 and B2 listening practice', sub: 'Everyday UK conversations and announcements, with questions and transcripts.', chips: ['B1', 'B2', 'Free'], art: 'bars' },
  ...ENGLISH_PAGES.map((e) => ({ path: `${ENGLISH_HUB}/${e.slug}`, eyebrow: 'English for ILR and citizenship', title: e.name, sub: 'What happens in the test, the level you need, and how to prepare.', chips: ['B1 citizenship', 'B2 ILR from Mar 2027', 'Speaking & listening'], art: 'bars' })),
  ...TOPICS.map((t) => ({ path: `/life-in-the-uk-test/questions/${t.slug}`, eyebrow: 'Life in the UK test · Free questions', title: t.name.replace(/:.*$/, ''), sub: '10 free practice questions with answers and plain-English explanations.', chips: LIUK_CHIPS, art: 'bars' })),
  { path: '/fitness-age', eyebrow: 'Free in about 5 minutes', title: 'What is your fitness age?', sub: 'Answer a few questions for your estimated fitness age. Full report £3.99 once.', chips: ['Free headline result', 'Full report £3.99', 'No subscription'], art: 'gauge' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOGO = '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#ffd84a"/><path d="M9 22h4V14H9zm5 0h4V9h-4zm5 0h4v-5h-4z" fill="#101418"/></svg>';

const ART = {
  score: `<div class="card">
    <div class="k">Practice test result</div>
    <div class="big">21<span>/24</span></div>
    <div class="pass">Passed · pass mark 18</div>
    ${[['Values', 92], ['History', 78], ['Society', 85], ['Government', 64]].map(([n, v]) => `<div class="bar"><span>${n}</span><i><b style="width:${v}%"></b></i></div>`).join('')}
  </div>`,
  gauge: `<div class="card center">
    <div class="k">Your estimated fitness age</div>
    <svg class="ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="#2a323b" stroke-width="12" fill="none"/><circle cx="60" cy="60" r="50" stroke="#ffd84a" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="230 400" transform="rotate(-90 60 60)"/></svg>
    <div class="big ringnum">34</div>
    <div class="pass">7 years younger than you are</div>
  </div>`,
  bars: `<svg class="mark" viewBox="0 0 32 32"><path d="M9 22h4V14H9zm5 0h4V9h-4zm5 0h4v-5h-4z" fill="#ffd84a"/></svg>`,
  home: `<div class="stack">
    <div class="card mini"><div class="k">Life in the UK</div><div class="mid">21/24</div><div class="pass">Practice test passed</div></div>
    <div class="card mini"><div class="k">Fitness Age</div><div class="mid">34</div><div class="pass">Estimated fitness age</div></div>
  </div>`,
};

const LIUK_LOGO = `<svg viewBox="0 0 32 32">${LIUK_MARK}</svg>`;
const html = (im) => isLiukPath(im.path) ? baseHtml(im)
  .replace(LOGO, LIUK_LOGO)
  .replace('rgba(255,216,74,.16),rgba(255,216,74,0)', 'rgba(59,108,245,.22),rgba(59,108,245,0)')
  .replace('.eyebrow{margin-top:auto;align-self:flex-start;background:#ffd84a;color:#101418', '.eyebrow{margin-top:auto;align-self:flex-start;background:#3b6cf5;color:#fff')
  .replace('.bar b{display:block;height:100%;background:#ffd84a', '.bar b{display:block;height:100%;background:#6b9bff')
  .replace('fill="#ffd84a"/></svg>', 'fill="#6b9bff"/></svg>') : baseHtml(im);
const baseHtml = (im) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:#101418;color:#eef1f4;font-family:Manrope,system-ui,sans-serif;position:relative}
body:before{content:"";position:absolute;right:-180px;top:-220px;width:720px;height:720px;border-radius:50%;background:radial-gradient(circle,rgba(255,216,74,.16),rgba(255,216,74,0) 65%)}
.main{position:absolute;left:72px;top:64px;bottom:64px;width:${im.art === 'bars' ? 820 : 690}px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font-weight:800;font-size:30px;letter-spacing:-.01em}.brand svg{width:48px;height:48px}
.eyebrow{margin-top:auto;align-self:flex-start;background:#ffd84a;color:#101418;font-weight:800;font-size:20px;padding:7px 16px;border-radius:999px}
h1{margin:22px 0 0;font-size:${im.title.length > 38 ? 56 : 64}px;line-height:1.06;font-weight:800;letter-spacing:-.025em}
p{margin:20px 0 0;font-size:26px;line-height:1.4;color:#a9b3be;font-weight:500}
.chips{display:flex;gap:12px;margin-top:30px}.chips span{border:2px solid #2a323b;border-radius:999px;padding:8px 18px;font-size:20px;font-weight:700;color:#eef1f4}
.art{position:absolute;right:72px;top:0;bottom:0;display:flex;align-items:center}
.card{width:340px;background:#181e24;border:2px solid #2a323b;border-radius:24px;padding:30px;box-shadow:0 30px 60px rgba(0,0,0,.35)}
.card.center{text-align:center;position:relative}
.k{font-size:18px;color:#a9b3be;font-weight:700}
.big{font-size:84px;font-weight:800;letter-spacing:-.03em;line-height:1.1;margin-top:6px}.big span{font-size:40px;color:#a9b3be}
.mid{font-size:56px;font-weight:800;letter-spacing:-.03em;line-height:1.15}
.pass{display:inline-block;margin:10px 0 18px;color:#ffd84a;font-weight:800;font-size:18px}
.bar{display:flex;align-items:center;gap:12px;font-size:16px;font-weight:700;color:#a9b3be;margin-top:10px}.bar span{width:100px}
.bar i{flex:1;height:10px;background:#2a323b;border-radius:5px;overflow:hidden}.bar b{display:block;height:100%;background:#ffd84a;border-radius:5px}
.ring{width:200px;height:200px;margin:18px auto 0;display:block}.ringnum{position:absolute;left:0;right:0;top:128px}
.stack{display:flex;flex-direction:column;gap:22px}.mini{width:320px;padding:24px 28px}.mini .pass{margin-bottom:0}
.mark{width:260px;height:260px;opacity:.95}
</style></head><body>
<div class="main">
  <div class="brand">${LOGO}${isLiukPath(im.path) ? LIUK_NAME : 'Bytespire'}</div>
  <div class="eyebrow">${esc(im.eyebrow)}</div>
  <h1>${esc(im.title)}</h1>
  <p>${esc(im.sub)}</p>
  <div class="chips">${im.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
</div>
<div class="art">${ART[im.art]}</div>
</body></html>`;

// Render.
const tmp = join(tmpdir(), 'bytespire-og');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(join(pub, 'og'), { recursive: true });
for (const im of IMAGES) {
  const src = join(tmp, `${ogName(im.path)}.html`);
  writeFileSync(src, html(im));
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=1200,630', '--virtual-time-budget=4000', `--screenshot=${join(pub, 'og', `${ogName(im.path)}.png`)}`, `file://${src}`], { stdio: 'ignore' });
}
// Life in UK Ready app icons (full-bleed square: iOS and Android round the corners themselves).
for (const size of [180, 192, 512]) {
  const src = join(tmp, `icon-${size}.html`);
  writeFileSync(src, `<html><body style="margin:0"><svg width="${size}" height="${size}" viewBox="0 0 32 32">${LIUK_MARK.replace('rx="8"', 'rx="0"')}</svg></body></html>`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${size},${size}`,
    `--screenshot=${join(pub, 'liuk', size === 180 ? 'apple-touch-icon.png' : `icon-${size}.png`)}`, `file://${src}`], { stdio: 'ignore' });
}
rmSync(tmp, { recursive: true, force: true });

// Tag every page. npm run build:pages runs this after regenerating pages, so tags survive.
const fileFor = (path) => join(pub, path === '/' ? 'bytespire-home.html' : `${path.slice(1)}.html`);
const tags = (im, path, page) => {
  const url = publicUrl(path), liuk = isLiukPath(path);
  const title = page.match(/<meta property="og:title" content="([^"]*)"/)?.[1] || page.match(/<title>([^<]*)<\/title>/)[1];
  const desc = page.match(/<meta property="og:description" content="([^"]*)"/)?.[1] || page.match(/<meta name="description" content="([^"]*)"/)[1];
  const type = page.match(/<meta property="og:type" content="([^"]*)"/)?.[1] || 'website';
  return [
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${liuk ? LIUK_NAME : 'Bytespire'}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${liuk ? LIUK : SITE}/og/${ogName(im.path)}.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(im.title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join('\n');
};
let tagged = 0;
for (const im of IMAGES) {
  for (const path of [im.path, ...(im.uses || [])]) {
    const f = fileFor(path);
    let page = readFileSync(f, 'utf8');
    const block = tags(im, path, page);
    page = page.replace(/<meta (property="og:[^"]+"|name="twitter:[^"]+") content="[^"]*">\n/g, '');
    page = page.replace(/(<link rel="canonical"[^>]*>\n)/, `$1${block}\n`);
    if (!page.includes(block)) throw new Error(`No canonical link to anchor tags in ${f}`);
    writeFileSync(f, page);
    tagged++;
  }
}
console.log(`Rendered ${IMAGES.length} images to public/og/, tagged ${tagged} pages.`);
