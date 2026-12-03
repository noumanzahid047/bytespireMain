// GET ?session_id=cs_... -> the report as a PDF download.
import { loadOrder, pdfFor, OrderError } from '../lib/orders.js';
import { json } from '../lib/http.js';

export default {
  async fetch(request) {
    const id = new URL(request.url).searchParams.get('session_id');
    try {
      const pdf = await pdfFor(await loadOrder(id));
      return new Response(pdf, {
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': 'attachment; filename="Bytespire-Fitness-Age-Report.pdf"',
          'cache-control': 'private, no-store',
        },
      });
    } catch (e) {
      if (e instanceof OrderError) return json({ error: e.message }, e.status);
      console.error('[report-pdf]', e);
      return json({ error: 'Could not build the PDF.' }, 500);
    }
  },
};
