#!/usr/bin/env node
// Accept a batch of blind-checked questions into the live bank.
// Fetches every source page and confirms its stored quote really appears there
// (no AI involved). Questions whose quote is missing from a page that loaded are
// dropped; pages that block automated fetches are listed for a manual look.
// Usage: node scripts/liuk-accept.mjs content/liuk/drafts/<batch>.json
import { readFileSync, writeFileSync } from 'node:fs';
import { sourceDomain, shuffleOptions } from "../lib/liuk-bank.js";

const input = process.argv[2];
if (!input) { console.error('Usage: node scripts/liuk-accept.mjs <drafts.json>'); process.exit(1); }
const bankFile = new URL('../content/liuk/questions.json', import.meta.url).pathname;

const batch = JSON.parse(readFileSync(input, 'utf8'));
const bank = JSON.parse(readFileSync(bankFile, 'utf8'));
const have = new Set(bank.map((q) => q.id));

const norm = (s) => String(s)
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&lsquo;|[‘’]/g, "'")
  .replace(/&quot;|&ldquo;|&rdquo;|[“”]/g, '"').replace(/[–—]/g, '-')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const pages = new Map();
async function pageText(url) {
  if (!pages.has(url)) {
    pages.set(url, (async () => {
      try {
        const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) bytespire-source-check' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
        if (!res.ok) return { error: `HTTP ${res.status}` };
        const html = await res.text();
        return { text: norm(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')) };
      } catch (e) { return { error: e.name === 'TimeoutError' ? 'timeout' : e.message }; }
    })());
  }
  return pages.get(url);
}

const accepted = [], dropped = [], unreachable = [];
for (const q of batch) {
  if (have.has(q.id)) { dropped.push({ id: q.id, reason: 'id already in bank' }); continue; }
  const srcs = [...(q.sources || []), ...(q.check?.source ? [{ ...q.check.source, checker: true }] : [])];
  const bad = [];
  const confirmedDomains = new Set();
  for (const s of srcs) {
    const page = await pageText(s.url);
    if (page.error) { unreachable.push({ id: q.id, url: s.url, error: page.error }); if (!s.checker) confirmedDomains.add(sourceDomain(s.url)); continue; }
    if (page.text.includes(norm(s.quote))) { if (!s.checker) confirmedDomains.add(sourceDomain(s.url)); }
    else bad.push(s.url);
  }
  if (bad.length) dropped.push({ id: q.id, reason: `quote not found on ${bad.join(', ')}` });
  else if (confirmedDomains.size < 2) dropped.push({ id: q.id, reason: 'fewer than 2 source sites' });
  else accepted.push(shuffleOptions(q));
}

writeFileSync(bankFile, JSON.stringify([...bank, ...accepted], null, 2) + '\n');
writeFileSync(input.replace(/\.json$/, '-result.json'), JSON.stringify({ accepted: accepted.map((q) => q.id), dropped, unreachable }, null, 2) + '\n');
console.log(`Accepted ${accepted.length}, dropped ${dropped.length}, sources that could not be fetched ${unreachable.length}.`);
for (const d of dropped) console.log(`  dropped ${d.id}: ${d.reason}`);
for (const u of unreachable) console.log(`  unreachable (${u.error}) for ${u.id}: ${u.url}`);
console.log('Now run: npm run check:liuk');
