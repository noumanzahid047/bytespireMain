#!/usr/bin/env node
// Builds the static guide pages (Life in the UK guides, chapter pages with free mini quizzes,
// how we write questions, about), plus sitemap.xml and llms.txt. Output is committed, so the
// HTML that search engines and AI assistants read is plain static text.
// Usage: node scripts/build-pages.mjs   (re-run after editing content here)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { LIUK_PLANS } from '../lib/liuk.js';
import { TOPICS, topicSamples } from './liuk-topics.mjs';
import { ENGLISH_PAGES, ENGLISH_HUB_PAGE, ENGLISH_HUB } from './liuk-english.mjs';
import { isLiukPath, liukify, bytespirify, publicUrl, LIUK, LIUK_NAME } from './liuk-domain.mjs';
import { themeify } from './theme-head.mjs';

const SITE = 'https://bytespire.store';
const UPDATED = '2026-12-03';
const UPDATED_TEXT = '3 December 2026';
const pub = new URL('../public/', import.meta.url).pathname;
const gbp = (pence) => `£${(pence / 100).toFixed(2)}`;
const SOLO = gbp(LIUK_PLANS.solo.amount), DUO = gbp(LIUK_PLANS.duo.amount), TOPUP = gbp(LIUK_PLANS.mocks10.amount);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const ORG = {
  '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Bytespire Ltd', url: SITE, logo: `${SITE}/favicon.svg`,
  contactPoint: { '@type': 'ContactPoint', email: 'info@bytespire.store', contactType: 'customer support' },
};
const HUB = { name: 'Life in the UK test practice', path: '/life-in-the-uk-test' };
const GOVUK = '<a href="https://www.gov.uk/life-in-the-uk-test">gov.uk/life-in-the-uk-test</a>';

const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#101418"/><path d="M9 22h4V14H9zm5 0h4V9h-4zm5 0h4v-5h-4z" fill="#ffd84a"/></svg>';

const CHAPTER_PAGES = [
  { slug: 'values-and-principles', chapter: 'values', name: 'Values and principles of the UK' },
  { slug: 'what-is-the-uk', chapter: 'what-is-uk', name: 'What is the UK' },
  { slug: 'history', chapter: 'history', name: 'A long and illustrious history' },
  { slug: 'modern-society', chapter: 'society', name: 'A modern, thriving society' },
  { slug: 'government-and-law', chapter: 'government', name: 'The UK government, the law and your role' },
];

const guideLinks = () => `<nav class="card guides" aria-labelledby="more-h"><h2 id="more-h">More Life in the UK guides</h2><ul>
  <li><a href="/life-in-the-uk-test/free-practice-test">Free Life in the UK practice test (24 questions)</a></li>
  <li><a href="/life-in-the-uk-test/format-and-pass-mark">Life in the UK test format, pass mark and cost</a></li>
  <li><a href="/life-in-the-uk-test/how-to-pass">How to pass the Life in the UK test</a></li>
  <li><a href="/life-in-the-uk-test/key-dates">Key dates: history timeline</a></li>
  <li><a href="/life-in-the-uk-test/kings-and-queens">Kings and queens in order</a></li>
  <li><a href="/life-in-the-uk-test/sport">Sport: events and famous sportspeople</a></li>
  <li><a href="/life-in-the-uk-test/hardest-questions">Hardest practice questions</a></li>
  <li><a href="/life-in-the-uk-test/how-hard-is-it">How hard is the test?</a></li>
  <li><a href="/life-in-the-uk-test/booking-and-cancelling">Booking, cancelling and refunds</a></li>
  <li><a href="/life-in-the-uk-test/what-to-bring">What to bring: ID rules for test day</a></li>
  <li><a href="/life-in-the-uk-test/results">Results and your reference number</a></li>
  <li><a href="/life-in-the-uk-test/exemptions">Who does not need the test</a></li>
  <li><a href="/life-in-the-uk-test/ilr-absence-calculator">ILR absence calculator (180-day rule)</a></li>
  <li><a href="/life-in-the-uk-test/citizenship-calculator">Citizenship absence and eligibility calculator</a></li>
  <li><a href="/life-in-the-uk-test/questions">Life in the UK test questions by topic</a></li>
  <li><a href="/life-in-the-uk-test/english">English test for ILR and citizenship (B1 and B2)</a></li>
  ${CHAPTER_PAGES.map((c) => `<li><a href="/life-in-the-uk-test/${c.slug}">${esc(c.name)}: guide and free quiz</a></li>`).join('\n  ')}
  <li><a href="/life-in-the-uk-test/how-we-write-questions">How we write our questions</a></li>
  <li><a href="/life-in-the-uk-test/why-life-in-uk-ready">Why Life in UK Ready: free vs paid</a></li>
  <li><a href="/life-in-the-uk-test/real-exam-questions">Are 'real' exam questions real?</a></li>
</ul></nav>`;

const cta = (heading = 'Ready for full timed mocks?') => `<div class="card y">
  <h2>${heading}</h2>
  <p>Full access is ${SOLO} once: ${LIUK_PLANS.solo.mocks} timed mock tests, unlimited topic practice, every answer explained and a weak-topics study sheet, for 12 months. Applying with a partner? Two separate accounts cost ${DUO}.</p>
  <div class="btns"><button type="button" class="btn pri" data-liuk-buy data-plan="solo">Get full access – ${SOLO}</button><button type="button" class="btn" data-liuk-buy data-plan="duo">For 2 people – ${DUO}</button></div>
  <p class="err buy-err" role="alert"></p>
  <p class="small muted">Or <a href="/life-in-the-uk-test/free-practice-test">take the free 24-question mock</a> first. One-off payment including VAT, no subscription.</p>
</div>`;

const faqHtml = (faqs) => `<section aria-labelledby="faq-h" class="faq"><h2 id="faq-h">Questions</h2>
${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('\n')}
</section>`;

function page({ path, title, desc, h1, crumbs = [], body, faqs = [], ld = [], quiz = null, isGuide = true, ogTitle, js = [] }) {
  const url = `${SITE}${path}`;
  const graph = [ORG];
  if (crumbs.length) {
    const items = [isLiukPath(path) ? { name: LIUK_NAME, path: HUB.path } : { name: 'Home', path: '/' }, ...crumbs.filter((c) => c !== HUB), { name: h1, path }];
    graph.push({ '@type': 'BreadcrumbList', itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: publicUrl(c.path) })) });
  }
  if (isGuide) graph.push({ '@type': 'Article', headline: h1, description: desc, dateModified: UPDATED, author: { '@id': `${SITE}/#org` }, publisher: { '@id': `${SITE}/#org` }, mainEntityOfPage: url });
  if (faqs.length) graph.push({ '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) });
  graph.push(...ld);
  if (title.length > 60) throw new Error(`Title too long (${title.length}): ${title}`);
  if (desc.length > 155) throw new Error(`Description too long (${desc.length}): ${path}`);
  const crumbNav = crumbs.length ? `<nav aria-label="Breadcrumb" class="small muted"><a href="${isLiukPath(path) ? HUB.path : '/'}">Home</a> › ${crumbs.filter((c) => !isLiukPath(path) || c !== HUB).map((c) => `<a href="${c.path}">${esc(c.name)}</a> › `).join('')}${esc(h1)}</nav>` : '';
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(ogTitle || h1)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/test.css">
<link rel="stylesheet" href="/liuk/liuk.css">
<script type="application/ld+json">
${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}
</script>
</head>
<body>
<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="Bytespire home">${LOGO}Bytespire</a>
  <nav aria-label="Main"><a href="/life-in-the-uk-test">Life in the UK test</a><a href="/life-in-the-uk-test/free-practice-test">Free practice test</a><a href="/life-in-the-uk-test#pricing">Pricing</a><a href="/liuk/login">Sign in</a></nav>
</div></header>

<main class="band"><article class="doc guide">
  ${crumbNav}
  <h1>${esc(h1)}</h1>
  ${isGuide ? `<p class="meta">Last updated ${UPDATED_TEXT} · By Bytespire · <a href="/life-in-the-uk-test/how-we-write-questions">How we write our questions</a></p>` : ''}
${body}
${faqs.length ? faqHtml(faqs) : ''}
</article></main>

<footer class="band"><div class="wrap">
  <p class="disclaimer"><strong>Bytespire is an independent practice resource. Not affiliated with or endorsed by the Home Office or the UK Government.</strong> Book the official test at ${GOVUK}. We do not give immigration advice.</p>
  <div class="cols">
    <div><a class="brand" href="/" style="color:var(--ink)">Bytespire</a><p class="small" style="margin-top:6px">Online assessments and practice tests. One-off prices, no subscriptions, 100% ad-free.</p></div>
    <div><strong style="color:var(--ink)">Life in the UK</strong><a href="/life-in-the-uk-test/free-practice-test">Free practice test</a><a href="/life-in-the-uk-test/ilr-absence-calculator">ILR absence calculator</a><a href="/life-in-the-uk-test/citizenship-calculator">Citizenship calculator</a><a href="/life-in-the-uk-test/seru-practice-test">SERU test (PHV drivers)</a><a href="/life-in-the-uk-test/format-and-pass-mark">Format and pass mark</a><a href="/life-in-the-uk-test/how-to-pass">How to pass</a><a href="/life-in-the-uk-test/questions">Questions by topic</a><a href="/life-in-the-uk-test/english">English test (B1/B2)</a><a href="/life-in-the-uk-test/how-we-write-questions">How we write questions</a></div>
    <div><strong style="color:var(--ink)">Company</strong><a href="/about">About Bytespire</a><a href="/terms">Terms &amp; conditions</a><a href="/privacy">Privacy policy</a><a href="/refunds">Refund policy</a></div>
  </div>
  <p class="legal">Bytespire is a trading name of Bytespire Ltd, registered in England and Wales, company number 17453521. Registered office: Office 21156, 182–184 High Street North, London E6 2JA. VAT number GB 532 2910 17. © 2026 Bytespire Ltd.</p>
</div></footer>
${quiz ? '<script src="/liuk/quiz.js" defer></script>\n<script src="/liuk/chapter.js" defer></script>\n' : ''}${js.map((f) => `<script src="${f}" defer></script>\n`).join('')}<script src="/liuk/buy.js" defer></script>
<script src="/track.js" defer></script>
</body>
</html>
`;
}

// ---------- chapter pages ----------
const CHAPTER_CONTENT = {
  values: {
    title: 'Life in the UK Test: Values and Principles + Free Quiz',
    desc: 'What the values and principles part of the Life in the UK test covers, how questions are asked, revision tips and a free 10-question quiz.',
    intro: `<p class="lead">This part of the Life in the UK test is about the values that British society is built on, and the responsibilities and freedoms that come with living here. It is the shortest topic to learn, which makes it some of the easiest marks in the test if you know it well.</p>`,
    sections: `
<h2>What does the values and principles chapter cover?</h2>
<ul>
  <li><strong>The fundamental principles of British life:</strong> democracy, the rule of law, individual liberty, tolerance of those with different faiths and beliefs, and taking part in community life.</li>
  <li><strong>Responsibilities</strong> that everyone living in the UK is expected to accept, such as obeying the law, respecting the rights of others, treating people fairly, looking after yourself and your family, and looking after your local area and the environment.</li>
  <li><strong>Freedoms</strong> the UK offers in return, such as freedom of belief and religion, freedom of speech, freedom from unfair discrimination, the right to a fair trial and the right to take part in electing a government.</li>
  <li><strong>Becoming a citizen or permanent resident:</strong> what the citizenship ceremony involves, including the oath or affirmation of allegiance and the pledge.</li>
</ul>
<h2>What kind of questions come up?</h2>
<p>Expect true-or-false statements ("Is tolerance of different faiths one of the fundamental principles of British life?") and "choose TWO" questions that list two real responsibilities next to two plausible-sounding but wrong ones. The wrong options are often things that sound reasonable but are not on the list, so learn the lists exactly rather than relying on common sense.</p>
<h2>How to revise it</h2>
<ul>
  <li>Learn the five fundamental principles as a set. Saying them out loud in the same order each time helps.</li>
  <li>Keep responsibilities (what you must do) and freedoms (what you are entitled to) in two separate lists, because questions often mix them.</li>
  <li>Use the official handbook as your main source, then test yourself until you get every question in this chapter right.</li>
</ul>`,
    faqs: [
      ['What are the fundamental principles of British life?', 'They are democracy, the rule of law, individual liberty, tolerance of those with different faiths and beliefs, and participation in community life.'],
      ['Is common sense enough for the values questions?', 'Not always. Some wrong options sound reasonable, so it is safer to learn the exact lists of principles, responsibilities and freedoms.'],
    ],
  },
  'what-is-uk': {
    title: 'What is the UK? Life in the UK Test Guide + Free Quiz',
    desc: 'The difference between the UK, Great Britain and the British Isles, the Crown dependencies and more, with a free 10-question Life in the UK quiz.',
    intro: `<p class="lead">The UK is made up of four countries: England, Scotland, Wales and Northern Ireland. Great Britain means England, Scotland and Wales only. This short topic tests whether you know those differences, plus a few facts about the places linked to the UK.</p>`,
    sections: `
<h2>What does the "What is the UK" chapter cover?</h2>
<ul>
  <li><strong>The four countries</strong> of the United Kingdom and which of them form Great Britain.</li>
  <li><strong>The British Isles</strong>, the wider group of islands that also includes the island of Ireland.</li>
  <li><strong>The Crown dependencies</strong> (the Channel Islands and the Isle of Man), which have their own governments and are not part of the UK.</li>
  <li><strong>British overseas territories</strong>, such as the Falkland Islands and Gibraltar, which are linked to the UK but are not part of it.</li>
  <li><strong>The Union Flag</strong>, which combines the crosses of St George, St Andrew and St Patrick. Wales is not represented on it.</li>
</ul>
<h2>Quick comparison</h2>
<table class="cmp">
  <thead><tr><th scope="col">Name</th><th scope="col">What it includes</th></tr></thead>
  <tbody>
    <tr><th scope="row">United Kingdom</th><td>England, Scotland, Wales and Northern Ireland</td></tr>
    <tr><th scope="row">Great Britain</th><td>England, Scotland and Wales</td></tr>
    <tr><th scope="row">Crown dependencies</th><td>The Channel Islands and the Isle of Man: linked to the UK, not part of it</td></tr>
  </tbody>
</table>
<h2>How to revise it</h2>
<ul>
  <li>Draw a quick map from memory and label the four countries and their capital cities.</li>
  <li>Watch for questions that swap "United Kingdom" and "Great Britain". The difference is Northern Ireland.</li>
  <li>This chapter is short, so aim to get every question on it right.</li>
</ul>`,
    faqs: [
      ['Is Northern Ireland part of Great Britain?', 'No. Great Britain is England, Scotland and Wales. Northern Ireland is part of the United Kingdom but not of Great Britain.'],
      ['Are the Channel Islands part of the UK?', 'No. The Channel Islands and the Isle of Man are Crown dependencies with their own governments. They are closely linked to the UK but are not part of it.'],
    ],
  },
  history: {
    title: 'Life in the UK Test History: Key Dates + Free Quiz',
    desc: 'History is the biggest part of the Life in the UK test. Key periods and dates, revision tips and a free 10-question history quiz.',
    intro: `<p class="lead">History is the largest part of the Life in the UK test and the one most people find hardest. It runs from the Stone Age to the late 20th century, and questions often ask about dates, monarchs, battles, inventors and writers.</p>`,
    sections: `
<h2>What does the history chapter cover?</h2>
<ul>
  <li><strong>Early Britain:</strong> the Stone Age, the Bronze Age and Iron Age, the Romans, the Anglo-Saxons and the Vikings.</li>
  <li><strong>The Middle Ages:</strong> the Norman Conquest, the Magna Carta, the development of Parliament and wars in Britain and France.</li>
  <li><strong>The Tudors and Stuarts:</strong> the Reformation, Elizabeth I, the Civil War, the Restoration and the Glorious Revolution.</li>
  <li><strong>A global power:</strong> the union of the countries, the Enlightenment, the Industrial Revolution, the Victorian age and the British Empire.</li>
  <li><strong>The 20th century:</strong> the First and Second World Wars, the welfare state, and social change after 1945.</li>
</ul>
<h2>Some dates worth knowing</h2>
<table class="cmp">
  <thead><tr><th scope="col">Year</th><th scope="col">Event</th></tr></thead>
  <tbody>
    <tr><th scope="row">1066</th><td>The Norman Conquest, after the Battle of Hastings</td></tr>
    <tr><th scope="row">1215</th><td>King John agrees to the Magna Carta</td></tr>
    <tr><th scope="row">1588</th><td>The Spanish Armada is defeated</td></tr>
    <tr><th scope="row">1688</th><td>The Glorious Revolution: William and Mary take the throne</td></tr>
    <tr><th scope="row">1707</th><td>The Act of Union creates the Kingdom of Great Britain</td></tr>
    <tr><th scope="row">1918 and 1928</th><td>Women over 30 get the vote, then women get the vote at 21, the same as men</td></tr>
  </tbody>
</table>
<h2>How to revise it</h2>
<ul>
  <li>Build one timeline on a single sheet of paper and add to it as you read. Seeing the order of events makes dates far easier to remember.</li>
  <li>Group people by type (monarchs, scientists, writers, campaigners) and learn one fact about each.</li>
  <li>Test yourself little and often. History has the most facts, so it benefits most from repeated practice.</li>
</ul>`,
    faqs: [
      ['Why is history the hardest part of the Life in the UK test?', 'It covers thousands of years and a lot of dates, names and events, and it makes up the biggest share of the material. A timeline and regular practice make it much easier.'],
      ['Do I need to memorise every date?', 'You cannot predict which facts will come up, so aim to know the main dates and the order of events. Practising questions shows you which periods you keep getting wrong.'],
    ],
  },
  society: {
    title: 'Life in the UK Test: Modern Society Guide + Free Quiz',
    desc: 'Festivals, sport, the arts, religion and places in the UK: what the modern society part of the Life in the UK test covers, plus a free quiz.',
    intro: `<p class="lead">This part of the Life in the UK test covers everyday life in the UK today: its geography, religions, festivals, sport, arts and leisure. It has many separate facts, so steady practice pays off.</p>`,
    sections: `
<h2>What does the modern society chapter cover?</h2>
<ul>
  <li><strong>Places:</strong> the capital cities (London, Edinburgh, Cardiff and Belfast) and well-known landmarks.</li>
  <li><strong>Religion and customs:</strong> the main faiths in the UK, patron saints' days and the main religious and other festivals.</li>
  <li><strong>Sport:</strong> famous sports, events and sportspeople.</li>
  <li><strong>Arts and culture:</strong> music, theatre, art, architecture, literature, poetry and film.</li>
  <li><strong>Leisure:</strong> gardening, food, shopping, places of interest and other pastimes.</li>
</ul>
<h2>Patron saints' days</h2>
<table class="cmp">
  <thead><tr><th scope="col">Country</th><th scope="col">Patron saint</th><th scope="col">Day</th></tr></thead>
  <tbody>
    <tr><th scope="row">Wales</th><td>St David</td><td>1 March</td></tr>
    <tr><th scope="row">Northern Ireland</th><td>St Patrick</td><td>17 March</td></tr>
    <tr><th scope="row">England</th><td>St George</td><td>23 April</td></tr>
    <tr><th scope="row">Scotland</th><td>St Andrew</td><td>30 November</td></tr>
  </tbody>
</table>
<h2>How to revise it</h2>
<ul>
  <li>Make short lists by theme (festivals, sports events, writers, composers) rather than reading straight through.</li>
  <li>Learn the dates of the fixed festivals and saints' days as a calendar.</li>
  <li>Link names to one thing they are known for. Questions usually ask which person did what.</li>
</ul>`,
    faqs: [
      ['What are the capital cities of the UK countries?', 'London (England), Edinburgh (Scotland), Cardiff (Wales) and Belfast (Northern Ireland).'],
      ['When are the patron saints’ days?', 'St David’s Day is 1 March, St Patrick’s Day is 17 March, St George’s Day is 23 April and St Andrew’s Day is 30 November.'],
    ],
  },
  government: {
    title: 'Life in the UK Test: Government and Law + Free Quiz',
    desc: 'Parliament, elections, the courts and your role as a resident: what the government and law part of the Life in the UK test covers, plus a free quiz.',
    intro: `<p class="lead">This part of the Life in the UK test explains how the UK is governed, how the law and courts work, and what is expected of you as a resident. It is a large topic with lots of specific terms, but it is very logical once you see how the parts fit together.</p>`,
    sections: `
<h2>What does the government and law chapter cover?</h2>
<ul>
  <li><strong>The British constitution</strong>, which is not written down in a single document, and the UK's constitutional monarchy.</li>
  <li><strong>Parliament:</strong> the House of Commons and the House of Lords, elections, the Prime Minister, the Cabinet and the opposition.</li>
  <li><strong>Devolved government</strong> in Scotland, Wales and Northern Ireland, and local government.</li>
  <li><strong>The UK and the world:</strong> international bodies the UK belongs to, such as the Commonwealth and the United Nations.</li>
  <li><strong>The law and the courts:</strong> criminal and civil law, the police, and the different courts.</li>
  <li><strong>Your role:</strong> voting, jury service, paying tax and National Insurance, driving, and helping in your community.</li>
</ul>
<h2>How to revise it</h2>
<ul>
  <li>Draw a simple diagram: monarch, Parliament (Commons and Lords), government, devolved governments, courts. Many questions test who does what.</li>
  <li>Keep a list of numbers and ages, such as the voting age of 18 for UK Parliament elections. These are easy to mix up under time pressure.</li>
  <li>Learn the differences between Scotland, Wales and Northern Ireland, for example their parliaments and how their legal systems differ.</li>
</ul>`,
    faqs: [
      ['What are the two Houses of Parliament?', 'The House of Commons, whose members are elected, and the House of Lords, whose members are not elected by the public.'],
      ['How old do you have to be to vote in a UK general election?', 'You must be 18 or over to vote in elections to the UK Parliament.'],
    ],
  },
};

const relatedTopics = (c) => {
  const ts = TOPICS.filter((t) => t.chapter === c.slug);
  return ts.length ? `<div class="card"><h2>Practice questions with answers</h2><ul class="ticks">
${ts.map((t) => `  <li><a href="/life-in-the-uk-test/questions/${t.slug}">${esc(t.name)}</a></li>`).join('\n')}
</ul></div>` : '';
};

function chapterPage(c) {
  const k = CHAPTER_CONTENT[c.chapter];
  const path = `/life-in-the-uk-test/${c.slug}`;
  const body = `${k.intro}
<section class="card" id="quiz-box" data-chapter="${c.chapter}" aria-labelledby="quiz-h">
  <h2 id="quiz-h">Free quiz: ${esc(c.name)}</h2>
  <div id="quiz-intro"><p>Test yourself with up to 10 questions from this chapter. No timer and no account needed. You will see your score straight away.</p>
  <button type="button" class="btn pri" id="quiz-start">Start the free quiz</button><p class="err" id="quiz-err" role="alert"></p></div>
  <div id="quiz-run" hidden></div>
  <div id="quiz-res" hidden><p class="score"><span class="big" id="quiz-score"></span></p><p id="quiz-msg"></p><p><button type="button" class="btn" id="quiz-again">Try again</button></p></div>
</section>
${k.sections}
${relatedTopics(c)}
${cta()}
${guideLinks()}`;
  return page({
    path, title: k.title, desc: k.desc, h1: `Life in the UK test: ${c.name}`, crumbs: [HUB], body, faqs: k.faqs, quiz: true,
    ld: [{ '@type': 'Quiz', name: `${c.name}: free Life in the UK practice quiz`, educationalLevel: 'Adult', isAccessibleForFree: true, about: { '@type': 'Thing', name: 'Life in the UK test' }, provider: { '@id': `${SITE}/#org` } }],
  });
}

