// "Your weak topics" study sheet PDF for Life in the UK practice.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const INK = rgb(16 / 255, 20 / 255, 24 / 255);
const SLATE = rgb(74 / 255, 85 / 255, 98 / 255);
const SOFT = rgb(243 / 255, 245 / 255, 247 / 255);
const YELLOW = rgb(1, 216 / 255, 74 / 255);
const W = 595.28, H = 841.89, M = 48;
const FOOT = 'Bytespire Ltd, company number 17453521. Independent practice resource, not affiliated with or endorsed by the Home Office or the UK Government. Questions are written by Bytespire and checked against official public sources.';
const clean = (s) => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E -ÿ–—•€]/g, '');

export async function buildStudySheet({ email, date, progress, missed }) {
  const doc = await PDFDocument.create();
  doc.setTitle('Life in the UK study sheet');
  doc.setAuthor('Bytespire Ltd');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page, y;
  const wrap = (t, size, width, f = font) => {
    const out = []; let cur = '';
    for (const w of clean(t).split(/\s+/)) { const n = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(n, size) > width && cur) { out.push(cur); cur = w; } else cur = n; }
    if (cur) out.push(cur); return out;
  };
  const newPage = () => {
    page = doc.addPage([W, H]); y = H - M;
    page.drawRectangle({ x: M, y: y - 22, width: 22, height: 22, color: INK });
    page.drawText('Bytespire', { x: M + 30, y: y - 16, size: 14, font: bold, color: INK });
    const t = 'Life in the UK study sheet';
    page.drawText(t, { x: W - M - bold.widthOfTextAtSize(t, 11), y: y - 15, size: 11, font: bold, color: INK });
    y -= 46;
    wrap(FOOT, 7.5, W - 2 * M).forEach((ln, i) => page.drawText(ln, { x: M, y: 34 - i * 10, size: 7.5, font, color: SLATE }));
  };
  const ensure = (h) => { if (y - h < 70) newPage(); };
  const para = (t, { size = 10, f = font, color = INK, gap = 4, x = M } = {}) => {
    const lines = wrap(t, size, W - M - x, f); ensure(lines.length * size * 1.4);
    for (const ln of lines) { page.drawText(ln, { x, y: y - size, size, font: f, color }); y -= size * 1.4; }
    y -= gap;
  };

  newPage();
  para(`Prepared ${date} for ${email}.`, { size: 8.5, color: SLATE, gap: 10 });
  para('Your progress by chapter', { size: 15, f: bold, gap: 8 });
  for (const c of progress.chapters) {
    ensure(26);
    page.drawRectangle({ x: M, y: y - 22, width: W - 2 * M, height: 22, color: SOFT });
    page.drawText(clean(c.name), { x: M + 8, y: y - 15, size: 10, font: bold, color: INK });
    const v = c.pct === null ? 'Not practised yet' : `${c.pct}% correct (${c.right}/${c.total})`;
    page.drawText(v, { x: W - M - 8 - font.widthOfTextAtSize(v, 10), y: y - 15, size: 10, font, color: INK });
    if (progress.weak.includes(c.chapter)) page.drawRectangle({ x: M, y: y - 22, width: 4, height: 22, color: YELLOW });
    y -= 26;
  }
  y -= 8;
  if (progress.readiness !== null) para(`Readiness: you passed ${progress.readiness}% of your last three mock tests. The real test needs 18 out of 24.`, { size: 10, gap: 12 });

  para('Questions to revisit', { size: 15, f: bold, gap: 6 });
  if (!missed.length) para('You have no outstanding mistakes. Keep taking mocks to stay sharp.');
  for (const q of missed.slice(0, 40)) {
    ensure(60);
    para(q.question, { size: 10, f: bold, gap: 2 });
    para(`Answer: ${q.correct.map((i) => q.options[i]).join(' and ')}`, { size: 9.5, gap: 2, x: M + 10 });
    para(q.explanation, { size: 9, color: SLATE, gap: 8, x: M + 10 });
  }
  if (missed.length > 40) para(`…and ${missed.length - 40} more in "Review mistakes" in the app.`, { size: 9, color: SLATE });

  const pages = doc.getPages();
  pages.forEach((pg, i) => { const s = `Page ${i + 1} of ${pages.length}`; pg.drawText(s, { x: W - M - font.widthOfTextAtSize(s, 7.5), y: 14, size: 7.5, font, color: SLATE }); });
  return doc.save();
}
