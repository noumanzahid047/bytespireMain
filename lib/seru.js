// SERU (TfL's Safety, Equality and Regulatory Understanding assessment) practice:
// question selection, scoring and progress. Same question format as the Life in the UK bank.
import { createHash, randomInt } from 'node:crypto';
import bank from '../content/seru/questions.json' with { type: 'json' };

// Topics follow the sections of TfL's SERU guidance. `mock` = questions of each topic in one mock.
export const CATEGORIES = {
  licensing:   { name: 'Driver licensing and your badge', mock: 5 },
  vehicle:     { name: 'Vehicle licensing and insurance', mock: 3 },
  journeys:    { name: 'Bookings and private hire journeys', mock: 5 },
  safety:      { name: 'Staying safe', mock: 4 },
  behaviour:   { name: 'Driver behaviour', mock: 3 },
  parking:     { name: 'Driving and parking in London', mock: 5 },
  driving:     { name: 'Safer driving', mock: 4 },
  equality:    { name: 'Equality and disability', mock: 4 },
  safeguarding:{ name: 'Safeguarding children and adults at risk', mock: 2 },
  ridesharing: { name: 'Ridesharing', mock: 1 },
};
// Our practice mock: 36 questions in 45 minutes, close to the real PHV SERU as drivers report it.
// TfL's PHV pages don't state the pass mark (driver sites report 60%), so ours is a stricter 75% target.
export const MOCK = { size: 36, pass: 27, minutes: 45 };

export const categoryName = (q) => CATEGORIES[q.category]?.name || q.topic;
const byId = new Map(bank.map((q) => [q.id, q]));
export const getQuestion = (id) => byId.get(id);
export const bankSize = () => bank.length;
const hash = (s) => createHash('sha256').update(s).digest('hex');

/** What the browser sees before answering: no correct answers, no explanations, no sources. */
export const publicQ = (q) => ({ id: q.id, chapter: q.category, topic: categoryName(q), category: q.category, style: q.style, question: q.question, options: q.options });
/** What the browser sees after answering. */
export const answerQ = (q) => ({ ...publicQ(q), correct: q.correct, explanation: q.explanation,
  sources: (q.sources || []).map(({ url, title }) => ({ url, title })) });

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const visible = (hidden) => bank.filter((q) => !hidden.has(q.id));
// Questions on the same fact share a `fact` key; a mock never holds two of them.
const fact = (q) => q.fact || q.id;

/** Fills the topic blueprint from `order` (best first), then tops up from anything left. */
function draw(order) {
  const chosen = [], facts = new Set(), per = {};
  const take = (q) => { chosen.push(q); facts.add(fact(q)); per[q.category] = (per[q.category] || 0) + 1; };
  for (const q of order) if (chosen.length < MOCK.size && !facts.has(fact(q)) && (per[q.category] || 0) < (CATEGORIES[q.category]?.mock || 0)) take(q);
  for (const q of order) if (chosen.length < MOCK.size && !facts.has(fact(q)) && !chosen.includes(q)) take(q);
  return chosen;
}

/** The free mock: the same questions for everyone. */
export function freeMock(hidden = new Set()) {
  const order = visible(hidden).sort((a, b) => hash(`seru-free:${a.id}`).localeCompare(hash(`seru-free:${b.id}`)));
  return draw(order).sort((a, b) => hash(`seru-order:${a.id}`).localeCompare(hash(`seru-order:${b.id}`)));
}

/** A paid mock: questions never seen in a mock first, then those seen least and longest ago, never one from the last mock. */
export function paidMock(pastMocks = [], hidden = new Set()) {
  const times = new Map(), last = new Map();
  pastMocks.forEach((ids, i) => ids.forEach((id) => {
    const f = byId.get(id) ? fact(byId.get(id)) : id;
    times.set(f, (times.get(f) || 0) + 1);
    if (!last.has(f)) last.set(f, i);
  }));
  const rank = (q) => (times.get(fact(q)) || 0) + (last.get(fact(q)) === 0 ? 100 : 0);
  const age = (q) => -(last.get(fact(q)) ?? 1e9);
  const order = shuffle(visible(hidden)).sort((x, y) => rank(x) - rank(y) || age(x) - age(y));
  return shuffle(draw(order));
}

/** Topic practice: random questions from one topic. */
export const topicPractice = (cat, n = 12, hidden = new Set()) => shuffle(visible(hidden).filter((q) => q.category === cat)).slice(0, n);

const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Score answers ({id: [optionIndex...]}). Unknown ids are ignored. byChapter = by topic. */
export function score(ids, answers) {
  const items = ids.map(getQuestion).filter(Boolean).map((q) => ({ q, given: answers?.[q.id] || [], right: sameSet(answers?.[q.id] || [], q.correct) }));
  const by = {};
  for (const it of items) {
    const c = (by[it.q.category] ||= { chapter: it.q.category, name: categoryName(it.q), right: 0, total: 0 });
    c.total++; if (it.right) c.right++;
  }
  return { items, right: items.filter((i) => i.right).length, total: items.length, byChapter: Object.values(by) };
}

/** Dashboard numbers from a customer's attempts (newest first). */
export function progress(attempts) {
  const mocks = attempts.filter((a) => a.mode === 'mock' && a.total === MOCK.size);
  const last3 = mocks.slice(0, 3);
  const readiness = last3.length ? Math.round((last3.filter((a) => a.score >= MOCK.pass).length / last3.length) * 100) : null;
  const cats = Object.fromEntries(Object.entries(CATEGORIES).map(([c, v]) => [c, { chapter: c, name: v.name, right: 0, total: 0 }]));
  const latest = new Map();
  for (const a of [...attempts].reverse()) {
    for (const id of a.question_ids) {
      const q = getQuestion(id);
      if (!q || !cats[q.category]) continue;
      const right = sameSet(a.answers?.[id] || [], q.correct);
      cats[q.category].total++; if (right) cats[q.category].right++;
      latest.set(id, right);
    }
  }
  const chapters = Object.values(cats).map((c) => ({ ...c, pct: c.total ? Math.round((c.right / c.total) * 100) : null }));
  return {
    readiness,
    mocksTaken: mocks.length,
    history: mocks.slice(0, 20).reverse().map((a) => ({ score: a.score, at: a.created_at })),
    chapters,
    weak: chapters.filter((c) => c.total >= 3).sort((a, b) => a.pct - b.pct).filter((c) => c.pct < 80).map((c) => c.chapter),
    mistakes: [...latest].filter(([, r]) => !r).map(([id]) => id),
    seenCount: new Set(mocks.flatMap((a) => a.question_ids)).size,
    pastMocks: mocks.map((a) => a.question_ids),
  };
}
