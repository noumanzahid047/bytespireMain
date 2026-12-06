#!/usr/bin/env node
// Validates content/liuk/questions.json against the rules in the brief (section 4a, step 4).
// Usage: npm run check:liuk [-- path/to/file.json]
// On a Vercel production build it also requires the launch size (300 verified questions).
import { readFileSync } from 'node:fs';
import { CHAPTERS, CATEGORIES, STYLES, BANNED, sourceDomain, normaliseText } from '../lib/liuk-bank.js';

const file = process.argv[2] || new URL('../content/liuk/questions.json', import.meta.url).pathname;
// Production builds (or LIUK_STRICT=1) enforce launch size and chapter balance.
const STRICT = process.env.VERCEL_ENV === 'production' || process.env.LIUK_STRICT === '1';
const MIN_LIVE = STRICT ? 300 : Number(process.env.LIUK_MIN_QUESTIONS || 0);

const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);

let bank;
try { bank = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`Cannot read ${file}: ${e.message}`); process.exit(1); }
if (!Array.isArray(bank)) { console.error('questions.json must be an array'); process.exit(1); }

const ids = new Set();
const texts = new Map();
const words = [];

for (const q of bank) {
  const id = q?.id || '(no id)';
  if (!/^[a-z0-9-]{3,40}$/.test(q?.id || '')) fail(id, 'id must be 3-40 chars of a-z, 0-9 and -');
  if (ids.has(q.id)) fail(id, 'duplicate id');
  ids.add(q.id);

  if (!CHAPTERS[q.chapter]) fail(id, `unknown chapter "${q.chapter}"`);
  if (!CATEGORIES[q.category]) fail(id, `unknown category "${q.category}"`);
  else if (CATEGORIES[q.category].chapter !== q.chapter) fail(id, `category "${q.category}" belongs to chapter "${CATEGORIES[q.category].chapter}"`);
  if (!q.topic || typeof q.topic !== 'string') fail(id, 'missing topic');
  if (![1, 2, 3].includes(q.difficulty)) fail(id, 'difficulty must be 1, 2 or 3');

  const style = STYLES[q.style];
  if (!style) { fail(id, `unknown style "${q.style}"`); continue; }
  if (!q.question?.trim()) fail(id, 'missing question text');
  if (!q.explanation?.trim()) fail(id, 'missing explanation');
  if (!Array.isArray(q.options) || q.options.length !== style.options) fail(id, `${q.style} needs ${style.options} options`);
  else if (new Set(q.options.map(normaliseText)).size !== q.options.length) fail(id, 'duplicate options');
  if (q.style === 'truefalse' && JSON.stringify(q.options) !== '["True","False"]') fail(id, 'true/false options must be ["True","False"]');
  const correct = Array.isArray(q.correct) ? q.correct : [];
  if (correct.length !== style.correct) fail(id, `${q.style} needs exactly ${style.correct} correct answer(s)`);
  if (new Set(correct).size !== correct.length || correct.some((c) => !Number.isInteger(c) || c < 0 || c >= (q.options?.length || 0))) fail(id, 'correct must be distinct option indexes');

  const all = [q.question, ...(q.options || []), q.explanation, q.topic].join(' ');
  for (const re of BANNED) if (re.test(all)) fail(id, `banned topic (${re.source})`);

  if (q.status !== 'verified') fail(id, `status is "${q.status}", must be "verified"`);
  const srcs = Array.isArray(q.sources) ? q.sources : [];
  const domains = new Set();
  for (const s of srcs) {
    const d = sourceDomain(s?.url);
    if (!d) { fail(id, `source not on the allowed list: ${s?.url}`); continue; }
    if (!s.title || !s.quote || !s.accessed) fail(id, `source ${s.url} needs title, quote and accessed`);
    if (String(s.quote || '').split(/\s+/).filter(Boolean).length >= 25) fail(id, `quote from ${d} must be under 25 words`);
    domains.add(d);
  }
  if (domains.size < 2) fail(id, 'needs at least two sources from different allowed sites');

  const norm = normaliseText(q.question || '');
  if (texts.has(norm)) fail(id, `same question text as ${texts.get(norm)}`);
  texts.set(norm, id);
  words.push([id, q.chapter, new Set(norm.split(' ').filter((w) => w.length > 2))]);
}

// Near-duplicates: word overlap of 85% or more within the same chapter.
for (let i = 0; i < words.length; i++) {
  for (let j = i + 1; j < words.length; j++) {
    const [a, ca, wa] = words[i], [b, cb, wb] = words[j];
    if (ca !== cb || !wa.size || !wb.size) continue;
    let inter = 0; for (const w of wa) if (wb.has(w)) inter++;
    if (inter / (wa.size + wb.size - inter) >= 0.85) fail(b, `near-duplicate of ${a}`);
  }
}

// Chapter totals (for information) and category pools for the mock blueprint.
const counts = Object.fromEntries(Object.keys(CHAPTERS).map((c) => [c, 0]));
for (const q of bank) if (counts[q.chapter] !== undefined) counts[q.chapter]++;
console.log(`Questions: ${bank.length}`);
for (const [c, n] of Object.entries(counts)) console.log(`  ${c.padEnd(11)} ${String(n).padStart(4)}  ${bank.length ? Math.round((n / bank.length) * 100) : 0}%`);
// Each category needs at least 4x its per-mock count, so mocks don't keep repeating questions.
const cats = Object.fromEntries(Object.keys(CATEGORIES).map((c) => [c, 0]));
for (const q of bank) if (cats[q.category] !== undefined) cats[q.category]++;
console.log('Categories (in bank / per mock):');
for (const [c, n] of Object.entries(cats)) {
  const per = CATEGORIES[c].mock;
  console.log(`  ${c.padEnd(19)} ${String(n).padStart(4)} / ${per}`);
  if (per && n < per * 4) {
    const msg = `category "${c}" has ${n} questions; at least ${per * 4} are needed for ${per} per mock`;
    if (STRICT) errors.push(msg); else console.warn(`  warning: ${msg} (an error on production builds)`);
  }
}
if (bank.length < MIN_LIVE) errors.push(`only ${bank.length} questions; at least ${MIN_LIVE} are needed for this build`);

if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\ncheck:liuk passed');