// ---------- guides ----------
const formatPage = () => page({
  path: '/life-in-the-uk-test/format-and-pass-mark',
  title: 'Life in the UK Test Format, Pass Mark and Cost (2026)',
  desc: 'The Life in the UK test has 24 questions in 45 minutes and you need 18 to pass. Cost, booking, ID, results and retakes explained.',
  h1: 'Life in the UK test format, pass mark and cost',
  crumbs: [HUB],
  body: `<p class="lead">The Life in the UK test has 24 questions and you have 45 minutes to answer them. You need 18 correct answers (75%) to pass. It costs £50 each time you take it, and you book it online on GOV.UK at least 3 days in advance.</p>
<table class="cmp">
  <thead><tr><th scope="col">Fact</th><th scope="col">Detail</th></tr></thead>
  <tbody>
    <tr><th scope="row">Questions</th><td>24</td></tr>
    <tr><th scope="row">Time</th><td>45 minutes</td></tr>
    <tr><th scope="row">Pass mark</th><td>75%, which is 18 correct answers</td></tr>
    <tr><th scope="row">Fee</th><td>£50 per attempt</td></tr>
    <tr><th scope="row">Booking</th><td>Online on GOV.UK, at least 3 days before the test</td></tr>
    <tr><th scope="row">Where</th><td>One of over 30 test centres in the UK, chosen when you book</td></tr>
    <tr><th scope="row">Retakes</th><td>As many times as you need, paying each time</td></tr>
  </tbody>
</table>
<p class="small muted">Source: <a href="https://www.gov.uk/life-in-the-uk-test">GOV.UK, Life in the UK Test</a>. Always check GOV.UK for the latest rules before you book.</p>

<h2>How many questions are in the Life in the UK test?</h2>
<p>There are 24 questions, and you have 45 minutes to answer all of them. That is almost two minutes per question, so most people have time to go back and check their answers.</p>

<h2>What is the pass mark?</h2>
<p>You need to score 75% or more, which means at least 18 correct answers out of 24. You can get up to 6 questions wrong and still pass.</p>

<h2>What do the questions look like?</h2>
<p>Each question asks you to pick one correct answer from four options, to decide whether a statement is true or false, or to pick the two correct answers from four. Read each question carefully: if it asks for two answers, you need both right to get the mark.</p>

<h2>What is the test based on?</h2>
<p>GOV.UK says you will only be tested on information in the official handbook, <em>Life in the United Kingdom: A Guide for New Residents</em>, which you can buy as a book, eBook or audio from the official shop. We recommend reading it. Practice tests like ours help you check what you remember and find your weak topics, but they are not a replacement for the handbook.</p>

<h2>How do I book, and what ID do I need?</h2>
<p>You book online on GOV.UK with an email address, a debit or credit card and an accepted form of ID. The name on your booking must match your ID exactly. On the day, bring the same original ID you used to book; your photo will be taken. If you bring the wrong ID or refuse the photo, you cannot take the test and you will not get a refund.</p>

<h2>What happens if I pass?</h2>
<p>You get a unique reference number. You use it in your settlement or citizenship application, and the Home Office uses it to check that you passed.</p>

<h2>What happens if I fail?</h2>
<p>You can book the test again as many times as you need, but you pay £50 each time. That is the main reason to practise until you pass mock tests comfortably before you book.</p>

<h2>Can I cancel or move my test?</h2>
<p>Yes, from your Life in the UK account. You get a refund if you cancel at least 3 days (72 hours) before your test. If you cancel or rearrange within 3 days, you will not get a refund.</p>

<h2>Do I need to take the test?</h2>
<p>We cannot advise on whether you need the test or are exempt. Check the guidance for your application on GOV.UK.</p>

${cta('Practise in the same format')}
${guideLinks()}`,
  faqs: [
    ['How many questions are in the Life in the UK test?', 'The test has 24 questions and you have 45 minutes to answer them.'],
    ['What is the pass mark for the Life in the UK test?', 'You need 75% or more, which is at least 18 correct answers out of 24.'],
    ['How much does the Life in the UK test cost?', 'It costs £50 each time you take it. You book and pay on GOV.UK.'],
    ['Can I retake the Life in the UK test if I fail?', 'Yes. You can book it again as many times as you need, paying £50 each time.'],
  ],
});

const howToPage = () => page({
  path: '/life-in-the-uk-test/how-to-pass',
  title: 'How to Pass the Life in the UK Test: Study Plan and Tips',
  desc: 'Read the official handbook, practise timed mocks until you pass with a margin, and fix your weakest chapters. A 4-week plan and test-day tips.',
  h1: 'How to pass the Life in the UK test',
  crumbs: [HUB],
  body: `<p class="lead">To pass the Life in the UK test, read the official handbook, then take timed practice tests until you pass them comfortably, not just scrape 18. Spend most of your time on your weakest chapters, which for most people is history. A few weeks of steady practice is a better plan than a few days of cramming.</p>

<h2>A simple 4-week study plan</h2>
<table class="cmp">
  <thead><tr><th scope="col">Week</th><th scope="col">What to do</th></tr></thead>
  <tbody>
    <tr><th scope="row">Week 1</th><td>Take one <a href="/life-in-the-uk-test/free-practice-test">free mock test</a> cold to see where you stand. Read the values and "What is the UK" chapters of the handbook.</td></tr>
    <tr><th scope="row">Week 2</th><td>Read the history chapter. Build a one-page timeline as you go. Do a short quiz on each period you finish.</td></tr>
    <tr><th scope="row">Week 3</th><td>Read the modern society and government chapters. Practise each chapter until you score at least 8 out of 10.</td></tr>
    <tr><th scope="row">Week 4</th><td>Take a timed mock every day or two. Review every wrong answer. Book your test when you pass several mocks in a row with a few marks to spare.</td></tr>
  </tbody>
</table>

<h2>What are the hardest topics?</h2>
<p>Most people find history hardest, because it has the most dates, names and events. Numbers in the government chapter (ages, years and amounts) are also easy to mix up. "Choose TWO" questions catch people out because you need both answers right to get the mark.</p>

<h2>How do I know when I am ready to book?</h2>
<p>Book when you pass timed mock tests consistently, with a margin above the pass mark of 18. If you only just pass, a few unfamiliar questions on the day could push you under. Each attempt costs £50, so an extra week of practice is usually worth it.</p>

<h2>Tips for the day of the test</h2>
<ul>
  <li>Bring the same original ID you used to book. A copy or screenshot is not accepted.</li>
  <li>Arrive with time to spare so you are calm when you start.</li>
  <li>Read every question twice and look for the words "TWO" and "NOT".</li>
  <li>Answer the questions you know first, then go back to the ones you were unsure about.</li>
  <li>You have 45 minutes for 24 questions, so there is no need to rush.</li>
</ul>

<h2>Common mistakes to avoid</h2>
<ul>
  <li>Only using practice questions and never reading the handbook. The test can ask about anything in it.</li>
  <li>Learning answers by heart instead of the facts behind them. Questions in the real test will be worded differently.</li>
  <li>Booking too early, before you pass mocks reliably.</li>
</ul>

${cta('Practise until you are ready')}
${guideLinks()}`,
  faqs: [
    ['How long should I study for the Life in the UK test?', 'It depends on how much you already know, but plan for a few weeks of regular study rather than a few days. Book when you pass timed mocks consistently with a margin above 18.'],
    ['Are practice tests enough to pass?', 'Practice tests show you what you know and where you are weak, but the test can ask about anything in the official handbook, so read the handbook as well.'],
    ['What is the hardest part of the Life in the UK test?', 'Most people find history hardest because it has the most dates, names and events.'],
  ],
});

