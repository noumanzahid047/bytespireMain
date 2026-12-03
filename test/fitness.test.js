import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseAnswers, computeReport, headline } from '../lib/fitness.js';

const base = { c: 1796300000, a: 40, s: 'm', h: 178, w: 94, r: 70, f: 0, d: 0, i: 0, p: -1, pt: 'f', fl: -1 };

test('sedentary average man is a few years older than his age', () => {
  const r = computeReport(normaliseAnswers(base));
  assert.ok(r.fitnessAge >= 41 && r.fitnessAge <= 52, `got ${r.fitnessAge}`);
});

test('active lean man is younger than his age', () => {
  const r = computeReport(normaliseAnswers({ ...base, a: 45, w: 84, r: 56, f: 3, d: 2, i: 1, p: 30, fl: 3 }));
  assert.ok(r.fitnessAge < 40, `got ${r.fitnessAge}`);
  assert.equal(r.strength.label, 'Excellent');
  assert.equal(r.plan.length, 4);
});

test('woman reference data and knee push-ups', () => {
  const r = computeReport(normaliseAnswers({ ...base, s: 'f', a: 35, h: 165, w: 78, r: 72, f: 2, d: 2, i: 1, p: 15, pt: 'k', fl: 2 }));
  assert.ok(r.fitnessAge >= 18 && r.fitnessAge <= 40, `got ${r.fitnessAge}`);
  assert.ok(r.percentile >= 1 && r.percentile <= 99);
});

test('extremes are clamped', () => {
  assert.equal(headline(normaliseAnswers({ ...base, a: 18, w: 60, r: 40, f: 3, d: 3, i: 2 })).fitnessAge, 18);
  assert.ok(headline(normaliseAnswers({ ...base, a: 85, w: 150, r: 110 })).fitnessAge <= 90);
});

test('validation rejects missing consent and bad ranges', () => {
  assert.throws(() => normaliseAnswers({ ...base, c: 0 }), /consent/);
  assert.throws(() => normaliseAnswers({ ...base, a: 16 }), /Age/);
  assert.throws(() => normaliseAnswers({ ...base, s: 'x' }), /sex/);
});
