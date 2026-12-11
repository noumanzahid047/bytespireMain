// Life in the UK practice API. One function, routed by ?a=<action>, to stay within
// Vercel's function limit. Free actions never send correct answers to the browser.
import { json, readJson, originOf, siteUrl } from '../lib/http.js';
import { stripe } from '../lib/stripe.js';
import {
  LIUK_PLANS, MOCK, CHAPTERS, freeMock, paidMock, chapterQuiz, topicPractice, score, progress,
  publicQ, answerQ, getQuestion,
  categoryName,
} from '../lib/liuk.js';
import { db, enc, authUser, customerForUser, activeEntitlements, findCustomerByEmail, magicLink } from '../lib/supa.js';
import { grantAccess, addPartner, accessEntitlement, englishEntitlement, seruEntitlement, nextFor, AccessError } from '../lib/liuk-access.js';
import * as SERU from '../lib/seru.js';
import { LISTENING, SPEAKING, speakingTask, listeningAudio, transcribe, speakingFeedback, SpeechError, MAX_AUDIO_BYTES, AUDIO_TYPES } from '../lib/english.js';
import { sendAccessLink, sendStudySheet, sendReportNotice, sendResultAndPlan, sendAdminLink, sendFitnessPlan } from '../lib/liuk-email.js';
import { classifySource, buildStats, isAdmin } from '../lib/liuk-stats.js';
import { buildStudySheet } from '../lib/liuk-pdf.js';

const CONSENT =
  'I agree to the [terms and conditions](https://bytespire.store/terms) and ask for access to start immediately. ' +
  'I understand that once access begins I lose my 14-day right to cancel.';
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const nowIso = () => new Date().toISOString();

async function hiddenIds() {
  try { return new Set((await db('liuk_hidden_questions?select=question_id')).map((r) => r.question_id)); } catch { return new Set(); }
}

/** Signed-in customer with active access, or a Response explaining why not. */
async function requireAccess(request) {
  const user = await authUser(request);
  if (!user) return { error: json({ error: 'Please sign in again.', code: 'signin' }, 401) };
  const customer = await customerForUser(user);
  const ents = customer ? await activeEntitlements(customer.id) : [];
  const ent = accessEntitlement(ents);
  if (!ent) return { error: json({ error: 'No active access found for this email.', code: 'noaccess' }, 403) };
  const since = ents.reduce((m, e) => (e.created_at < m ? e.created_at : m), ent.created_at);
  return { user, customer, ent, ents, since, mocksAllowed: ents.reduce((n, e) => n + (e.mocks || 0), 0) };
}

/** Mocks taken since the customer's current access began. */
const mocksUsed = (attempts, since) => attempts.filter((t) => t.mode === 'mock' && t.created_at >= since).length;

/** Signed-in customer with the English pack, or a Response explaining why not. */
async function requireEnglish(request) {
  const user = await authUser(request);
  if (!user) return { error: json({ error: 'Please sign in again.', code: 'signin' }, 401) };
  const customer = await customerForUser(user);
  const ents = customer ? await activeEntitlements(customer.id) : [];
  const ent = englishEntitlement(ents);
  if (!ent) return { error: json({ error: 'No English practice found for this email.', code: 'noaccess', liuk: Boolean(accessEntitlement(ents)) }, 403) };
  return { user, customer, ent, ents };
}
/** Signed-in customer with the SERU pack, or a Response explaining why not. */
async function requireSeru(request) {
  const user = await authUser(request);
  if (!user) return { error: json({ error: 'Please sign in again.', code: 'signin' }, 401) };
  const customer = await customerForUser(user);
  const ents = customer ? await activeEntitlements(customer.id) : [];
  const ent = seruEntitlement(ents);
  if (!ent) return { error: json({ error: 'No SERU practice found for this email.', code: 'noaccess' }, 403) };
  return { user, customer, ent, ents };
}
const seruAttemptsOf = (customerId) =>
  db(`seru_attempts?customer_id=eq.${enc(customerId)}&order=created_at.desc&limit=200&select=mode,question_ids,answers,score,total,created_at`);
const speakingOf = (customerId, since) =>
  db(`english_speaking_attempts?customer_id=eq.${enc(customerId)}&created_at=gte.${enc(since)}&order=created_at.desc&limit=200&select=id,task_id,transcript,feedback,created_at`);
