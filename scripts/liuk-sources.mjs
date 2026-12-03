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
const MAX_PAGES = 600;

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

// 1b. Hand-picked pages for thinly covered topics (values, society, government, people).
const EXTRA = [
  // Values: second sites beyond gov.uk (Electoral Commission blocks automated fetches).
  "https://www.judiciary.uk/about-the-judiciary/our-justice-system/three-is/",
  "https://www.judiciary.uk/about-the-judiciary/our-justice-system/jud-acc-ind/independence/",
  "https://www.judiciary.uk/about-the-judiciary/our-justice-system/jud-acc-ind/justice-sys-and-constitution/",
  "https://www.gov.scot/policies/human-rights/",
  "https://www.gov.scot/policies/equality/",
  "https://www.gov.scot/policies/race-equality/",
  "https://www.gov.scot/policies/gender-equality/",
  "https://www.gov.scot/policies/community-empowerment/",
  "https://www.gov.wales/human-rights",
  "https://www.gov.wales/equality",
  "https://www.gov.wales/volunteering",
  "https://www.senedd.wales/how-we-work/",
  "https://www.parliament.scot/about/how-parliament-works/parliament-and-government",
  "https://www.parliament.scot/about/how-parliament-works",
  "https://www.royal.uk/the-role-of-the-monarchy",
  "https://www.bbc.co.uk/history/historic_figures/alfred_the_great.shtml",
  "https://www.bbc.co.uk/history/historic_figures/arkwright_richard.shtml",
  "https://www.bbc.co.uk/history/historic_figures/austen_jane.shtml",
  "https://www.bbc.co.uk/history/historic_figures/baird_john_logie.shtml",
  "https://www.bbc.co.uk/history/historic_figures/becket_thomas.shtml",
  "https://www.bbc.co.uk/history/historic_figures/bede_st.shtml",
  "https://www.bbc.co.uk/history/historic_figures/bevan_aneurin.shtml",
  "https://www.bbc.co.uk/history/historic_figures/beveridge_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/boudicca.shtml",
  "https://www.bbc.co.uk/history/historic_figures/britten_benjamin.shtml",
  "https://www.bbc.co.uk/history/historic_figures/bruce_robert.shtml",
  "https://www.bbc.co.uk/history/historic_figures/brunel_isambard_kingdom.shtml",
  "https://www.bbc.co.uk/history/historic_figures/burns_robert.shtml",
  "https://www.bbc.co.uk/history/historic_figures/byron_lord.shtml",
  "https://www.bbc.co.uk/history/historic_figures/caxton_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/chaucer_geoffrey.shtml",
  "https://www.bbc.co.uk/history/historic_figures/churchill_winston.shtml",
  "https://www.bbc.co.uk/history/historic_figures/constable_john.shtml",
  "https://www.bbc.co.uk/history/historic_figures/cook_captain_james.shtml",
  "https://www.bbc.co.uk/history/historic_figures/cromwell_oliver.shtml",
  "https://www.bbc.co.uk/history/historic_figures/darwin_charles.shtml",
  "https://www.bbc.co.uk/history/historic_figures/dickens_charles.shtml",
  "https://www.bbc.co.uk/history/historic_figures/doyle_arthur_conan.shtml",
  "https://www.bbc.co.uk/history/historic_figures/drake_francis.shtml",
  "https://www.bbc.co.uk/history/historic_figures/elgar_edward.shtml",
  "https://www.bbc.co.uk/history/historic_figures/elizabeth_i_queen.shtml",
  "https://www.bbc.co.uk/history/historic_figures/faraday_michael.shtml",
  "https://www.bbc.co.uk/history/historic_figures/fawkes_guy.shtml",
  "https://www.bbc.co.uk/history/historic_figures/fleming_alexander.shtml",
  "https://www.bbc.co.uk/history/historic_figures/fleming_ian.shtml",
  "https://www.bbc.co.uk/history/historic_figures/handel_george_frideric.shtml",
  "https://www.bbc.co.uk/history/historic_figures/hardy_thomas.shtml",
  "https://www.bbc.co.uk/history/historic_figures/henry_viii_king.shtml",
  "https://www.bbc.co.uk/history/historic_figures/hogarth_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/jenner_edward.shtml",
  "https://www.bbc.co.uk/history/historic_figures/keynes_john_maynard.shtml",
  "https://www.bbc.co.uk/history/historic_figures/kipling_rudyard.shtml",
  "https://www.bbc.co.uk/history/historic_figures/lister_joseph.shtml",
  "https://www.bbc.co.uk/history/historic_figures/mackintosh_charles_rennie.shtml",
  "https://www.bbc.co.uk/history/historic_figures/nelson_admiral_horatio.shtml",
  "https://www.bbc.co.uk/history/historic_figures/newton_isaac.shtml",
  "https://www.bbc.co.uk/history/historic_figures/nightingale_florence.shtml",
  "https://www.bbc.co.uk/history/historic_figures/orwell_george.shtml",
  "https://www.bbc.co.uk/history/historic_figures/pankhurst_emmeline.shtml",
  "https://www.bbc.co.uk/history/historic_figures/pepys_samuel.shtml",
  "https://www.bbc.co.uk/history/historic_figures/purcell_henry.shtml",
  "https://www.bbc.co.uk/history/historic_figures/raleigh_walter.shtml",
  "https://www.bbc.co.uk/history/historic_figures/scott_walter.shtml",
  "https://www.bbc.co.uk/history/historic_figures/seacole_mary.shtml",
  "https://www.bbc.co.uk/history/historic_figures/shakespeare_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/stephenson_george.shtml",
  "https://www.bbc.co.uk/history/historic_figures/stevenson_robert_louis.shtml",
  "https://www.bbc.co.uk/history/historic_figures/tennyson_alfred_lord.shtml",
  "https://www.bbc.co.uk/history/historic_figures/thomas_dylan.shtml",
  "https://www.bbc.co.uk/history/historic_figures/turner_joseph_mallord_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/victoria_queen.shtml",
  "https://www.bbc.co.uk/history/historic_figures/wallace_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/watt_james.shtml",
  "https://www.bbc.co.uk/history/historic_figures/wellington_duke_of.shtml",
  "https://www.bbc.co.uk/history/historic_figures/wilberforce_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/wordsworth_william.shtml",
  "https://www.bbc.co.uk/history/historic_figures/wren_christopher.shtml",
  "https://www.gov.uk/becoming-a-british-citizen",
  "https://www.gov.uk/becoming-a-british-citizen/citizenship-ceremonies",
  "https://www.gov.uk/government/publications/promoting-fundamental-british-values-through-smsc",
  "https://www.gov.uk/government/publications/prevent-duty-guidance",
  "https://www.gov.uk/your-rights-and-responsibilities-as-a-citizen",
  "https://www.gov.uk/discrimination-your-rights",
  "https://www.gov.uk/government/organisations/hm-courts-and-tribunals-service",
  "https://www.gov.uk/how-to-vote",
  "https://www.gov.uk/elections-in-the-uk",
  "https://www.gov.uk/register-to-vote",
  "https://www.gov.uk/types-of-election-referendums-and-who-can-vote",
  "https://www.gov.uk/government/how-government-works",
  "https://www.gov.uk/government/organisations/prime-ministers-office-10-downing-street",
  "https://www.gov.uk/government/ministers",
  "https://www.gov.uk/council-tax",
  "https://www.gov.uk/national-insurance",
  "https://www.gov.uk/income-tax",
  "https://www.gov.uk/driving-licence-fees",
  "https://www.gov.uk/legal-obligations-drivers-riders",
  "https://www.gov.uk/vehicle-insurance",
  "https://www.gov.uk/register-with-a-gp",
  "https://www.gov.uk/schools-admissions",
  "https://www.gov.uk/volunteering",
  "https://www.gov.uk/government/publications/crown-dependencies-jersey-guernsey-and-the-isle-of-man",
  "https://www.gov.uk/government/publications/the-overseas-territories-security-success-and-sustainability",
  "https://www.legislation.gov.uk/ukpga/1981/61/schedule/5",
  "https://www.electoralcommission.org.uk/voting-and-elections/who-can-vote",
  "https://www.electoralcommission.org.uk/voting-and-elections/types-elections",
  "https://www.electoralcommission.org.uk/i-am-a/voter/who-can-vote",
  "https://www.electoralcommission.org.uk/voting-and-elections",
  "https://www.supremecourt.uk/about/the-supreme-court",
  "https://www.supremecourt.uk/about/role-of-the-supreme-court",
  "https://www.supremecourt.uk/about",
  "https://www.parliament.scot/about/how-parliament-works",
  "https://www.parliament.scot/about/history-of-the-scottish-parliament",
  "https://senedd.wales/how-we-work/our-role/",
  "https://senedd.wales/visit/history-of-the-senedd/",
  "https://www.niassembly.gov.uk/about-the-assembly/general-information/history-of-the-assembly/",
  "https://www.niassembly.gov.uk/about-the-assembly/",
  "https://www.judiciary.uk/about-the-judiciary/the-justice-system/jurisdictions/criminal-jurisdiction/",
  "https://www.judiciary.uk/about-the-judiciary/the-justice-system/jurisdictions/civil-jurisdiction/",
  "https://www.judiciary.uk/about-the-judiciary/the-justice-system/the-jury/",
  "https://www.royal.uk/the-role-of-the-monarchy",
  "https://www.royal.uk/the-king-and-parliament",
  "https://www.royal.uk/the-king-and-government",
  "https://www.royal.uk/state-opening-parliament",
  "https://www.royal.uk/trooping-colour",
  "https://www.royal.uk/the-commonwealth",
  "https://www.royal.uk/royal-residences-buckingham-palace",
  "https://www.royal.uk/royal-residences-palace-holyroodhouse",
  "https://www.royal.uk/royal-residences-windsor-castle",
  "https://www.royal.uk/remembrance",
  "https://www.royal.uk/the-crown-dependencies",
  "https://www.hrp.org.uk/tower-of-london/history-and-stories/the-crown-jewels/",
  "https://www.hrp.org.uk/tower-of-london/history-and-stories/",
  "https://www.hrp.org.uk/hampton-court-palace/history-and-stories/",
  "https://www.hrp.org.uk/banqueting-house/history-and-stories/",
  "https://www.historicenvironment.scot/visit-a-place/places/edinburgh-castle/history/",
  "https://www.historicenvironment.scot/visit-a-place/places/skara-brae/history/",
  "https://www.historicenvironment.scot/visit-a-place/places/stirling-castle/history/",
  "https://www.tate.org.uk/art/turner-prize",
  "https://www.tate.org.uk/art/artists/joseph-mallord-william-turner-558",
  "https://www.tate.org.uk/art/artists/john-constable-108",
  "https://www.tate.org.uk/art/artists/david-hockney-1305",
  "https://www.tate.org.uk/art/artists/henry-moore-om-ch-1641",
  "https://www.tate.org.uk/art/artists/thomas-gainsborough-1184",
  "https://www.nationalgallery.org.uk/paintings/john-constable-the-hay-wain",
  "https://www.nationalgallery.org.uk/artists/john-constable",
  "https://www.nationalgallery.org.uk/artists/joseph-mallord-william-turner",
  "https://www.bl.uk/people/william-shakespeare",
  "https://www.bl.uk/people/charles-dickens",
  "https://www.bl.uk/people/jane-austen",
  "https://www.bl.uk/people/robert-burns",
  "https://www.bl.uk/people/william-wordsworth",
  "https://www.bl.uk/people/thomas-hardy",
  "https://www.bl.uk/people/arthur-conan-doyle",
  "https://www.bl.uk/people/geoffrey-chaucer",
  "https://www.bl.uk/people/lord-byron",
  "https://www.bl.uk/people/rudyard-kipling",
  "https://www.bl.uk/people/robert-louis-stevenson",
  "https://www.bl.uk/people/walter-scott",
  "https://www.bl.uk/people/dylan-thomas",
  "https://www.bl.uk/people/john-milton",
  "https://www.bl.uk/people/samuel-johnson",
  "https://www.bl.uk/collection-items/magna-carta-1215",
  "https://www.iwm.org.uk/history/why-we-wear-poppies",
  "https://www.iwm.org.uk/history/what-you-need-to-know-about-the-battle-of-britain",
  "https://www.iwm.org.uk/history/what-happened-during-the-evacuation-of-dunkirk",
  "https://www.iwm.org.uk/history/what-you-need-to-know-about-the-blitz",
  "https://www.iwm.org.uk/history/what-happened-on-d-day",
  "https://www.iwm.org.uk/history/the-battle-of-the-somme",
  "https://www.nationaltrust.org.uk/who-we-are/about-us",
  "https://www.nationaltrust.org.uk/visit/northern-ireland/giants-causeway",
  "https://museum.wales/articles/1183/St-Davids-Day/",
  "https://www.sciencemuseum.org.uk/objects-and-stories/everyday-technology/dolly-sheep",
  "https://www.nhs.uk/using-the-nhs/about-the-nhs/",
  "https://www.nhs.uk/nhs-services/gps/how-to-register-with-a-gp-surgery/",
];
EXTRA.forEach((u) => add(u, 'extra'));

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
