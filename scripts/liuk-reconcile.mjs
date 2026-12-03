#!/usr/bin/env node
// Step 3 of the accuracy pipeline (brief 4a): compare each drafted question with the
// blind checker's answer, using the workflow's journal.jsonl. Writes the matches to a
// drafts file for scripts/liuk-accept.mjs. No AI involved.
// Usage: node scripts/liuk-reconcile.mjs <journal.jsonl> <out.json> [accessed-date]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { sourceDomain } from '../lib/liuk-bank.js';

const [journal, out, accessed = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
if (!journal || !out) { console.error('Usage: node scripts/liuk-reconcile.mjs <journal.jsonl> <out.json> [date]'); process.exit(1); }

const results = readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  .filter((l) => l.type === 'result').map((l) => l.result ?? l.value ?? l.output).filter(Boolean);
const drafts = results.flatMap((r) => r.questions || []);
const checks = Object.fromEntries(results.flatMap((r) => r.results || []).map((c) => [c.id, c]));
const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

const verified = [], rejected = [];
for (const q of drafts) {
  const c = checks[q.id];
  const sites = new Set((q.sources || []).map((s) => sourceDomain(s.url)).filter(Boolean));
  // The blind checker found its own source without seeing the answer. If it is on a
  // site the writer didn't use, it counts as the second site (its quote is still
  // machine-checked against the live page by liuk-accept).
  const checkSite = c && sourceDomain(c.source?.url);
  const useCheck = sites.size === 1 && checkSite && !sites.has(checkSite);
  if (useCheck) sites.add(checkSite);
  let why = null;
  if (!c) why = 'not checked';
  else if (c.flags?.length) why = `flagged: ${c.flags.join(', ')}`;
  else if (!same(c.answer, q.correct)) why = `checker answered ${JSON.stringify(c.answer)}, draft ${JSON.stringify(q.correct)}`;
  else if (sites.size < 2) why = 'fewer than 2 allowed source sites';
  else if (!sourceDomain(c.source?.url)) why = 'checker source not on the allowed list';
  if (why) { rejected.push({ id: q.id, why }); continue; }
  verified.push({
    ...q,
    status: 'verified',
    sources: [...q.sources.filter((s) => sourceDomain(s.url)), ...(useCheck ? [{ url: c.source.url, title: c.source.title || new URL(c.source.url).hostname, quote: c.source.quote, foundBy: 'checker' }] : [])]
      .map((s) => ({ ...s, accessed })),
    check: { source: { ...c.source, accessed } },
  });
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(verified, null, 2) + '\n');
console.log(`Drafted ${drafts.length}, matched ${verified.length}, rejected ${rejected.length}.`);
for (const r of rejected) console.log(`  ${r.id}: ${r.why}`);
