// GET ?session_id=cs_... -> full report data for a paid order. Also sends the email if the webhook has not.
import { loadOrder, ensureEmailed, OrderError } from '../lib/orders.js';
import { json } from '../lib/http.js';

export default {
  async fetch(request) {
    const id = new URL(request.url).searchParams.get('session_id');
    try {
      const order = await loadOrder(id);
      let emailed = order.pi.metadata?.emailed === '1';
      if (!emailed) {
        try { emailed = !(await ensureEmailed(order)).skipped; } catch (e) { console.error('[report] email failed', e.message); }
      }
      return json({ report: order.report, email: order.email, emailed, orderRef: order.orderRef, date: order.date });
    } catch (e) {
      if (e instanceof OrderError) return json({ error: e.message }, e.status);
      console.error('[report]', e);
      return json({ error: 'Something went wrong loading your report. Please refresh, or contact info@bytespire.store.' }, 500);
    }
  },
};
