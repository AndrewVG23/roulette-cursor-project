// One Durable Object per sheepshead room. Pages functions forward here.
// Deploy this worker before the Pages binding can resolve. Do not print tokens.

import { DurableObject } from 'cloudflare:workers';
import {
  RoomError,
  applyAction,
  claimSeat,
  createRoom,
  makeRoomId,
  markDisconnected,
  nextAiDelay,
  normalizeRoomId,
  noteTurn,
  openSeats,
  rememberTheme,
  stepAi,
  validRoomId,
  viewFor
} from '../../sheepshead-room.mjs';

function roomIdFromRequest(request) {
  const url = new URL(request.url);
  const query = url.searchParams.get('roomId');
  if (query) return normalizeRoomId(query);
  const parts = url.pathname.split('/').filter(Boolean);
  return normalizeRoomId(parts[parts.length - 1] || '');
}

function send(ws, message) {
  try {
    ws.send(JSON.stringify(message));
  } catch (_) { /* socket already gone */ }
}

export class SheepsheadRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get('room')) || null;
    });
  }

  async persist() {
    if (!this.room) return;
    noteTurn(this.room);
    await this.ctx.storage.put('room', this.room);
  }

  // A deploy or restart can drop players without a goodbye. Start their minute now.
  async dropLost() {
    const here = new Set(this.ctx.getWebSockets().map((ws) => (ws.deserializeAttachment() || {}).token));
    let changed = false;
    this.room.seatClaims.forEach((claim, seat) => {
      if (!claim || !claim.connected || here.has(claim.token)) return;
      markDisconnected(this.room, seat, Date.now());
      changed = true;
    });
    if (!changed) return;
    await this.persist();
    await this.schedule();
  }

  async schedule() {
    const delay = nextAiDelay(this.room, Date.now());
    if (delay == null) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Date.now() + delay);
  }

  broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      const attached = ws.deserializeAttachment() || {};
      send(ws, viewFor(this.room, attached.seat == null ? null : attached.seat));
    }
  }

  async ensure(request) {
    if (this.room) return;
    const roomId = roomIdFromRequest(request);
    if (!validRoomId(roomId)) return;
    this.room = createRoom(roomId);
    await this.persist();
  }

  async fetch(request) {
    await this.ensure(request);
    if (!this.room) return new Response('Bad table', { status: 400 });
    if (request.headers.get('Upgrade') !== 'websocket') {
      await this.dropLost();
      return Response.json({ ok: true, roomId: this.room.roomId, open: openSeats(this.room) }, {
        headers: { 'cache-control': 'no-store' }
      });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null, seat: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (!this.room) return;
    let message;
    try {
      message = JSON.parse(raw);
    } catch (_) {
      send(ws, { type: 'error', message: 'Bad message.' });
      return;
    }
    if (!message || typeof message !== 'object') return;
    try {
      if (message.type === 'join') {
        const seat = claimSeat(this.room, message.token, message.name, Date.now());
        rememberTheme(this.room, message.theme);
        ws.serializeAttachment({ token: message.token, seat });
        await this.persist();
        this.broadcast();
        if (seat == null) send(ws, { type: 'error', message: 'The table is full.' });
        await this.schedule();
        return;
      }
      const attached = ws.deserializeAttachment() || {};
      if (attached.token == null) {
        send(ws, { type: 'error', message: 'Join the table first.' });
        return;
      }
      applyAction(this.room, attached.seat == null ? null : attached.seat, message);
      await this.persist();
      this.broadcast();
      await this.schedule();
    } catch (err) {
      const text = err instanceof RoomError ? err.message : 'That play was not allowed.';
      send(ws, { type: 'error', message: text });
    }
  }

  async webSocketClose(ws) {
    if (!this.room) return;
    const attached = ws.deserializeAttachment() || {};
    if (attached.seat == null || !attached.token) return;
    const stillHere = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      const data = other.deserializeAttachment() || {};
      return data.token === attached.token;
    });
    if (stillHere) return;
    markDisconnected(this.room, attached.seat, Date.now());
    await this.persist();
    await this.schedule();
  }

  async alarm() {
    try {
      if (!this.room) this.room = (await this.ctx.storage.get('room')) || null;
      if (!this.room) return;
      if (stepAi(this.room, Date.now())) {
        await this.persist();
        this.broadcast();
      }
    } finally {
      if (this.room) await this.schedule();
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const namespace = env.SHEEPSHEAD_ROOMS;
    if (!namespace) return Response.json({ error: 'offline' }, { status: 503 });
    if (url.pathname === '/sheepshead/rooms' && request.method === 'POST') {
      const roomId = makeRoomId();
      const stub = namespace.get(namespace.idFromName(roomId));
      const init = await stub.fetch(new Request(`https://sheepshead.internal/init?roomId=${roomId}`, { method: 'POST' }));
      if (!init.ok) return Response.json({ error: 'offline' }, { status: 503 });
      return Response.json({
        roomId,
        joinUrl: `${url.origin}/sheepshead/r/${roomId}`
      }, { headers: { 'cache-control': 'no-store' } });
    }
    const match = url.pathname.match(/^\/sheepshead\/ws\/([^/]+)$/);
    if (match && request.headers.get('Upgrade') === 'websocket') {
      const roomId = normalizeRoomId(decodeURIComponent(match[1]));
      if (!validRoomId(roomId)) return new Response('Not found', { status: 404 });
      const stub = namespace.get(namespace.idFromName(roomId));
      return stub.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};
