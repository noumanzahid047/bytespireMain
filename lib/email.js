// Sends the report email through Resend's REST API.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendReportEmail({ to, report, pdf, reportUrl, orderRef }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY not set; skipping email to', to);
    return { skipped: true };
  }
  const from = process.env.EMAIL_FROM || 'Bytespire Reports <reports@bytespire.store>';
  const replyTo = process.env.EMAIL_REPLY_TO || 'info@bytespire.store';

  const html = `<!doctype html><html><body style="margin:0;background:#f3f5f7;font-family:Manrope,Helvetica,Arial,sans-serif;color:#101418">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
  <p style="font-weight:800;font-size:18px;margin:0 0 18px">Bytespire</p>
  <div style="background:#fff;border:1px solid #dfe3e8;border-radius:14px;padding:26px">
    <h1 style="font-size:22px;margin:0 0 14px">Your Fitness Age Report</h1>
    <p style="margin:0 0 16px">Thank you for your order. Your estimated fitness age is</p>
    <p style="margin:0 0 16px"><span style="display:inline-block;background:#ffd84a;color:#101418;font-size:40px;font-weight:800;padding:6px 16px;border-radius:8px">${esc(report.fitnessAge)}</span></p>
    <p style="margin:0 0 16px">${esc(report.summary)}</p>
    <p style="margin:0 0 20px">Your full report, with your breakdown and four-week plan, is attached as a PDF. You can also view it online:</p>
    <p style="margin:0 0 20px"><a href="${esc(reportUrl)}" style="display:inline-block;background:#101418;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">View your report</a></p>
    <p style="font-size:13px;color:#4a5562;margin:0">Order reference ${esc(orderRef)}. This is a one-off purchase. You will not be charged again.</p>
  </div>
  <p style="font-size:12px;color:#4a5562;margin:18px 0 0">This report is an estimate for general wellbeing, not medical advice. Questions? Reply to this email or write to info@bytespire.store.</p>
  <p style="font-size:11px;color:#4a5562;margin:10px 0 0">Bytespire Ltd, registered in England and Wales, company number 17453521. Office 21156, 182–184 High Street North, London E6 2JA. VAT GB 532 2910 17.</p>
</div></body></html>`;

  const text = `Your Fitness Age Report

Your estimated fitness age is ${report.fitnessAge}.
${report.summary}

Your full report is attached as a PDF. View it online: ${reportUrl}

Order reference ${orderRef}. This is a one-off purchase. You will not be charged again.

This report is an estimate for general wellbeing, not medical advice.
Questions? Reply to this email or write to info@bytespire.store.
Bytespire Ltd, company number 17453521, VAT GB 532 2910 17.`;

  const res = await fetch(process.env.RESEND_API_URL || 'https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
      'idempotency-key': `report-${orderRef}`,
    },
    body: JSON.stringify({
      from, to: [to], reply_to: replyTo,
      subject: `Your Fitness Age Report: ${report.fitnessAge}`,
      html, text,
      attachments: [{ filename: 'Bytespire-Fitness-Age-Report.pdf', content: Buffer.from(pdf).toString('base64') }],
    }),
  });
  if (!res.ok) throw new Error(`Resend error ${res.status}: ${await res.text()}`);
  return res.json();
}