const howWePage = () => page({
  path: '/life-in-the-uk-test/how-we-write-questions',
  title: 'How We Write Our Life in the UK Questions | Bytespire',
  desc: 'Our Life in the UK practice questions are written in our own words, checked against two official or reputable public sources and independently reviewed.',
  h1: 'How we write our questions',
  crumbs: [HUB],
  body: `<p class="lead">Every Bytespire practice question is written in our own words, and every answer is checked against at least two official or reputable public sources before it goes live. We do not use real test questions, and we fix any question a customer reports as wrong.</p>

<h2>Our process</h2>
<ol>
  <li><strong>Written in our own words.</strong> Questions cover the topics the Life in the UK test covers, but the wording, options and explanations are our own.</li>
  <li><strong>Two sources for every answer.</strong> Each correct answer is backed by at least two different sources, such as GOV.UK, Parliament, the courts, the Royal Family's website, national museums and heritage bodies, the BBC or Encyclopaedia Britannica. We do not use Wikipedia.</li>
  <li><strong>Independent check.</strong> A separate reviewer answers each question without seeing our answer. Any question where the two disagree is rewritten or dropped.</li>
  <li><strong>Automatic quote check.</strong> We store a short quote from each source and confirm it still appears on the live page before the question is published.</li>
  <li><strong>Kept current.</strong> We leave out topics the current test no longer covers, and we check our bank whenever official guidance changes.</li>
</ol>

<h2>Spot a mistake?</h2>
<p>Every question has a "Report this question" link. We read every report. If two different customers report the same question, it is hidden automatically until we have checked and fixed it.</p>

<h2>What we do not do</h2>
<ul>
  <li>We do not claim to have official or real exam questions. Nobody legitimately does.</li>
  <li>We do not guarantee that you will pass.</li>
  <li>We do not give immigration advice. For questions about whether you need the test, see ${GOVUK}.</li>
</ul>
${guideLinks()}`,
});

const aboutPage = () => page({
  path: '/about',
  title: 'About Bytespire | Who We Are',
  desc: 'Bytespire Ltd is a UK company that makes online assessments and practice tests, including Life in the UK test practice. Company details and contact.',
  h1: 'About Bytespire',
  crumbs: [],
  isGuide: false,
  body: `<p class="lead">Bytespire makes online assessments and practice tests that are simple, honest and priced once, with no subscriptions. Our products are the <a href="/life-in-the-uk-test">Life in the UK test practice</a> and the <a href="/fitness-age">Fitness Age Report</a>.</p>
<h2>Who runs Bytespire</h2>
<p>Bytespire is a trading name of Bytespire Ltd, a company registered in England and Wales (company number 17453521). Our registered office is Office 21156, 182–184 High Street North, London E6 2JA, United Kingdom. Our VAT number is GB 532 2910 17.</p>
<h2>How we work</h2>
<ul>
  <li>One-off prices shown up front, including VAT. Nothing renews.</li>
  <li>Free results first, so you know what you are buying.</li>
  <li>We collect only the data a product needs and never sell personal data. See our <a href="/privacy">privacy policy</a>.</li>
  <li>For Life in the UK practice, we write our own questions and check every answer against official public sources. <a href="/life-in-the-uk-test/how-we-write-questions">Read how</a>.</li>
</ul>
<h2>Independence</h2>
<p>Bytespire is not affiliated with or endorsed by the Home Office, the UK Government or any test provider.</p>
<h2>Contact us</h2>
<p>Email <a href="mailto:info@bytespire.store">info@bytespire.store</a>. We reply within two working days.</p>`,
});


// ---------- topic question pages ----------
// Static sample questions with answers, explanations and sources, so each topic can rank for
// searches such as "Life in the UK test Tudors questions". The sample is fixed per bank.
const TOPIC_INTRO = {
  'courts-and-the-law': 'Questions on courts and the law test whether you know which court deals with which kind of case, who sits on a jury and how magistrates differ from judges. Criminal and civil law are easy to mix up, so read each option carefully.',
  'british-values-and-rights': 'The test expects you to know the shared values of life in the UK: democracy, the rule of law, individual liberty, tolerance of different faiths and beliefs, and taking part in community life. It also asks about equality law and the rights everyone has.',
  'early-britain-and-the-middle-ages': 'History questions often start long before the Tudors. Expect questions on the Norman Conquest, Alfred the Great, the Vikings and the events that shaped medieval England, Scotland and Wales.',
  'tudors-and-stuarts': 'The Tudors and Stuarts are among the most tested parts of the history chapter: Henry VIII and the Reformation, Elizabeth I, the Civil War, the Restoration, the Glorious Revolution and the union of England and Scotland.',
  'georgian-victorian-and-modern-britain': 'This period covers the Hanoverian kings, the first Prime Ministers, the Napoleonic Wars, the abolition of the slave trade, Queen Victoria and the 20th century. Dates and the order of monarchs come up often.',
  'parliament-and-elections': 'You need to know how the UK is governed: the two Houses of Parliament, the Prime Minister and Cabinet, the devolved governments in Scotland, Wales and Northern Ireland, and who can vote in which elections.',
  'famous-british-people': 'The test asks about well-known British scientists, inventors, engineers, painters, writers and composers, and what each is remembered for. Linking each name to one achievement is the quickest way to revise.',
  'landmarks-and-buildings': 'Questions on landmarks cover royal palaces, castles, cathedrals and famous architects, and where well-known places are. Many link a building to a monarch or a historical event.',
  'festivals-and-traditions': 'Expect questions on religious festivals, bank holidays, the national days of the four nations and Remembrance. Dates and what each festival celebrates are the details most often tested.',
  'uk-nations-flags-and-patron-saints': 'This topic covers the countries that make up the UK, their capitals, the Union Flag, the patron saints and the Crown Dependencies. The differences between Great Britain, the UK and the British Isles are a common trap.',
};
const SAMPLES = topicSamples();
const topicPath = (t) => `/life-in-the-uk-test/questions/${t.slug}`;
const LETTERS = 'ABCD';
const hint = (q) => (q.style === 'multi2' ? 'Choose TWO answers.' : q.style === 'truefalse' ? 'True or false?' : 'Choose ONE answer.');

function topicQuestion(q, i) {
  const ans = q.correct.map((c) => `${LETTERS[c]}. ${esc(q.options[c])}`).join(' and ');
  const src = q.sources?.[0];
  return `<li class="tq" id="q${i + 1}">
  <p class="tq-q"><strong>${esc(q.question)}</strong> <span class="small muted">${hint(q)}</span></p>
  <ol class="tq-opts" type="A">${q.options.map((o) => `<li>${esc(o)}</li>`).join('')}</ol>
  <details><summary>Show answer</summary>
    <p><strong>Answer: ${ans}</strong></p>
    <p>${esc(q.explanation)}</p>
    ${src ? `<p class="small muted">Source: <a href="${esc(src.url)}" rel="noopener">${esc(src.title.replace(/ [-–|] .*$/, ''))}</a></p>` : ''}
  </details>
</li>`;
}

function topicPage(t) {
  const { sample, total } = SAMPLES[t.slug];
  const chapter = CHAPTER_PAGES.find((c) => c.slug === t.chapter);
  const others = TOPICS.filter((x) => x !== t);
  const body = `<p>${TOPIC_INTRO[t.slug]}</p>
<p>Below are ${sample.length} free practice questions on this topic, written by Bytespire in our own words and checked against official public sources. Try each one, then open the answer to see the explanation. Our full bank has ${total} questions on this topic.</p>
<section aria-labelledby="tq-h"><h2 id="tq-h">${sample.length} practice questions: ${esc(t.name)}</h2>
<ol class="tq-list">
${sample.map(topicQuestion).join('\n')}
</ol></section>
<div class="card"><h2>Keep practising</h2>
<p>Take the <a href="/life-in-the-uk-test/free-practice-test">free 24-question mock test</a> under real test conditions, or read the <a href="/life-in-the-uk-test/${chapter.slug}">${esc(chapter.name)}</a> guide and try its free chapter quiz.</p></div>
${cta()}
<nav class="card guides" aria-labelledby="topics-h"><h2 id="topics-h">More Life in the UK questions by topic</h2><ul>
${others.map((x) => `  <li><a href="${topicPath(x)}">${esc(x.name)}</a></li>`).join('\n')}
</ul></nav>`;
  const quiz = {
    '@type': 'Quiz', name: `Life in the UK test practice questions: ${t.name}`, educationalLevel: 'Adult', isAccessibleForFree: true,
    about: { '@type': 'Thing', name: t.name }, provider: { '@id': `${SITE}/#org` },
    hasPart: sample.map((q) => ({
      '@type': 'Question', eduQuestionType: q.style === 'multi2' ? 'Checkbox' : 'Multiple choice', learningResourceType: 'Practice problem', text: q.question,
      suggestedAnswer: q.options.map((o, i) => ({ '@type': 'Answer', position: i, text: o })).filter((a) => !q.correct.includes(a.position)),
      acceptedAnswer: q.correct.map((c) => ({ '@type': 'Answer', position: c, text: q.options[c], answerExplanation: { '@type': 'Comment', text: q.explanation } })),
    })),
  };
  const short = t.name.replace(/:.*$/, '');
  return page({
    path: topicPath(t), title: `Life in the UK Test Questions: ${short}`.slice(0, 60),
    desc: `Free Life in the UK test questions: ${short}. Answers and plain-English explanations, checked against official sources.`.slice(0, 155),
    h1: `Life in the UK test questions: ${t.name}`, crumbs: [HUB, { name: 'Questions by topic', path: '/life-in-the-uk-test/questions' }], body, ld: [quiz],
  });
}

const topicsHub = () => page({
  path: '/life-in-the-uk-test/questions', title: 'Life in the UK Test Questions by Topic (Free)',
  desc: 'Free Life in the UK test practice questions grouped by topic, from the Tudors to Parliament, each with the answer and a plain-English explanation.',
  h1: 'Life in the UK test questions by topic', crumbs: [HUB],
  body: `<p>Pick a topic to practise. Each page has up to 10 free questions with answers, explanations and the official source we checked them against. When you are ready, take the <a href="/life-in-the-uk-test/free-practice-test">free 24-question mock test</a> to see how you would do on the real thing.</p>
<ul class="ticks">
${TOPICS.map((t) => `  <li><a href="${topicPath(t)}">${esc(t.name)}</a> <span class="small muted">(${SAMPLES[t.slug].sample.length} free questions)</span></li>`).join('\n')}
</ul>
${cta()}
${guideLinks()}`,
});

// ---------- English test guides ----------
const ENGLISH_CRUMB = { name: 'English test for ILR and citizenship', path: ENGLISH_HUB };
const englishNext = (current) => `<nav class="card guides" aria-labelledby="eng-h"><h2 id="eng-h">English test guides</h2><ul>
${[{ slug: '', name: 'Which English test do I need? (overview)' }, { slug: 'listening-practice', name: 'Free B1 and B2 listening practice' }, { slug: 'speaking-practice', name: 'B1 and B2 speaking practice: example questions' }, { slug: 'ielts-life-skills-practice', name: 'Free IELTS Life Skills A1, A2 and B1 practice' }, ...ENGLISH_PAGES].filter((x) => x.slug !== current)
  .map((x) => `  <li><a href="${x.slug ? `${ENGLISH_HUB}/${x.slug}` : ENGLISH_HUB}">${esc(x.name)}</a></li>`).join('\n')}
</ul></nav>`;
const liukCard = `<div class="card"><h2>Also taking the Life in the UK test?</h2>
<p>Most people who need English for settlement or citizenship also need to pass the Life in the UK test. Try our <a href="/life-in-the-uk-test/free-practice-test">free 24-question mock test</a> or <a href="/life-in-the-uk-test/questions">practice questions by topic</a>.</p></div>`;
const englishPage = (e) => page({
  path: `${ENGLISH_HUB}/${e.slug}`, title: e.title, desc: e.desc, h1: e.h1, crumbs: [HUB, ENGLISH_CRUMB], faqs: e.faqs,
  body: `${e.body}\n${e.sources}\n${liukCard}\n${englishNext(e.slug)}`,
});
// Listening practice: the free tasks are public; the rest ship with the paid English pack.
const SPEAKING_COUNT = JSON.parse(readFileSync(new URL('../content/english/speaking.json', import.meta.url), 'utf8')).length;
const LISTENING = JSON.parse(readFileSync(new URL('../content/english/listening.json', import.meta.url), 'utf8'));
const listeningTask = (t) => `<section class="card lt" id="${t.id}" aria-labelledby="${t.id}-h">
  <h3 id="${t.id}-h">${t.level}: ${esc(t.title)}</h3>
  <p class="small muted">${esc(t.situation)}</p>
  <audio controls preload="none" src="/english/audio/${t.id}.mp3"></audio>
  <div class="lt-player" hidden><button type="button" class="btn lt-play">Play recording</button><span class="lt-bar" aria-hidden="true"><i></i></span><span class="lt-plays small muted" role="status">You can listen 2 times.</span></div>
  <ol class="lt-qs">${t.questions.map((q, qi) => `<li class="lt-q" data-a="${q.correct}"><p>${esc(q.q)}</p>${q.options.map((o, oi) => `<label class="check"><input type="radio" name="${t.id}-${qi}" value="${oi}"><span>${esc(o)}</span></label>`).join('')}</li>`).join('')}</ol>
  <p><button type="button" class="btn pri lt-check">Check my answers</button> <span class="lt-score" role="status"></span></p>
  <details class="lt-transcript"><summary>Show the transcript</summary>${t.lines.map(([who, text]) => `<p>${Object.keys(t.speakers).length > 1 ? `<strong>${who === 'A' ? 'Speaker 1' : 'Speaker 2'}:</strong> ` : ''}${esc(text)}</p>`).join('')}</details>
</section>`;
const listeningPage = () => {
  const free = LISTENING.filter((t) => t.free), more = LISTENING.filter((t) => !t.free);
  return page({
    path: `${ENGLISH_HUB}/listening-practice`, title: 'Free English Listening Practice, A1 to B2 (UK)',
    desc: 'Free A1, A2, B1 and B2 English listening practice for UK visas: everyday UK conversations and announcements, with questions and transcripts.',
    h1: 'Free English listening practice: A1, A2, B1 and B2', crumbs: [HUB, ENGLISH_CRUMB], js: ['/liuk/listening.js'],
    body: `<p>Practise understanding everyday spoken English: phone calls, announcements and conversations like the ones in UK English speaking and listening tests. Listen, answer the questions, then check your answers and read the transcript.</p>
<p><strong>Works like a test:</strong> read the questions first, then play the recording. You can hear each recording 2 times, with no pausing or skipping, and answer while you listen. Only one recording plays at a time. The transcript opens after you check your answers.</p>
<p class="small muted">The recordings use AI-generated voices with British accents. These are practice tasks written by us, not real test questions.</p>
<h2>A1 practice (partner visa)</h2>
${free.filter((t) => t.level === 'A1').map(listeningTask).join('\n')}
<h2>A2 practice (partner visa extension)</h2>
${free.filter((t) => t.level === 'A2').map(listeningTask).join('\n')}
<h2>B1 practice</h2>
${free.filter((t) => t.level === 'B1').map(listeningTask).join('\n')}
<h2>B2 practice</h2>
${free.filter((t) => t.level === 'B2').map(listeningTask).join('\n')}
<div class="card" id="buy"><h2>Get the English speaking and listening pack</h2>
<p>All ${LISTENING.length} listening tasks (${more.length} more, including ${more.slice(0, 3).map((t) => esc(t.title.toLowerCase())).join(', ')}), plus ${SPEAKING_COUNT} speaking tasks from A1 to B2 with AI feedback on your grammar, vocabulary and how well you answered. Record your answer and get corrections and useful phrases in about 15 seconds.</p>
<ul class="ticks"><li>40 speaking feedback attempts</li><li>12 months of access</li><li>£5.99 one-off, no subscription</li></ul>
<div class="btns"><button type="button" class="btn pri" data-liuk-buy data-plan="english">Get the English pack – £5.99</button></div>
<p class="err buy-err" role="alert"></p>
<p class="small muted">Feedback is AI-generated from a transcript of your recording, so it does not cover pronunciation. It is practice, not an official test result.</p></div>
${liukCard}
${englishNext('listening-practice')}`,
  });
};

