// Life in the UK practice: question selection, scoring and progress stats.
import { createHash, randomInt } from 'node:crypto';
import bank from '../content/liuk/questions.json' with { type: 'json' };
import { CHAPTERS, CATEGORIES, FACT_GROUPS } from './liuk-bank.js';

export const PRODUCT_LIUK = { id: 'liuk_v1', name: 'Life in the UK test practice', amount: 699, currency: 'gbp', days: 365 };
// What can be bought. Change prices or mock counts here; pages quote the same numbers.
export const LIUK_PLANS = {
  solo: {
    id: 'liuk_v1', name: 'Life in the UK test practice', amount: 699, mocks: 10, seats: 1,
    desc: '12 months of access: 10 timed mock tests, unlimited topic practice, explanations for every answer and a weak-topics study sheet. One-off payment, no subscription.',
  },
  duo: {
    id: 'liuk_duo', name: 'Life in the UK test practice for 2 people', amount: 999, mocks: 10, seats: 2,
    desc: 'Two separate accounts, each with 12 months of access: 10 timed mock tests each, unlimited topic practice, explanations and a weak-topics study sheet. You add the second person by email after paying. One-off payment, no subscription.',
  },
  mocks10: {
    id: 'liuk_mocks10', name: '10 extra Life in the UK mock tests', amount: 299, mocks: 10, seats: 1, topup: true,
    desc: '10 more timed mock tests, added to your account until your access ends. One-off payment, no subscription.',
  },
};
// English speaking and listening pack: sold separately; does not unlock the Life in the UK app.
LIUK_PLANS.english = {
  id: 'english_v1', name: 'English speaking and listening practice (B1/B2)', amount: 599, mocks: 0, seats: 1, speaking: 40,
  desc: '12 months of access: 18 listening tasks with questions and transcripts, and 40 AI speaking feedback attempts on A1 to B2 speaking tasks, including IELTS Life Skills A1, A2 and B1 practice. One-off payment, no subscription.',
};
export const ENGLISH_PRODUCT = LIUK_PLANS.english.id;
// SERU pack (London private hire drivers): sold separately; does not unlock the Life in the UK app.
LIUK_PLANS.seru = {
  id: 'seru_v1', name: 'SERU test practice', amount: 799, mocks: 0, seats: 1,
  desc: '12 months of access: unlimited SERU mock tests, practice by topic, review of your mistakes and an explanation for every answer. One-off payment, no subscription.',
};
export const SERU_PRODUCT = LIUK_PLANS.seru.id;
export const PARTNER_PRODUCT = 'liuk_partner';
/** Entitlements that give access to the app (top-ups only add mocks). */
export const ACCESS_PRODUCTS = [LIUK_PLANS.solo.id, LIUK_PLANS.duo.id, PARTNER_PRODUCT];
export const planByProduct = (id) => Object.values(LIUK_PLANS).find((p) => p.id === id) || null;
export const isLiukProduct = (id) => Boolean(planByProduct(id));
export const MOCK = { size: 24, pass: 18, minutes: 45 };
// Mock blueprint: a fixed number of questions from each standard category (see CATEGORIES).
const MIX = Object.fromEntries(Object.entries(CATEGORIES).filter(([, c]) => c.mock > 0).map(([k, c]) => [k, c.mock]));
export { CHAPTERS, CATEGORIES };
export const categoryName = (q) => CATEGORIES[q.category]?.name || q.topic;

const byId = new Map(bank.map((q) => [q.id, q]));
export const getQuestion = (id) => byId.get(id);
export const bankSize = () => bank.length;

const hash = (s) => createHash('sha256').update(s).digest('hex');

/** What the browser sees before answering: no correct answers, no explanations, no sources. */
export const publicQ = (q) => ({ id: q.id, chapter: q.chapter, topic: categoryName(q), category: q.category, style: q.style, question: q.question, options: q.options });
/** What a paying customer sees after answering. */
export const answerQ = (q) => ({ ...publicQ(q), correct: q.correct, explanation: q.explanation,
  sources: (q.sources || []).map(({ url, title }) => ({ url, title })) });

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const factOf = new Map(FACT_GROUPS.flatMap((g) => g.map((id) => [id, g[0]])));
const fact = (q) => factOf.get(q.id) || q.id;
const chapterQuota = {};
for (const [c, n] of Object.entries(MIX)) chapterQuota[CATEGORIES[c].chapter] = (chapterQuota[CATEGORIES[c].chapter] || 0) + n;

/**
 * Builds a mock from `order` (best first). Never two questions on the same fact.
 * `rank` 0 = unseen, higher = seen more. For each rank in turn it fills the category blueprint, then
 * the chapter quota, so an unseen question from the same chapter beats a repeat, and chapter weighting
 * (as in the real test) always holds. Only if a chapter runs dry does any question fill the gap.
 */
function draw(order, rank = () => 0) {
  const chosen = [], facts = new Set(), perCat = {}, perCh = {};
  const take = (q) => { chosen.push(q); facts.add(fact(q)); perCat[q.category] = (perCat[q.category] || 0) + 1; perCh[q.chapter] = (perCh[q.chapter] || 0) + 1; };
  const pass = (room, max) => { for (const q of order) { if (chosen.length >= MOCK.size) return; if (rank(q) <= max && !facts.has(fact(q)) && room(q)) take(q); } };
  for (const r of [...new Set(order.map(rank))].sort((x, y) => x - y)) {
    const chRoom = (q) => (perCh[q.chapter] || 0) < (chapterQuota[q.chapter] || 0);
    pass((q) => (perCat[q.category] || 0) < (MIX[q.category] || 0) && chRoom(q), r);
    pass(chRoom, r);
  }
  pass(() => true, Infinity);
  return chosen;
}

const visible = (hidden) => bank.filter((q) => !hidden.has(q.id));

/** The one free mock: the same 24 questions for everyone, chosen deterministically. */
export function freeMock(hidden = new Set()) {
  const order = visible(hidden).sort((a, b) => hash(`free:${a.id}`).localeCompare(hash(`free:${b.id}`)));
  // Mixed order, like the real test, but the same for everyone.
  return draw(order).sort((a, b) => hash(`order:${a.id}`).localeCompare(hash(`order:${b.id}`)));
}

/**
 * A paid mock (the usual "unused questions first" rule of test-prep banks): unseen questions first,
 * keeping the category blueprint where possible and the chapter weighting always. Once a chapter's
 * unseen questions run out, it reuses the ones met least and longest ago, never one from the last mock.
 * Same-fact questions count together. `pastMocks` = question id lists, newest first.
 */
export function paidMock(pastMocks = [], hidden = new Set()) {
  const times = new Map(), last = new Map();
  pastMocks.forEach((ids, i) => ids.forEach((id) => {
    const f = factOf.get(id) || id;
    times.set(f, (times.get(f) || 0) + 1);
    if (!last.has(f)) last.set(f, i);
  }));
  const rank = (q) => (times.get(fact(q)) || 0) + (last.get(fact(q)) === 0 ? 100 : 0);
  const age = (q) => -(last.get(fact(q)) ?? 1e9);
  const order = shuffle(visible(hidden)).sort((x, y) => rank(x) - rank(y) || age(x) - age(y));
  return shuffle(draw(order, rank));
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
    pastMocks: mocks.map((a) => a.question_ids), // newest first
  };
}
