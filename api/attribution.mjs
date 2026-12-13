import { handle } from '../server/attribution.mjs';

export default {
  fetch(request) {
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    return handle(request);
  },
};
