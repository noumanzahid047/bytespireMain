import { createHash } from 'node:crypto';
// Life in the UK question bank: shared rules used by the validator and the API.

export const CHAPTERS = {
  values: 'Values and principles of the UK',
  'what-is-uk': 'What is the UK',
  history: 'A long and illustrious history',
  society: 'A modern, thriving society',
  government: 'The UK government, the law and your role',
};

// Standard categories, following the sections of the official handbook. Every question has
// exactly one; its chapter comes from here. `mock` is how many questions of each category go
// into a 24-question mock, roughly in line with how much of the handbook covers it.
export const CATEGORIES = {
  'core-values':        { chapter: 'values', name: 'British values and principles', mock: 2 },
  'equality-rights':    { chapter: 'values', name: 'Equality and rights', mock: 1 },
  'uk-nations':         { chapter: 'what-is-uk', name: 'The UK and its nations', mock: 1 },
  'crown-dependencies': { chapter: 'what-is-uk', name: 'Crown Dependencies', mock: 1 },
  'union-flag':         { chapter: 'what-is-uk', name: 'The Union Flag', mock: 1 },
  'early-britain':      { chapter: 'history', name: 'Early Britain (to 1066)', mock: 1 },
  'middle-ages':        { chapter: 'history', name: 'The Middle Ages (1066-1485)', mock: 1 },
  'tudors-stuarts':     { chapter: 'history', name: 'Tudors and Stuarts (1485-1714)', mock: 2 },
  'global-power':       { chapter: 'history', name: 'A global power (1714-1900)', mock: 2 },
  'twentieth-century':  { chapter: 'history', name: 'The 20th century', mock: 1 },
  'science-inventions': { chapter: 'history', name: 'Science and invention', mock: 1 },
  customs:              { chapter: 'society', name: 'Customs, festivals and national days', mock: 2 },
  sport:                { chapter: 'society', name: 'Sport', mock: 1 },
  'arts-culture':       { chapter: 'society', name: 'Arts and culture', mock: 1 },
  places:               { chapter: 'society', name: 'Places of interest', mock: 1 },
  democracy:            { chapter: 'government', name: 'Parliament and democracy', mock: 2 },
  devolved:             { chapter: 'government', name: 'Devolved government', mock: 1 },
  'courts-law':         { chapter: 'government', name: 'The law and the courts', mock: 2 },
  'your-role':          { chapter: 'government', name: 'Your role in the community', mock: 0 },
};

/** Questions that test the same fact. A mock never holds two from one group, and seeing one counts as seeing the rest. */
export const FACT_GROUPS = [
  ['uk-c04', 'soc-d05'], ['soc-sp11', 'soc-sp12', 'soc-sp13'], ['soc-i20', 'uk-g01', 'soc-i24', 'soc-d04'],
  ['soc-sp09', 'soc-sp10'], ['uk-sp01', 'uk-sp02'], ['gov-j14', 'val-g01'], ['gov-e06', 'soc-f08'],
  ['gov-b06', 'gov-e09'], ['soc-f07', 'soc-i19', 'soc-r11'], ['gov-q06', 'uk-p07', 'uk-g10'],
  ['val-e01', 'soc-f03', 'soc-d10', 'val-e02'], ['soc-f04', 'val-g12'], ['hist-a05', 'hist-h15'], ['gov-e01', 'val-g07'],
  ['soc-sp01', 'soc-sp02', 'soc-sp15', 'soc-sp03', 'soc-sp06'], ['soc-d08', 'soc-i08'], ['uk-e02', 'soc-i25'],
  ['soc-d02', 'uk-g02'], ['uk-c02', 'uk-x05'], ['uk-t04', 'uk-x10'], ['gov-e07', 'gov-x14'], ['hist-m12', 'soc-n24'], ['uk-l06', 'soc-n23'], ['hist-a01', 'hist-h24'], ['soc-i14', 'soc-v11'],
];

export const STYLES = {
  single: { options: 4, correct: 1 },
  truefalse: { options: 2, correct: 1 },
  multi2: { options: 4, correct: 2 },
};

// Topics the real test no longer covers (brief section 2). Queen Elizabeth I is fine.
export const BANNED = [
  /\bEuropean Union\b/i,
  /\bEU\b/,
  /\bEuropean (Parliament|Commission|Council|Central Bank|single market)\b/i,
  /\bCouncil of the European Union\b/i,
  /\bBrexit\b/i,
  /\bQueen Elizabeth II\b/i,
  /\bElizabeth II\b/i,
  /\b(Diamond|Platinum|Golden|Silver) Jubilee\b/i,
];

// Allowed source domains (brief section 4a). A source counts if its host is one
// of these or a subdomain of one. Wikipedia is deliberately absent.
export const ALLOWED_DOMAINS = [
  // 1. Government
  'gov.uk', 'parliament.uk', 'gov.scot', 'gov.wales', 'parliament.scot', 'senedd.wales',
  'niassembly.gov.uk', 'judiciary.uk', 'supremecourt.uk', 'electoralcommission.org.uk', 'nhs.uk',
  // 2. Official institutions, museums and heritage bodies, BBC
  'royal.uk', 'bbc.co.uk', 'nationaltrust.org.uk', 'english-heritage.org.uk',
  'historicenvironment.scot', 'britishmuseum.org', 'nationalgallery.org.uk', 'npg.org.uk',
  'vam.ac.uk', 'sciencemuseum.org.uk', 'rmg.co.uk', 'iwm.org.uk', 'nms.ac.uk', 'museum.wales',
  'nationalmuseumsni.org', 'tate.org.uk', 'bl.uk', 'nls.uk', 'westminster-abbey.org',
  'hrp.org.uk', 'rct.uk',
  // 3. Reference works
  'britannica.com',
];

export function sourceDomain(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; }
  return ALLOWED_DOMAINS.find((d) => host === d || host.endsWith(`.${d}`)) || null;
}

export const normaliseText = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Shuffle a question's options into a fixed, id-based order and remap the correct answers.
 *  True/false keeps ["True","False"]. Writers tend to put the right answer first, so every
 *  question goes through this before entering the bank. */
export function shuffleOptions(q) {
  if (q.style === 'truefalse') return q;
  const bytes = createHash('sha256').update(`options:${q.id}`).digest();
  let k = 0;
  const rand = () => bytes.readUInt32BE((k++ % 7) * 4) / 2 ** 32;
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { ...q, options: order.map((i) => q.options[i]), correct: q.correct.map((c) => order.indexOf(c)).sort((a, b) => a - b) };
}
