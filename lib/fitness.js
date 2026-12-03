// Fitness Age model (version 1).
//
// Cardio fitness is estimated with the non-exercise VO2max equations published
// from the HUNT Fitness Study (Nes et al., Med Sci Sports Exerc 2011), which use
// age, sex, waist circumference, resting heart rate and a physical activity index.
// Fitness age is the age at which that VO2max would be typical for the person's
// sex, using Bytespire's own reference curves, then nudged by up to ±4 years for
// the optional strength and flexibility self-tests. Everything here is an
// estimate for general wellbeing, not a medical assessment.

export const MODEL_VERSION = 1;

const FREQ = [0, 1, 2.5, 5];          // <1/wk, 1/wk, 2-3/wk, 4+/wk
const DUR = [0.1, 0.38, 0.75, 1.0];   // <15, 15-29, 30-60, >60 min
const INT = [1, 5, 10];               // easy, hard, near exhaustion

// Reference VO2max (ml/kg/min) for a typical healthy adult of a given age.
const NORM = {
  m: { a: 62, b: 0.42, sd: 8 },
  f: { a: 50, b: 0.33, sd: 7 },
};

export const LEVELS = ['Needs attention', 'Room to improve', 'Average', 'Good', 'Excellent'];

// Push-up norms [excellent, good, average, fair] by age band.
// Men: full push-ups. Women: push-ups from the knees.
const PUSHUP = {
  m: [[20, 36, 29, 22, 17], [30, 30, 22, 17, 12], [40, 25, 17, 13, 10], [50, 21, 13, 10, 7], [60, 18, 11, 8, 5]],
  f: [[20, 30, 21, 15, 10], [30, 27, 20, 13, 8], [40, 24, 15, 11, 5], [50, 21, 11, 7, 2], [60, 17, 12, 5, 2]],
};

export const FLEX_OPTIONS = [
  'Only to my knees or mid-shin',
  'To my ankles',
  'Fingertips touch my toes',
  'Fingertips touch the floor',
  'Palms flat on the floor',
];

const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : NaN);
const inRange = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;

/** Validate raw answers and return the compact payload, or throw an Error with a user-facing message. */
export function normaliseAnswers(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Missing answers.');
  const p = {
    v: MODEL_VERSION,
    a: int(raw.a), s: raw.s, h: int(raw.h), w: int(raw.w),
    r: int(raw.r ?? 0), f: int(raw.f), d: int(raw.d), i: int(raw.i),
    p: int(raw.p ?? -1), pt: raw.pt === 'k' ? 'k' : 'f', fl: int(raw.fl ?? -1),
    c: int(raw.c),
  };
  if (!inRange(p.c, 1.7e9, 4e9)) throw new Error('Please give consent before starting the test.');
  if (!inRange(p.a, 18, 90)) throw new Error('Age must be between 18 and 90.');
  if (p.s !== 'm' && p.s !== 'f') throw new Error('Please choose a sex for the reference data.');
  if (!inRange(p.h, 120, 230)) throw new Error('Height must be between 120 and 230 cm.');
  if (!inRange(p.w, 50, 180)) throw new Error('Waist must be between 50 and 180 cm.');
  if (p.r !== 0 && !inRange(p.r, 35, 120)) throw new Error('Resting heart rate must be between 35 and 120, or leave it blank.');
  if (!inRange(p.f, 0, 3) || !inRange(p.d, 0, 3) || !inRange(p.i, 0, 2)) throw new Error('Please answer the activity questions.');
  if (p.p !== -1 && !inRange(p.p, 0, 150)) throw new Error('Push-ups must be between 0 and 150, or skip the test.');
  if (p.fl !== -1 && !inRange(p.fl, 0, 4)) throw new Error('Please choose a flexibility answer, or skip the test.');
  return p;
}

function normCdf(z) {
  // Abramowitz–Stegun approximation of the standard normal CDF.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function pushupLevel(p) {
  if (p.p < 0) return null;
  // Compare against the norm type for that sex: men full, women knee.
  let n = p.p;
  if (p.s === 'm' && p.pt === 'k') n = n * 0.65;
  if (p.s === 'f' && p.pt === 'f') n = n * 1.5;
  const band = [...PUSHUP[p.s]].reverse().find(([from]) => p.a >= from) || PUSHUP[p.s][0];
  const [, ex, good, avg, fair] = band;
  if (n >= ex) return 4;
  if (n >= good) return 3;
  if (n >= avg) return 2;
  if (n >= fair) return 1;
  return 0;
}

export function activityIndex(p) {
  if (p.f === 0) return 0;
  return FREQ[p.f] * DUR[p.d] * INT[p.i];
}

export function estimateVo2(p) {
  const pa = activityIndex(p);
  const rhr = p.r || (p.s === 'm' ? 70 : 74);
  const vo2 = p.s === 'm'
    ? 100.27 - 0.296 * p.a - 0.369 * p.w - 0.155 * rhr + 0.226 * pa
    : 74.74 - 0.247 * p.a - 0.259 * p.w - 0.114 * rhr + 0.198 * pa;
  return Math.max(10, vo2);
}

/** Free headline result. */
export function headline(p) {
  const r = computeReport(p);
  return { fitnessAge: r.fitnessAge, age: r.age, difference: r.fitnessAge - r.age };
}

