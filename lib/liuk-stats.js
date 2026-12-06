// Funnel stats for the admin page and the weekly email, plus traffic-source classification.
import { db } from './supa.js';
import { LIUK_PLANS, getQuestion, categoryName } from './liuk.js';

const SOURCES = [
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)copilot\.microsoft\.com$|(^|\.)copilot\.cloud\.microsoft$/, 'Copilot'],
  [/(^|\.)gemini\.google\.com$/, 'Gemini'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)google\.[a-z.]+$/, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|x\.com|twitter\.com|reddit\.com|linkedin\.com|tiktok\.com|youtube\.com|whatsapp\.com)$/, 'Social'],
];

/** Coarse source from the referrer's hostname and utm_source. Never stores the full URL. */
export function classifySource(refHost, utm) {
  const u = String(utm || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30);
  if (u) {
    for (const [re, name] of SOURCES) if (re.test(u) || name.toLowerCase() === u.split('.')[0]) return name;
    return `utm:${u}`;
  }
  const h = String(refHost || '').toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '').slice(0, 60);
  if (!h || h === 'bytespire.store' || h === 'lifeinukready.co.uk' || h.endsWith('.vercel.app') || h === 'localhost' || h.startsWith('checkout.stripe')) return 'direct';
  for (const [re, name] of SOURCES) if (re.test(h)) return name;
  return h.slice(0, 40);
}

const priceOf = (product) => Object.values(LIUK_PLANS).find((p) => p.id === product)?.amount || 0;

/** Everything the admin page shows, for the last `days` days. */
export async function buildStats(days) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const s = await db('rpc/admin_stats', { method: 'POST', body: { since } });
  const ev = (name, detail = '') => s.events.filter((e) => e.name === name && (detail === null || e.detail === detail)).reduce((n, e) => n + Number(e.n), 0);
  const count = (name) => ev(name, null);
  const purchases = Object.fromEntries(s.purchases.map((p) => [p.product, Number(p.n)]));
  const revenue = s.purchases.reduce((n, p) => n + priceOf(p.product) * Number(p.n), 0);

  // Most-missed topics in paid mocks (our own anonymised data, also useful for guide pages).
  const attempts = await db(`liuk_attempts?mode=eq.mock&created_at=gte.${encodeURIComponent(since)}&select=question_ids,answers&limit=5000`);
  const topics = new Map();
  for (const a of attempts) {
    for (const id of a.question_ids) {
      const q = getQuestion(id); if (!q) continue;
      const given = a.answers?.[id] || [];
      const right = given.length === q.correct.length && q.correct.every((c) => given.includes(c));
      const name = categoryName(q);
      const t = topics.get(name) || { topic: name, chapter: q.chapter, seen: 0, missed: 0 };
      t.seen++; if (!right) t.missed++;
      topics.set(name, t);
    }
  }
  const missedTopics = [...topics.values()].filter((t) => t.seen >= 3)
    .map((t) => ({ ...t, pct: Math.round((100 * t.missed) / t.seen) }))
    .sort((a, b) => b.pct - a.pct || b.seen - a.seen).slice(0, 10);

  const solo = purchases.liuk_v1 || 0, duo = purchases.liuk_duo || 0, english = purchases.english_v1 || 0;
  const views = count('view');
  return {
    days, since,
    funnel: {
      views, freeStarts: count('free_start'), freeFinishes: count('free_finish'),
      quizStarts: count('quiz_start'), quizFinishes: count('quiz_finish'),
      checkoutOpens: count('checkout_open'), purchases: solo + duo + english,
      conversion: views ? Math.round((10000 * (solo + duo + english)) / views) / 100 : null,
    },
    checkoutsByPlan: Object.fromEntries(['solo', 'duo', 'mocks10', 'english'].map((p) => [p, ev('checkout_open', p)])),
    sales: { solo, duo, english, topups: purchases.liuk_mocks10 || 0, partnersAdded: Number(s.partnersAdded), revenuePence: revenue },
    activeCustomers: Number(s.activeCustomers), englishActive: Number(s.englishActive || 0),
    speaking: { attempts: Number(s.speaking?.attempts || 0), customers: Number(s.speaking?.customers || 0) },
    subscribers: Number(s.subscribers), unsubscribes: Number(s.unsubscribes),
    mocks: s.mocks, firstMocks: s.firstMocks,
    viewsBySource: s.viewsBySource, checkoutsBySource: s.checkoutsBySource, topPages: s.topPages,
    daily: s.daily, dailyPurchases: s.dailyPurchases,
    missedTopics, openReports: s.openReports,
    feedback: { n: Number(s.feedback?.n || 0), avg: s.feedback?.avg == null ? null : Number(s.feedback.avg), latest: s.feedback?.latest || [] },
  };
}

export const adminEmails = () => String(process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
export const isAdmin = (email) => Boolean(email) && adminEmails().includes(String(email).toLowerCase());