// IELTS Life Skills practice: format by level, free listening tasks and example speaking questions.
const LS_PATH = `${ENGLISH_HUB}/ielts-life-skills-practice`;
const lsLevel = (lv) => `<ul>${SPEAKING.filter((t) => t.level === lv).map((t) => `<li><strong>${esc(t.title)}:</strong> ${esc(t.prompt)} <span class="muted">(${t.points.map((x) => esc(x.toLowerCase())).join('; ')})</span></li>`).join('')}</ul>`;
const lifeSkillsPage = () => page({
  path: LS_PATH,
  title: 'IELTS Life Skills A1, A2 and B1 Practice (Free)',
  desc: 'Free IELTS Life Skills practice for A1, A2 and B1: the test format, listening tasks with questions, and example speaking questions for UK visas.',
  h1: 'IELTS Life Skills practice: A1, A2 and B1',
  crumbs: [HUB, ENGLISH_CRUMB],
  js: ['/liuk/listening.js'],
  body: `<p class="lead">IELTS Life Skills is a speaking and listening test for UK visas, at <strong>A1</strong>, <strong>A2</strong> and <strong>B1</strong>. Practise here for free: listening tasks with questions, and the kind of everyday speaking questions you may be asked. No sign-up needed.</p>

<h2>Which level do you need?</h2>
<div class="tbl"><table>
  <thead><tr><th scope="col">Level</th><th scope="col">Usually needed for</th></tr></thead>
  <tbody>
    <tr><th scope="row">A1</th><td>Your first partner or spouse visa (family visa)</td></tr>
    <tr><th scope="row">A2</th><td>Extending your partner visa, if you passed A1 for your first visa</td></tr>
    <tr><th scope="row">B1</th><td>Settlement (ILR) and British citizenship. From 26 March 2027, most settlement routes need B2: <a href="${ENGLISH_HUB}/b1-vs-b2-2027">see what changes</a></td></tr>
  </tbody>
</table></div>
<p>GOV.UK says that if you pass B1 or higher for your first partner visa, you can use the same result again later. Always check the requirement for your own application on GOV.UK.</p>

<h2>What happens in the test</h2>
<ul>
  <li>You take the test in person with an examiner <strong>and one other test taker</strong>. It takes around 20 minutes.</li>
  <li>You talk about yourself and everyday topics, listen to short recordings and answer questions, and talk with the other test taker, for example to plan something together.</li>
  <li>The result is <strong>Pass</strong> or <strong>Fail</strong>.</li>
</ul>
<p>IELTS says that at A1 you should be able to talk about familiar topics and understand simple statements, questions and instructions. At A2 you also follow short explanations and talk with one or more people to reach a shared understanding. At B1 you make relevant points and respond to what others say. More on the test in our <a href="${ENGLISH_HUB}/ielts-life-skills">IELTS Life Skills guide</a>.</p>

<h2>Free listening practice</h2>
<p><strong>Works like a test:</strong> read the questions first, then play the recording. You can hear each recording 2 times, with no pausing or skipping. The transcript opens after you check your answers.</p>
<p class="small muted">The recordings use AI-generated voices with British accents. These are practice tasks written by us, not real test questions.</p>
${['A1', 'A2', 'B1'].map((lv) => LISTENING.filter((t) => t.free && t.level === lv).slice(0, 1).map(listeningTask).join('\n')).join('\n')}
<p>More free tasks: <a href="${ENGLISH_HUB}/listening-practice">all free listening practice</a>.</p>

<h2>Example A1 speaking questions</h2>
<p>Answer in short, simple sentences. Aim to speak for about a minute and cover each point.</p>
${lsLevel('A1')}
<h2>Example A2 speaking questions</h2>
<p>Add a little more detail: say what happened, what you like and why.</p>
${lsLevel('A2')}
<h2>Example B1 speaking questions</h2>
<p>Give reasons and examples, and link your ideas with words like <em>because</em>, <em>but</em> and <em>so</em>.</p>
${lsLevel('B1')}

<h2>Tips for talking with the other test taker</h2>
<ul>
  <li>Take turns. Ask the other person: “What do you think?” or “Do you agree?”</li>
  <li>Listen and answer what they say: “That's a good idea, because…” or “I'm not sure. Maybe we could…”</li>
  <li>If you do not understand, ask: “Sorry, can you say that again, please?” This is fine in the test.</li>
  <li>Practise with a friend or family member: plan a party, a day out or a shopping list together, out loud.</li>
</ul>

<div class="card y" id="buy"><h2>Practise speaking with instant feedback</h2>
<p>The English pack has ${SPEAKING.length} speaking tasks from A1 to B2, including the ones above. Record your answer and in seconds you get corrections, the points you missed and useful phrases for next time. Plus all ${LISTENING.length} listening tasks.</p>
<ul class="ticks"><li>${LIUK_PLANS.english.speaking} speaking feedback attempts</li><li>12 months of access</li><li>${gbp(LIUK_PLANS.english.amount)} one-off, no subscription, 100% ad-free</li></ul>
<div class="btns"><button type="button" class="btn pri" data-liuk-buy data-plan="english">Get the English pack – ${gbp(LIUK_PLANS.english.amount)}</button></div>
<p class="err buy-err" role="alert"></p>
<p class="small muted">Feedback is AI-generated from a transcript of your recording, so it does not cover pronunciation. It is practice, not an official test result. We are not connected to IELTS.</p></div>
<p class="small muted">Checked against <a href="https://ielts.org/take-a-test/test-types/ielts-tests-for-uk-visas-and-immigration/ielts-life-skills-test/life-skills-test-format-in-detail">IELTS: Life Skills test format</a> and ${GOV('uk-family-visa/knowledge-of-english', 'GOV.UK: Family visa English requirement')} on 11 December 2026. Rules can change, so check GOV.UK before you book. We are not the official test provider and do not give immigration advice.</p>
${liukCard}
${englishNext('ielts-life-skills-practice')}`,
  faqs: [
    ['What level of IELTS Life Skills do I need for a spouse visa?', 'Usually A1 for your first partner or spouse visa, and A2 when you extend it. Check GOV.UK for your own application.'],
    ['How long is the IELTS Life Skills test?', 'Around 20 minutes. You take it with an examiner and one other test taker.'],
    ['Is IELTS Life Skills pass or fail?', 'Yes. You get a Pass or Fail result.'],
    ['Are these real IELTS questions?', 'No. They are practice tasks we wrote ourselves, in the style of everyday topics. We are not connected to IELTS.'],
  ],
});

const englishHub = () => page({
  path: ENGLISH_HUB, title: ENGLISH_HUB_PAGE.title, desc: ENGLISH_HUB_PAGE.desc, h1: ENGLISH_HUB_PAGE.h1, crumbs: [HUB], faqs: ENGLISH_HUB_PAGE.faqs,
  body: `${ENGLISH_HUB_PAGE.body}\n${ENGLISH_HUB_PAGE.sources}\n${liukCard}\n${englishNext('')}`,
});

// English speaking guide: example tasks from the paid pack, a model approach, and a corrected B1 answer.
const SPEAKING = JSON.parse(readFileSync(new URL('../content/english/speaking.json', import.meta.url), 'utf8'));
const speakingPage = () => page({
  path: `${ENGLISH_HUB}/speaking-practice`,
  title: 'B1 and B2 English Speaking Practice: Example Questions',
  desc: 'Example B1 and B2 speaking questions for UK settlement and citizenship English tests, how to structure your answer, and a real answer with corrections.',
  h1: 'B1 and B2 English speaking practice: example questions and answers',
  crumbs: [HUB, ENGLISH_CRUMB],
  body: `<p class="lead">The best way to prepare for the speaking part of a B1 or B2 English test is to answer real questions out loud, for 1 to 2 minutes, and then fix your mistakes. Below are example questions, a simple way to organise your answer, and a real practice answer with corrections.</p>
<p class="small muted">These are practice tasks written by us, not real test questions. Each approved test (for example Trinity GESE, IELTS Life Skills or LanguageCert) has its own format, so check yours in our <a href="${ENGLISH_HUB}">guide to the English test</a>.</p>

<h2>Example B1 speaking questions</h2>
<p>At B1 you talk about familiar, everyday topics: your life, your home, your work and your plans. Aim for about 90 seconds.</p>
<ul>${SPEAKING.filter((t) => t.level === 'B1').map((t) => `<li><strong>${esc(t.title)}:</strong> ${esc(t.prompt)}</li>`).join('')}</ul>

<h2>Example B2 speaking questions</h2>
<p>At B2 you also give and defend opinions, compare advantages and disadvantages, and talk about wider issues. Aim for about 2 minutes.</p>
<ul>${SPEAKING.filter((t) => t.level === 'B2').map((t) => `<li><strong>${esc(t.title)}:</strong> ${esc(t.prompt)}</li>`).join('')}</ul>

<h2>How to organise your answer</h2>
<table class="cmp">
  <thead><tr><th scope="col">Step</th><th scope="col">What to say</th><th scope="col">Useful phrases</th></tr></thead>
  <tbody>
    <tr><th scope="row">1. Start</th><td>Answer the question directly in one sentence.</td><td>"I grew up in…", "In my opinion…", "I think the biggest advantage is…"</td></tr>
    <tr><th scope="row">2. Explain</th><td>Give 2 or 3 points, each with a reason or example.</td><td>"First of all…", "For example…", "Another reason is…", "On the other hand…"</td></tr>
    <tr><th scope="row">3. Finish</th><td>Sum up or say what you would like in the future.</td><td>"Overall…", "That's why…", "In the future, I'd like to…"</td></tr>
  </tbody>
</table>
<p>Linking words like these make your answer easier to follow, and examiners notice them. Try to cover every part of the question: a good answer that misses one part loses marks.</p>

<h2>A real B1 answer, with corrections</h2>
<p><strong>Question:</strong> Talk about the town or city where you grew up: what it is like, what you liked or didn't like, and how it is different from where you live now.</p>
<p><strong>Answer:</strong> <em>"I grow up in Lahore, it is a very big city in Pakistan. There is many people and the food is very good. I like it because my family is there but I dont like the traffic, is very bad. Now I live in Leeds, it is more quiet and more cold."</em></p>
<table class="cmp">
  <thead><tr><th scope="col">You said</th><th scope="col">Better</th><th scope="col">Why</th></tr></thead>
  <tbody>
    <tr><td>I grow up in Lahore</td><td><strong>I grew up in Lahore</strong></td><td>Use the past simple for finished time in the past.</td></tr>
    <tr><td>There is many people</td><td><strong>There are many people</strong></td><td>"People" is plural, so use "there are".</td></tr>
    <tr><td>I don't like the traffic, is very bad.</td><td><strong>I don't like the traffic. It is very bad.</strong></td><td>Every sentence needs a subject ("it").</td></tr>
    <tr><td>more quiet and more cold</td><td><strong>quieter and colder</strong></td><td>Short adjectives take -er, not "more".</td></tr>
  </tbody>
</table>
<p>The ideas are clear and the speaker gives reasons, which is good for B1. To do better, they should fix these grammar points and add one or two more details about how Leeds is different, because that part of the question was only partly answered.</p>

<h2>How to practise on your own</h2>
<ul>
  <li>Set a timer for 90 seconds (B1) or 2 minutes (B2) and answer out loud. Do not write the answer first.</li>
  <li>Record yourself on your phone and listen back. Write down any sentence that sounds wrong.</li>
  <li>Answer the same question again the next day and try to fix those mistakes.</li>
  <li>Practise listening too. Our <a href="${ENGLISH_HUB}/listening-practice">free listening tasks</a> use British accents and everyday UK situations.</li>
</ul>

<div class="card y" id="buy"><h2>Get your own answers corrected</h2>
<p>Our English pack has ${SPEAKING.length} speaking tasks from A1 to B2 like these. Record your answer and in seconds you get corrections like the table above, the points you missed, and useful phrases for next time. It also includes all 12 listening tasks.</p>
<div class="btns"><button type="button" class="btn pri" data-liuk-buy data-plan="english">Get the English pack – £5.99</button></div>
<p class="err buy-err" role="alert"></p>
<p class="small muted">40 speaking feedback attempts and 12 months of access. Feedback is AI-generated from a transcript of your recording, so it does not cover pronunciation. It is practice, not an official test result.</p></div>
${liukCard}
${englishNext('speaking-practice')}`,
  faqs: [
    ['How long should a B1 speaking answer be?', 'For practice, aim for about 90 seconds on an everyday topic. Check the format of your own approved test, because each test is different.'],
    ['What is the difference between B1 and B2 speaking?', 'At B1 you talk about familiar topics such as your home, work and plans. At B2 you also give and defend opinions, compare advantages and disadvantages, and talk about wider issues.'],
    ['How can I practise English speaking at home?', 'Answer a question out loud for 1 to 2 minutes, record yourself, listen back and note your mistakes, then answer again the next day.'],
  ],
});

