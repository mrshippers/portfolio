// Passes a page's visit line on to the shared counter (shippersstudio repo, netlify/functions/hit.mjs).
// Sent from the page itself it would be a cross-site call, which ad blockers drop.
export const onRequestPost = async ({ request }) => {
  const r = await fetch('https://shippersstudio.io/.netlify/functions/hit', {
    method: 'POST', body: await request.text(),
    headers: { origin: request.headers.get('origin') || '', 'user-agent': request.headers.get('user-agent') || '' },
  });
  return new Response(null, { status: r.status });
};
