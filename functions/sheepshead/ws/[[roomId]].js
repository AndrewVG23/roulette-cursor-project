// WebSocket entry for one sheepshead table. Forwards to the Durable Object.
// Does not touch the board D1 database.

import { normalizeRoomId, validRoomId } from '../../../sheepshead-room.mjs';

export async function onRequest(context) {
  const raw = context.params.roomId;
  const roomId = normalizeRoomId(Array.isArray(raw) ? raw[0] : raw);
  if (!validRoomId(roomId)) return new Response('Not found', { status: 404 });
  if (context.request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected a WebSocket', { status: 426 });
  }
  const namespace = context.env && context.env.SHEEPSHEAD_ROOMS;
  if (!namespace) {
    return new Response(JSON.stringify({ error: 'offline' }), {
      status: 503,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
      }
    });
  }
  const stub = namespace.get(namespace.idFromName(roomId));
  return stub.fetch(context.request);
}