// Key dates: a hand-checked timeline of well-known dates from the history the handbook covers.
const DATED = [
  ['AD 43', 'Roman invasion', 'The Romans, under Emperor Claudius, invaded Britain. They stayed for about 400 years.'],
  ['1066', 'Battle of Hastings', 'William of Normandy defeated King Harold and began Norman rule (the Norman Conquest).'],
  ['1215', 'Magna Carta', 'King John was forced to agree that even the king had to follow the law.'],
  ['1314', 'Battle of Bannockburn', 'Robert the Bruce defeated the English, and Scotland stayed independent.'],
  ['1348', 'Black Death', 'A plague that killed about a third of the people of England.'],
  ['1485', 'Battle of Bosworth Field', 'Henry Tudor won, ending the Wars of the Roses and starting the Tudor dynasty as Henry VII.'],
  ['1534', 'Church of England', 'Henry VIII became head of the Church of England after breaking with the Pope.'],
  ['1588', 'Spanish Armada', 'The English navy defeated the Spanish invasion fleet in the reign of Elizabeth I.'],
  ['1603', 'Union of the Crowns', 'Elizabeth I died and James VI of Scotland also became James I of England.'],
  ['1642', 'English Civil War begins', 'Fighting began between the King’s supporters (Cavaliers) and Parliament’s (Roundheads).'],
  ['1649', 'Charles I executed', 'England became a republic, and Oliver Cromwell later ruled as Lord Protector.'],
  ['1660', 'The Restoration', 'Charles II returned from exile and the monarchy was restored.'],
  ['1665–1666', 'Plague and Great Fire', 'Plague hit London in 1665 and the Great Fire destroyed much of the city in 1666.'],
  ['1688', 'Glorious Revolution', 'William of Orange took the throne from James II without a major battle in England.'],
  ['1689', 'Bill of Rights', 'Limited the power of the monarch and confirmed the rights of Parliament.'],
  ['1707', 'Act of Union', 'England and Scotland joined to form the Kingdom of Great Britain.'],
  ['1746', 'Battle of Culloden', 'Bonnie Prince Charlie’s Jacobite army was defeated by the government army.'],
  ['1801', 'Union with Ireland', 'Ireland joined to form the United Kingdom of Great Britain and Ireland.'],
  ['1805', 'Battle of Trafalgar', 'Nelson defeated the French and Spanish fleets and was killed in the battle.'],
  ['1807', 'Slave trade abolished', 'It became illegal to trade enslaved people in British ships and ports.'],
  ['1815', 'Battle of Waterloo', 'The Duke of Wellington defeated Napoleon.'],
  ['1833', 'Slavery abolished', 'The Emancipation Act ended slavery throughout the British Empire.'],
  ['1837', 'Queen Victoria', 'Victoria became queen at 18 and reigned for almost 64 years.'],
  ['1914–1918', 'First World War', 'Britain fought with its allies against Germany and its allies.'],
  ['1918', 'Votes for women over 30', 'Women over 30 got the vote. In 1928 women got the vote at 21, the same age as men.'],
  ['1922', 'Ireland divided', 'Ireland became two countries. Northern Ireland stayed part of the UK.'],
  ['1939–1945', 'Second World War', 'Britain fought against Nazi Germany and its allies. Winston Churchill became Prime Minister in 1940.'],
  ['1944', 'D-Day', 'Allied forces landed in Normandy, in northern France.'],
  ['1948', 'National Health Service', 'The NHS began, giving free healthcare at the point of use.'],
  ['1969', 'Voting age lowered to 18', 'The voting age for everyone was lowered from 21 to 18.'],
  ['1973', 'European Economic Community', 'The UK joined the EEC, which later became the European Union.'],
  ['1998', 'Good Friday Agreement', 'A peace agreement for Northern Ireland, leading to the Northern Ireland Assembly.'],
  ['1999', 'Devolution', 'The Scottish Parliament and the Welsh Assembly first met.'],
];
const datesPage = () => page({
  path: '/life-in-the-uk-test/key-dates',
  title: 'Life in the UK Test Key Dates: History Timeline',
  desc: `${DATED.length} key dates for the Life in the UK test history chapter, in order, with a short explanation of each. Free timeline and quiz.`,
  h1: 'Life in the UK test key dates: a history timeline',
  crumbs: [HUB],
  body: `<p class="lead">History is the chapter most people find hardest in the Life in the UK test, mainly because of the dates. This timeline puts ${DATED.length} important dates in order, each with a one-line explanation, so you can learn them as a story rather than a list.</p>
<p class="small muted">A summary written by us of well-known dates from the history the handbook covers. The test is based on the official handbook, so use this alongside it, not instead of it.</p>
<h2>Timeline</h2>
<div class="tbl"><table class="cmp">
  <thead><tr><th scope="col">Year</th><th scope="col">Event</th><th scope="col">What to remember</th></tr></thead>
  <tbody>
${DATED.map(([year, event, note]) => `    <tr><th scope="row">${year}</th><td>${esc(event)}</td><td>${esc(note)}</td></tr>`).join('\n')}
  </tbody>
</table></div>
<h2>How to learn the dates</h2>
<ul>
  <li><strong>Learn the order first, then the numbers.</strong> If you know that the Restoration came after the Civil War, you can often rule out wrong answers without knowing the exact year.</li>
  <li><strong>Group dates by century.</strong> For example: the 1500s are the Tudors, the 1600s are the Stuarts, the Civil War and the Glorious Revolution.</li>
  <li><strong>Test yourself, don't just reread.</strong> Cover the "What to remember" column and try to explain each date out loud.</li>
  <li><strong>Practise with real questions.</strong> Our <a href="/life-in-the-uk-test/history">free history quiz</a> asks about these dates in the same style as the test.</li>
</ul>
${cta('Test yourself on these dates')}
${guideLinks()}`,
  faqs: [
    ['Do I need to remember dates for the Life in the UK test?', 'Yes. Questions can ask about anything in the official handbook, and the history chapter includes many dates. Learning the order of events helps you rule out wrong answers.'],
    ['Which chapter of the Life in the UK test is hardest?', 'Most people find the history chapter hardest because it has the most dates, names and events.'],
  ],
});



// ---------- practical test guides (facts from GOV.UK, checked 5 December 2026) ----------
const GOV = (path, text) => `<a href="https://www.gov.uk/${path}">${text}</a>`;
const GOV_BOOK = GOV('life-in-the-uk-test', 'GOV.UK: Book the Life in the UK Test');
const GOV_DAY = GOV('life-in-the-uk-test/what-happens-test', 'GOV.UK: What happens at the test');
const GOV_CANCEL = GOV('life-in-the-uk-test/cancellations-refunds-complaints', 'GOV.UK: Cancellations, refunds and complaints');
const checked = (...links) => `<p class="small muted">Checked against ${links.join(' and ')} on 5 December 2026. Rules can change, so check GOV.UK before your test. We are not the official test provider and do not give immigration advice.</p>`;

const testDayPage = () => page({
  path: '/life-in-the-uk-test/what-to-bring',
  title: 'What to Bring to the Life in the UK Test (ID Rules)',
  desc: 'Bring the same original ID you booked with. No copies, no family members, and a photo is taken on the day. Wrong ID means no test and no refund.',
  h1: 'What to bring to the Life in the UK test',
  crumbs: [HUB],
  body: `<p class="lead">Bring the <strong>same original ID you used to book the test</strong>. A copy or a screenshot is not accepted, and your photo is taken at the centre. If you bring the wrong ID or refuse the photo, you cannot sit the test and you do not get your £50 back.</p>

<h2>Checklist for test day</h2>
<ul class="ticks">
  <li>The exact ID you booked with, the original document</li>
  <li>If you booked with an eVisa share code, check your booking confirmation for what to show on the day</li>
  <li>Your booking confirmation, so you know the centre and time</li>
  <li>Time to spare: arriving late can mean losing the test and the fee</li>
</ul>

<h2>ID you can book with</h2>
<p>If you have an eVisa, GOV.UK says to book with a share code from your UK Visas and Immigration account. Otherwise you can use:</p>
<ul>
  <li>a valid passport</li>
  <li>a valid national ID card from the EU, Switzerland, Iceland, Liechtenstein or Norway</li>
  <li>a valid Home Office travel document with a photo (not an emergency travel document)</li>
  <li>a biometric residence permit or card, but only if your test is no later than 24 months after the expiry date on the card <strong>or before 31 December 2026</strong>, whichever comes first</li>
</ul>
<p>The name on your booking must match your ID <strong>exactly</strong>, and the ID photo must look like you.</p>

<h2>What you cannot bring</h2>
<p>You cannot bring children or other family members into the centre. Plan childcare before the day.</p>

<h2>At the test</h2>
<p>You have 45 minutes to answer 24 questions, and you need 18 correct (75%) to pass. If you are not sure what the questions look like, <a href="/life-in-the-uk-test/free-practice-test">try our free 24-question mock</a> with the same timer.</p>

<h2>Special requests</h2>
<p>If you have a disability and need extra equipment or help getting into the centre, make the request when you book. If you have changed gender and do not want staff to see your previous gender, email the Home Office before booking (address on GOV.UK).</p>
${checked(GOV_BOOK, GOV_DAY)}
${cta('Practise before test day')}
${guideLinks()}`,
  faqs: [
    ['Can I bring a photocopy of my ID to the Life in the UK test?', 'No. You must bring the original ID you used to book. Copies and screenshots are not accepted.'],
    ['What happens if I bring the wrong ID?', 'You will not be able to take the test and you will not get a refund.'],
    ['Can my children come with me to the test centre?', 'No. You cannot bring children or other family members with you to the centre.'],
    ['Can I still use my BRP to book the Life in the UK test?', 'GOV.UK says a BRP or BRC can be used only if your test is no later than 24 months after the card expiry date or before 31 December 2026, whichever comes first. If you have an eVisa, book with a share code.'],
  ],
});

const bookingPage = () => page({
  path: '/life-in-the-uk-test/booking-and-cancelling',
  title: 'Book, Cancel or Rearrange the Life in the UK Test',
  desc: 'How to book the Life in the UK test (£50, at least 3 days ahead), and the 72-hour rule for cancelling, rearranging and getting a refund.',
  h1: 'Booking, cancelling and rearranging the Life in the UK test',
  crumbs: [HUB],
  body: `<p class="lead">Book online on GOV.UK at least <strong>3 days in advance</strong>. It costs <strong>£50</strong>. You get a refund only if you cancel at least <strong>3 days (72 hours)</strong> before the test.</p>

<h2>How to book</h2>
<ol>
  <li>Use the official booking service linked from ${GOVUK}. It is the only official way to book.</li>
  <li>Have an email address, a debit or credit card and an accepted form of ID ready (see <a href="/life-in-the-uk-test/what-to-bring">what ID to bring</a>).</li>
  <li>Enter your name <strong>exactly</strong> as it appears on your ID.</li>
  <li>Choose a test centre. There are over 30 in the UK.</li>
  <li>If you have a disability, make any special requests while booking.</li>
</ol>

<h2>Cancelling or rearranging</h2>
<ul>
  <li>Sign in to your Life in the UK account, choose "Confirmed tests", then "Cancel tests".</li>
  <li>Cancel at least 3 days (72 hours) before the test and the £50 goes back to the card you paid with. You do not need to contact UK Visas and Immigration.</li>
  <li>If you cancel or rearrange within 3 days of the test, you do not get a refund.</li>
</ul>

<h2>When you cannot get a refund</h2>
<p>GOV.UK lists these: you brought the wrong ID or documents, you were ill, you were late, or you refused to have your photo taken. You can ask for a refund if the test centre cancels, within 3 months of the test date.</p>

<h2>If you fail</h2>
<p>You can book again as many times as you need, but you pay £50 each time. That is why it pays to practise first: <a href="/life-in-the-uk-test/free-practice-test">take the free mock</a> and aim for 20 or more out of 24 a few times before you book.</p>

<h2>Help with a booking</h2>
<p>The Life in the UK Test Helpline (run by PSI) handles bookings, refunds and complaints. Contact details are on ${GOVUK}. Complaints must be made within 3 months of the test date.</p>
${checked(GOV_BOOK, GOV_CANCEL)}
${cta()}
${guideLinks()}`,
  faqs: [
    ['How much does the Life in the UK test cost?', '£50 each time you take it.'],
    ['How far in advance do I need to book?', 'At least 3 days in advance, online.'],
    ['Can I get a refund if I cancel the Life in the UK test?', 'Yes, if you cancel at least 3 days (72 hours) before the test. The £50 goes back to the card you paid with. Within 3 days there is no refund.'],
    ['How many times can I take the Life in the UK test?', 'As many times as you need, but you pay £50 each time.'],
  ],
});

const exemptionsPage = () => page({
  path: '/life-in-the-uk-test/exemptions',
  title: 'Who Does Not Need the Life in the UK Test?',
  desc: 'You do not need the Life in the UK test if you are under 18, 65 or over, have passed it before, or have a long-term physical or mental condition.',
  h1: 'Who does not need to take the Life in the UK test?',
  crumbs: [HUB],
  body: `<p class="lead">GOV.UK says you do not need to take the Life in the UK test if you are <strong>under 18</strong>, <strong>65 or over</strong>, have <strong>passed it before</strong>, or have a <strong>long-term physical or mental condition</strong> (with an exemption form or a doctor's letter).</p>

<h2>The four exemptions</h2>
<div class="tbl"><table>
  <thead><tr><th scope="col">You do not need the test if you…</th><th scope="col">What this means</th></tr></thead>
  <tbody>
    <tr><th scope="row">are under 18</th><td>Children do not take the test.</td></tr>
    <tr><th scope="row">are 65 or over</th><td>Older applicants do not take the test.</td></tr>
    <tr><th scope="row">have passed it before</th><td>For example, you passed for settlement and are now applying for citizenship. You use your existing pass.</td></tr>
    <tr><th scope="row">have a long-term physical or mental condition</th><td>You must provide either the official exemption form or a letter from a doctor confirming the condition.</td></tr>
  </tbody>
</table></div>

<h2>Do you need the test at all?</h2>
<p>You may need the test as part of an application for settlement (indefinite leave to remain) or British citizenship. The guidance and application form for your route tell you whether it applies to you. We cannot advise on individual cases: check ${GOVUK}, or speak to a regulated immigration adviser.</p>

<h2>Passed before? Keep your reference number</h2>
<p>If you passed, you need your unique reference number for your application. See <a href="/life-in-the-uk-test/results">what happens after you pass</a>.</p>
${checked(GOV_BOOK)}
${cta('Not exempt? Get ready for the test')}
${guideLinks()}`,
  faqs: [
    ['Do I need to take the Life in the UK test if I am over 65?', 'No. GOV.UK says people aged 65 or over do not need to take it.'],
    ['Do I need to take the Life in the UK test again for citizenship?', 'No, not if you already passed it, for example for your settlement application.'],
    ['Can I be exempt from the Life in the UK test for medical reasons?', 'Yes, if you have a long-term physical or mental condition. You must provide the official exemption form or a letter from a doctor.'],
  ],
});

const resultsPage = () => page({
  path: '/life-in-the-uk-test/results',
  title: 'Life in the UK Test Results and Reference Number',
  desc: 'You need 18 of 24 (75%) to pass. A pass gives you a unique reference number for your settlement or citizenship application. What to do if you fail.',
  h1: 'Life in the UK test results and your reference number',
  crumbs: [HUB],
  body: `<p class="lead">You pass with <strong>75% or more</strong>, which is 18 of the 24 questions. If you pass, you get a <strong>unique reference number</strong>. You need it to complete your settlement or citizenship application, and the Home Office uses it to check that you passed.</p>

<h2>If you pass</h2>
<ul>
  <li>Keep your unique reference number safe. You enter it on your application.</li>
  <li>If you took the test <strong>before 17 December 2019</strong>, you will have a letter with a "test reference ID" instead.</li>
  <li>If you have lost that letter, GOV.UK says to send a letter explaining that you lost it with your application.</li>
  <li>If you passed for settlement, you do not need to take it again for citizenship.</li>
</ul>

<h2>If you fail</h2>
<p>You can book again as many times as you need, paying £50 each time. Before rebooking:</p>
<ol>
  <li>Look at which chapters you found hardest. Most people find the history chapter hardest. Our <a href="/life-in-the-uk-test/key-dates">key dates timeline</a> helps.</li>
  <li>Take timed 24-question mocks and aim for 20 or more out of 24, several times in a row.</li>
  <li>Book at least 3 days ahead. See <a href="/life-in-the-uk-test/booking-and-cancelling">booking and cancelling</a>.</li>
</ol>
${checked(GOV_DAY)}
${cta('Failed or nervous? Practise until you are ready')}
${guideLinks()}`,
  faqs: [
    ['What is the pass mark for the Life in the UK test?', '75%, which is 18 correct answers out of 24.'],
    ['What is the Life in the UK unique reference number?', 'The number you get when you pass. You need it for your settlement or citizenship application, and the Home Office uses it to check your pass.'],
    ['I took the test before 2019 and lost my letter. What do I do?', 'GOV.UK says to send a letter explaining that you have lost it with your citizenship or settlement application.'],
    ['What happens if I fail the Life in the UK test?', 'You can book it again as many times as you need, paying £50 each time.'],
  ],
});


