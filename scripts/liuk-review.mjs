#!/usr/bin/env node
// Writes the two human-review sheets from the live bank (brief section 4, steps 4-5):
//   content/liuk/review/review.csv      every question, with blank Verdict/Comment columns
//   content/liuk/review/spot-check.csv  60 questions, stratified by chapter, for the owner
// The spot-check sample is fixed per bank (sha256 of id), so re-running gives the same rows.
// Usage: node scripts/liuk-review.mjs [sampleSize]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CHAPTERS } from '../lib/liuk-bank.js';

const N = Number(process.argv[2]) || 60;
const root = new URL('../content/liuk/', import.meta.url).pathname;
const bank = JSON.parse(readFileSync(root + 'questions.json', 'utf8'));
mkdirSync(root + 'review', { recursive: true });

const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const row = (a) => a.map(cell).join(',');
const answer = (q) => q.correct.map((i) => q.options[i]).join(' | ');
const src = (q, i) => { const s = q.sources?.[i]; return s ? [s.url, s.quote] : ['', '']; };
const base = (q) => [q.id, CHAPTERS[q.chapter] || q.chapter, q.style, q.question, q.options.join(' | '), answer(q), q.explanation, ...src(q, 0), ...src(q, 1)];
const head = ['id', 'chapter', 'style', 'question', 'options', 'answer', 'explanation', 'source 1', 'quote 1', 'source 2', 'quote 2'];

// Full review sheet.
writeFileSync(root + 'review/review.csv', [row([...head, 'verdict (OK / wrong / unclear)', 'comment']), ...bank.map((q) => row([...base(q), '', '']))].join('\n') + '\n');

// Stratified sample: each chapter gets its share of N (largest remainders), min 1.
const by = {};
for (const q of bank) (by[q.chapter] ||= []).push(q);
const chapters = Object.keys(by);
const exact = chapters.map((c) => ({ c, x: (by[c].length / bank.length) * N }));
exact.forEach((e) => { e.n = Math.max(1, Math.floor(e.x)); });
let left = N - exact.reduce((t, e) => t + e.n, 0);
for (const e of [...exact].sort((a, b) => (b.x % 1) - (a.x % 1))) { if (left <= 0) break; e.n++; left--; }
const key = (q) => createHash('sha256').update(`spot:${q.id}`).digest('hex');
const sample = exact.flatMap((e) => [...by[e.c]].sort((a, b) => key(a).localeCompare(key(b))).slice(0, e.n));

writeFileSync(root + 'review/spot-check.csv', [row([...head, 'OK? (Y/N)', 'comment']), ...sample.map((q) => row([...base(q), '', '']))].join('\n') + '\n');
console.log(`review.csv: ${bank.length} questions. spot-check.csv: ${sample.length} (${exact.map((e) => `${e.c} ${e.n}`).join(', ')}).`);