/** Full paid report data. */
export function computeReport(p) {
  const n = NORM[p.s];
  const vo2 = estimateVo2(p);
  const vo2Norm = n.a - n.b * p.a;
  const percentile = Math.round(clamp(normCdf((vo2 - vo2Norm) / n.sd) * 100, 1, 99));
  const cardioLevel = percentile >= 80 ? 4 : percentile >= 60 ? 3 : percentile >= 40 ? 2 : percentile >= 20 ? 1 : 0;

  const strengthLevel = pushupLevel(p);
  const flexLevel = p.fl >= 0 ? p.fl : null;

  let fitnessAge = (n.a - vo2) / n.b;
  for (const lvl of [strengthLevel, flexLevel]) if (lvl !== null) fitnessAge += 2 - lvl; // ±2 years each
  fitnessAge = Math.round(clamp(fitnessAge, 18, 90));

  const whtr = p.w / p.h;
  const whtrLabel = whtr < 0.4 ? 'Below the usual range' : whtr < 0.5 ? 'Healthy range' : whtr < 0.6 ? 'Increased health risk' : 'High health risk';

  const comp = (level, tested) => ({ level, label: level === null ? 'Not tested' : LEVELS[level], tested });
  const cardio = comp(cardioLevel, true);
  const strength = comp(strengthLevel, strengthLevel !== null);
  const flexibility = comp(flexLevel, flexLevel !== null);

  const ranked = [['cardio', cardioLevel], ['strength', strengthLevel], ['flexibility', flexLevel]]
    .filter(([, l]) => l !== null)
    .sort((x, y) => x[1] - y[1]);
  const focus = ranked[0][0];

  const notes = [];
  if (!p.r) notes.push('You did not enter a resting heart rate, so we used a typical value. Measuring it would make your estimate more accurate.');
  if (strengthLevel === null) notes.push('You skipped the push-up test, so strength did not affect your fitness age.');
  if (flexLevel === null) notes.push('You skipped the reach test, so flexibility did not affect your fitness age.');

  return {
    version: MODEL_VERSION,
    age: p.a,
    sex: p.s,
    fitnessAge,
    difference: fitnessAge - p.a,
    vo2: Math.round(vo2 * 10) / 10,
    vo2Norm: Math.round(vo2Norm * 10) / 10,
    percentile,
    cardio, strength, flexibility,
    whtr: { value: Math.round(whtr * 100) / 100, label: whtrLabel },
    focus,
    summary: summaryText(fitnessAge, p.a, percentile),
    plan: buildPlan({ cardioLevel, strengthLevel, flexLevel, pushups: p.p, focus }),
    notes,
  };
}

function summaryText(fa, age, pct) {
  const d = fa - age;
  const rel = d <= -1 ? `${-d} year${d === -1 ? '' : 's'} younger than your actual age`
    : d >= 1 ? `${d} year${d === 1 ? '' : 's'} older than your actual age`
    : 'the same as your actual age';
  return `Your estimated fitness age is ${fa}, ${rel}. Your estimated cardio fitness is higher than about ${pct}% of people of your age and sex.`;
}

function buildPlan({ cardioLevel, strengthLevel, flexLevel, pushups, focus }) {
  const cardio = cardioLevel <= 1 ? [
    '3 brisk walks of 20 minutes, at a pace where you can talk but not sing.',
    '3 brisk walks of 25 minutes. In each, add 3 bursts of 1 minute at a faster pace.',
    '3 sessions of 30 minutes. Add 4 bursts of 2 minutes faster, or walk up hills.',
    '2 sessions of 30 minutes with 5 bursts of 2 minutes faster, plus one longer 40-minute walk.',
  ] : cardioLevel === 2 ? [
    '3 sessions of 25 minutes of steady jogging, cycling or swimming at a moderate effort.',
    '2 steady sessions of 30 minutes, plus 1 interval session: 4 rounds of 3 minutes hard, 2 minutes easy.',
    '2 steady sessions of 30 minutes, plus 1 interval session: 5 rounds of 3 minutes hard, 2 minutes easy.',
    '1 steady session of 45 minutes, plus 2 interval sessions: 6 rounds of 3 minutes hard, 2 minutes easy.',
  ] : [
    '2 easy sessions of 40 minutes, plus 1 session of 4 rounds of 4 minutes hard with 3 minutes easy between.',
    '2 easy sessions of 45 minutes, plus 1 session of 4 rounds of 4 minutes hard.',
    '1 easy session of 45 minutes, plus 2 sessions of 4 rounds of 4 minutes hard.',
    'Lighter week: 2 easy sessions of 30 minutes, then retake the test to see your progress.',
  ];

  const base = pushups > 0 ? Math.max(4, Math.round(pushups * 0.5)) : 6;
  const pushStyle = strengthLevel === null || strengthLevel <= 1 ? 'push-ups against a wall or from your knees' : 'push-ups';
  const strength = [0, 1, 2, 3].map((w) => {
    const reps = Math.round(base * (1 + 0.15 * w));
    const squats = 10 + 2 * w;
    return `2 strength sessions: 3 sets of ${reps} ${pushStyle}, 3 sets of ${squats} sit-to-stands from a chair, and 3 sets of ${squats} glute bridges.`;
  });

  const mins = flexLevel === null || flexLevel <= 1 ? [5, 6, 8, 10] : [5, 5, 6, 8];
  const flexibility = mins.map((m) => `${m} minutes of stretching on most days: hamstrings, hip flexors, calves and an upper-back stretch, holding each for 20 to 30 seconds.`);

  const focusTip = {
    cardio: 'Your biggest gain will come from cardio, so prioritise those sessions if time is short.',
    strength: 'Your biggest gain will come from strength, so prioritise those sessions if time is short.',
    flexibility: 'Your biggest gain will come from flexibility, so try not to skip the daily stretching.',
  }[focus];

  return [0, 1, 2, 3].map((w) => ({
    week: w + 1,
    items: [cardio[w], strength[w], flexibility[w]],
    tip: w === 0 ? focusTip : w === 3 ? 'At the end of week 4, retake the test to measure your progress.' : null,
  }));
}
