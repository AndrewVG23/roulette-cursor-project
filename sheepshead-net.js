// Room link, player token, and the table WebSocket. Solo play does not import this.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function normalizeRoomId(id) {
  return String(id || '').trim().toUpperCase();
}

export function validRoomId(id) {
  const roomId = normalizeRoomId(id);
  if (roomId.length < 10 || roomId.length > 14) return false;
  return [...roomId].every((ch) => ALPHABET.includes(ch));
}

export function roomIdFromLocation(loc) {
  const path = String(loc.pathname || '').replace(/\/+$/, '');
  const match = path.match(/\/sheepshead\/r\/([^/]+)$/);
  const raw = match ? decodeURIComponent(match[1]) : (new URL(loc.href).searchParams.get('room') || '');
  if (!raw) return null;
  const roomId = normalizeRoomId(raw);
  return validRoomId(roomId) ? roomId : null;
}

function freshToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function playerToken(roomId) {
  const key = `sheepshead-player-token:${roomId}`;
  try {
    const existing = localStorage.getItem(key);
    if (/^[0-9a-f]{32}$/.test(existing || '')) return existing;
    const token = freshToken();
    localStorage.setItem(key, token);
    return token;
  } catch (_) {
    return freshToken();
  }
}

export async function createRoom() {
  const response = await fetch('/sheepshead/rooms', { method: 'POST' });
  if (!response.ok) throw new Error('Could not create a table');
  const data = await response.json();
  if (!data || !validRoomId(data.roomId) || typeof data.joinUrl !== 'string') {
    throw new Error('Could not create a table');
  }
  return { roomId: normalizeRoomId(data.roomId), joinUrl: data.joinUrl };
}

export function openTable(roomId, { token, theme, onState, onError }) {
  let socket = null;
  let closed = false;
  let attempt = 0;

  function send(message) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  function connect() {
    if (closed) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(`${proto}//${location.host}/sheepshead/ws/${roomId}`);
    socket.addEventListener('open', () => {
      attempt = 0;
      send({ type: 'join', token, theme: theme || null });
    });
    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (_) {
        return;
      }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'state' && onState) onState(message);
      else if (message.type === 'error' && onError) onError(message);
    });
    socket.addEventListener('close', () => {
      if (closed) return;
      attempt += 1;
      window.setTimeout(connect, Math.min(5000, 400 * attempt));
    });
  }

  connect();
  return {
    send,
    close() {
      closed = true;
      if (socket) socket.close();
    }
  };
}
