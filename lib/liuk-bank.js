import { createHash } from 'node:crypto';
// Life in the UK question bank: shared rules used by the validator and the API.

export const CHAPTERS = {
  values: 'Values and principles of the UK',
  'what-is-uk': 'What is the UK',
  history: 'A long and illustrious history',
  society: 'A modern, thriving society',
  government: 'The UK government, the law and your role',
};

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
