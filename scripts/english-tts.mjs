#!/usr/bin/env node
// Generates the listening-practice audio with ElevenLabs (paid plan: commercial use).
// Free tasks go to public/english/audio/, paid ones to content/english/audio/ (served later
// only to buyers). Existing files are skipped, so re-running only spends credits on new tasks.
// Usage: node --env-file=.env.local scripts/english-tts.mjs [taskId ...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { joinMp3 } from './mp3-join.mjs';

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('Set ELEVENLABS_API_KEY in .env.local'); process.exit(1); }
const root = new URL('../', import.meta.url).pathname;
const tasks = JSON.parse(readFileSync(`${root}content/english/listening.json`, 'utf8'));
const only = process.argv.slice(2);
const MODEL = 'eleven_multilingual_v2';
const api = (path, init = {}) => fetch(`https://api.elevenlabs.io${path}`, { ...init, headers: { 'xi-api-key': KEY, 'content-type': 'application/json', ...init.headers } });

// British voices from the account's voice list, split by gender, for a mix of accents.
const res = await api('/v1/voices');
if (!res.ok) { console.error(`Voice list failed: ${res.status} ${await res.text()}`); process.exit(1); }
const voices = (await res.json()).voices.filter((v) => /brit|english|uk/i.test(`${v.labels?.accent || ''}`));
const pool = { f: voices.filter((v) => /female/i.test(v.labels?.gender || '')), m: voices.filter((v) => /^male/i.test(v.labels?.gender || '')) };
if (!pool.f.length || !pool.m.length) { console.error(`Need British female and male voices; found ${pool.f.length} female, ${pool.m.length} male.`); process.exit(1); }
console.log(`British voices: female ${pool.f.map((v) => v.name).join(', ')}; male ${pool.m.map((v) => v.name).join(', ')}`);

const log = existsSync(`${root}content/english/voices.json`) ? JSON.parse(readFileSync(`${root}content/english/voices.json`, 'utf8')) : {};
let n = 0;
for (const [i, t] of tasks.entries()) {
  if (only.length && !only.includes(t.id)) continue;
  const dir = t.free ? `${root}public/english/audio` : `${root}content/english/audio`;
  const file = `${dir}/${t.id}.mp3`;
  if (existsSync(file)) { console.log(`skip ${t.id} (exists)`); continue; }
  mkdirSync(dir, { recursive: true });
  // Different voices per speaker, rotating across tasks.
  const used = new Set(), cast = {};
  for (const [k, role] of Object.entries(t.speakers)) {
    const list = pool[role.endsWith('-m') ? 'm' : 'f'];
    let j = i; while (used.has(list[j % list.length].voice_id) && j < i + list.length) j++;
    cast[k] = list[j % list.length]; used.add(cast[k].voice_id);
  }
  const parts = [];
  for (const [li, [who, text]] of t.lines.entries()) {
    const r = await api(`/v1/text-to-speech/${cast[who].voice_id}?output_format=mp3_44100_128`, {
      method: 'POST',
      body: JSON.stringify({ text: `${text} <break time="0.6s" />`, model_id: MODEL, previous_text: t.lines[li - 1]?.[1], next_text: t.lines[li + 1]?.[1] }),
    });
    if (!r.ok) { console.error(`${t.id} line ${li + 1}: ${r.status} ${await r.text()}`); process.exit(1); }
    parts.push(Buffer.from(await r.arrayBuffer()));
  }
  writeFileSync(file, joinMp3(parts));
  log[t.id] = Object.fromEntries(Object.entries(cast).map(([k, v]) => [k, v.name]));
  console.log(`wrote ${t.id} (${t.lines.length} lines, ${Object.values(cast).map((v) => v.name).join(' + ')})`);
  n++;
}
writeFileSync(`${root}content/english/voices.json`, JSON.stringify(log, null, 2) + '\n');
console.log(`Done: ${n} new audio files.`);