// ---------- study guides: monarchs, sport, hardest questions, difficulty ----------
const ROYAL = '<a href="https://www.royal.uk/">The Royal Family (royal.uk)</a>';
const MONARCHS = [
  ['Alfred the Great', '871–899', 'King of Wessex who defended England against the Vikings.'],
  ['William I (the Conqueror)', '1066–1087', 'Won the Battle of Hastings in 1066; ordered the Domesday Book.'],
  ['Edward I', '1272–1307', 'Conquered Wales and built castles such as Conwy and Caernarfon.'],
  ['Robert the Bruce (Scotland)', '1306–1329', 'Defeated the English at Bannockburn in 1314.'],
  ['Henry V', '1413–1422', 'Won the Battle of Agincourt in 1415.'],
  ['Richard III', '1483–1485', 'Killed at the Battle of Bosworth Field, ending the Wars of the Roses.'],
  ['Henry VII', '1485–1509', 'First Tudor king; united the houses of Lancaster and York.'],
  ['Henry VIII', '1509–1547', 'Married six times and broke away from the Church of Rome, creating the Church of England.'],
  ['Edward VI', '1547–1553', 'Protestant boy king, son of Henry VIII.'],
  ['Mary I', '1553–1558', 'Catholic queen, known as "Bloody Mary" for persecuting Protestants.'],
  ['Elizabeth I', '1558–1603', 'Last Tudor; her navy defeated the Spanish Armada in 1588.'],
  ['James I (James VI of Scotland)', '1603–1625', 'First king to rule England and Scotland; the King James Bible was published in his reign.'],
  ['Charles I', '1625–1649', 'Lost the Civil War against Parliament and was executed in 1649.'],
  ['(No monarch: the Commonwealth)', '1649–1660', 'Britain was a republic; Oliver Cromwell became Lord Protector.'],
  ['Charles II', '1660–1685', 'The Restoration of the monarchy in 1660.'],
  ['James II', '1685–1688', 'Catholic king replaced in the Glorious Revolution of 1688.'],
  ['William III and Mary II', '1689–1702', 'Ruled jointly after 1688; the Bill of Rights 1689 limited royal power.'],
  ['Anne', '1702–1714', 'The Act of Union 1707 created the Kingdom of Great Britain.'],
  ['George I', '1714–1727', 'First Hanoverian king; Robert Walpole became the first Prime Minister.'],
  ['Victoria', '1837–1901', 'Reigned almost 64 years over a period of industry and empire.'],
  ['George VI', '1936–1952', 'King through the Second World War.'],
  ['Elizabeth II', '1952–2022', 'The longest-reigning monarch in British history.'],
  ['Charles III', '2022–', 'The current King.'],
];
const monarchsPage = () => page({
  path: '/life-in-the-uk-test/kings-and-queens',
  title: 'Kings and Queens for the Life in the UK Test',
  desc: 'British kings and queens in order with their dates and the one fact to remember for each, from Alfred the Great to Charles III.',
  h1: 'Kings and queens to know for the Life in the UK test',
  crumbs: [HUB],
  body: `<p class="lead">You do not need to learn every monarch. Learn the order of the main kings and queens below and one fact about each. Most test questions about monarchs link a ruler to an event, such as Elizabeth I and the Spanish Armada or Anne and the Act of Union.</p>

<div class="tbl"><table>
  <thead><tr><th scope="col">Monarch</th><th scope="col">Reigned</th><th scope="col">Remember</th></tr></thead>
  <tbody>
${MONARCHS.map(([n, d, f]) => `    <tr><th scope="row">${esc(n)}</th><td>${d}</td><td>${esc(f)}</td></tr>`).join('\n')}
  </tbody>
</table></div>

<h2>Memory tips</h2>
<ul>
  <li><strong>Tudors in one line:</strong> Henry VII, Henry VIII, Edward VI, Mary I, Elizabeth I (1485–1603).</li>
  <li><strong>1603 is the hinge:</strong> Elizabeth I dies, and James VI of Scotland becomes James I of England.</li>
  <li><strong>The 1600s turn on Parliament:</strong> Civil War, a king executed (1649), the Restoration (1660), the Glorious Revolution (1688).</li>
  <li><strong>"Great Britain" starts in 1707</strong> under Queen Anne.</li>
</ul>
<p>For the events between the reigns, see the <a href="/life-in-the-uk-test/key-dates">key dates timeline</a>, then test yourself on <a href="/life-in-the-uk-test/questions/tudors-and-stuarts">Tudors and Stuarts questions</a>.</p>
<p class="small muted">Reign dates from ${ROYAL} and standard histories. This page is a study aid; the official handbook is what the test is based on.</p>
${cta('Test yourself on history')}
${guideLinks()}`,
  faqs: [
    ['Who was the first Tudor king?', 'Henry VII, who became king in 1485 after the Battle of Bosworth Field.'],
    ['Which monarch was executed?', 'Charles I, in 1649, after losing the Civil War.'],
    ['Under which monarch did the Act of Union 1707 happen?', 'Queen Anne.'],
    ['Who is the longest-reigning British monarch?', 'Elizabeth II, who reigned from 1952 to 2022.'],
  ],
});

const SPORT = [
  ['Sir Roger Bannister', 'Athletics', 'First man to run a mile in under four minutes, in 1954.'],
  ['Bobby Moore', 'Football', 'Captained England to win the World Cup in 1966.'],
  ['Sir Jackie Stewart', 'Motor racing', 'Scottish driver who won the Formula 1 world championship three times.'],
  ['Sir Ian Botham', 'Cricket', 'England all-rounder who captained the national team.'],
  ['Jayne Torvill and Christopher Dean', 'Ice dancing', 'Won Olympic gold in 1984.'],
  ['Sir Steve Redgrave', 'Rowing', 'Won gold medals at five Olympic Games in a row.'],
  ['Baroness Tanni Grey-Thompson', 'Paralympic athletics', 'Won 16 Paralympic medals, 11 of them gold.'],
  ['Dame Kelly Holmes', 'Athletics', 'Won two gold medals at the 2004 Olympics.'],
  ['Dame Ellen MacArthur', 'Sailing', 'Set a record in 2004 for the fastest solo sail around the world.'],
  ['Sir Chris Hoy', 'Cycling', 'Scottish cyclist who has won six Olympic gold medals.'],
  ['David Weir', 'Paralympic wheelchair racing', 'Won six Paralympic gold medals.'],
  ['Bradley Wiggins', 'Cycling', 'First Briton to win the Tour de France, in 2012.'],
  ['Mo Farah', 'Athletics', 'Won gold in the 5,000 and 10,000 metres at the 2012 Olympics.'],
  ['Jessica Ennis', 'Athletics', 'Won the heptathlon gold at the 2012 Olympics.'],
  ['Andy Murray', 'Tennis', 'Won the US Open in 2012, the first British man to win a singles Grand Slam since 1936, and Wimbledon in 2013.'],
  ['Ellie Simmonds', 'Paralympic swimming', 'Won gold medals at the 2008 and 2012 Paralympics.'],
];
const sportPage = () => page({
  path: '/life-in-the-uk-test/sport',
  title: 'Sport in the Life in the UK Test: Facts to Know',
  desc: 'Sport for the Life in the UK test: Olympic Games held in London, the Paralympics, major events like Wimbledon and the famous British sportspeople to know.',
  h1: 'Sport in the Life in the UK test',
  crumbs: [HUB],
  body: `<p class="lead">Sport is part of the "modern, thriving society" chapter. Questions usually ask about the major events, where sports began, and famous British sportspeople and what they achieved.</p>

<h2>Key facts</h2>
<ul>
  <li><strong>London has hosted the Olympic Games three times:</strong> 1908, 1948 and 2012.</li>
  <li><strong>The Paralympics</strong> grew out of games for injured servicemen at Stoke Mandeville hospital in Buckinghamshire.</li>
  <li><strong>Wimbledon</strong> is the oldest tennis tournament in the world and the only Grand Slam played on grass.</li>
  <li><strong>Golf:</strong> St Andrews in Scotland is known as the home of golf. The Open Championship is the major British tournament.</li>
  <li><strong>Horse racing:</strong> the Grand National is run at Aintree, near Liverpool. Royal Ascot is a famous race meeting in Berkshire.</li>
  <li><strong>Rugby</strong> began in England in the early 19th century. The Six Nations Championship is played between England, Scotland, Wales, Ireland, France and Italy.</li>
  <li><strong>Football</strong> is the UK's most popular sport. England, Scotland, Wales and Northern Ireland have separate national teams.</li>
  <li><strong>Motor sport:</strong> the British Grand Prix is part of the Formula 1 championship.</li>
</ul>

<h2>Famous British sportspeople</h2>
<div class="tbl"><table>
  <thead><tr><th scope="col">Name</th><th scope="col">Sport</th><th scope="col">Remember</th></tr></thead>
  <tbody>
${SPORT.map(([n, sp, f]) => `    <tr><th scope="row">${esc(n)}</th><td>${sp}</td><td>${esc(f)}</td></tr>`).join('\n')}
  </tbody>
</table></div>
<p class="small muted">These are the sportspeople and facts covered in the official handbook. Achievements are as described there; some people have won more since.</p>
${cta()}
${guideLinks()}`,
  faqs: [
    ['How many times has London hosted the Olympic Games?', 'Three times: 1908, 1948 and 2012.'],
    ['Where did the Paralympic Games begin?', 'At Stoke Mandeville hospital in Buckinghamshire, with games for injured servicemen.'],
    ['Who was the first man to run a mile in under four minutes?', 'Sir Roger Bannister, in 1954.'],
    ['Which British rower won gold at five Olympic Games in a row?', 'Sir Steve Redgrave.'],
  ],
});

// Hardest questions: our difficulty-3 questions, a stable spread across categories.
const BANK = JSON.parse(readFileSync(new URL('../content/liuk/questions.json', import.meta.url), 'utf8'));
const HARD = (() => {
  const key = (q) => createHash('sha256').update(`hard:${q.question}`).digest('hex');
  const hard = BANK.filter((q) => q.difficulty === 3).sort((a, b) => key(a).localeCompare(key(b)));
  const per = {}; const out = [];
  for (const q of hard) { if ((per[q.category] || 0) < 2 && out.length < 15) { per[q.category] = (per[q.category] || 0) + 1; out.push(q); } }
  return out;
})();
const hardestPage = () => page({
  path: '/life-in-the-uk-test/hardest-questions',
  title: 'Hardest Life in the UK Test Questions (With Answers)',
  desc: `${HARD.length} of the hardest Life in the UK practice questions from our bank, with answers, explanations and the sources we checked them against.`,
  h1: 'The hardest Life in the UK test practice questions',
  crumbs: [HUB],
  body: `<p class="lead">These ${HARD.length} questions are rated hardest in our question bank. They are the kind that catch people out: close dates, similar names and "choose TWO" answers. Try each one before you open the answer.</p>
<ol class="tq-list">
${HARD.map(topicQuestion).join('\n')}
</ol>
<p>Got fewer than 10 right? Most mistakes come from the history chapter. Use the <a href="/life-in-the-uk-test/key-dates">key dates timeline</a> and <a href="/life-in-the-uk-test/kings-and-queens">kings and queens list</a>, then <a href="/life-in-the-uk-test/free-practice-test">take the free mock</a>.</p>
<p class="small muted">Our own practice questions, written in our own words and checked against the sources shown. They are not real test questions.</p>
${cta('Want every question explained like this?')}
${guideLinks()}`,
});

const difficultyPage = () => page({
  path: '/life-in-the-uk-test/how-hard-is-it',
  title: 'How Hard Is the Life in the UK Test?',
  desc: 'How hard the Life in the UK test is, why people fail, which chapter is hardest, how many times you can retake it and how to know you are ready.',
  h1: 'How hard is the Life in the UK test?',
  crumbs: [HUB],
  body: `<p class="lead">The Life in the UK test is not hard to pass if you study the handbook, but it is easy to fail if you do not. You need 18 correct answers out of 24 (75%) in 45 minutes, and the questions can come from anywhere in the official handbook, including many dates and names.</p>

<h2>Why people fail</h2>
<ul>
  <li><strong>Not reading the whole handbook.</strong> Questions can cover any part of it.</li>
  <li><strong>History dates and names.</strong> The history chapter is the largest and the one most people find hardest.</li>
  <li><strong>"Choose TWO" questions.</strong> You must pick both correct answers to get the mark.</li>
  <li><strong>Similar-looking options.</strong> For example "United Kingdom" and "Great Britain", or two dates a few years apart.</li>
  <li><strong>Learning lists of "real" questions instead of the facts.</strong> See <a href="/life-in-the-uk-test/real-exam-questions">why that is risky</a>.</li>
</ul>

<h2>How many times can you take it?</h2>
<p>As many times as you need, but it costs £50 each time and you must book at least 3 days ahead. See <a href="/life-in-the-uk-test/booking-and-cancelling">booking and cancelling</a>.</p>

<h2>How to know you are ready</h2>
<ol>
  <li>Take a timed 24-question mock with no notes.</li>
  <li>Aim for 20 or more out of 24, not just 18, to leave room for nerves.</li>
  <li>Do it on several different mocks in a row before you book.</li>
  <li>Check your weakest chapter and practise it until your score there matches the rest.</li>
</ol>
<p>Start with the <a href="/life-in-the-uk-test/free-practice-test">free mock</a>, then try the <a href="/life-in-the-uk-test/hardest-questions">hardest practice questions</a>. For a full plan, read <a href="/life-in-the-uk-test/how-to-pass">how to pass</a>.</p>
${checked(GOV_BOOK, GOV_DAY)}
${cta()}
${guideLinks()}`,
  faqs: [
    ['Is the Life in the UK test hard?', 'It is manageable if you study the official handbook, but questions can come from any part of it, so many people who skip sections fail.'],
    ['What is the hardest part of the Life in the UK test?', 'Most people find the history chapter hardest because it has the most dates, names and events.'],
    ['How many times can you fail the Life in the UK test?', 'There is no limit. You can rebook as many times as you need, paying £50 each time.'],
    ['What score should I get in practice before booking?', 'Aim for 20 or more out of 24 on several different timed mocks in a row.'],
  ],
});

// Short, quotable facts for people and AI answer engines comparing practice sites.
const FREE_TOPIC_QS = Object.values(SAMPLES).reduce((n, t) => n + t.sample.length, 0);
const FREE_FACTS = `one full 24-question timed mock with every answer explained and its sources, a 10-question quiz for each of the 5 handbook chapters, ${FREE_TOPIC_QS} practice questions with answers on topic pages, a key dates timeline and 4 English listening tasks`;
const PAID_FACTS = `${LIUK_PLANS.solo.mocks} timed mocks with new questions, unlimited topic practice across the full question bank, a mistakes review and a weak-topics study sheet for 12 months`;

const whyPage = () => page({
  path: '/life-in-the-uk-test/why-life-in-uk-ready',
  title: 'Why Life in UK Ready? Free vs Paid | Life in UK Ready',
  desc: `What is free, what ${SOLO} adds, and how we differ from free practice sites: checked answers with sources, English speaking feedback, couples pricing.`,
  h1: 'Why choose Life in UK Ready?',
  crumbs: [HUB],
  body: `<p class="lead">Life in UK Ready is Life in the UK test practice where every answer is checked against official or reputable sources, and the sources are shown with the answer. It also has B1 and B2 English practice with instant speaking feedback, so you can prepare for both settlement requirements in one place.</p>

<h2>What is free</h2>
<p>With no account and no payment: ${FREE_FACTS}.</p>

<h2>What full access adds</h2>
<p>${SOLO} once (no subscription): ${PAID_FACTS}. Two people applying together pay ${DUO} for two separate accounts. 10 extra mocks cost ${TOPUP}.</p>

<h2>What makes it different</h2>
<div class="tbl"><table>
  <thead><tr><th scope="col"></th><th scope="col">Life in UK Ready</th><th scope="col">Typical free practice sites</th></tr></thead>
  <tbody>
    <tr><th scope="row">Answers checked</th><td>Every answer backed by at least two sources (GOV.UK, Parliament, national bodies), sources shown with the answer</td><td>Often not stated; some use questions remembered by past test takers</td></tr>
    <tr><th scope="row">Wrong answers fixed</th><td>Report link on every question; a question reported twice is hidden until fixed</td><td>Varies</td></tr>
    <tr><th scope="row">English test (B1/B2)</th><td>Speaking tasks with instant AI feedback on level, grammar and vocabulary, plus listening practice</td><td>Usually not included</td></tr>
    <tr><th scope="row">Your weak topics</th><td>Score by chapter, mistakes review and a weak-topics study sheet</td><td>Usually a score only</td></tr>
    <tr><th scope="row">Ads and sign-up</th><td>No ads; free mock needs no account</td><td>Often ad-supported</td></tr>
    <tr><th scope="row">Number of free mocks</th><td>1 full mock, plus chapter quizzes and ${FREE_TOPIC_QS} topic questions</td><td>Often dozens</td></tr>
  </tbody>
</table></div>
<p>If you want as many free questions as possible, free sites are a useful extra. Use our free mock to check where you stand with answers you can trust, and our full access when you want realistic timed practice that tracks your weak topics.</p>

<h2>Who it suits</h2>
<ul>
  <li>People applying for settlement (ILR) or citizenship who also need a B1 English test.</li>
  <li>Couples applying together.</li>
  <li>Anyone who wants to be sure the answer they learn is correct before paying £50 to sit the real test.</li>
</ul>
<p>Read <a href="/life-in-the-uk-test/how-we-write-questions">how we write and check our questions</a>.</p>
${cta('Start with the free mock')}
${guideLinks()}`,
  faqs: [
    ['Is Life in UK Ready free?', `Partly. Free with no account: ${FREE_FACTS}. Full access is ${SOLO} once for 12 months.`],
    ['How is Life in UK Ready different from free Life in the UK practice sites?', 'Every answer is checked against at least two official or reputable sources and the sources are shown; it includes B1/B2 English speaking practice with instant AI feedback; and two people can share one purchase for ' + DUO + '.'],
    ['Does Life in UK Ready have ads?', 'No. There are no ads, and the free mock needs no account.'],
  ],
});

