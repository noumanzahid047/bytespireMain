// Topic pages for search: each bank question is put in the first topic whose pattern matches
// its `topic` field (falling back to the question text), and each page shows a fixed sample.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const TOPICS = [
  { slug: 'courts-and-the-law', name: 'Courts and the law', chapter: 'government-and-law',
    match: /court|magistrat|jury|offence|judge|judic|sentenc|criminal|civil law|legal adviser/i },
  { slug: 'british-values-and-rights', name: 'British values, rights and equality', chapter: 'values-and-principles',
    match: /equality|protected characteristic|rule of law|freedom|toleran|fair trial|fair hearing|democracy|volunteer|community/i },
  { slug: 'early-britain-and-the-middle-ages', name: 'Early Britain and the Middle Ages', chapter: 'history',
    match: /1066|norman|hastings|alfred|danelaw|medieval|wallace|magna carta|roman|viking|anglo-saxon|bannockburn|black death|wars of the roses|middle ages/i },
  { slug: 'tudors-and-stuarts', name: 'The Tudors and Stuarts', chapter: 'history',
    match: /tudor|henry vii|elizabeth i\b|elizabethan|edward vi\b|mary i\b|mary, queen|armada|reformation|stuart|charles i|charles ii|james ii|james i\b|civil war|cromwell|restoration|glorious revolution|william and mary|queen anne|union of the crowns|1707|pepys/i },
  { slug: 'georgian-victorian-and-modern-britain', name: 'Georgian, Victorian and modern Britain', chapter: 'history',
    match: /george (i|ii|iii|iv)\b|hanover|victoria|napoleon|wellington|walpole|wilberforce|slave|william iv|edward vii|19th|georgian|industrial|\bcook\b|20th|edward viii|world war|churchill/i },
  { slug: 'parliament-and-elections', name: 'Parliament, government and elections', chapter: 'government-and-law',
    match: /parliament|election|prime minister|cabinet|devolv|senedd|constitution|monarch's role|vote|voting|\bMPs?\b|house of (commons|lords)/i },
  { slug: 'famous-british-people', name: 'Famous British people: science, arts and literature', chapter: 'modern-society',
    match: /darwin|brunel|newton|painter|painting|science|invent|engineer|shakespeare|literature|music|theatre|\barts?\b|famous|writer|poet/i },
  { slug: 'landmarks-and-buildings', name: 'Landmarks, buildings and places', chapter: 'modern-society',
    match: /palace|castle|cathedral|church|architect|landmark|national park|building/i },
  { slug: 'festivals-and-traditions', name: 'Festivals, national days and traditions', chapter: 'modern-society',
    match: /diwali|bank holiday|remembrance|saint.*day|st (david|patrick|george|andrew)|commonwealth day|national day|festival|christmas|easter|birthday|hogmanay|bonfire|eid|hanukkah|vaisakhi/i },
  { slug: 'uk-nations-flags-and-patron-saints', name: 'UK nations, flags and patron saints', chapter: 'what-is-the-uk',
    match: /patron saint|union flag|capital|crown dependenc|geography|great britain|wales|welsh|scotland|northern ireland|isle of man|channel islands|lieutenant governor|privy council/i },
];

export const PER_PAGE = 10;

/** { slug: [sampled questions] } from the live bank. Stable: sorted by a hash of the id. */
export function topicSamples(bank = JSON.parse(readFileSync(new URL('../content/liuk/questions.json', import.meta.url), 'utf8'))) {
  const by = Object.fromEntries(TOPICS.map((t) => [t.slug, []]));
  for (const q of bank) {
    const t = TOPICS.find((x) => x.match.test(q.topic)) || TOPICS.find((x) => x.match.test(q.question));
    if (t) by[t.slug].push(q);
  }
  const key = (q) => createHash('sha256').update(`topic:${q.id}`).digest('hex');
  for (const s in by) by[s] = { total: by[s].length, sample: by[s].sort((a, b) => key(a).localeCompare(key(b))).slice(0, PER_PAGE) };
  return by;
}
