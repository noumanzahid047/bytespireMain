// Life in the UK emails, sent through Resend.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LIUK = 'Life in UK Ready';
// Customer emails for Life in UK Ready come from its own domain (the mail. subdomain is verified in
// Resend); replies go to the Zoho mailbox. Fitness and admin emails stay on bytespire.store.
const LIUK_MAIL = { from: 'Life in UK Ready <hello@mail.lifeinukready.co.uk>', replyTo: 'hello@lifeinukready.co.uk' };
const FOOT = 'Bytespire Ltd, registered in England and Wales, company number 17453521. Office 21156, 182–184 High Street North, London E6 2JA. Bytespire is an independent practice resource, not affiliated with or endorsed by the Home Office or the UK Government.';

function layout(title, bodyHtml, extraFoot = '', brand = 'Bytespire') {
  // Life in UK Ready emails use its blue brand colour for the name and buttons.
  const liuk = brand === LIUK;
  if (liuk) bodyHtml = bodyHtml.replaceAll('background:#101418;color:#fff', 'background:#1d4ed8;color:#fff');
  return `<!doctype html><html><body style="margin:0;background:#f3f5f7;font-family:Manrope,Helvetica,Arial,sans-serif;color:#101418">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
  <p style="font-weight:800;font-size:18px;margin:0 0 18px${liuk ? ';color:#1d4ed8' : ''}">${esc(brand)}</p>
  <div style="background:#fff;border:1px solid #dfe3e8;border-radius:14px;padding:26px">
    <h1 style="font-size:22px;margin:0 0 14px">${esc(title)}</h1>${bodyHtml}
  </div>
  ${extraFoot}<p style="font-size:11px;color:#4a5562;margin:12px 0 0">${FOOT}</p>
</div></body></html>`;
}
const button = (href, label) => `<p style="margin:0 0 20px"><a href="${esc(href)}" style="display:inline-block;background:#101418;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${esc(label)}</a></p>`;
const p = (t) => `<p style="margin:0 0 16px">${t}</p>`;

export async function send({ to, subject, html, text, idempotencyKey, attachments, replyTo, from }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) { console.warn('[email] RESEND_API_KEY not set; skipping', subject, 'to', to); return { skipped: true }; }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },
    body: JSON.stringify({
      from: from || process.env.EMAIL_FROM || 'Bytespire <reports@bytespire.store>',
      to: [to], reply_to: replyTo || process.env.EMAIL_REPLY_TO || 'info@bytespire.store',
      subject, html, text, ...(attachments ? { attachments } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`);
  return res.json();
}

/** purchase: the plan bought (or null for a plain sign-in link). invitedBy: buyer's email for a partner place. */
export function sendAccessLink({ to, link, expiresAt, purchase, invitedBy, idempotencyKey }) {
  const until = new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const kind = purchase?.id === 'english_v1' || purchase === 'english' ? 'english' : purchase?.id === 'seru_v1' || purchase === 'seru' ? 'seru' : 'liuk';
  const product = { english: 'English speaking and listening practice', seru: 'SERU test practice', liuk: 'Life in the UK test practice' }[kind];
  const intro = invitedBy
    ? `${invitedBy} has given you a place on their Life in the UK test practice order. Your own account is ready, with your own progress and 10 mock tests.`
    : purchase && typeof purchase === 'object' ? `Thank you for your order. Your ${product} is ready.`
      : `Here is your sign-in link for ${product}.`;
  const extra = purchase?.seats === 2
    ? p('Your order includes a place for a second person. Add them by email from your dashboard and we will send them their own sign-in link.') : '';
  const paid = purchase?.amount
    ? `<p style="font-size:13px;color:#4a5562;margin:0">This was a one-off payment of £${(purchase.amount / 100).toFixed(2)} including VAT. You will not be charged again.</p>` : '';
  return send({
    ...LIUK_MAIL,
    to, idempotencyKey,
    subject: invitedBy ? 'You have been given Life in the UK test practice' : purchase?.amount ? `Your ${product} is ready` : 'Your Life in UK Ready sign-in link',
    html: layout(invitedBy || purchase?.amount ? 'You’re in' : 'Sign in to Life in UK Ready', p(esc(intro)) + button(link, 'Open my practice') + extra
      + p(`This link signs you in and works once. Your access lasts until ${esc(until)}. If it has expired, get a new one at <a href="https://lifeinukready.co.uk/liuk/login">lifeinukready.co.uk/liuk/login</a>.`)
      + paid, '', LIUK),
    text: `${intro}\n\nOpen your practice: ${link}\n\nThis link works once. Access lasts until ${until}. New link: https://lifeinukready.co.uk/liuk/login`,
  });
}

