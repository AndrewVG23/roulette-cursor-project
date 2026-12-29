// /sheepshead/night is one link for game night. It sends each person to the first
// table with an open seat, and starts another table when the others are full.

import { nightRoomIds } from '../../sheepshead-room.mjs';

export async function findTable(namespace, now = Date.now()) {
  for (const roomId of nightRoomIds(now)) {
    const stub = namespace.get(namespace.idFromName(roomId));
    const response = await stub.fetch(new Request(`https://sheepshead.internal/seats?roomId=${roomId}`));
    if (!response.ok) throw new Error('table');
    const { open } = await response.json();
    if (open !== 0) return roomId;
  }
  return null;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const namespace = context.env && context.env.SHEEPSHEAD_ROOMS;
  let roomId = null;
  try {
    roomId = namespace ? await findTable(namespace) : null;
  } catch (_) { /* play the computer instead */ }
  // The query stays on, so a tracked link still counts.
  const location = `${roomId ? `/sheepshead/r/${roomId}` : '/sheepshead'}${url.search}`;
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store' } });
}
