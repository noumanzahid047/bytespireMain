// Life in the UK practice: question selection, scoring and progress stats.
import { createHash, randomInt } from 'node:crypto';
import bank from '../content/liuk/questions.json' with { type: 'json' };
import { CHAPTERS } from './liuk-bank.js';

export const PRODUCT_LIUK = { id: 'liuk_v1', name: 'Life in the UK test practice', amount: 699, currency: 'gbp', days: 365 };
export const MOCK = { size: 24, pass: 18, minutes: 45 };
// Chapter mix for a 24-question mock, roughly following the handbook's weighting.
const MIX = { values: 3, 'what-is-uk': 4, history: 7, society: 5, government: 5 };
export { CHAPTERS };

const byId = new Map(bank.map((q) => [q.id, q]));
export const getQuestion = (id) => byId.get(id);
export const bankSize = () => bank.length;

const hash = (s) => createHash('sha256').update(s).digest('hex');

/** What the browser sees before answering: no correct answers, no explanations, no sources. */
export const publicQ = (q) => ({ id: q.id, chapter: q.chapter, topic: q.topic, style: q.style, question: q.question, options: q.options });
/** What a paying customer sees after answering. */
export const answerQ = (q) => ({ ...publicQ(q), correct: q.correct, explanation: q.explanation });

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function fill(pools, size, pickFn) {
  const chosen = [];
  for (const [ch, n] of Object.entries(MIX)) chosen.push(...pickFn(pools[ch] || [], n));
  if (chosen.length < size) {
    const used = new Set(chosen.map((q) => q.id));
    chosen.push(...pickFn(Object.values(pools).flat().filter((q) => !used.has(q.id)), size - chosen.length));
  }
  return chosen.slice(0, size);
}

const poolsOf = (qs) => Object.fromEntries(Object.keys(CHAPTERS).map((c) => [c, qs.filter((q) => q.chapter === c)]));
const visible = (hidden) => bank.filter((q) => !hidden.has(q.id));

/** The one free mock: the same 24 questions for everyone, chosen deterministically. */
export function freeMock(hidden = new Set()) {
  const stable = (pool, n) => [...pool].sort((a, b) => hash(`free:${a.id}`).localeCompare(hash(`free:${b.id}`))).slice(0, n);
  return fill(poolsOf(visible(hidden)), MOCK.size, stable);
}

/** A paid mock: random, preferring questions this customer hasn't seen in a mock yet. */
export function paidMock(seenIds, hidden = new Set()) {
  const seen = new Set(seenIds);
  const pools = poolsOf(visible(hidden));
  const pick = (pool, n) => {
    const fresh = shuffle(pool.filter((q) => !seen.has(q.id)));
    return fresh.length >= n ? fresh.slice(0, n) : [...fresh, ...shuffle(pool.filter((q) => seen.has(q.id)))].slice(0, n);
  };
  return shuffle(fill(pools, MOCK.size, pick));
}

/** Free 10-question mini quiz for a chapter page. */
export function chapterQuiz(chapter, hidden = new Set()) {
  return visible(hidden).filter((q) => q.chapter === chapter)
    .sort((a, b) => hash(`quiz:${a.id}`).localeCompare(hash(`quiz:${b.id}`))).slice(0, 10);
}

/** Topic practice: random questions from one chapter. */
export const topicPractice = (chapter, n = 12, hidden = new Set()) => shuffle(visible(hidden).filter((q) => q.chapter === chapter)).slice(0, n);

const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Score answers ({id: [optionIndex...]}) against the bank. Unknown ids are ignored. */
export function score(ids, answers) {
  const items = ids.map(getQuestion).filter(Boolean).map((q) => ({ q, given: answers?.[q.id] || [], right: sameSet(answers?.[q.id] || [], q.correct) }));
  const byChapter = {};
  for (const it of items) {
    const c = (byChapter[it.q.chapter] ||= { chapter: it.q.chapter, name: CHAPTERS[it.q.chapter], right: 0, total: 0 });
    c.total++; if (it.right) c.right++;
  }
  const right = items.filter((i) => i.right).length;
  return { items, right, total: items.length, byChapter: Object.values(byChapter) };
}

/** Dashboard numbers from a customer's attempts (newest first). */
export function progress(attempts) {
  const mocks = attempts.filter((a) => a.mode === 'mock' && a.total === MOCK.size);
  const last3 = mocks.slice(0, 3);
  const readiness = last3.length ? Math.round((last3.filter((a) => a.score >= MOCK.pass).length / last3.length) * 100) : null;
  const chapters = Object.fromEntries(Object.entries(CHAPTERS).map(([c, name]) => [c, { chapter: c, name, right: 0, total: 0 }]));
  const latest = new Map(); // question id -> was the latest answer right?
  for (const a of [...attempts].reverse()) {
    for (const id of a.question_ids) {
      const q = getQuestion(id);
      if (!q) continue;
      const right = sameSet(a.answers?.[id] || [], q.correct);
      chapters[q.chapter].total++; if (right) chapters[q.chapter].right++;
      latest.set(id, right);
    }
  }
  const chapterList = Object.values(chapters).map((c) => ({ ...c, pct: c.total ? Math.round((c.right / c.total) * 100) : null }));
  const weak = chapterList.filter((c) => c.total >= 3).sort((a, b) => a.pct - b.pct).filter((c) => c.pct < 80).map((c) => c.chapter);
  return {
    readiness,
    mocksTaken: mocks.length,
    history: mocks.slice(0, 20).reverse().map((a) => ({ score: a.score, at: a.created_at })),
    chapters: chapterList,
    weak,
    mistakes: [...latest].filter(([, r]) => !r).map(([id]) => id),
    seenInMocks: [...new Set(mocks.flatMap((a) => a.question_ids))],
  };
}
