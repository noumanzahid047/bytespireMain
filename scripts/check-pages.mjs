#!/usr/bin/env node
// Build check for public pages: every JSON-LD block parses, and indexable pages have one H1,
// a canonical tag, a title of 60 characters or fewer and a meta description of 155 or fewer.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const pub = new URL('../public/', import.meta.url).pathname;
const SKIP = /^(liuk|auth)\/|^(fitness-age-report|admin)\.html$/; // app and admin pages, not indexed
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.html')) files.push(relative(pub, p));
  }
})(pub);

const errors = [];
for (const f of files) {
  const html = readFileSync(join(pub, f), 'utf8');
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { errors.push(`${f}: JSON-LD does not parse (${e.message})`); }
  }
  if (SKIP.test(f)) continue;
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (!title || title.length > 60) errors.push(`${f}: title missing or over 60 characters (${title.length})`);
  if (['terms.html', 'privacy.html', 'refunds.html'].includes(f)) continue;
  if (!desc || desc.length > 155) errors.push(`${f}: meta description missing or over 155 characters (${desc?.length ?? 0})`);
  if (!/<link rel="canonical"/.test(html)) errors.push(`${f}: no canonical tag`);
  if (h1s !== 1) errors.push(`${f}: has ${h1s} H1 headings`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`check:pages passed (${files.length} pages)`);