export function sendStudySheet({ to, pdf, weakNames }) {
  const list = weakNames.length ? weakNames.join(', ') : 'none yet: keep practising';
  return send({
    ...LIUK_MAIL,
    to,
    subject: 'Your weak topics study sheet',
    html: layout('Your weak topics study sheet', p(`Your study sheet is attached as a PDF. Topics to focus on: <strong>${esc(list)}</strong>.`)
      + p('Questions are written by Bytespire and checked against official public sources. Spot a mistake? Use “Report this question” in the app and we’ll fix it.'), '', LIUK),
    text: `Your study sheet is attached. Topics to focus on: ${list}.`,
    attachments: [{ filename: 'Life-in-UK-Ready-study-sheet.pdf', content: Buffer.from(pdf).toString('base64') }],
  });
}

export function sendReportNotice({ id, question, comment, email }) {
  return send({
    to: process.env.REPORTS_TO || 'info@bytespire.store',
    subject: `Question report: ${id}`,
    html: layout(`Question ${id} reported`, p(`<strong>Question:</strong> ${esc(question)}`) + p(`<strong>Comment:</strong> ${esc(comment)}`) + (email ? p(`From: ${esc(email)}`) : '')),
    text: `Question ${id} reported.\n\n${question}\n\nComment: ${comment}${email ? `\nFrom: ${email}` : ''}`,
  });
}

const PLAN = [
  'Day 1: Read up on the values and principles of the UK, then retake a free chapter quiz.',
  'Day 2: The UK and its nations: capitals, patron saints, flags and Crown dependencies.',
  'Day 3: History part 1: from early Britain to the Tudors.',
  'Day 4: History part 2: from the Stuarts to the present day.',
  'Day 5: A modern, thriving society: festivals, sport, arts and famous people.',
  'Day 6: Government, the law and your role: Parliament, courts, voting.',
  'Day 7: Take a full mock under timed conditions and note your weakest chapter.',
];

export function sendResultAndPlan({ to, result, unsubscribeUrl, site }) {
  const scoreLine = result ? `You scored <strong>${esc(result.right)}/${esc(result.total)}</strong> on our free Life in the UK practice test (the pass mark is 18).` : 'Thanks for signing up.';
  const foot = `<p style="font-size:12px;color:#4a5562;margin:18px 0 0">You asked us to email you your result and study plan. <a href="${esc(unsubscribeUrl)}">Unsubscribe</a> at any time.</p>`;
  return send({
    ...LIUK_MAIL,
    to,
    subject: result ? `Your result: ${result.right}/${result.total} and a 7-day study plan` : 'Your 7-day Life in the UK study plan',
    html: layout('Your free 7-day study plan', p(scoreLine) + `<ol style="margin:0 0 16px;padding-left:20px">${PLAN.map((d) => `<li style="margin:0 0 8px">${esc(d)}</li>`).join('')}</ol>`
      + p('Want 10 more timed mocks, explanations for every answer and a weak-topics study sheet? Full access is £6.99 once (or £9.99 for two people), with no subscription.')
      + button(`${site}/#pricing`, 'See full access'), foot, LIUK),
    text: `${result ? `You scored ${result.right}/${result.total} (pass mark 18).\n\n` : ''}Your 7-day plan:\n${PLAN.join('\n')}\n\nFull access: ${site}/#pricing\nUnsubscribe: ${unsubscribeUrl}`,
  });
}

const FITNESS_PLAN = [
  'Week 1: Brisk walks of 20 to 30 minutes on five days. Brisk means you can talk but not sing.',
  'Week 2: Keep walking and add two short strength sessions: squats, push-ups (against a wall is fine) and a plank.',
  'Week 3: In one or two walks or rides a week, add a few 1-minute bursts where you get properly out of breath.',
  'Week 4: Keep it all going and add 5 to 10 minutes of stretching after each session. Then retake the test.',
];