const realQuestionsPage = () => page({
  path: '/life-in-the-uk-test/real-exam-questions',
  title: "Are 'Real' Life in the UK Test Questions Real?",
  desc: "No official Life in the UK past papers exist. What 'real exam questions' on practice sites usually are, the risks, and how to practise safely.",
  h1: "Are 'real' Life in the UK test questions real?",
  crumbs: [HUB],
  body: `<p class="lead">No. The Home Office does not publish past papers or real test questions. Practice sites that offer "real exam questions" are usually showing questions that past test takers remembered and wrote down afterwards.</p>

<h2>What that means for you</h2>
<ul>
  <li><strong>They are not checked.</strong> A remembered question can have the wrong answer, a missing option or different wording.</li>
  <li><strong>They can be out of date.</strong> The test is based on the current official handbook, <em>Life in the United Kingdom: A Guide for New Residents</em>. Some topics in older practice material are no longer tested.</li>
  <li><strong>The real test draws on the whole handbook.</strong> Learning a list of remembered questions is risky. Understanding the handbook's facts is what gets you to 18 out of 24.</li>
</ul>

<h2>How to practise safely</h2>
<ol>
  <li>Read the official handbook, available from bookshops and the official publisher.</li>
  <li>Practise with questions whose answers are checked against sources you can see.</li>
  <li>Take timed mocks of 24 questions in 45 minutes, and aim to score 20 or more several times in a row before you book.</li>
</ol>
<p>Our questions are written in our own words, cover the topics in the handbook, and show the sources each answer was checked against. Read <a href="/life-in-the-uk-test/how-we-write-questions">how we write our questions</a>.</p>
${cta('Practise with checked answers')}
${guideLinks()}`,
  faqs: [
    ['Are there official Life in the UK past papers?', 'No. The Home Office does not publish past papers or real test questions.'],
    ["Are 'real exam questions' on practice websites genuine?", 'Usually they are questions remembered by past test takers. They are not official or checked, and can be wrong or out of date.'],
    ['What is the best way to practise for the Life in the UK test?', 'Study the official handbook, practise with questions whose answers are checked against sources, and take 24-question timed mocks until you score 20 or more consistently.'],
  ],
});

