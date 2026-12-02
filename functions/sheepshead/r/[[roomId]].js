// Same sheepshead page for /sheepshead/r/{roomId}. The client reads the id from the path.
// Fetch /sheepshead, not /sheepshead.html: the html path 308s to the pretty URL and would drop the room.

export async function onRequest(context) {
  if (!context.env || !context.env.ASSETS) {
    return new Response('Not found', { status: 404 });
  }
  const url = new URL(context.request.url);
  url.pathname = '/sheepshead';
  const asset = await context.env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
  const headers = new Headers(asset.headers);
  headers.delete('location');
  return new Response(asset.body, { status: 200, headers });
}
