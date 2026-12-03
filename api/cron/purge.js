// Weekly jobs (Mondays). Retention (privacy policy):
// 1. Fitness reports: delete stored answers from orders older than 12 months.
// 2. Life in the UK: delete accounts, answers and scores 24 months after access ends,
//    and question reports and page-count rows older than 24 months.
// Then: email the owner last week's stats.
import { stripe, PRODUCT } from '../../lib/stripe.js';
import { json } from '../../lib/http.js';
import { db, enc, deleteAuthUser } from '../../lib/supa.js';
import { buildStats, adminEmails } from '../../lib/liuk-stats.js';
import { sendWeeklyStats } from '../../lib/liuk-email.js';
import { siteUrl } from '../../lib/http.js';

const DAY = 864e5;

async function purgeFitness() {
  const cutoff = Math.floor(Date.now() / 1000) - 365 * 24 * 3600;
  let purged = 0;
  for await (const pi of stripe().paymentIntents.list({ created: { lt: cutoff }, limit: 100 })) {
    if (pi.metadata?.product === PRODUCT.id && pi.metadata?.answers) {
      await stripe().paymentIntents.update(pi.id, { metadata: { answers: '' } });
      purged++;
    }
  }
  return purged;
}

async function purgeLiuk() {
  if (!process.env.SUPABASE_URL) return { customers: 0, reports: 0 };
  const cutoff = new Date(Date.now() - 730 * DAY).toISOString();
  // Customers with an old entitlement and none that ended within the last 24 months.
  const old = await db(`entitlements?expires_at=lt.${enc(cutoff)}&select=customer_id`);
  const ids = [...new Set(old.map((r) => r.customer_id))];
  let customers = 0;
  for (const id of ids) {
    const recent = await db(`entitlements?customer_id=eq.${enc(id)}&expires_at=gte.${enc(cutoff)}&select=id&limit=1`);
    if (recent.length) continue;
    const [c] = await db(`customers?id=eq.${enc(id)}&select=user_id`);
    if (c?.user_id) await deleteAuthUser(c.user_id).catch((e) => { if (e.status !== 404) throw e; });
    await db(`customers?id=eq.${enc(id)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } }); // cascades to entitlements and attempts
    customers++;
  }
  const reports = await db(`question_reports?created_at=lt.${enc(cutoff)}`, { method: 'DELETE', headers: { prefer: 'return=representation' } });
  await db(`site_events?created_at=lt.${enc(cutoff)}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } });
  return { customers, reports: reports.length };
}

export default {
  async fetch(request) {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return json({ error: 'Unauthorised' }, 401);
    const result = { purged: await purgeFitness(), liuk: await purgeLiuk(), statsEmailed: 0 };
    if (process.env.SUPABASE_URL) {
      const stats = await buildStats(7);
      for (const to of adminEmails()) {
        try { await sendWeeklyStats({ to, stats, site: siteUrl() }); result.statsEmailed++; } catch (e) { console.error('[weekly stats]', e); }
      }
    }
    return json(result);
  },
};