const noMocksLeft = () => json({ error: 'You have used all your mock tests. Add 10 more from your dashboard.', code: 'nomocks' }, 402);
const planInfo = ({ id, amount, mocks, seats }) => ({ id, amount, mocks, seats });

const attemptsOf = (customerId, limit = 200) =>
  db(`liuk_attempts?customer_id=eq.${enc(customerId)}&order=created_at.desc&limit=${limit}&select=mode,question_ids,answers,score,total,created_at`);

function cleanAnswers(ids, raw) {
  const out = {};
  for (const id of ids) {
    const v = raw?.[id];
    if (Array.isArray(v)) out[id] = [...new Set(v.filter((n) => Number.isInteger(n) && n >= 0 && n < 4))].slice(0, 2);
  }
  return out;
}

const ACTIONS = {
  // ---------- public ----------
  'GET config': () => json({
    supabaseUrl: process.env.SUPABASE_URL, supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY,
    stripeKey: process.env.STRIPE_PUBLISHABLE_KEY || null, mock: MOCK,
    plans: Object.fromEntries(Object.entries(LIUK_PLANS).map(([k, v]) => [k, planInfo(v)])),
  }, 200, { 'cache-control': 'public, max-age=300' }),

  async 'GET free-mock'() {
    return json({ questions: freeMock(await hiddenIds()).map(publicQ), minutes: MOCK.minutes, pass: MOCK.pass });
  },

  async 'GET quiz'(req, url) {
    const ch = url.searchParams.get('chapter');
    if (!CHAPTERS[ch]) return json({ error: 'Unknown chapter.' }, 400);
    return json({ questions: chapterQuiz(ch, await hiddenIds()).map(publicQ) });
  },

  // Free scoring: the free mock also returns every answer with its explanation and sources;
  // chapter quizzes return only the score.
  async 'POST score'(req) {
    const { kind, chapter, answers, seconds } = await readJson(req, 20000);
    const hidden = await hiddenIds();
    const set = kind === 'quiz' && CHAPTERS[chapter] ? chapterQuiz(chapter, hidden) : kind === 'free' ? freeMock(hidden) : null;
    if (!set) return json({ error: 'Unknown test.' }, 400);
    const ids = set.map((q) => q.id);
    const r = score(ids, cleanAnswers(ids, answers));
    return json({
      right: r.right, total: r.total, pass: kind === 'free' ? r.right >= MOCK.pass : null,
      seconds: Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : null,
      byChapter: r.byChapter.map(({ chapter: c, name, right, total }) => ({ chapter: c, name, right, total })),
      topicsToReview: [...new Set(r.items.filter((i) => !i.right).map((i) => categoryName(i.q)))].slice(0, 8),
      ...(kind === 'free' ? { items: r.items.map((i) => ({ ...answerQ(i.q), given: i.given, right: i.right })) } : {}),
    });
  },

  // plan: solo | duo (anyone) or mocks10 (signed-in customers with access).
  async 'POST checkout'(req) {
    const { embedded, plan: planKey = 'solo', source } = await readJson(req);
    const plan = LIUK_PLANS[planKey];
    if (!plan) return json({ error: 'Unknown option.' }, 400);
    const origin = originOf(req);
    let returnUrl = `${origin}/liuk/welcome?session_id={CHECKOUT_SESSION_ID}`;
    let cancelUrl = `${origin}/life-in-the-uk-test?cancelled=1`;
    if (planKey === 'english') cancelUrl = `${origin}/english/listening-practice?cancelled=1`;
    if (planKey === 'seru') cancelUrl = `${origin}/seru-practice-test?cancelled=1`;
    const metadata = { product: plan.id };
    // Campaign label (?ref=) so Stripe shows which channel or partner brought the sale.
    const src = String(source || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30);
    if (src) metadata.source = src;
    let customerEmail;
    if (plan.topup) {
      const a = await requireAccess(req); if (a.error) return a.error;
      metadata.customer_id = a.customer.id;
      customerEmail = a.customer.email;
      returnUrl = `${origin}/liuk/app?topup={CHECKOUT_SESSION_ID}`;
      cancelUrl = `${origin}/liuk/app`;
    }
    const pk = process.env.STRIPE_PUBLISHABLE_KEY;
    const useEmbedded = Boolean(embedded && pk);
    const session = await stripe().checkout.sessions.create({
      ...(useEmbedded ? { ui_mode: 'embedded_page', return_url: returnUrl } : { success_url: returnUrl, cancel_url: cancelUrl }),
      mode: 'payment', locale: 'en-GB', submit_type: 'pay', allow_promotion_codes: true,
      ...(customerEmail ? { customer_email: customerEmail } : {}),
      line_items: [{ quantity: 1, price_data: {
        currency: 'gbp', unit_amount: plan.amount, tax_behavior: 'inclusive',
        product_data: { name: plan.name, description: plan.desc },
      } }],
      consent_collection: { terms_of_service: 'required' },
      custom_text: { terms_of_service_acceptance: { message: CONSENT } },
      metadata,
      payment_intent_data: { description: plan.name, metadata },
    });
    return useEmbedded ? json({ clientSecret: session.client_secret, publishableKey: pk }) : json({ url: session.url });
  },

  // After payment: make sure access exists (in case the webhook is slow) and, once, hand back a sign-in link.
  async 'GET session-status'(req, url) {
    const id = url.searchParams.get('session_id') || '';
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return json({ error: 'Invalid session.' }, 400);
    try {
      const origin = originOf(req);
      const { session, email, expiresAt, topup } = await grantAccess(id, { origin });
      if (topup) return json({ paid: true, topup: true });
      let link = null;
      if (session.metadata?.instant !== '1' && Date.now() / 1000 - session.created < 3600) {
        link = await magicLink(email, `${origin}/auth/callback${nextFor(session.metadata?.product)}`);
        await stripe().checkout.sessions.update(id, { metadata: { ...session.metadata, instant: '1' } });
      }
      return json({ paid: true, email, expiresAt, link });
    } catch (e) {
      if (e instanceof AccessError) return json({ paid: false, error: e.message }, 402);
      throw e;
    }
  },

  // Email a sign-in link. Same reply whether or not the email has access, so it can't be used to look people up.
  async 'POST login'(req) {
    const { email, to } = await readJson(req);
    const clean = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return json({ error: 'Please enter a valid email address.' }, 400);
    if (to === 'admin') {
      if (isAdmin(clean)) await sendAdminLink({ to: clean, link: await magicLink(clean, `${originOf(req)}/auth/callback?next=/admin`) });
      return json({ ok: true });
    }
    const c = await findCustomerByEmail(clean);
    const ents = c ? await activeEntitlements(c.id) : [];
    const ent = accessEntitlement(ents) || englishEntitlement(ents) || seruEntitlement(ents);
    if (ent) {
      // Customers with only the English or SERU pack land in that app; everyone else in the Life in the UK app.
      const link = await magicLink(clean, `${originOf(req)}/auth/callback${nextFor(ent.product)}`);
      await sendAccessLink({ to: clean, link, expiresAt: ent.expires_at, purchase: ent.product === LIUK_PLANS.english.id ? 'english' : ent.product === LIUK_PLANS.seru.id ? 'seru' : false });
    }
    return json({ ok: true });
  },

  // Cookieless funnel counting: page, coarse source and time only.
  async 'POST event'(req) {
    // Only the live site counts; local and preview traffic would pollute the shared database.
    if (process.env.VERCEL_ENV !== 'production' && process.env.TRACK_EVENTS !== '1') return new Response(null, { status: 204 });
    let body = {};
    try { body = await readJson(req, 2000); } catch {}
    const name = String(body.name || '');
    if (!['view', 'free_start', 'free_finish', 'quiz_start', 'quiz_finish', 'checkout_open'].includes(name)) return new Response(null, { status: 204 });
    const path = String(body.path || '').split(/[?#]/)[0].replace(/[^a-z0-9/_-]/gi, '').slice(0, 120);
    const detail = body.detail ? String(body.detail).replace(/[^a-z0-9_-]/gi, '').slice(0, 40) : null;
    try {
      await db('site_events', { method: 'POST', headers: { prefer: 'return=minimal' }, body: { name, path, detail, source: classifySource(body.ref, body.utm) } });
    } catch (e) { console.error('[event]', e.message); }
    return new Response(null, { status: 204 });
  },

  async 'GET admin'(req, url) {
    const user = await authUser(req);
    if (!user) return json({ error: 'Please sign in.', code: 'signin' }, 401);
    if (!isAdmin(user.email)) return json({ error: 'This account is not an admin.', code: 'notadmin' }, 403);
    const days = [1, 7, 30, 90, 365].includes(+url.searchParams.get('days')) ? +url.searchParams.get('days') : 30;
    return json(await buildStats(days), 200, { 'cache-control': 'no-store' });
  },

  async 'POST report'(req) {
    const { id, comment } = await readJson(req);
    const q = getQuestion(String(id || '')) || SERU.getQuestion(String(id || ''));
    const text = String(comment || '').trim().slice(0, 1000);
    if (!q) return json({ error: 'Unknown question.' }, 400);
    if (text.length < 3) return json({ error: 'Please tell us what looks wrong.' }, 400);
    const user = await authUser(req);
    const customer = user && await customerForUser(user);
    await db('question_reports', { method: 'POST', body: { question_id: q.id, comment: text, customer_id: customer?.id || null }, headers: { prefer: 'return=minimal' } });
    try { await sendReportNotice({ id: q.id, question: q.question, comment: text, email: user?.email }); } catch (e) { console.error('[report email]', e); }
    return json({ ok: true });
  },

  // Free mock feedback: rating 1-5, optional comment, opt-in permission to quote with a first name.
  async 'POST feedback'(req) {
    const { rating, comment, canQuote, firstName, score } = await readJson(req, 4000);
    const r = Number(rating);
    if (!Number.isInteger(r) || r < 1 || r > 5) return json({ error: 'Please choose a rating from 1 to 5.' }, 400);
    const text = String(comment || '').trim().slice(0, 1000) || null;
    const name = String(firstName || '').trim().replace(/\s+/g, ' ').slice(0, 40) || null;
    const quote = Boolean(canQuote) && Boolean(text);
    const sc = Number(score);
    await db('mock_feedback', { method: 'POST', headers: { prefer: 'return=minimal' }, body: {
      rating: r, comment: text, can_quote: quote, first_name: quote ? name : null,
      score: Number.isInteger(sc) && sc >= 0 && sc <= 24 ? sc : null,
    } });
    return json({ ok: true });
  },

  async 'POST subscribe'(req) {
    const { email, consent, source, result } = await readJson(req);
    const clean = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return json({ error: 'Please enter a valid email address.' }, 400);
    if (consent !== true) return json({ error: 'Please tick the box to agree to receive emails.' }, 400);
    const [row] = await db('email_subscribers?on_conflict=email', {
      method: 'POST', body: { email: clean, source: String(source || 'liuk').slice(0, 40), consent_at: nowIso(), unsubscribed_at: null },
      headers: { prefer: 'return=representation,resolution=merge-duplicates' },
    });
    const site = originOf(req);
    const audience = process.env.RESEND_AUDIENCE_ID;
    if (audience && process.env.RESEND_API_KEY) {
      await fetch(`https://api.resend.com/audiences/${audience}/contacts`, {
        method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ email: clean, unsubscribed: false }),
      }).catch((e) => console.error('[audience]', e));
    }
    const unsubscribeUrl = `${site}/api/liuk?a=unsubscribe&token=${row.unsubscribe_token}`;
    if (String(source || '').startsWith('fitness')) {
      await sendFitnessPlan({ to: clean, unsubscribeUrl, site });
      return json({ ok: true });
    }
    const r = result && Number.isInteger(result.right) && Number.isInteger(result.total) && result.total <= 24 ? result : null;
    await sendResultAndPlan({ to: clean, result: r, unsubscribeUrl, site });
    return json({ ok: true });
  },

  async 'GET unsubscribe'(req, url) {
    const token = url.searchParams.get('token') || '';
    let done = false;
    if (/^[0-9a-f-]{36}$/i.test(token)) {
      const rows = await db(`email_subscribers?unsubscribe_token=eq.${enc(token)}`, { method: 'PATCH', body: { unsubscribed_at: nowIso() } });
      if (rows[0] && process.env.RESEND_AUDIENCE_ID && process.env.RESEND_API_KEY) {
        await fetch(`https://api.resend.com/audiences/${process.env.RESEND_AUDIENCE_ID}/contacts/${enc(rows[0].email)}`, {
          method: 'PATCH', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
          body: JSON.stringify({ unsubscribed: true }),
        }).catch(() => {});
      }
      done = Boolean(rows[0]);
    }
    const msg = done ? 'You have been unsubscribed. You will not get any more emails from us.' : 'That unsubscribe link is not valid. Email info@bytespire.store and we will remove you.';
    return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Unsubscribe – Bytespire</title><body style="font-family:Manrope,Helvetica,Arial,sans-serif;max-width:520px;margin:60px auto;padding:0 16px;color:#101418"><h1>Bytespire</h1><p>${msg}</p><p><a href="/">Back to bytespire.store</a></p></body>`,
      { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
  },

  // ---------- signed-in, paid ----------
  async 'GET me'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const attempts = await attemptsOf(a.customer.id);
    const { seenInMocks, mistakes, ...rest } = progress(attempts);
    // 2-person order: who has the second place (if anyone yet).
    const duo = a.ents.find((e) => e.product === LIUK_PLANS.duo.id && e.seats > 1);
    let partner;
    if (duo) {
      const [row] = await db(`entitlements?granted_by=eq.${enc(duo.id)}&select=customers(email)`);
      partner = { email: row?.customers?.email || null };
    }
    return json({
      email: a.customer.email, expiresAt: a.ent.expires_at, mistakesCount: mistakes.length, seenCount: seenInMocks.length,
      mocksAllowed: a.mocksAllowed, mocksUsed: mocksUsed(attempts, a.since), topup: planInfo(LIUK_PLANS.mocks10), partner, english: Boolean(englishEntitlement(a.ents)), seru: Boolean(seruEntitlement(a.ents)), ...rest,
    });
  },

  async 'GET mock'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const attempts = await attemptsOf(a.customer.id);
    if (mocksUsed(attempts, a.since) >= a.mocksAllowed) return noMocksLeft();
    const p = progress(attempts);
    return json({ questions: paidMock(p.pastMocks, await hiddenIds()).map(publicQ), minutes: MOCK.minutes, pass: MOCK.pass });
  },

  async 'GET practice'(req, url) {
    const a = await requireAccess(req); if (a.error) return a.error;
    let ch = url.searchParams.get('chapter');
    if (ch === 'weak') ch = progress(await attemptsOf(a.customer.id)).weak[0] || 'history';
    if (!CHAPTERS[ch]) return json({ error: 'Unknown chapter.' }, 400);
    return json({ chapter: ch, name: CHAPTERS[ch], questions: topicPractice(ch, 12, await hiddenIds()).map(publicQ) });
  },

  async 'GET mistakes'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const hidden = await hiddenIds();
    const ids = progress(await attemptsOf(a.customer.id)).mistakes.filter((id) => !hidden.has(id)).slice(0, 24);
    return json({ questions: ids.map(getQuestion).filter(Boolean).map(publicQ) });
  },

  async 'POST submit'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const { mode, ids, answers, seconds } = await readJson(req, 20000);
    if (!['mock', 'topic', 'mistakes'].includes(mode) || !Array.isArray(ids) || !ids.length || ids.length > MOCK.size) return json({ error: 'Invalid attempt.' }, 400);
    const valid = [...new Set(ids.map(String))].filter((id) => getQuestion(id));
    const given = cleanAnswers(valid, answers);
    const r = score(valid, given);
    if (mode === 'mock' && mocksUsed(await attemptsOf(a.customer.id), a.since) >= a.mocksAllowed) return noMocksLeft();
    await db('liuk_attempts', {
      method: 'POST', headers: { prefer: 'return=minimal' },
      body: { customer_id: a.customer.id, mode, question_ids: valid, answers: given, score: r.right, total: r.total, duration_seconds: Number.isFinite(seconds) ? Math.round(seconds) : null },
    });
    return json({
      right: r.right, total: r.total, pass: mode === 'mock' && r.total === MOCK.size ? r.right >= MOCK.pass : null,
      byChapter: r.byChapter,
      items: r.items.map((i) => ({ ...answerQ(i.q), given: i.given, right: i.right })),
    });
  },

  async 'POST partner'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const { email } = await readJson(req);
    const clean = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return json({ error: 'Please enter a valid email address.' }, 400);
    const duo = a.ents.find((e) => e.product === LIUK_PLANS.duo.id);
    if (!duo) return json({ error: 'Your order does not include a second person.' }, 400);
    try {
      return json(await addPartner(duo, a.customer, clean, { origin: originOf(req) }));
    } catch (e) {
      if (e instanceof AccessError) return json({ error: e.message }, 400);
      throw e;
    }
  },

  async 'POST study-sheet'(req) {
    const a = await requireAccess(req); if (a.error) return a.error;
    const p = progress(await attemptsOf(a.customer.id));
    const missed = p.mistakes.map(getQuestion).filter(Boolean)
      .sort((x, y) => (p.weak.indexOf(x.chapter) + 1 || 99) - (p.weak.indexOf(y.chapter) + 1 || 99));
    const pdf = await buildStudySheet({
      email: a.customer.email, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), progress: p, missed,
    });
    await sendStudySheet({ to: a.customer.email, pdf, weakNames: p.weak.map((c) => CHAPTERS[c]) });
    return json({ ok: true, email: a.customer.email });
  },

  // ---------- SERU (London private hire drivers) ----------
  async 'GET seru-free'() {
    return json({ questions: SERU.freeMock(await hiddenIds()).map(SERU.publicQ), minutes: SERU.MOCK.minutes, pass: SERU.MOCK.pass });
  },

  // Free mock scoring: every answer comes back with its explanation, as with the Life in the UK free mock.
  async 'POST seru-score'(req) {
    const { answers, seconds } = await readJson(req, 20000);
    const ids = SERU.freeMock(await hiddenIds()).map((q) => q.id);
    const r = SERU.score(ids, cleanAnswers(ids, answers));
    return json({
      right: r.right, total: r.total, pass: r.right >= SERU.MOCK.pass,
      seconds: Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : null,
      byChapter: r.byChapter, topicsToReview: [...new Set(r.items.filter((i) => !i.right).map((i) => SERU.categoryName(i.q)))].slice(0, 8),
      items: r.items.map((i) => ({ ...SERU.answerQ(i.q), given: i.given, right: i.right })),
    });
  },

  async 'GET seru-me'(req) {
    const a = await requireSeru(req); if (a.error) return a.error;
    const { pastMocks, mistakes, ...rest } = SERU.progress(await seruAttemptsOf(a.customer.id));
    return json({
      email: a.customer.email, expiresAt: a.ent.expires_at, liuk: Boolean(accessEntitlement(a.ents)), english: Boolean(englishEntitlement(a.ents)),
      mistakesCount: mistakes.length, mock: SERU.MOCK,
      categories: Object.entries(SERU.CATEGORIES).map(([id, c]) => ({ id, name: c.name })), ...rest,
    });
  },

  async 'GET seru-mock'(req) {
    const a = await requireSeru(req); if (a.error) return a.error;
    const p = SERU.progress(await seruAttemptsOf(a.customer.id));
    return json({ questions: SERU.paidMock(p.pastMocks, await hiddenIds()).map(SERU.publicQ), minutes: SERU.MOCK.minutes, pass: SERU.MOCK.pass });
  },

  async 'GET seru-practice'(req, url) {
    const a = await requireSeru(req); if (a.error) return a.error;
    let cat = url.searchParams.get('topic');
    if (cat === 'weak') cat = SERU.progress(await seruAttemptsOf(a.customer.id)).weak[0] || Object.keys(SERU.CATEGORIES)[0];
    if (!SERU.CATEGORIES[cat]) return json({ error: 'Unknown topic.' }, 400);
    return json({ topic: cat, name: SERU.CATEGORIES[cat].name, questions: SERU.topicPractice(cat, 12, await hiddenIds()).map(SERU.publicQ) });
  },

  async 'GET seru-mistakes'(req) {
    const a = await requireSeru(req); if (a.error) return a.error;
    const hidden = await hiddenIds();
    const ids = SERU.progress(await seruAttemptsOf(a.customer.id)).mistakes.filter((id) => !hidden.has(id)).slice(0, SERU.MOCK.size);
    return json({ questions: ids.map(SERU.getQuestion).filter(Boolean).map(SERU.publicQ) });
  },

  async 'POST seru-submit'(req) {
    const a = await requireSeru(req); if (a.error) return a.error;
    const { mode, ids, answers, seconds } = await readJson(req, 20000);
    if (!['mock', 'topic', 'mistakes'].includes(mode) || !Array.isArray(ids) || !ids.length || ids.length > SERU.MOCK.size) return json({ error: 'Invalid attempt.' }, 400);
    const valid = [...new Set(ids.map(String))].filter((id) => SERU.getQuestion(id));
    const given = cleanAnswers(valid, answers);
    const r = SERU.score(valid, given);
    await db('seru_attempts', {
      method: 'POST', headers: { prefer: 'return=minimal' },
      body: { customer_id: a.customer.id, mode, question_ids: valid, answers: given, score: r.right, total: r.total, duration_seconds: Number.isFinite(seconds) ? Math.round(seconds) : null },
    });
    return json({
      right: r.right, total: r.total, pass: mode === 'mock' && r.total === SERU.MOCK.size ? r.right >= SERU.MOCK.pass : null,
      byChapter: r.byChapter,
      items: r.items.map((i) => ({ ...SERU.answerQ(i.q), given: i.given, right: i.right })),
    });
  },

  // ---------- English pack (buyers) ----------
  async 'GET english-me'(req) {
    const a = await requireEnglish(req); if (a.error) return a.error;
    const attempts = await speakingOf(a.customer.id, a.ent.created_at);
    return json({
      email: a.customer.email, expiresAt: a.ent.expires_at, liuk: Boolean(accessEntitlement(a.ents)), seru: Boolean(seruEntitlement(a.ents)),
      speakingAllowed: LIUK_PLANS.english.speaking, speakingUsed: attempts.length,
      listening: LISTENING.map(({ id, level, free, title, situation, speakers, lines, questions }) => ({ id, level, free, title, situation, multi: Object.keys(speakers).length > 1, lines, questions })),
      speaking: SPEAKING, attempts: attempts.slice(0, 30),
    });
  },

  async 'GET english-audio'(req, url) {
    const a = await requireEnglish(req); if (a.error) return a.error;
    const buf = await listeningAudio(url.searchParams.get('id') || '');
    if (!buf) return json({ error: 'Not found' }, 404);
    return new Response(buf, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=3600' } });
  },

  // Body: the recorded answer (raw audio). Query: task=<speaking task id>.
  async 'POST english-speak'(req, url) {
    const a = await requireEnglish(req); if (a.error) return a.error;
    const task = speakingTask(url.searchParams.get('task') || '');
    if (!task) return json({ error: 'Unknown speaking task.' }, 400);
    const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!AUDIO_TYPES.includes(type)) return json({ error: 'Unsupported recording format. Please try another browser.' }, 415);
    if (Number(req.headers.get('content-length') || 0) > MAX_AUDIO_BYTES) return json({ error: 'That recording is too long. Please keep it under 2½ minutes.' }, 413);
    const buf = Buffer.from(await req.arrayBuffer());
    if (buf.length > MAX_AUDIO_BYTES) return json({ error: 'That recording is too long. Please keep it under 2½ minutes.' }, 413);
    if (buf.length < 2000) return json({ error: 'We could not hear a recording. Please try again.' }, 400);
    const used = (await speakingOf(a.customer.id, a.ent.created_at)).length;
    if (used >= LIUK_PLANS.english.speaking) return json({ error: 'You have used all your speaking feedback attempts.', code: 'limit' }, 403);
    // If speech-to-text or the AI service fails (outage, used-up allowance), no attempt is used.
    let transcript, feedback;
    try {
      transcript = await transcribe(buf, type);
      feedback = await speakingFeedback(task, transcript);
    } catch (e) {
      if (e instanceof SpeechError) return json({ error: e.message }, 422);
      console.error('english-speak failed:', e.message);
      return json({ error: 'Speaking feedback is busy right now. Please try again later. This attempt has not been used.', code: 'busy' }, 503);
    }
    const [row] = await db('english_speaking_attempts', {
      method: 'POST', headers: { prefer: 'return=representation' },
      body: { customer_id: a.customer.id, task_id: task.id, transcript: transcript.slice(0, 20000), feedback },
    });
    return json({ id: row.id, task_id: task.id, transcript, feedback, created_at: row.created_at, speakingUsed: used + 1 });
  },
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const handler = ACTIONS[`${request.method} ${url.searchParams.get('a')}`];
    if (!handler) return json({ error: 'Not found' }, 404);
    try {
      return await handler(request, url);
    } catch (e) {
      console.error('[liuk]', url.searchParams.get('a'), e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};
