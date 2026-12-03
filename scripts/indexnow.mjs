#!/usr/bin/env node
// On production builds only: publish the IndexNow key file and ping IndexNow (Bing, Copilot,
// Yandex and others) with every URL in both domains' sitemaps. Never fails the build.
import { readFileSync, writeFileSync } from 'node:fs';

const key = process.env.INDEXNOW_KEY;
if (process.env.VERCEL_ENV !== 'production' || !key) { console.log('IndexNow: skipped (not a production build or no INDEXNOW_KEY).'); process.exit(0); }
if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) { console.log('IndexNow: skipped (INDEXNOW_KEY must be 8-128 letters, numbers or dashes).'); process.exit(0); }
const pub = new URL('../public/', import.meta.url).pathname;
writeFileSync(`${pub}${key}.txt`, key);
// One ping per domain: each host proves ownership with the same key file, served on both.
for (const name of ['liuk', 'bytespire']) {
  const urls = [...readFileSync(`${pub}seo/${name}-sitemap.xml`, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const host = new URL(urls[0]).host;
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList: urls }),
      signal: AbortSignal.timeout(10000),
    });
    console.log(`IndexNow ${host}: sent ${urls.length} URLs, HTTP ${res.status}.`);
  } catch (e) { console.log(`IndexNow ${host}: ping failed (${e.message}), build continues.`); }
}
