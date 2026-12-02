// Creates a sheepshead table id. Does not touch the board D1 database.

import { makeRoomId } from '../../sheepshead-room.mjs';

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { 'cache-control': 'no-store' } });
  }
  const namespace = context.env && context.env.SHEEPSHEAD_ROOMS;
  if (!namespace) return json({ error: 'offline' }, 503);
  const roomId = makeRoomId();
  try {
    const stub = namespace.get(namespace.idFromName(roomId));
    const init = await stub.fetch(new Request(`https://sheepshead.internal/init?roomId=${roomId}`, { method: 'POST' }));
    if (!init.ok) return json({ error: 'offline' }, 503);
  } catch (_) {
    return json({ error: 'offline' }, 503);
  }
  const origin = new URL(context.request.url).origin;
  return json({ roomId, joinUrl: `${origin}/sheepshead/r/${roomId}` });
}
