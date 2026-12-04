var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-WNZvrh/checked-fetch.js
var urls = /* @__PURE__ */ new Set();
function checkURL(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls.has(url.toString())) {
      urls.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});

// .wrangler/tmp/pages-31GaUU/functionsWorker-0.9314610989654688.mjs
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var urls2 = /* @__PURE__ */ new Set();
function checkURL2(request, init) {
  const url = request instanceof URL ? request : new URL(
    (typeof request === "string" ? new Request(request, init) : request).url
  );
  if (url.port && url.port !== "443" && url.protocol === "https:") {
    if (!urls2.has(url.toString())) {
      urls2.add(url.toString());
      console.warn(
        `WARNING: known issue with \`fetch()\` requests to custom HTTPS ports in published Workers:
 - ${url.toString()} - the custom port will be ignored when the Worker is published using the \`wrangler deploy\` command.
`
      );
    }
  }
}
__name(checkURL2, "checkURL");
__name2(checkURL2, "checkURL");
globalThis.fetch = new Proxy(globalThis.fetch, {
  apply(target, thisArg, argArray) {
    const [request, init] = argArray;
    checkURL2(request, init);
    return Reflect.apply(target, thisArg, argArray);
  }
});
async function onRequest(context) {
  if (!context.env || !context.env.ASSETS) {
    return new Response("Not found", { status: 404 });
  }
  const url = new URL(context.request.url);
  url.pathname = "/sheepshead";
  const asset = await context.env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  const headers = new Headers(asset.headers);
  headers.delete("location");
  return new Response(asset.body, { status: 200, headers });
}
__name(onRequest, "onRequest");
__name2(onRequest, "onRequest");
var ROOM_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function normalizeRoomId(id) {
  return String(id || "").trim().toUpperCase();
}
__name(normalizeRoomId, "normalizeRoomId");
__name2(normalizeRoomId, "normalizeRoomId");
function validRoomId(id) {
  const roomId = normalizeRoomId(id);
  if (roomId.length < 10 || roomId.length > 14) return false;
  return [...roomId].every((ch) => ROOM_ALPHABET.includes(ch));
}
__name(validRoomId, "validRoomId");
__name2(validRoomId, "validRoomId");
function makeRoomId() {
  const bytes = new Uint8Array(12);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && cryptoObj.getRandomValues) cryptoObj.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  let id = "";
  for (const byte of bytes) id += ROOM_ALPHABET[byte % 32];
  return id;
}
__name(makeRoomId, "makeRoomId");
__name2(makeRoomId, "makeRoomId");
async function onRequest2(context) {
  const raw = context.params.roomId;
  const roomId = normalizeRoomId(Array.isArray(raw) ? raw[0] : raw);
  if (!validRoomId(roomId)) return new Response("Not found", { status: 404 });
  if (context.request.headers.get("Upgrade") !== "websocket") {
    return new Response("Expected a WebSocket", { status: 426 });
  }
  const namespace = context.env && context.env.SHEEPSHEAD_ROOMS;
  if (!namespace) {
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
  const stub = namespace.get(namespace.idFromName(roomId));
  return stub.fetch(context.request);
}
__name(onRequest2, "onRequest2");
__name2(onRequest2, "onRequest");
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
__name(json, "json");
__name2(json, "json");
async function onRequest3(context) {
  if (context.request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { "cache-control": "no-store" } });
  }
  const namespace = context.env && context.env.SHEEPSHEAD_ROOMS;
  if (!namespace) return json({ error: "offline" }, 503);
  const roomId = makeRoomId();
  try {
    const stub = namespace.get(namespace.idFromName(roomId));
    const init = await stub.fetch(new Request(`https://sheepshead.internal/init?roomId=${roomId}`, { method: "POST" }));
    if (!init.ok) return json({ error: "offline" }, 503);
  } catch (_) {
    return json({ error: "offline" }, 503);
  }
  const origin = new URL(context.request.url).origin;
  return json({ roomId, joinUrl: `${origin}/sheepshead/r/${roomId}` });
}
__name(onRequest3, "onRequest3");
__name2(onRequest3, "onRequest");
var PBKDF2_ITERATIONS = 8e3;
var SESSION_MS = 30 * 24 * 60 * 60 * 1e3;
var NET_LIMIT = 1e12;
var WEEK_LIMIT = 2e5;
function normalizeName(raw) {
  const name = String(raw ?? "").trim().replace(/\s+/g, " ");
  const chars = Array.from(name);
  if (chars.length < 2 || chars.length > 16 || !/^[\p{L}\p{N} ]+$/u.test(name)) {
    return { ok: false, error: "name" };
  }
  return { ok: true, name, key: name.toLocaleLowerCase() };
}
__name(normalizeName, "normalizeName");
__name2(normalizeName, "normalizeName");
function checkPassword(raw) {
  const password = String(raw ?? "");
  if (password.length < 4 || password.length > 64) return { ok: false, error: "password" };
  return { ok: true, password };
}
__name(checkPassword, "checkPassword");
__name2(checkPassword, "checkPassword");
function bytesToB64(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}
__name(bytesToB64, "bytesToB64");
__name2(bytesToB64, "bytesToB64");
function b64ToBytes(value) {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}
__name(b64ToBytes, "b64ToBytes");
__name2(b64ToBytes, "b64ToBytes");
function bytesToHex(bytes) {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}
__name(bytesToHex, "bytesToHex");
__name2(bytesToHex, "bytesToHex");
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(safeEqual, "safeEqual");
__name2(safeEqual, "safeEqual");
async function hashPassword(password, saltBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}
__name(hashPassword, "hashPassword");
__name2(hashPassword, "hashPassword");
async function sha256Hex(text) {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(bits));
}
__name(sha256Hex, "sha256Hex");
__name2(sha256Hex, "sha256Hex");
function newToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}
__name(newToken, "newToken");
__name2(newToken, "newToken");
async function addColumn(db, table, column, type) {
  const info = await db.prepare(`PRAGMA table_info(${table})`).all();
  const rows = info.results || [];
  if (rows.some((row) => row.name === column)) return;
  await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
}
__name(addColumn, "addColumn");
__name2(addColumn, "addColumn");
var CLIENT_INSIGHTS = /* @__PURE__ */ new Set(["visit", "offer_shown", "offer_dismiss", "offer_post", "board_open"]);
async function noteInsight(db, kind) {
  if (typeof kind !== "string" || !/^[a-z_]{1,32}$/.test(kind)) return false;
  const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  await db.prepare(
    `INSERT INTO insights (day, kind, n) VALUES (?, ?, 1)
     ON CONFLICT(day, kind) DO UPDATE SET n = n + 1`
  ).bind(day, kind).run();
  return true;
}
__name(noteInsight, "noteInsight");
__name2(noteInsight, "noteInsight");
async function ensureSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    pass_salt TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`).run();
  await addColumn(db, "players", "google_sub", "TEXT");
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS players_google_sub ON players (google_sub)").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    player_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS bests (
    player_id INTEGER PRIMARY KEY,
    net_worth INTEGER NOT NULL,
    weeks INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS presence (
    visitor_id TEXT PRIMARY KEY,
    player_id INTEGER,
    seen_at INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS insights (
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (day, kind)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER,
    visitor_id TEXT,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`).run();
}
__name(ensureSchema, "ensureSchema");
__name2(ensureSchema, "ensureSchema");
function googleBoardName(profile) {
  const clean = /* @__PURE__ */ __name2((value) => String(value || "").normalize("NFKC").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim(), "clean");
  const full = clean(profile && profile.name);
  const given = clean(profile && profile.given_name);
  const emailName = clean(String(profile && profile.email || "").split("@")[0]);
  const preferred = [full, given, full.split(" ")[0], emailName].filter(Boolean);
  for (const option of preferred) {
    if (Array.from(option).length > 16) continue;
    const named = normalizeName(option);
    if (named.ok) return named.name;
  }
  for (const option of preferred) {
    const named = normalizeName(Array.from(option).slice(0, 16).join("").trim());
    if (named.ok) return named.name;
  }
  return "Player";
}
__name(googleBoardName, "googleBoardName");
__name2(googleBoardName, "googleBoardName");
function nameWithSuffix(base, n) {
  const suffix = ` ${n}`;
  const room = 16 - Array.from(suffix).length;
  const chars = Array.from(base).slice(0, Math.max(1, room));
  while (chars.length && chars[chars.length - 1] === " ") chars.pop();
  return `${chars.join("") || "P"}${suffix}`;
}
__name(nameWithSuffix, "nameWithSuffix");
__name2(nameWithSuffix, "nameWithSuffix");
async function playerFromToken(db, token) {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  return db.prepare(`SELECT p.id, p.name, p.name_key
    FROM sessions s
    JOIN players p ON p.id = s.player_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).bind(tokenHash, Date.now()).first();
}
__name(playerFromToken, "playerFromToken");
__name2(playerFromToken, "playerFromToken");
async function bestFor(db, playerId) {
  return db.prepare("SELECT net_worth, weeks, updated_at FROM bests WHERE player_id = ?").bind(playerId).first();
}
__name(bestFor, "bestFor");
__name2(bestFor, "bestFor");
async function openSession(db, playerId) {
  const token = newToken();
  const tokenHash = await sha256Hex(token);
  await db.prepare("INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)").bind(tokenHash, playerId, Date.now() + SESSION_MS).run();
  return token;
}
__name(openSession, "openSession");
__name2(openSession, "openSession");
function publicPlayer(player, best) {
  return {
    name: player.name,
    best: best ? best.net_worth : null,
    weeks: best ? best.weeks : null
  };
}
__name(publicPlayer, "publicPlayer");
__name2(publicPlayer, "publicPlayer");
function createBoard(db) {
  return {
    async register(rawName, rawPassword) {
      const name = normalizeName(rawName);
      if (!name.ok) return { status: 400, body: { error: name.error } };
      const password = checkPassword(rawPassword);
      if (!password.ok) return { status: 400, body: { error: password.error } };
      const taken = await db.prepare("SELECT id FROM players WHERE name_key = ?").bind(name.key).first();
      if (taken) return { status: 409, body: { error: "taken" } };
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const passHash = await hashPassword(password.password, salt);
      try {
        await db.prepare(
          "INSERT INTO players (name, name_key, pass_hash, pass_salt, created_at) VALUES (?, ?, ?, ?, ?)"
        ).bind(name.name, name.key, passHash, bytesToB64(salt), Date.now()).run();
      } catch (err) {
        if (String(err && err.message || err).toLowerCase().includes("unique")) {
          return { status: 409, body: { error: "taken" } };
        }
        throw err;
      }
      const player = await db.prepare("SELECT id, name, name_key FROM players WHERE name_key = ?").bind(name.key).first();
      const token = await openSession(db, player.id);
      return { status: 200, token, body: publicPlayer(player, null) };
    },
    async login(rawName, rawPassword) {
      const name = normalizeName(rawName);
      const password = checkPassword(rawPassword);
      if (!name.ok || !password.ok) return { status: 401, body: { error: "credentials" } };
      const player = await db.prepare(
        "SELECT id, name, name_key, pass_hash, pass_salt FROM players WHERE name_key = ?"
      ).bind(name.key).first();
      if (!player || !player.pass_hash || !player.pass_salt) {
        return { status: 401, body: { error: "credentials" } };
      }
      const hash = await hashPassword(password.password, b64ToBytes(player.pass_salt));
      if (!safeEqual(hash, player.pass_hash)) return { status: 401, body: { error: "credentials" } };
      const token = await openSession(db, player.id);
      const best = await bestFor(db, player.id);
      return { status: 200, token, body: publicPlayer(player, best) };
    },
    async signInGoogle(profile) {
      const sub = String(profile && profile.sub || "");
      if (!/^[A-Za-z0-9_-]{1,255}$/.test(sub)) return { status: 401, body: { error: "google" } };
      const existing = await db.prepare("SELECT id, name, name_key FROM players WHERE google_sub = ?").bind(sub).first();
      if (existing) {
        const token = await openSession(db, existing.id);
        const best = await bestFor(db, existing.id);
        return { status: 200, token, body: publicPlayer(existing, best) };
      }
      const base = googleBoardName(profile);
      for (let n = 1; n <= 40; n += 1) {
        const candidate = n === 1 ? base : nameWithSuffix(base, n);
        const named = normalizeName(candidate);
        if (!named.ok) continue;
        const taken = await db.prepare("SELECT id FROM players WHERE name_key = ?").bind(named.key).first();
        if (taken) continue;
        try {
          await db.prepare(
            `INSERT INTO players (name, name_key, pass_hash, pass_salt, created_at, google_sub)
             VALUES (?, ?, '', '', ?, ?)`
          ).bind(named.name, named.key, Date.now(), sub).run();
        } catch (err) {
          const message = String(err && err.message || err).toLowerCase();
          if (!message.includes("unique")) throw err;
          const raced = await db.prepare("SELECT id, name, name_key FROM players WHERE google_sub = ?").bind(sub).first();
          if (raced) {
            const token2 = await openSession(db, raced.id);
            const best = await bestFor(db, raced.id);
            return { status: 200, token: token2, body: publicPlayer(raced, best) };
          }
          continue;
        }
        const player = await db.prepare("SELECT id, name, name_key FROM players WHERE google_sub = ?").bind(sub).first();
        const token = await openSession(db, player.id);
        return { status: 200, token, body: publicPlayer(player, null) };
      }
      return { status: 409, body: { error: "taken" } };
    },
    async logout(token) {
      if (token) {
        const tokenHash = await sha256Hex(token);
        await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      }
      return { status: 200, clear: true, body: { name: null } };
    },
    async me(token) {
      const player = await playerFromToken(db, token);
      if (!player) return { status: 200, body: { name: null } };
      const best = await bestFor(db, player.id);
      return { status: 200, body: publicPlayer(player, best) };
    },
    async postBest(token, payload) {
      const player = await playerFromToken(db, token);
      if (!player) return { status: 401, body: { error: "credentials" } };
      const netWorth = Math.round(Number(payload && payload.netWorth));
      const weeks = Math.round(Number(payload && payload.weeks));
      if (!Number.isFinite(netWorth) || netWorth < -NET_LIMIT || netWorth > NET_LIMIT) {
        return { status: 400, body: { error: "score" } };
      }
      const storedWeeks = Number.isFinite(weeks) ? Math.min(WEEK_LIMIT, Math.max(0, weeks)) : 0;
      const current = await bestFor(db, player.id);
      if (current && current.net_worth >= netWorth) {
        return { status: 200, body: { best: current.net_worth, weeks: current.weeks, improved: false } };
      }
      const now = Date.now();
      if (current) {
        await db.prepare("UPDATE bests SET net_worth = ?, weeks = ?, updated_at = ? WHERE player_id = ?").bind(netWorth, storedWeeks, now, player.id).run();
      } else {
        await db.prepare("INSERT INTO bests (player_id, net_worth, weeks, updated_at) VALUES (?, ?, ?, ?)").bind(player.id, netWorth, storedWeeks, now).run();
      }
      return { status: 200, body: { best: netWorth, weeks: storedWeeks, improved: true } };
    },
    async board(token) {
      const listed = await db.prepare(`SELECT p.id AS player_id, p.name, b.net_worth, b.weeks
        FROM bests b
        JOIN players p ON p.id = b.player_id
        ORDER BY b.net_worth DESC, b.updated_at ASC, p.id ASC
        LIMIT 20`).all();
      const rows = listed.results || [];
      const player = await playerFromToken(db, token);
      const leaders = rows.map((row, index) => ({
        rank: index + 1,
        name: row.name,
        netWorth: row.net_worth,
        weeks: row.weeks,
        you: !!(player && row.player_id === player.id)
      }));
      let you = null;
      if (player) {
        const best = await bestFor(db, player.id);
        const onBoard = leaders.find((row) => row.you);
        if (onBoard) {
          you = { rank: onBoard.rank, name: player.name, netWorth: onBoard.netWorth, weeks: onBoard.weeks };
        } else if (best) {
          const ahead = await db.prepare(`SELECT COUNT(*) AS n FROM bests
            WHERE net_worth > ?
              OR (net_worth = ? AND updated_at < ?)
              OR (net_worth = ? AND updated_at = ? AND player_id < ?)`).bind(
            best.net_worth,
            best.net_worth,
            best.updated_at || 0,
            best.net_worth,
            best.updated_at || 0,
            player.id
          ).first();
          you = {
            rank: Number(ahead && ahead.n || 0) + 1,
            name: player.name,
            netWorth: best.net_worth,
            weeks: best.weeks
          };
        } else {
          you = { rank: null, name: player.name, netWorth: null, weeks: null };
        }
      }
      return { status: 200, body: { leaders, you } };
    },
    async insight(kind) {
      if (kind != null) {
        if (!CLIENT_INSIGHTS.has(kind)) return { status: 400, body: { error: "bad" } };
        await noteInsight(db, kind);
      }
      const listed = await db.prepare("SELECT kind, SUM(n) AS n FROM insights GROUP BY kind").all();
      const counts = {};
      for (const row of listed.results || []) counts[row.kind] = Number(row.n) || 0;
      return { status: 200, body: { counts } };
    },
    async here(token, visitorId) {
      if (!/^[a-f0-9]{32}$/.test(String(visitorId || ""))) {
        return { status: 400, body: { error: "bad" } };
      }
      const now = Date.now();
      const player = await playerFromToken(db, token);
      const playerId = player ? player.id : null;
      await db.prepare(`INSERT INTO presence (visitor_id, player_id, seen_at) VALUES (?, ?, ?)
        ON CONFLICT(visitor_id) DO UPDATE SET
          player_id = excluded.player_id,
          seen_at = excluded.seen_at`).bind(visitorId, playerId, now).run();
      await db.prepare("DELETE FROM presence WHERE seen_at < ?").bind(now - 10 * 60 * 1e3).run();
      await db.prepare("DELETE FROM notes WHERE expires_at < ?").bind(now).run();
      const counted = await db.prepare("SELECT COUNT(*) AS n FROM presence WHERE seen_at > ?").bind(now - 60 * 1e3).first();
      const note = await db.prepare(`SELECT id, body FROM notes
        WHERE expires_at > ?
          AND ((? IS NOT NULL AND player_id = ?) OR visitor_id = ?)
        ORDER BY id DESC LIMIT 1`).bind(now, playerId, playerId, visitorId).first();
      return {
        status: 200,
        body: {
          online: Number(counted && counted.n || 0),
          note: note ? { id: note.id, text: note.body } : null
        }
      };
    },
    async leaveNote(input) {
      const source = input || {};
      const text = String(source.text ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
      if (!Array.from(text).length || Array.from(text).length > 240) {
        return { status: 400, body: { error: "text" } };
      }
      const hasName = source.name != null && String(source.name).trim() !== "";
      const hasVisitor = source.visitor != null && String(source.visitor).trim() !== "";
      if (hasName === hasVisitor) return { status: 400, body: { error: "who" } };
      let playerId = null;
      let visitorId = null;
      if (hasName) {
        const named = normalizeName(source.name);
        if (!named.ok) return { status: 400, body: { error: "name" } };
        const player = await db.prepare("SELECT id FROM players WHERE name_key = ?").bind(named.key).first();
        if (!player) return { status: 404, body: { error: "who" } };
        playerId = player.id;
      } else {
        visitorId = String(source.visitor).trim();
        if (!/^[a-f0-9]{32}$/.test(visitorId)) return { status: 400, body: { error: "visitor" } };
      }
      let span = Number(source.minutes);
      if (!Number.isFinite(span)) span = 1440;
      span = Math.max(5, Math.min(10080, Math.round(span)));
      const now = Date.now();
      const until = now + span * 60 * 1e3;
      await db.prepare(
        "INSERT INTO notes (player_id, visitor_id, body, created_at, expires_at) VALUES (?, ?, ?, ?, ?)"
      ).bind(playerId, visitorId, text, now, until).run();
      const row = await db.prepare("SELECT id FROM notes WHERE created_at = ? ORDER BY id DESC LIMIT 1").bind(now).first();
      return { status: 200, body: { ok: true, id: row ? row.id : null, until } };
    }
  };
}
__name(createBoard, "createBoard");
__name2(createBoard, "createBoard");
var ISSUERS = /* @__PURE__ */ new Set(["accounts.google.com", "https://accounts.google.com"]);
var CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
var certCache = { exp: 0, keys: [] };
function validClientId(value) {
  return /^[0-9]+-[0-9A-Za-z_-]+\.apps\.googleusercontent\.com$/.test(String(value || ""));
}
__name(validClientId, "validClientId");
__name2(validClientId, "validClientId");
function b64urlToBytes(value) {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - value.length % 4);
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const text = atob(b64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}
__name(b64urlToBytes, "b64urlToBytes");
__name2(b64urlToBytes, "b64urlToBytes");
function readJson(bytes) {
  return JSON.parse(new TextDecoder().decode(bytes));
}
__name(readJson, "readJson");
__name2(readJson, "readJson");
async function googleCerts(fetchFn, force) {
  const now = Date.now();
  if (!force && certCache.keys.length && certCache.exp > now) return certCache.keys;
  const response = await fetchFn(CERTS_URL);
  if (!response.ok) return certCache.keys;
  const data = await response.json();
  const cacheControl = typeof response.headers?.get === "function" ? response.headers.get("cache-control") || "" : "";
  const match2 = /max-age=(\d+)/.exec(cacheControl);
  const maxAge = match2 ? Number(match2[1]) : 3600;
  certCache = { exp: now + maxAge * 1e3, keys: data.keys || [] };
  return certCache.keys;
}
__name(googleCerts, "googleCerts");
__name2(googleCerts, "googleCerts");
function audienceOk(payload, clientId) {
  const aud = payload.aud;
  if (aud === clientId) return true;
  return Array.isArray(aud) && aud.includes(clientId);
}
__name(audienceOk, "audienceOk");
__name2(audienceOk, "audienceOk");
function payloadOk(payload, clientId, nowSec) {
  if (!payload || typeof payload.sub !== "string" || !payload.sub) return false;
  if (!audienceOk(payload, clientId)) return false;
  if (!ISSUERS.has(payload.iss)) return false;
  if (typeof payload.exp !== "number" || payload.exp < nowSec - 60) return false;
  if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) return false;
  if (payload.email && payload.email_verified !== true && payload.email_verified !== "true") return false;
  return true;
}
__name(payloadOk, "payloadOk");
__name2(payloadOk, "payloadOk");
async function signatureOk(token, keys) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  try {
    const header = readJson(b64urlToBytes(parts[0]));
    if (!header || header.alg !== "RS256" || !header.kid) return null;
    const jwk = keys.find((key) => key && key.kid === header.kid);
    if (!jwk) return null;
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!valid) return null;
    return readJson(b64urlToBytes(parts[1]));
  } catch (_) {
    return null;
  }
}
__name(signatureOk, "signatureOk");
__name2(signatureOk, "signatureOk");
async function verifyGoogleIdToken(token, clientId, options = {}) {
  if (!validClientId(clientId) || !token) return null;
  const nowSec = options.now ?? Math.floor(Date.now() / 1e3);
  const keys = options.keys || await googleCerts(options.fetchFn || fetch, false);
  let payload = await signatureOk(token, keys);
  if (!payload && !options.keys) {
    const fresh = await googleCerts(options.fetchFn || fetch, true);
    payload = await signatureOk(token, fresh);
  }
  if (!payloadOk(payload, clientId, nowSec)) return null;
  return payload;
}
__name(verifyGoogleIdToken, "verifyGoogleIdToken");
__name2(verifyGoogleIdToken, "verifyGoogleIdToken");
var COOKIE = "c4c_session";
function json2(body, status, cookie) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  };
  if (cookie) headers["set-cookie"] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
}
__name(json2, "json2");
__name2(json2, "json");
function readCookie(request) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === COOKIE) return decodeURIComponent(rest.join("="));
  }
  return "";
}
__name(readCookie, "readCookie");
__name2(readCookie, "readCookie");
function cookieHeader(token, request, clear) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const value = clear ? "" : encodeURIComponent(token);
  const maxAge = clear ? 0 : 60 * 60 * 24 * 30;
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
__name(cookieHeader, "cookieHeader");
__name2(cookieHeader, "cookieHeader");
function safeEqual2(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(safeEqual2, "safeEqual2");
__name2(safeEqual2, "safeEqual");
async function readJson2(request) {
  const text = await request.text();
  if (text.length > 12e3) return null;
  try {
    return text ? JSON.parse(text) : {};
  } catch (_) {
    return null;
  }
}
__name(readJson2, "readJson2");
__name2(readJson2, "readJson");
function insightKind(route, result) {
  if (!result) return "";
  if (route === "register") return result.status === 200 ? "register_ok" : "register_fail";
  if (route === "login") return result.status === 200 ? "login_ok" : "login_fail";
  if (route === "google") return result.status === 200 ? "google_ok" : "google_fail";
  if (route === "best" && result.status === 200) {
    return result.body && result.body.improved ? "score_posted" : "score_kept";
  }
  return "";
}
__name(insightKind, "insightKind");
__name2(insightKind, "insightKind");
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return origin === new URL(request.url).origin;
  } catch (_) {
    return false;
  }
}
__name(sameOrigin, "sameOrigin");
__name2(sameOrigin, "sameOrigin");
async function handleRequest(request, db, env = {}, deps = {}) {
  if (!db) return json2({ error: "offline" }, 503);
  const url = new URL(request.url);
  const route = url.pathname.split("/").filter(Boolean)[1] || "";
  const board = createBoard(db);
  const token = readCookie(request);
  const rawClientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const clientId = validClientId(rawClientId) ? rawClientId : "";
  if (request.method === "GET" && route === "me") {
    const result2 = await board.me(token);
    return json2(result2.body, result2.status);
  }
  if (request.method === "GET" && route === "board") {
    const result2 = await board.board(token);
    return json2(result2.body, result2.status);
  }
  if (request.method === "GET" && route === "google-config") {
    return json2({ clientId: clientId || null });
  }
  if (route === "insight") {
    if (request.method === "GET") {
      const result2 = await board.insight();
      return json2(result2.body, result2.status);
    }
    if (request.method === "POST") {
      if (!sameOrigin(request)) return json2({ error: "bad" }, 403);
      const payload2 = await readJson2(request);
      const result2 = await board.insight(payload2 && payload2.kind);
      return json2(result2.body, result2.status);
    }
  }
  if (request.method === "POST" && (route === "here" || route === "note")) {
    if (!sameOrigin(request)) return json2({ error: "bad" }, 403);
    const payload2 = await readJson2(request);
    if (!payload2 || typeof payload2 !== "object") return json2({ error: "bad" }, 400);
    if (route === "here") {
      const result3 = await board.here(token, payload2.visitor);
      return json2(result3.body, result3.status);
    }
    const expected = String(env.C4C_NOTE_KEY || "");
    if (!expected) return json2({ error: "offline" }, 503);
    if (!safeEqual2(request.headers.get("x-c4c-note-key") || "", expected)) {
      return json2({ error: "bad" }, 401);
    }
    const result2 = await board.leaveNote(payload2);
    return json2(result2.body, result2.status);
  }
  if (request.method !== "POST" || !["register", "login", "logout", "best", "google"].includes(route)) {
    return json2({ error: "bad" }, 404);
  }
  if (!sameOrigin(request)) return json2({ error: "bad" }, 403);
  let payload = {};
  if (route !== "logout") {
    const text = await request.text();
    if (text.length > 12e3) return json2({ error: "bad" }, 400);
    try {
      payload = text ? JSON.parse(text) : {};
    } catch (_) {
      return json2({ error: "bad" }, 400);
    }
  }
  let result;
  if (route === "register") result = await board.register(payload.name, payload.password);
  else if (route === "login") result = await board.login(payload.name, payload.password);
  else if (route === "logout") result = await board.logout(token);
  else if (route === "google") {
    if (!clientId) return json2({ error: "google" }, 503);
    const verify = deps.verifyGoogleIdToken || verifyGoogleIdToken;
    const profile = await verify(payload.credential, clientId);
    if (!profile) return json2({ error: "google" }, 401);
    result = await board.signInGoogle(profile);
  } else result = await board.postBest(token, payload);
  const recorded = insightKind(route, result);
  if (recorded) {
    try {
      await noteInsight(db, recorded);
    } catch (_) {
    }
  }
  const cookie = result.token ? cookieHeader(result.token, request, false) : result.clear ? cookieHeader("", request, true) : "";
  return json2(result.body, result.status, cookie);
}
__name(handleRequest, "handleRequest");
__name2(handleRequest, "handleRequest");
var schemaReady = null;
async function onRequest4(context) {
  const db = context.env && context.env.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
  if (!schemaReady) {
    schemaReady = ensureSchema(db).catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
  return handleRequest(context.request, db, context.env || {});
}
__name(onRequest4, "onRequest4");
__name2(onRequest4, "onRequest");
var routes = [
  {
    routePath: "/sheepshead/r/:roomId*",
    mountPath: "/sheepshead/r",
    method: "",
    middlewares: [],
    modules: [onRequest]
  },
  {
    routePath: "/sheepshead/ws/:roomId*",
    mountPath: "/sheepshead/ws",
    method: "",
    middlewares: [],
    modules: [onRequest2]
  },
  {
    routePath: "/sheepshead/rooms",
    mountPath: "/sheepshead",
    method: "",
    middlewares: [],
    modules: [onRequest3]
  },
  {
    routePath: "/api/:path*",
    mountPath: "/api",
    method: "",
    middlewares: [],
    modules: [onRequest4]
  }
];
function lexer(str) {
  var tokens = [];
  var i = 0;
  while (i < str.length) {
    var char = str[i];
    if (char === "*" || char === "+" || char === "?") {
      tokens.push({ type: "MODIFIER", index: i, value: str[i++] });
      continue;
    }
    if (char === "\\") {
      tokens.push({ type: "ESCAPED_CHAR", index: i++, value: str[i++] });
      continue;
    }
    if (char === "{") {
      tokens.push({ type: "OPEN", index: i, value: str[i++] });
      continue;
    }
    if (char === "}") {
      tokens.push({ type: "CLOSE", index: i, value: str[i++] });
      continue;
    }
    if (char === ":") {
      var name = "";
      var j = i + 1;
      while (j < str.length) {
        var code = str.charCodeAt(j);
        if (
          // `0-9`
          code >= 48 && code <= 57 || // `A-Z`
          code >= 65 && code <= 90 || // `a-z`
          code >= 97 && code <= 122 || // `_`
          code === 95
        ) {
          name += str[j++];
          continue;
        }
        break;
      }
      if (!name)
        throw new TypeError("Missing parameter name at ".concat(i));
      tokens.push({ type: "NAME", index: i, value: name });
      i = j;
      continue;
    }
    if (char === "(") {
      var count = 1;
      var pattern = "";
      var j = i + 1;
      if (str[j] === "?") {
        throw new TypeError('Pattern cannot start with "?" at '.concat(j));
      }
      while (j < str.length) {
        if (str[j] === "\\") {
          pattern += str[j++] + str[j++];
          continue;
        }
        if (str[j] === ")") {
          count--;
          if (count === 0) {
            j++;
            break;
          }
        } else if (str[j] === "(") {
          count++;
          if (str[j + 1] !== "?") {
            throw new TypeError("Capturing groups are not allowed at ".concat(j));
          }
        }
        pattern += str[j++];
      }
      if (count)
        throw new TypeError("Unbalanced pattern at ".concat(i));
      if (!pattern)
        throw new TypeError("Missing pattern at ".concat(i));
      tokens.push({ type: "PATTERN", index: i, value: pattern });
      i = j;
      continue;
    }
    tokens.push({ type: "CHAR", index: i, value: str[i++] });
  }
  tokens.push({ type: "END", index: i, value: "" });
  return tokens;
}
__name(lexer, "lexer");
__name2(lexer, "lexer");
function parse(str, options) {
  if (options === void 0) {
    options = {};
  }
  var tokens = lexer(str);
  var _a = options.prefixes, prefixes = _a === void 0 ? "./" : _a, _b = options.delimiter, delimiter = _b === void 0 ? "/#?" : _b;
  var result = [];
  var key = 0;
  var i = 0;
  var path = "";
  var tryConsume = /* @__PURE__ */ __name2(function(type) {
    if (i < tokens.length && tokens[i].type === type)
      return tokens[i++].value;
  }, "tryConsume");
  var mustConsume = /* @__PURE__ */ __name2(function(type) {
    var value2 = tryConsume(type);
    if (value2 !== void 0)
      return value2;
    var _a2 = tokens[i], nextType = _a2.type, index = _a2.index;
    throw new TypeError("Unexpected ".concat(nextType, " at ").concat(index, ", expected ").concat(type));
  }, "mustConsume");
  var consumeText = /* @__PURE__ */ __name2(function() {
    var result2 = "";
    var value2;
    while (value2 = tryConsume("CHAR") || tryConsume("ESCAPED_CHAR")) {
      result2 += value2;
    }
    return result2;
  }, "consumeText");
  var isSafe = /* @__PURE__ */ __name2(function(value2) {
    for (var _i = 0, delimiter_1 = delimiter; _i < delimiter_1.length; _i++) {
      var char2 = delimiter_1[_i];
      if (value2.indexOf(char2) > -1)
        return true;
    }
    return false;
  }, "isSafe");
  var safePattern = /* @__PURE__ */ __name2(function(prefix2) {
    var prev = result[result.length - 1];
    var prevText = prefix2 || (prev && typeof prev === "string" ? prev : "");
    if (prev && !prevText) {
      throw new TypeError('Must have text between two parameters, missing text after "'.concat(prev.name, '"'));
    }
    if (!prevText || isSafe(prevText))
      return "[^".concat(escapeString(delimiter), "]+?");
    return "(?:(?!".concat(escapeString(prevText), ")[^").concat(escapeString(delimiter), "])+?");
  }, "safePattern");
  while (i < tokens.length) {
    var char = tryConsume("CHAR");
    var name = tryConsume("NAME");
    var pattern = tryConsume("PATTERN");
    if (name || pattern) {
      var prefix = char || "";
      if (prefixes.indexOf(prefix) === -1) {
        path += prefix;
        prefix = "";
      }
      if (path) {
        result.push(path);
        path = "";
      }
      result.push({
        name: name || key++,
        prefix,
        suffix: "",
        pattern: pattern || safePattern(prefix),
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    var value = char || tryConsume("ESCAPED_CHAR");
    if (value) {
      path += value;
      continue;
    }
    if (path) {
      result.push(path);
      path = "";
    }
    var open = tryConsume("OPEN");
    if (open) {
      var prefix = consumeText();
      var name_1 = tryConsume("NAME") || "";
      var pattern_1 = tryConsume("PATTERN") || "";
      var suffix = consumeText();
      mustConsume("CLOSE");
      result.push({
        name: name_1 || (pattern_1 ? key++ : ""),
        pattern: name_1 && !pattern_1 ? safePattern(prefix) : pattern_1,
        prefix,
        suffix,
        modifier: tryConsume("MODIFIER") || ""
      });
      continue;
    }
    mustConsume("END");
  }
  return result;
}
__name(parse, "parse");
__name2(parse, "parse");
function match(str, options) {
  var keys = [];
  var re = pathToRegexp(str, keys, options);
  return regexpToFunction(re, keys, options);
}
__name(match, "match");
__name2(match, "match");
function regexpToFunction(re, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.decode, decode = _a === void 0 ? function(x) {
    return x;
  } : _a;
  return function(pathname) {
    var m = re.exec(pathname);
    if (!m)
      return false;
    var path = m[0], index = m.index;
    var params = /* @__PURE__ */ Object.create(null);
    var _loop_1 = /* @__PURE__ */ __name2(function(i2) {
      if (m[i2] === void 0)
        return "continue";
      var key = keys[i2 - 1];
      if (key.modifier === "*" || key.modifier === "+") {
        params[key.name] = m[i2].split(key.prefix + key.suffix).map(function(value) {
          return decode(value, key);
        });
      } else {
        params[key.name] = decode(m[i2], key);
      }
    }, "_loop_1");
    for (var i = 1; i < m.length; i++) {
      _loop_1(i);
    }
    return { path, index, params };
  };
}
__name(regexpToFunction, "regexpToFunction");
__name2(regexpToFunction, "regexpToFunction");
function escapeString(str) {
  return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, "\\$1");
}
__name(escapeString, "escapeString");
__name2(escapeString, "escapeString");
function flags(options) {
  return options && options.sensitive ? "" : "i";
}
__name(flags, "flags");
__name2(flags, "flags");
function regexpToRegexp(path, keys) {
  if (!keys)
    return path;
  var groupsRegex = /\((?:\?<(.*?)>)?(?!\?)/g;
  var index = 0;
  var execResult = groupsRegex.exec(path.source);
  while (execResult) {
    keys.push({
      // Use parenthesized substring match if available, index otherwise
      name: execResult[1] || index++,
      prefix: "",
      suffix: "",
      modifier: "",
      pattern: ""
    });
    execResult = groupsRegex.exec(path.source);
  }
  return path;
}
__name(regexpToRegexp, "regexpToRegexp");
__name2(regexpToRegexp, "regexpToRegexp");
function arrayToRegexp(paths, keys, options) {
  var parts = paths.map(function(path) {
    return pathToRegexp(path, keys, options).source;
  });
  return new RegExp("(?:".concat(parts.join("|"), ")"), flags(options));
}
__name(arrayToRegexp, "arrayToRegexp");
__name2(arrayToRegexp, "arrayToRegexp");
function stringToRegexp(path, keys, options) {
  return tokensToRegexp(parse(path, options), keys, options);
}
__name(stringToRegexp, "stringToRegexp");
__name2(stringToRegexp, "stringToRegexp");
function tokensToRegexp(tokens, keys, options) {
  if (options === void 0) {
    options = {};
  }
  var _a = options.strict, strict = _a === void 0 ? false : _a, _b = options.start, start = _b === void 0 ? true : _b, _c = options.end, end = _c === void 0 ? true : _c, _d = options.encode, encode = _d === void 0 ? function(x) {
    return x;
  } : _d, _e = options.delimiter, delimiter = _e === void 0 ? "/#?" : _e, _f = options.endsWith, endsWith = _f === void 0 ? "" : _f;
  var endsWithRe = "[".concat(escapeString(endsWith), "]|$");
  var delimiterRe = "[".concat(escapeString(delimiter), "]");
  var route = start ? "^" : "";
  for (var _i = 0, tokens_1 = tokens; _i < tokens_1.length; _i++) {
    var token = tokens_1[_i];
    if (typeof token === "string") {
      route += escapeString(encode(token));
    } else {
      var prefix = escapeString(encode(token.prefix));
      var suffix = escapeString(encode(token.suffix));
      if (token.pattern) {
        if (keys)
          keys.push(token);
        if (prefix || suffix) {
          if (token.modifier === "+" || token.modifier === "*") {
            var mod = token.modifier === "*" ? "?" : "";
            route += "(?:".concat(prefix, "((?:").concat(token.pattern, ")(?:").concat(suffix).concat(prefix, "(?:").concat(token.pattern, "))*)").concat(suffix, ")").concat(mod);
          } else {
            route += "(?:".concat(prefix, "(").concat(token.pattern, ")").concat(suffix, ")").concat(token.modifier);
          }
        } else {
          if (token.modifier === "+" || token.modifier === "*") {
            throw new TypeError('Can not repeat "'.concat(token.name, '" without a prefix and suffix'));
          }
          route += "(".concat(token.pattern, ")").concat(token.modifier);
        }
      } else {
        route += "(?:".concat(prefix).concat(suffix, ")").concat(token.modifier);
      }
    }
  }
  if (end) {
    if (!strict)
      route += "".concat(delimiterRe, "?");
    route += !options.endsWith ? "$" : "(?=".concat(endsWithRe, ")");
  } else {
    var endToken = tokens[tokens.length - 1];
    var isEndDelimited = typeof endToken === "string" ? delimiterRe.indexOf(endToken[endToken.length - 1]) > -1 : endToken === void 0;
    if (!strict) {
      route += "(?:".concat(delimiterRe, "(?=").concat(endsWithRe, "))?");
    }
    if (!isEndDelimited) {
      route += "(?=".concat(delimiterRe, "|").concat(endsWithRe, ")");
    }
  }
  return new RegExp(route, flags(options));
}
__name(tokensToRegexp, "tokensToRegexp");
__name2(tokensToRegexp, "tokensToRegexp");
function pathToRegexp(path, keys, options) {
  if (path instanceof RegExp)
    return regexpToRegexp(path, keys);
  if (Array.isArray(path))
    return arrayToRegexp(path, keys, options);
  return stringToRegexp(path, keys, options);
}
__name(pathToRegexp, "pathToRegexp");
__name2(pathToRegexp, "pathToRegexp");
var escapeRegex = /[.+?^${}()|[\]\\]/g;
function* executeRequest(request) {
  const requestPath = new URL(request.url).pathname;
  for (const route of [...routes].reverse()) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult) {
      for (const handler of route.middlewares.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: mountMatchResult.path
        };
      }
    }
  }
  for (const route of routes) {
    if (route.method && route.method !== request.method) {
      continue;
    }
    const routeMatcher = match(route.routePath.replace(escapeRegex, "\\$&"), {
      end: true
    });
    const mountMatcher = match(route.mountPath.replace(escapeRegex, "\\$&"), {
      end: false
    });
    const matchResult = routeMatcher(requestPath);
    const mountMatchResult = mountMatcher(requestPath);
    if (matchResult && mountMatchResult && route.modules.length) {
      for (const handler of route.modules.flat()) {
        yield {
          handler,
          params: matchResult.params,
          path: matchResult.path
        };
      }
      break;
    }
  }
}
__name(executeRequest, "executeRequest");
__name2(executeRequest, "executeRequest");
var pages_template_worker_default = {
  async fetch(originalRequest, env, workerContext) {
    let request = originalRequest;
    const handlerIterator = executeRequest(request);
    let data = {};
    let isFailOpen = false;
    const next = /* @__PURE__ */ __name2(async (input, init) => {
      if (input !== void 0) {
        let url = input;
        if (typeof input === "string") {
          url = new URL(input, request.url).toString();
        }
        request = new Request(url, init);
      }
      const result = handlerIterator.next();
      if (result.done === false) {
        const { handler, params, path } = result.value;
        const context = {
          request: new Request(request.clone()),
          functionPath: path,
          next,
          params,
          get data() {
            return data;
          },
          set data(value) {
            if (typeof value !== "object" || value === null) {
              throw new Error("context.data must be an object");
            }
            data = value;
          },
          env,
          waitUntil: workerContext.waitUntil.bind(workerContext),
          passThroughOnException: /* @__PURE__ */ __name2(() => {
            isFailOpen = true;
          }, "passThroughOnException")
        };
        const response = await handler(context);
        if (!(response instanceof Response)) {
          throw new Error("Your Pages function should return a Response");
        }
        return cloneResponse(response);
      } else if ("ASSETS") {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      } else {
        const response = await fetch(request);
        return cloneResponse(response);
      }
    }, "next");
    try {
      return await next();
    } catch (error) {
      if (isFailOpen) {
        const response = await env["ASSETS"].fetch(request);
        return cloneResponse(response);
      }
      throw error;
    }
  }
};
var cloneResponse = /* @__PURE__ */ __name2((response) => (
  // https://fetch.spec.whatwg.org/#null-body-status
  new Response(
    [101, 204, 205, 304].includes(response.status) ? null : response.body,
    response
  )
), "cloneResponse");
var drainBody = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
__name2(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name2(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = pages_template_worker_default;
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
__name2(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
__name2(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");
__name2(__facade_invoke__, "__facade_invoke__");
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  static {
    __name(this, "___Facade_ScheduledController__");
  }
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name2(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name2(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name2(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
__name2(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name2((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name2((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
__name2(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default2 = drainBody2;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError2(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError2(e.cause)
  };
}
__name(reduceError2, "reduceError");
var jsonError2 = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError2(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default2 = jsonError2;

// .wrangler/tmp/bundle-WNZvrh/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__2 = [
  middleware_ensure_req_body_drained_default2,
  middleware_miniflare3_json_error_default2
];
var middleware_insertion_facade_default2 = middleware_loader_entry_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__2 = [];
function __facade_register__2(...args) {
  __facade_middleware__2.push(...args.flat());
}
__name(__facade_register__2, "__facade_register__");
function __facade_invokeChain__2(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__2(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__2, "__facade_invokeChain__");
function __facade_invoke__2(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__2(request, env, ctx, dispatch, [
    ...__facade_middleware__2,
    finalMiddleware
  ]);
}
__name(__facade_invoke__2, "__facade_invoke__");

// .wrangler/tmp/bundle-WNZvrh/middleware-loader.entry.ts
var __Facade_ScheduledController__2 = class ___Facade_ScheduledController__2 {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__2)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler2(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__2(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__2(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler2, "wrapExportedHandler");
function wrapWorkerEntrypoint2(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__2 === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__2.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__2) {
    __facade_register__2(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__2(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__2(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint2, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY2;
if (typeof middleware_insertion_facade_default2 === "object") {
  WRAPPED_ENTRY2 = wrapExportedHandler2(middleware_insertion_facade_default2);
} else if (typeof middleware_insertion_facade_default2 === "function") {
  WRAPPED_ENTRY2 = wrapWorkerEntrypoint2(middleware_insertion_facade_default2);
}
var middleware_loader_entry_default2 = WRAPPED_ENTRY2;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__2 as __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default2 as default
};
//# sourceMappingURL=functionsWorker-0.9314610989654688.js.map
