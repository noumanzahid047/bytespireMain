import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const INK = rgb(16 / 255, 20 / 255, 24 / 255);
const SLATE = rgb(74 / 255, 85 / 255, 98 / 255);
const LINE = rgb(223 / 255, 227 / 255, 232 / 255);
const SOFT = rgb(243 / 255, 245 / 255, 247 / 255);
const YELLOW = rgb(1, 216 / 255, 74 / 255);

const W = 595.28, H = 841.89, M = 48;
const COMPANY = 'Bytespire Ltd, registered in England and Wales, company number 17453521. Office 21156, 182-184 High Street North, London E6 2JA. VAT GB 532 2910 17. info@bytespire.store';

// Standard PDF fonts only cover WinAnsi, so swap anything else for a safe equivalent.
const clean = (s) => String(s)
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/−/g, '-')
  .replace(/[^\x20-\x7E -ÿ–—•€]/g, '');

export async function buildReportPdf(report, { orderRef, date, email }) {
  const doc = await PDFDocument.create();
  doc.setTitle('Bytespire Fitness Age Report');
  doc.setAuthor('Bytespire Ltd');
  doc.setCreator('bytespire.store');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page, y;
  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
    // header
    page.drawRectangle({ x: M, y: y - 22, width: 22, height: 22, color: INK });
    [[5, 9, 6], [10, 15, 6], [15, 5, 6]].forEach(([dx, h], i) =>
      page.drawRectangle({ x: M + 4 + i * 5, y: y - 18, width: 3.5, height: h, color: YELLOW }));
    page.drawText('Bytespire', { x: M + 30, y: y - 16, size: 14, font: bold, color: INK });
    const t = 'Fitness Age Report';
    page.drawText(t, { x: W - M - bold.widthOfTextAtSize(t, 11), y: y - 15, size: 11, font: bold, color: INK });
    y -= 34;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: LINE });
    y -= 22;
    // footer
    wrap(COMPANY, 7.5, W - 2 * M).forEach((ln, i) =>
      page.drawText(ln, { x: M, y: 34 - i * 10, size: 7.5, font, color: SLATE }));
  };

  function wrap(text, size, width, f = font) {
    const words = clean(text).split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) > width && cur) { lines.push(cur); cur = w; } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  const ensure = (h) => { if (y - h < 70) newPage(); };
  const para = (text, { size = 10, f = font, color = INK, x = M, width = W - 2 * M, gap = 4 } = {}) => {
    const lines = wrap(text, size, width, f);
    ensure(lines.length * size * 1.4);
    for (const ln of lines) { page.drawText(ln, { x, y: y - size, size, font: f, color }); y -= size * 1.4; }
    y -= gap;
  };
  const heading = (text) => { ensure(40); y -= 8; para(text, { size: 14, f: bold, gap: 6 }); };

  newPage();

  // Meta line
  para(`Prepared ${date} for ${email}. Order reference ${orderRef}.`, { size: 8.5, color: SLATE, gap: 10 });

  // Score block
  const boxW = 150, boxH = 112, top = y;
  page.drawRectangle({ x: M, y: top - boxH, width: boxW, height: boxH, color: YELLOW });
  const fa = String(report.fitnessAge);
  page.drawText(fa, { x: M + (boxW - bold.widthOfTextAtSize(fa, 56)) / 2, y: top - 68, size: 56, font: bold, color: INK });
  const lab = 'estimated fitness age';
  page.drawText(lab, { x: M + (boxW - font.widthOfTextAtSize(lab, 9)) / 2, y: top - 90, size: 9, font, color: INK });
  const ag = `actual age ${report.age}`;
  page.drawText(ag, { x: M + (boxW - font.widthOfTextAtSize(ag, 8.5)) / 2, y: top - 103, size: 8.5, font, color: INK });

  const tx = M + boxW + 22, tw = W - M - tx;
  y = top;
  para(report.summary, { size: 11.5, f: bold, x: tx, width: tw, gap: 8 });
  page.drawText('Cardio fitness compared with people of your age and sex', { x: tx, y: y - 9, size: 9, font, color: SLATE });
  y -= 22;
  page.drawRectangle({ x: tx, y: y - 8, width: tw, height: 8, color: LINE });
  page.drawRectangle({ x: tx, y: y - 8, width: (tw * report.percentile) / 100, height: 8, color: SLATE });
  page.drawRectangle({ x: tx + (tw * report.percentile) / 100 - 1.5, y: y - 13, width: 3, height: 18, color: INK });
  y -= 22;
  ['Lower', 'Average', 'Higher'].forEach((s, i) => {
    const sw = font.widthOfTextAtSize(s, 8);
    const sx = i === 0 ? tx : i === 1 ? tx + (tw - sw) / 2 : tx + tw - sw;
    page.drawText(s, { x: sx, y, size: 8, font, color: SLATE });
  });
  y = Math.min(y - 10, top - boxH - 24);

  // Breakdown table
  heading('Your breakdown');
  const rows = [
    ['Cardio endurance', report.cardio.label, `Estimated VO2max ${report.vo2} ml/kg/min (typical for your age: ${report.vo2Norm}). Percentile: ${report.percentile}.`],
    ['Strength', report.strength.label, report.strength.tested ? 'Based on your push-up test against age and sex norms.' : 'Push-up test skipped.'],
    ['Flexibility', report.flexibility.label, report.flexibility.tested ? 'Based on your sit-and-reach style toe-touch test.' : 'Reach test skipped.'],
    ['Waist-to-height ratio', String(report.whtr.value), `${report.whtr.label}. UK NHS and NICE guidance suggests keeping your waist to less than half your height.`],
  ];
  for (const [name, val, note] of rows) {
    const noteLines = wrap(note, 8.5, 260);
    const rh = Math.max(30, 14 + noteLines.length * 11);
    ensure(rh + 4);
    page.drawRectangle({ x: M, y: y - rh, width: W - 2 * M, height: rh, color: SOFT });
    page.drawText(clean(name), { x: M + 10, y: y - 19, size: 10.5, font: bold, color: INK });
    page.drawText(clean(val), { x: M + 150, y: y - 19, size: 10.5, font: bold, color: INK });
    noteLines.forEach((ln, i) => page.drawText(ln, { x: W - M - 270, y: y - 15 - i * 11, size: 8.5, font, color: SLATE }));
    y -= rh + 4;
  }

  // Plan
  heading('Your four-week plan');
  para('Start gently and stop if you feel pain, dizziness or chest discomfort. If you have a health condition, are pregnant or have not exercised for a long time, speak to a GP before starting.', { size: 9, color: SLATE, gap: 8 });
  for (const wk of report.plan) {
    ensure(70);
    para(`Week ${wk.week}`, { size: 11, f: bold, gap: 2 });
    for (const it of wk.items) {
      const lines = wrap(it, 9.5, W - 2 * M - 14);
      ensure(lines.length * 13);
      page.drawText('-', { x: M + 2, y: y - 9.5, size: 9.5, font, color: INK });
      for (const ln of lines) { page.drawText(ln, { x: M + 14, y: y - 9.5, size: 9.5, font, color: INK }); y -= 13.3; }
      y -= 2;
    }
    if (wk.tip) para(wk.tip, { size: 9, f: bold, color: SLATE, gap: 6 });
    y -= 4;
  }

  if (report.notes.length) {
    heading('Notes on your result');
    for (const n of report.notes) para(n, { size: 9.5 });
  }

  heading('How we worked this out');
  para('Your cardio fitness (VO2max) was estimated from your age, sex, waist, resting heart rate and how much vigorous activity you do, using a published non-exercise equation from the HUNT Fitness Study in Norway. Your fitness age is the age at which that level of fitness is typical, adjusted by up to two years each for the strength and flexibility tests you completed.', { size: 9.5 });
  para('This report is an estimate for general wellbeing and interest. It is not a medical assessment or diagnosis and is not medical advice. A laboratory exercise test is the only way to measure VO2max directly.', { size: 9.5, f: bold });

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const s = `Page ${i + 1} of ${pages.length}`;
    p.drawText(s, { x: W - M - font.widthOfTextAtSize(s, 7.5), y: 14, size: 7.5, font, color: SLATE });
  });
  return doc.save();
}
