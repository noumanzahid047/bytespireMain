// POST { answers } -> free headline result plus an encrypted token used at checkout.
import { normaliseAnswers, headline } from '../../lib/fitness.js';
import { seal } from '../../lib/token.js';
import { json, readJson } from '../../lib/http.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    let answers;
    try {
      answers = normaliseAnswers((await readJson(request)).answers);
    } catch (e) {
      return json({ error: e.message || 'Invalid answers.' }, 400);
    }
    return json({ ...headline(answers), token: seal(answers) });
  },
};