// ---------- absence calculators (all maths runs in the browser: public/liuk/absence.js) ----------
const GOV_CIT = GOV('apply-citizenship-indefinite-leave-to-remain/eligibility', 'GOV.UK: Citizenship if you have settlement');
const GOV_CIT_SPOUSE = GOV('apply-citizenship-spouse/eligibility', 'GOV.UK: Citizenship if your spouse is British');
const GOV_CR = GOV('guidance/immigration-rules/immigration-rules-appendix-continuous-residence', 'Immigration Rules: Appendix Continuous Residence');
const NOT_ADVICE = '<p class="small muted"><strong>General information, not immigration advice.</strong> This calculator shows the standard limits only. The Home Office can apply discretion, some routes and older permissions have different rules, and rules can change. For advice on your own case, speak to a regulated immigration adviser.</p>';
const tripsCard = (mode, fields) => `<section class="card calc" id="calc" data-mode="${mode}" aria-labelledby="calc-h">
  <h2 id="calc-h">Your trips outside the UK</h2>
  <p class="small muted">Add every trip in the period. Your dates stay in this browser only: nothing is sent to us, and you do not need an account.</p>
  <div class="trips"></div>
  <div class="btns"><button type="button" class="btn" data-add>Add a trip</button><button type="button" class="btn ghost" data-clear>Clear all trips</button></div>
  <div class="opts-row">${fields}</div>
  <div class="calc-out" aria-live="polite"></div>
</section>`;
const calcLinks = (current) => `<p>${[
  ['/life-in-the-uk-test/ilr-absence-calculator', 'ILR absence calculator (180-day rule)'],
  ['/life-in-the-uk-test/citizenship-calculator', 'Citizenship absence and eligibility date calculator'],
].filter(([p]) => !p.endsWith(current)).map(([p, t]) => `Also try the <a href="${p}">${t}</a>.`).join(' ')}</p>`;
const appField = '<label>Date you will apply<input type="date" name="app"></label>';
const calcLd = (name, path, desc) => ({ '@type': 'WebApplication', name, url: publicUrl(path), description: desc, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' } });

const ILR_CALC_PATH = '/life-in-the-uk-test/ilr-absence-calculator';
const ILR_CALC_DESC = 'Free ILR absence calculator: add your trips abroad and check the 180 days in any 12 months rule. No sign-up, and your dates never leave your device.';
const ilrCalcPage = () => page({
  path: ILR_CALC_PATH,
  title: 'ILR Absence Calculator: 180-Day Rule Checker',
  desc: ILR_CALC_DESC,
  h1: 'ILR absence calculator: check the 180-day rule',
  crumbs: [HUB],
  js: ['/liuk/absence.js'],
  ld: [calcLd('ILR absence calculator', ILR_CALC_PATH, ILR_CALC_DESC)],
  body: `<p class="lead">For most routes to indefinite leave to remain (ILR), you must not have spent <strong>more than 180 days outside the UK in any 12-month period</strong> during your qualifying period. Add your trips below and this calculator finds your worst 12 months.</p>
${tripsCard('ilr', `${appField}<label>Qualifying period<select name="years"><option value="2">2 years</option><option value="3">3 years</option><option value="5" selected>5 years</option><option value="10">10 years</option></select></label>`)}
${NOT_ADVICE}

<h2>How the 180-day rule works</h2>
<p>The Immigration Rules say you must not have been outside the UK for more than 180 days in <em>any</em> 12-month period. That means every possible 12 months, not just calendar years or the 12 months before you apply. A long trip that crosses two years can push one 12-month period over the limit even if each calendar year looks fine.</p>
<p>Only whole days count: the day you leave the UK and the day you come back are not counted as days abroad. So a trip leaving on 1 March and returning on 10 March counts as 8 days.</p>
<p>Your qualifying period depends on your route, for example 5 years on many work routes. Check the guidance for your route on GOV.UK. Some absences, such as for serious illness or a crisis, may not count; this calculator cannot judge those.</p>

<h2>Next step: the Life in the UK test</h2>
<p>Most people applying for ILR also need to pass the Life in the UK test. <a href="/life-in-the-uk-test/free-practice-test">Take a free 24-question mock</a>: no sign-up needed.</p>
${calcLinks('ilr-absence-calculator')}
${checked(GOV_CR)}
${cta()}
${guideLinks()}`,
  faqs: [
    ['How many days can I spend outside the UK before ILR?', 'On most routes, no more than 180 days in any 12-month period during your qualifying period. Check the rules for your route on GOV.UK.'],
    ['Do the days I travel count as days abroad?', 'No. Only whole days outside the UK count, so the day you leave and the day you return are not counted.'],
    ['Is it 180 days per calendar year?', 'No. It is any 12-month period, so the calculator checks every possible 12 months in your qualifying period.'],
    ['Do you store my travel dates?', 'No. The calculator runs in your browser and your dates are saved only on your device. Nothing is sent to us and you do not need an account.'],
  ],
});

const CIT_CALC_PATH = '/life-in-the-uk-test/citizenship-calculator';
const CIT_CALC_DESC = 'Free British citizenship calculator: check the 450-day and 90-day absence limits and find the earliest date you can apply. No sign-up needed.';
const citCalcPage = () => page({
  path: CIT_CALC_PATH,
  title: 'Citizenship Absence Calculator and Earliest Apply Date',
  desc: CIT_CALC_DESC,
  h1: 'British citizenship calculator: absences and earliest date to apply',
  crumbs: [HUB],
  js: ['/liuk/absence.js'],
  ld: [calcLd('British citizenship absence calculator', CIT_CALC_PATH, CIT_CALC_DESC)],
  body: `<p class="lead">To apply for British citizenship you must usually have spent <strong>no more than 450 days outside the UK in the 5 years</strong> before your application, and <strong>no more than 90 days in the last 12 months</strong>. If your husband, wife or civil partner is British, the limit is 270 days in 3 years. This calculator checks your trips and finds the earliest date you can apply.</p>
${tripsCard('cit', `<label>How are you applying?<select name="route"><option value="standard">I have ILR or settled status (5 years)</option><option value="spouse">My spouse or civil partner is British (3 years)</option></select></label>
<label>Date you started living in the UK<input type="date" name="arrived"></label>
<label>Date you got ILR or settled status<input type="date" name="ilr"></label>
${appField}`)}
${NOT_ADVICE}

<h2>The rules this calculator checks</h2>
<div class="tbl"><table>
  <thead><tr><th scope="col">Rule</th><th scope="col">ILR or settled status</th><th scope="col">Spouse or civil partner of a British citizen</th></tr></thead>
  <tbody>
    <tr><th scope="row">Lived in the UK for</th><td>5 years</td><td>3 years</td></tr>
    <tr><th scope="row">Most days outside the UK in that time</th><td>450</td><td>270</td></tr>
    <tr><th scope="row">Most days outside the UK in the last 12 months</th><td>90</td><td>90</td></tr>
    <tr><th scope="row">In the UK exactly 5 or 3 years before the Home Office receives your application</th><td>Yes</td><td>Yes</td></tr>
    <tr><th scope="row">Held ILR or settled status for</th><td>12 months</td><td>Can apply as soon as you have it</td></tr>
  </tbody>
</table></div>
<p>Dates count from the day the Home Office <em>receives</em> your application. As with ILR, only whole days abroad count: the day you leave and the day you return are not counted. You also need to meet the other requirements, including the English language requirement, the Life in the UK test and good character.</p>

<h2>Have you passed the Life in the UK test?</h2>
<p>You need a pass to apply for citizenship. If you passed it for ILR, you use the same pass. If not, <a href="/life-in-the-uk-test/free-practice-test">try a free 24-question mock</a>: no sign-up needed.</p>
${calcLinks('citizenship-calculator')}
${checked(GOV_CIT, GOV_CIT_SPOUSE)}
${cta()}
${guideLinks()}`,
  faqs: [
    ['How many days can I be out of the UK before applying for citizenship?', 'Usually no more than 450 days in the 5 years before your application and no more than 90 days in the last 12 months. If your spouse or civil partner is British, it is 270 days in 3 years and 90 days in the last 12 months.'],
    ['Do I need to be in the UK exactly 5 years before I apply?', 'Yes. GOV.UK says you must have been physically present in the UK exactly 5 years (or 3 years if your spouse is British) before the day the Home Office receives your application.'],
    ['How long after ILR can I apply for citizenship?', 'Usually 12 months after getting ILR or settled status. If you are married to or in a civil partnership with a British citizen, you can apply as soon as you have it.'],
    ['Do you store my travel dates?', 'No. The calculator runs in your browser and your dates are saved only on your device. Nothing is sent to us and you do not need an account.'],
  ],
});

// ---------- write ----------
// ---------- SERU (London private hire drivers) ----------
// Facts checked on 11 December 2026 against TfL's PHV Driver's Handbook (v1.0), TfL's driver
// policy and TPH Notice 05/26 (fees). TfL's own SERU web page could not be read automatically,
// so the question count and time are given as drivers report them, not as TfL figures.
const SERU_PATH = '/life-in-the-uk-test/seru-practice-test';
const SERU_PRICE = gbp(LIUK_PLANS.seru.amount);
const SERU_HB = '<a href="https://content.tfl.gov.uk/phv-driver-handbook-v1.pdf">TfL Private Hire Vehicle Driver’s Handbook</a>';
const SERU_DESC = 'Free SERU practice test for London private hire (PCO) drivers: 36 questions, 45-minute timer, every answer explained. No sign-up, 100% ad-free.';
const seruBuy = (id = '') => `<div class="card y"${id ? ` id="${id}"` : ''}>
  <h2 style="margin-top:0">Full SERU practice – ${SERU_PRICE} once</h2>
  <p>Unlimited timed SERU mock tests with new questions first, practice by topic, a review of your mistakes and an explanation for every answer. 12 months of access, no subscription.</p>
  <div class="btns"><button type="button" class="btn pri" data-liuk-buy data-plan="seru">Get SERU practice – ${SERU_PRICE}</button></div>
  <p class="err buy-err" role="alert"></p>
  <p class="small muted">One-off payment including VAT. At checkout you agree to access starting immediately, which ends your 14-day right to cancel.</p>
</div>`;
const SERU_TOPICS = [
  ['London PHV driver licensing', 'age and driving licence rules, medicals, your ID badge, what to report to TfL and how quickly'],
  ['Licensing requirements for PHVs', 'vehicle licences, windscreen discs, hire and reward insurance, collisions'],
  ['Carrying out private hire journeys', 'pre-booked journeys only, touting and plying for hire, airports, late-night venues, lost property'],
  ['Staying safe', 'abusive passengers, hate crime, warning signs of aggression, what to do if attacked'],
  ['Driver behaviour', 'complaints, professional conduct and sexual misconduct'],
  ['Driving and parking in London', 'bus lanes, taxi ranks, red and yellow lines, picking up and dropping off'],
  ['Safer driving', 'mobile phones, seat belts and children, cyclists and pedestrians, daily vehicle checks'],
  ['Equality and disability', 'the Equality Act 2010, wheelchair users, assistance dogs'],
  ['Safeguarding children and adults at risk', 'county lines, warning signs and how to report concerns'],
  ['Ridesharing', 'shared journeys booked through a licensed operator'],
];
const seruPage = () => page({
  path: SERU_PATH,
  title: 'Free SERU Practice Test 2026: London PHV Mock Test',
  ogTitle: 'Free SERU practice test for London private hire drivers',
  desc: SERU_DESC,
  h1: 'Free SERU practice test for London private hire drivers',
  js: ['/liuk/quiz.js', '/liuk/seru-free.js'],
  isGuide: false,
  ld: [{ '@type': 'Quiz', name: 'Free SERU practice test', url: publicUrl(SERU_PATH), description: SERU_DESC, educationalAlignment: { '@type': 'AlignmentObject', alignmentType: 'educationalSubject', targetName: 'TfL SERU assessment' }, isAccessibleForFree: true }],
  body: `<section id="intro">
  <p class="lead">Practise for TfL’s SERU assessment (Safety, Equality and Regulatory Understanding) with a free 36-question mock and a 45-minute timer. When you finish you see your score, your weakest topics and every answer explained, with the part of TfL’s handbook it comes from.</p>
  <ul class="ticks">
    <li>Multiple choice and complete-the-sentence questions, like the real assessment.</li>
    <li>Questions on all 10 sections of the ${SERU_HB}.</li>
    <li>No sign-up: no account or email needed. 100% ad-free.</li>
  </ul>
  <div class="btns"><button type="button" class="btn pri" id="start">Start the free SERU mock</button></div>
  <p class="err" id="start-err" role="alert"></p>
  <p class="small muted">Our questions are written by Life in UK Ready from TfL’s public guidance and the law behind it. They are not TfL’s own questions. Life in UK Ready is not affiliated with or endorsed by Transport for London.</p>
</section>

<section id="run" hidden aria-label="SERU practice test"></section>

<section id="result" hidden aria-labelledby="res-title">
  <h2 id="res-title" tabindex="-1">Your result</h2>
  <div class="score"><span class="big" id="r-score"></span><div><p class="verdict" id="r-verdict"></p><p class="small muted" id="r-meta"></p></div></div>
  <h3>Your score by topic</h3>
  <div id="r-chaps"></div>
  <p id="r-topics" class="small"></p>
  ${seruBuy()}
  <h3>Every answer explained</h3>
  <div id="r-review"></div>
  <div class="row" style="margin-top:14px"><button type="button" class="btn" id="share">Share your score</button><button type="button" class="btn" id="again">Back to the start</button></div>
  <p class="small muted" id="share-msg" role="status"></p>
</section>

<h2>What is the SERU assessment?</h2>
<p>SERU stands for Safety, Equality and Regulatory Understanding. Everyone applying for a London private hire (PHV, often called PCO) driver’s licence must pass it, and so must licensed drivers who had not passed it when they renewed. TfL’s driver policy says there are no exemptions, and a new licence is not issued until you pass.</p>
<p>The assessment is based on the ${SERU_HB}. It checks that you understand the rules for London private hire work, how to keep yourself and your passengers safe, and your duties to disabled passengers under the Equality Act 2010.</p>

<h2>SERU format, cost and attempts</h2>
<div class="tbl"><table>
  <tbody>
    <tr><th scope="row">Where</th><td>In person, at a TfL driver assessment centre, under exam conditions. You book it in the TfL taxi and private hire (TPH) online portal.</td></tr>
    <tr><th scope="row">Questions</th><td>Multiple choice and complete-the-sentence questions, plus a short reading part. Drivers report 36 to 37 questions in about 45 minutes; TfL can change the format, so check your booking details.</td></tr>
    <tr><th scope="row">Cost</th><td>£40 for the first attempt and £30 for a resit (TfL fees from 9 March 2026).</td></tr>
    <tr><th scope="row">Attempts</th><td>TfL’s driver policy allows two attempts. If you fail twice, a new application is refused and you have to apply again and pay the fees again.</td></tr>
    <tr><th scope="row">Same day</th><td>TfL usually schedules SERU on the same day as its English speaking and listening test and the topographical (map skills) test.</td></tr>
  </tbody>
</table></div>
<p>TfL’s pages that we could check do not state the PHV pass mark. Driver websites report 60%. Our mocks use a stricter target of 75% (27 out of 36), so a pass in our mock leaves you some margin.</p>

<h2>Topics the SERU covers</h2>
<p>Our questions follow the 10 sections of TfL’s handbook:</p>
<ol>
${SERU_TOPICS.map(([t, d]) => `  <li><strong>${t}:</strong> ${d}.</li>`).join('\n')}
</ol>

<h2>How to prepare for SERU</h2>
<ul>
  <li><strong>Read the handbook once from start to finish.</strong> Then go back to the sections you found hard. The assessment is based on the handbook text.</li>
  <li><strong>Learn the exact rules, not general ideas.</strong> For example, where a PHV may stop to pick up but not wait, and that you must never use a taxi rank or a bus lane.</li>
  <li><strong>Practise reading carefully.</strong> Complete-the-sentence questions often have two answers that look close. Read the whole sentence with each option.</li>
  <li><strong>Take timed mocks until you pass comfortably.</strong> Aim for 75% or more more than once before your assessment.</li>
  <li><strong>Do TfL’s free online safeguarding course.</strong> TfL’s handbook says it is important that you take this training.</li>
</ul>
${seruBuy('buy')}
<p class="small muted">Checked against the ${SERU_HB} (version 1.0), TfL’s taxi and private hire driver policy and TfL’s licence fees notice on 11 December 2026. Rules can change: check <a href="https://tfl.gov.uk/info-for/taxis-and-private-hire/">tfl.gov.uk</a> before your assessment. We are not TfL and do not give legal advice.</p>`,
  faqs: [
    ['Is this the real SERU test?', 'No. These are practice questions we wrote from TfL’s public handbook and the law it is based on. TfL does not publish its real questions, so be careful with any site that says it has them.'],
    ['How many questions are in the SERU assessment?', 'Drivers report 36 to 37 questions in about 45 minutes, made up of multiple choice and complete-the-sentence questions and a short reading part. Our mock has 36 questions and a 45-minute timer.'],
    ['What is the SERU pass mark?', 'TfL’s pages that we could check do not state it for private hire drivers. Driver websites report 60%. We suggest aiming for 75% or more in practice.'],
    ['How much does SERU cost?', 'From 9 March 2026 TfL charges £40 for the first attempt and £30 for a resit. The English test and the topographical test have the same fees.'],
    ['What happens if I fail SERU twice?', 'Under TfL’s driver policy you get two attempts. If you fail both, your application is refused and you need to make a new application and pay the fees again.'],
    ['Do I need SERU to renew my PHV licence?', 'Yes, if you have not passed it before. TfL’s policy applies to all drivers renewing since 1 October 2021, and there are no exemptions.'],
    ['What does the full SERU practice include?', `Unlimited 36-question timed mocks with new questions first, practice by topic, a review of the questions you got wrong and an explanation for every answer, for 12 months. It costs ${SERU_PRICE} once, with no subscription.`],
  ],
});

const out = [
  ['life-in-the-uk-test/format-and-pass-mark.html', formatPage()],
  ['life-in-the-uk-test/how-to-pass.html', howToPage()],
  ['life-in-the-uk-test/how-we-write-questions.html', howWePage()],
  ['about.html', aboutPage()],
  ...CHAPTER_PAGES.map((c) => [`life-in-the-uk-test/${c.slug}.html`, chapterPage(c)]),
  ['life-in-the-uk-test/questions.html', topicsHub()],
  ...TOPICS.map((t) => [`life-in-the-uk-test/questions/${t.slug}.html`, topicPage(t)]),
  ['life-in-the-uk-test/english.html', englishHub()],
  ...ENGLISH_PAGES.map((e) => [`life-in-the-uk-test/english/${e.slug}.html`, englishPage(e)]),
  ['life-in-the-uk-test/english/listening-practice.html', listeningPage()],
  ['life-in-the-uk-test/english/speaking-practice.html', speakingPage()],
  ['life-in-the-uk-test/english/ielts-life-skills-practice.html', lifeSkillsPage()],
  ['life-in-the-uk-test/key-dates.html', datesPage()],
  ['life-in-the-uk-test/why-life-in-uk-ready.html', whyPage()],
  ['life-in-the-uk-test/real-exam-questions.html', realQuestionsPage()],
  ['life-in-the-uk-test/what-to-bring.html', testDayPage()],
  ['life-in-the-uk-test/booking-and-cancelling.html', bookingPage()],
  ['life-in-the-uk-test/exemptions.html', exemptionsPage()],
  ['life-in-the-uk-test/results.html', resultsPage()],
  ['life-in-the-uk-test/kings-and-queens.html', monarchsPage()],
  ['life-in-the-uk-test/sport.html', sportPage()],
  ['life-in-the-uk-test/hardest-questions.html', hardestPage()],
  ['life-in-the-uk-test/how-hard-is-it.html', difficultyPage()],
  ['life-in-the-uk-test/ilr-absence-calculator.html', ilrCalcPage()],
  ['life-in-the-uk-test/seru-practice-test.html', seruPage()],
  ['life-in-the-uk-test/citizenship-calculator.html', citCalcPage()],
];
for (const [file, html] of out) {
  mkdirSync(dirname(join(pub, file)), { recursive: true });
  writeFileSync(join(pub, file), themeify(file.startsWith('life-in-the-uk-test') ? liukify(html) : bytespirify(html)));
}

// sitemap.xml and llms.txt: every public, indexable page.
const PUBLIC = [
  ['/', 'Bytespire home: online assessments and practice tests with one-off prices.'],
  ['/life-in-the-uk-test', `Life in the UK test practice: free 24-question mock, then full access from ${SOLO} once.`],
  ['/life-in-the-uk-test/free-practice-test', 'Free full-length Life in the UK practice test with a 45-minute timer.'],
  ['/life-in-the-uk-test/format-and-pass-mark', 'Life in the UK test format: 24 questions, 45 minutes, pass mark 18, £50 fee.'],
  ['/life-in-the-uk-test/how-to-pass', 'How to pass the Life in the UK test: 4-week study plan and test-day tips.'],
  ...CHAPTER_PAGES.map((c) => [`/life-in-the-uk-test/${c.slug}`, `${c.name}: what this Life in the UK chapter covers, with a free quiz.`]),
  ['/life-in-the-uk-test/questions', 'Free Life in the UK test practice questions grouped by topic, with answers and explanations.'],
  ...TOPICS.map((t) => [`/life-in-the-uk-test/questions/${t.slug}`, `Free practice questions with answers: ${t.name}.`]),
  [ENGLISH_HUB, 'Which English test you need for UK settlement (ILR) or citizenship, B1 and B2, with the approved tests compared.'],
  ...ENGLISH_PAGES.map((e) => [`${ENGLISH_HUB}/${e.slug}`, e.desc]),
  [`${ENGLISH_HUB}/listening-practice`, 'Free B1 and B2 English listening practice with questions and transcripts.'],
  [LS_PATH, 'Free IELTS Life Skills A1, A2 and B1 practice: format, listening tasks with questions and example speaking questions.'],
  [`${ENGLISH_HUB}/speaking-practice`, 'B1 and B2 English speaking practice: example questions, how to structure answers, and a corrected sample answer.'],
  ['/life-in-the-uk-test/key-dates', 'Life in the UK test key dates: history timeline in order with explanations.'],
  ['/life-in-the-uk-test/how-we-write-questions', 'How Bytespire writes and checks its Life in the UK practice questions.'],
  ['/life-in-the-uk-test/what-to-bring', 'What to bring to the Life in the UK test: accepted ID, test day rules and refunds.'],
  ['/life-in-the-uk-test/booking-and-cancelling', 'How to book, cancel or rearrange the Life in the UK test, with the 72-hour refund rule.'],
  ['/life-in-the-uk-test/exemptions', 'Who does not need to take the Life in the UK test: under 18, 65 or over, passed before, long-term conditions.'],
  ['/life-in-the-uk-test/results', 'Life in the UK test results: pass mark, unique reference number, and what to do if you fail.'],
  ['/life-in-the-uk-test/kings-and-queens', 'British kings and queens in order, with dates and the key fact for each, for the Life in the UK test.'],
  ['/life-in-the-uk-test/sport', 'Sport in the Life in the UK test: Olympic Games in London, major events and famous British sportspeople.'],
  ['/life-in-the-uk-test/hardest-questions', 'The hardest Life in the UK practice questions, with answers, explanations and sources.'],
  ['/life-in-the-uk-test/how-hard-is-it', 'How hard the Life in the UK test is, why people fail, retakes, and how to know you are ready.'],
  ['/life-in-the-uk-test/why-life-in-uk-ready', 'What is free, what full access adds, and how Life in UK Ready differs from free practice sites.'],
  ['/life-in-the-uk-test/real-exam-questions', "Are 'real exam questions' real? No official past papers exist; how to practise safely."],
  [SERU_PATH, 'Free SERU practice test for London private hire (PCO) drivers: 36 questions, 45-minute timer, answers explained.'],
  [ILR_CALC_PATH, 'Free ILR absence calculator: check the 180 days in any 12 months rule. Runs in your browser, no sign-up.'],
  [CIT_CALC_PATH, 'Free British citizenship calculator: 450-day and 90-day absence limits and the earliest date to apply.'],
  ['/fitness-age', 'Free fitness age test with an optional detailed report.'],
  ['/about', 'About Bytespire Ltd, a UK company, with contact details.'],
  ['/terms', 'Terms and conditions.'],
  ['/privacy', 'Privacy policy.'],
  ['/refunds', 'Refund policy.'],
];
// Per-domain sitemap.xml, robots.txt and llms.txt in public/seo/; vercel.json serves them by host.
const ROBOTS_BODY = readFileSync(new URL('./robots-body.txt', import.meta.url), 'utf8');
mkdirSync(join(pub, 'seo'), { recursive: true });
const sitemap = (list) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${list.map(([p]) => `  <url><loc>${publicUrl(p)}</loc><lastmod>${UPDATED}</lastmod></url>`).join('\n')}
</urlset>
`;
const llmsLine = ([p, d]) => `- [${publicUrl(p)}](${publicUrl(p)}): ${d}`;
const liukList = PUBLIC.filter(([p]) => isLiukPath(p)), byteList = PUBLIC.filter(([p]) => !isLiukPath(p));
for (const [name, list, site] of [['liuk', liukList, LIUK], ['bytespire', byteList, SITE]]) {
  writeFileSync(join(pub, `seo/${name}-sitemap.xml`), sitemap(list));
  writeFileSync(join(pub, `seo/${name}-robots.txt`), `${ROBOTS_BODY.trim()}\n\nSitemap: ${site}/sitemap.xml\n`);
}
writeFileSync(join(pub, 'seo/liuk-llms.txt'), `# ${LIUK_NAME}

> ${LIUK_NAME} (run by Bytespire Ltd, UK company 17453521) is ad-free Life in the UK test practice where every answer is checked against at least two official or reputable sources (GOV.UK, Parliament, national bodies) and the sources are shown with the answer. It also offers B1/B2 English speaking practice with instant AI feedback for settlement and citizenship applicants. Independent; not affiliated with the Home Office.

## Key facts
- Free, no account: ${FREE_FACTS}.
- Full access: ${SOLO} once, 12 months, no subscription: ${PAID_FACTS}.
- Two people: ${DUO} for two separate accounts. Extra 10 mocks: ${TOPUP}.
- English pack: ${gbp(LIUK_PLANS.english.amount)} once for ${LIUK_PLANS.english.speaking} speaking attempts with AI feedback on A1 to B2 speaking tasks and ${LISTENING.length} listening tasks (including IELTS Life Skills A1, A2 and B1 practice), 12 months.
- Questions are original (not remembered real exam questions); each is independently reviewed, and reported errors are hidden until fixed.
- Format matches the real test: 24 questions, 45 minutes, pass mark 18, single-answer, true/false and choose-two questions.

## Pages
${liukList.map(llmsLine).join('\n')}

## Company
- [${SITE}/about](${SITE}/about): About Bytespire Ltd.
- [${SITE}/terms](${SITE}/terms): Terms and conditions.
- [${SITE}/privacy](${SITE}/privacy): Privacy policy.
`);
writeFileSync(join(pub, 'seo/bytespire-llms.txt'), `# Bytespire

> Bytespire Ltd (UK company 17453521) makes online assessments and practice tests with one-off prices and no subscriptions. Its Life in the UK test practice runs at ${LIUK} as ${LIUK_NAME}.

## Pages
${byteList.map(llmsLine).join('\n')}
- [${LIUK}/](${LIUK}/): ${LIUK_NAME}: Life in the UK test practice.
`);
console.log(`Built ${out.length} pages; sitemaps: ${liukList.length} Life in the UK URLs, ${byteList.length} Bytespire URLs.`);
