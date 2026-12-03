#!/usr/bin/env node
// Builds a local cache of allowed source pages as plain text, so question writers and
// blind checkers search local files instead of the web (far fewer AI tokens).
// Page URLs come from site sitemaps, the GOV.UK search API and sources already in the
// bank. Output: content/liuk/drafts/sources/*.txt plus index.tsv (gitignored).
// Usage: node scripts/liuk-sources.mjs
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { sourceDomain } from '../lib/liuk-bank.js';

const OUT = new URL('../content/liuk/drafts/sources/', import.meta.url).pathname;
const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh) bytespire-source-check' };
const MAX_PAGES = 260;

// Topic words matched against page paths in sitemaps.
const KEYWORDS = `stonehenge skara-brae bronze-age iron-age roman hadrian boudica boudicca anglo-saxon sutton-hoo viking alfred
canute cnut hastings norman william-the-conqueror william-i domesday magna-carta black-death wars-of-the-roses bosworth henry-vii
henry-viii reformation anne-boleyn edward-vi mary-i elizabeth-i armada drake raleigh shakespeare james-i gunpowder civil-war
charles-i cromwell charles-ii restoration great-fire plague glorious-revolution william-iii mary-ii queen-anne union jacobite
george-i george-iii victoria albert industrial-revolution darwin brunel newton wren st-pauls nelson trafalgar wellington waterloo
florence-nightingale suffragette first-world-war second-world-war churchill dunkirk blitz battle-of-britain d-day empire
slavery abolition wilberforce harrison longitude cook`.split(/\s+/);

const GOVUK_QUERIES = [
  'how parliament works', 'house of lords', 'general election voting', 'register to vote', 'voting age', 'jury service',
  'magistrates court', 'crown court', 'types of court', 'supreme court', 'police powers', 'civil and criminal law',
  'devolution of powers', 'scottish parliament powers', 'welsh parliament senedd', 'northern ireland assembly',
  'prime minister role', 'cabinet office ministers', 'the opposition', 'human rights act', 'european convention on human rights',
  'equality act 2010', 'rule of law', 'fundamental british values', 'freedom of speech', 'volunteering', 'council tax',
  'national insurance', 'national health service history', 'crown dependencies', 'british overseas territories',
  'union flag', 'patron saints days', 'bank holidays', 'remembrance', 'national parks', 'national lottery',
  'citizenship ceremony',
];

const get = async (url, ms = 20000) => {
  try {
    const r = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.text() : null;
  } catch { return null; }
};
const locs = (xml) => [...(xml || '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

async function sitemapUrls(root, depth = 0) {
  const xml = await get(root);
  const found = locs(xml);
  if (/<sitemapindex/i.test(xml || '') && depth < 2) {
    const nested = await Promise.all(found.map((u) => sitemapUrls(u, depth + 1)));
    return nested.flat();
  }
  return found;
}

const hit = (url, extra = () => true) => {
  const path = new URL(url).pathname.toLowerCase();
  return extra(path) && KEYWORDS.some((k) => path.includes(k));
};

const candidates = new Map(); // url -> label
const add = (url, why) => { if (sourceDomain(url) && !candidates.has(url)) candidates.set(url, why); };

// 1. Sources already used by verified questions.
try {
  for (const q of JSON.parse(readFileSync(new URL('../content/liuk/questions.json', import.meta.url), 'utf8')))
    for (const s of [...(q.sources || []), q.check?.source].filter(Boolean)) add(s.url, 'bank');
} catch {}

// 2. Sitemaps, filtered by topic words.
const SITEMAPS = [
  ['https://www.royal.uk/sitemap.xml', () => true, 30],
  ['https://www.westminster-abbey.org/sitemap.xml', (p) => p.includes('/abbey-commemorations/'), 40],
  ['https://www.english-heritage.org.uk/sitemap.xml', (p) => p.includes('/learn/') || p.includes('/visit/places/'), 50],
  ['https://www.rmg.co.uk/sitemap.xml', (p) => p.includes('/stories/'), 30],
  ['https://www.nationaltrust.org.uk/sitemap.xml', () => true, 10],
];
for (const [root, filter, cap] of SITEMAPS) {
  const urls = (await sitemapUrls(root)).filter((u) => { try { return hit(u, filter); } catch { return false; } });
  urls.slice(0, cap).forEach((u) => add(u, 'sitemap'));
  console.log(`${new URL(root).hostname}: ${urls.length} topic pages (using up to ${cap})`);
}

// 3. GOV.UK search API.
for (const q of GOVUK_QUERIES) {
  const json = await get(`https://www.gov.uk/api/search.json?q=${encodeURIComponent(q)}&count=3&fields=link,title`);
  try { for (const r of JSON.parse(json).results) add(r.link.startsWith('http') ? r.link : `https://www.gov.uk${r.link}`, 'govuk'); } catch {}
}
console.log(`Candidate pages: ${candidates.size}`);

// Fetch, strip to text, save.
const decode = (s) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#039;|&rsquo;|&lsquo;/g, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
const toText = (html) => decode(html
  .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<\/(p|h\d|li|tr|div|section|article)>/gi, '\n')
  .replace(/<[^>]+>/g, ' '))
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 2).join('\n');

mkdirSync(OUT, { recursive: true });
const index = [];
const list = [...candidates.keys()].slice(0, MAX_PAGES);
let i = 0;
async function worker() {
  while (i < list.length) {
    const url = list[i++];
    const html = await get(url);
    if (!html) continue;
    const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim());
    const text = toText(html);
    if (text.length < 600) continue;
    const u = new URL(url);
    const file = `${u.hostname.replace(/^www\./, '')}${u.pathname}`.replace(/[^a-z0-9]+/gi, '_').slice(0, 120) + '.txt';
    writeFileSync(OUT + file, `URL: ${url}\nTITLE: ${title}\n\n${text}\n`);
    index.push([file, url, title, text.length].join('\t'));
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
index.sort();
writeFileSync(OUT + 'index.tsv', 'file\turl\ttitle\tchars\n' + index.join('\n') + '\n');
console.log(`Saved ${index.length} pages to content/liuk/drafts/sources/`);