/** Welcome email for fitness-result sign-ups. Deliberately holds no health data: the user
 *  only consented to that being used for their result and a paid report. */
export function sendFitnessPlan({ to, unsubscribeUrl, site }) {
  const foot = `<p style="font-size:12px;color:#4a5562;margin:18px 0 0">You asked us to email you fitness tips. General wellbeing guidance only, not medical advice: if you have a health condition, check with your GP before starting. <a href="${esc(unsubscribeUrl)}">Unsubscribe</a> at any time.</p>`;
  return send({
    to,
    subject: 'Your free 4-week fitness starter plan',
    html: layout('Your 4-week starter plan', p('Thanks for taking the Fitness Age test. Here is a simple plan to start improving your fitness age. Small, regular steps beat big one-off efforts.')
      + `<ol style="margin:0 0 16px;padding-left:20px">${FITNESS_PLAN.map((d) => `<li style="margin:0 0 8px">${esc(d)}</li>`).join('')}</ol>`
      + p('Want to see exactly what is driving your result? The full report breaks down your cardio, strength and flexibility and builds the plan around your weakest area, for £3.99 once.')
      + button(`${site}/fitness-age`, 'Retake the test'), foot),
    text: `Your 4-week starter plan:\n${FITNESS_PLAN.join('\n')}\n\nRetake the test: ${site}/fitness-age\nGeneral wellbeing guidance only, not medical advice.\nUnsubscribe: ${unsubscribeUrl}`,
  });
}

/** Sign-in link for the owner's stats page. */
export function sendAdminLink({ to, link }) {
  return send({
    to, subject: 'Your Bytespire admin sign-in link',
    html: layout('Bytespire stats', p('Here is your sign-in link for the stats page. It works once.') + button(link, 'Open stats')),
    text: `Open the stats page: ${link}\n\nThis link works once.`,
  });
}

/** Weekly numbers for the owner. */
export function sendWeeklyStats({ to, stats: s, site }) {
  const gbp = (pence) => `£${(pence / 100).toFixed(2)}`;
  const row = (k, v) => `<tr><td style="padding:4px 16px 4px 0;color:#4a5562">${esc(k)}</td><td style="padding:4px 0;font-weight:700">${esc(String(v))}</td></tr>`;
  const f = s.funnel;
  const rows = [
    ['Life in the UK page views', f.views], ['Free mocks started', f.freeStarts], ['Free mocks finished', f.freeFinishes],
    ['Chapter quizzes started', f.quizStarts], ['Checkouts opened', f.checkoutOpens],
    ['Purchases (just me / 2 people)', `${s.sales.solo} / ${s.sales.duo}`], ['Extra-mock top-ups', s.sales.topups],
    ['English pack sales', s.sales.english], ['English speaking feedback used', `${s.speaking.attempts} (by ${s.speaking.customers} people)`],
    ['Revenue (incl. VAT)', gbp(s.sales.revenuePence)], ['Views to purchase', f.conversion === null ? '–' : `${f.conversion}%`],
    ['New email subscribers', s.subscribers], ['Free mock rating', s.feedback.n ? `${s.feedback.avg} / 5 (${s.feedback.n} ratings)` : 'none yet'],
    ['Open question reports', s.openReports.length],
  ];
  const sources = s.viewsBySource.slice(0, 8).map((x) => `${x.source}: ${x.n}`).join(', ') || 'none yet';
  return send({
    to, subject: `Bytespire weekly: ${f.purchases} sales, ${gbp(s.sales.revenuePence)}`,
    html: layout('Your week at Bytespire', `<table style="border-collapse:collapse;margin:0 0 16px">${rows.map(([k, v]) => row(k, v)).join('')}</table>`
      + p(`<strong>Traffic sources:</strong> ${esc(sources)}`) + button(`${site}/admin`, 'Open full stats')),
    text: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\nTraffic sources: ${sources}\n\nFull stats: ${site}/admin`,
  });
}
