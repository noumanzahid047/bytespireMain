import { stripe, PRODUCT } from './stripe.js';
import { open } from './token.js';
import { normaliseAnswers, computeReport } from './fitness.js';
import { buildReportPdf } from './pdf.js';
import { sendReportEmail } from './email.js';
import { siteUrl } from './http.js';

export class OrderError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const validId = (id) => typeof id === 'string' && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id);

/** Load a paid Checkout Session and rebuild its report. Throws OrderError when not available. */
export async function loadOrder(sessionId) {
  if (!validId(sessionId)) throw new OrderError('Invalid order link.', 400);
  let session;
  try {
    session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ['payment_intent'] });
  } catch (e) {
    if (e?.statusCode === 404) throw new OrderError('Order not found.', 404);
    throw e;
  }
  if (session.metadata?.product !== PRODUCT.id) throw new OrderError('Order not found.', 404);
  if (session.payment_status !== 'paid') throw new OrderError('Payment has not completed yet.', 402);
  const pi = session.payment_intent;
  const token = pi?.metadata?.answers;
  if (!token) throw new OrderError('This report has expired or been deleted. Contact info@bytespire.store and we will help.', 410);
  const answers = normaliseAnswers(open(token));
  const report = computeReport(answers);
  const email = session.customer_details?.email || session.customer_email || '';
  const orderRef = pi.id.slice(-10).toUpperCase();
  const date = new Date(session.created * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
  return { session, pi, report, email, orderRef, date };
}

export const reportUrl = (sessionId, origin = siteUrl()) => `${origin}/fitness-age-report?session_id=${sessionId}`;

export async function pdfFor(order) {
  return buildReportPdf(order.report, { orderRef: order.orderRef, date: order.date, email: order.email });
}

/** Email the report once per order. Safe to call from both the webhook and the report page. */
export async function ensureEmailed(order) {
  if (order.pi.metadata?.emailed === '1' || !order.email) return { already: true };
  const pdf = await pdfFor(order);
  const res = await sendReportEmail({
    to: order.email, report: order.report, pdf,
    reportUrl: reportUrl(order.session.id), orderRef: order.orderRef,
  });
  if (!res.skipped) {
    await stripe().paymentIntents.update(order.pi.id, { metadata: { emailed: '1' } });
    order.pi.metadata.emailed = '1';
  }
  return res;
}
