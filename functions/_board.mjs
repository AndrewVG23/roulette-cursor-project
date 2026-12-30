// Accounts and the best-net-worth board.
// PBKDF2 stays modest because Pages Functions have a short CPU budget.
// These passwords only protect a game name.

import * as Sheepshead from '../sheepshead.js';
import * as OldSheepshead from '../sheepshead-20261229.js';
import { dailyDeal, dealNumber, replayDeal, usesOldPlay } from '../sheepshead-daily.js';

const PBKDF2_ITERATIONS = 8000;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const NET_LIMIT = 1e12;
const WEEK_LIMIT = 200000;

export function normalizeName(raw) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
  const chars = Array.from(name);
  if (chars.length < 2 || chars.length > 16 || !/^[\p{L}\p{N} ]+$/u.test(name)) {
    return { ok: false, error: 'name' };
  }
  return { ok: true, name, key: name.toLocaleLowerCase() };
}

export function checkPassword(raw) {
  const password = String(raw ?? '');
  if (password.length < 4 || password.length > 64) return { ok: false, error: 'password' };
  return { ok: true, password };
}

function bytesToB64(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function b64ToBytes(value) {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function bytesToHex(bytes) {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hashPassword(password, saltBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}

async function sha256Hex(text) {
  const bits = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(bits));
}

function newToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function addColumn(db, table, column, type) {
  const info = await db.prepare(`PRAGMA table_info(${table})`).all();
  const rows = info.results || [];
  if (rows.some((row) => row.name === column)) return;
  await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
}

const CLIENT_INSIGHTS = new Set(['visit', 'offer_shown', 'offer_dismiss', 'offer_post', 'board_open']);

// Player counts are totals per day. The browser works out whether it is new or
// back, so nothing here says who anyone is. player_back is filed under the day
// that player first came, so it can be read against player_new for that day.
const DAY_FIELDS = {
  player_day: 'players', player_new: 'fresh', player_back: 'back',
  daily_done: 'daily', daily_beat: 'beat', daily_share: 'shared'
};
const PLAYER_INSIGHTS = new Set(Object.keys(DAY_FIELDS));

// Where players come from and what they do first, also only as totals per day.
// open_ and play_ count each browser once per game per day. first_ is the game a
// new player landed on. fresh_play and play_back are filed under a new player's
// first day: played that day, then came back within the week. from_ is the site or
// link tag that sent someone, and newfrom_ is the same for new players only.
// read_, readfrom_ and go_ are for the rules, odds and games pages: who read one,
// what sent them, and who opened a game from it. Readers are not players.
const GAMES = 'drive|roulette|craps|sheepshead|grill|liquor|gas|hospital|coins|bank';
const SOURCES = 'direct|google|bing|duckduckgo|yahoo|facebook|instagram|threads|reddit|x|tiktok|youtube|discord|whatsapp|linkedin|pinterest|guides|other';
const COUNTED = new RegExp(`^(?:fresh_play|play_back|(?:open|play|first)_(?:${GAMES})|(?:read|go)_(?:games|sheepshead|craps|roulette)|(?:new|read)?from_(?:${SOURCES}))$`);
const TAGGED = /^(?:new|read)?from_tag-[a-z0-9-]{1,20}$/;
const TAGS_PER_DAY = 60; // made-up tags must not grow the table without end
const DAY_MS = 24 * 60 * 60 * 1000;

// The player's own calendar day: at most a day ahead of UTC, and never older
// than the week a return visit can reach back.
function playerDay(value, now = Date.now()) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const at = Date.parse(`${text}T00:00:00Z`);
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== text) return '';
  return at <= now + DAY_MS && at >= now - 9 * DAY_MS ? text : '';
}

export async function noteInsight(db, kind, onDay) {
  if (typeof kind !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(kind)) return false;
  const day = onDay || new Date().toISOString().slice(0, 10);
  await db.prepare(
    `INSERT INTO insights (day, kind, n) VALUES (?, ?, 1)
     ON CONFLICT(day, kind) DO UPDATE SET n = n + 1`
  ).bind(day, kind).run();
  return true;
}

export async function ensureSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    pass_salt TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`).run();
  await addColumn(db, 'players', 'google_sub', 'TEXT');
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS players_google_sub ON players (google_sub)').run();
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
  // One row per player per daily deal. who is p<account id> or v<visitor id>
  // and never leaves the server. margin is points above the computer's score.
  await db.prepare(`CREATE TABLE IF NOT EXISTS daily_scores (
    day TEXT NOT NULL,
    who TEXT NOT NULL,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    points INTEGER NOT NULL,
    margin INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (day, who)
  )`).run();
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS daily_scores_name ON daily_scores (day, name_key)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS daily_scores_margin ON daily_scores (margin)').run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_id INTEGER,
    visitor_id TEXT,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`).run();
}

export function googleBoardName(profile) {
  const clean = (value) => String(value || '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // The board is public, so only a first name goes on it: never a last name or
  // any part of the email address.
  for (const source of [profile && profile.given_name, profile && profile.name]) {
    const first = clean(source).split(' ')[0];
    const named = normalizeName(Array.from(first).slice(0, 16).join(''));
    if (named.ok) return named.name;
  }
  return 'Player';
}

function nameWithSuffix(base, n) {
  const suffix = ` ${n}`;
  const room = 16 - Array.from(suffix).length;
  const chars = Array.from(base).slice(0, Math.max(1, room));
  while (chars.length && chars[chars.length - 1] === ' ') chars.pop();
  return `${chars.join('') || 'P'}${suffix}`;
}

async function playerFromToken(db, token) {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  return db.prepare(`SELECT p.id, p.name, p.name_key
    FROM sessions s
    JOIN players p ON p.id = s.player_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).bind(tokenHash, Date.now()).first();
}

async function bestFor(db, playerId) {
  return db.prepare('SELECT net_worth, weeks, updated_at FROM bests WHERE player_id = ?')
    .bind(playerId).first();
}

async function openSession(db, playerId) {
  const token = newToken();
  const tokenHash = await sha256Hex(token);
  await db.prepare('INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)')
    .bind(tokenHash, playerId, Date.now() + SESSION_MS)
    .run();
  return token;
}

function publicPlayer(player, best) {
  return {
    name: player.name,
    best: best ? best.net_worth : null,
    weeks: best ? best.weeks : null
  };
}

export function createBoard(db) {
  return {
    async register(rawName, rawPassword) {
      const name = normalizeName(rawName);
      if (!name.ok) return { status: 400, body: { error: name.error } };
      const password = checkPassword(rawPassword);
      if (!password.ok) return { status: 400, body: { error: password.error } };
      const taken = await db.prepare('SELECT id FROM players WHERE name_key = ?').bind(name.key).first();
      if (taken) return { status: 409, body: { error: 'taken' } };
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const passHash = await hashPassword(password.password, salt);
      try {
        await db.prepare(
          'INSERT INTO players (name, name_key, pass_hash, pass_salt, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(name.name, name.key, passHash, bytesToB64(salt), Date.now()).run();
      } catch (err) {
        if (String(err && err.message || err).toLowerCase().includes('unique')) {
          return { status: 409, body: { error: 'taken' } };
        }
        throw err;
      }
      const player = await db.prepare('SELECT id, name, name_key FROM players WHERE name_key = ?')
        .bind(name.key).first();
      const token = await openSession(db, player.id);
      return { status: 200, token, body: publicPlayer(player, null) };
    },

    async login(rawName, rawPassword) {
      const name = normalizeName(rawName);
      const password = checkPassword(rawPassword);
      if (!name.ok || !password.ok) return { status: 401, body: { error: 'credentials' } };
      const player = await db.prepare(
        'SELECT id, name, name_key, pass_hash, pass_salt FROM players WHERE name_key = ?'
      ).bind(name.key).first();
      if (!player || !player.pass_hash || !player.pass_salt) {
        return { status: 401, body: { error: 'credentials' } };
      }
      const hash = await hashPassword(password.password, b64ToBytes(player.pass_salt));
      if (!safeEqual(hash, player.pass_hash)) return { status: 401, body: { error: 'credentials' } };
      const token = await openSession(db, player.id);
      const best = await bestFor(db, player.id);
      return { status: 200, token, body: publicPlayer(player, best) };
    },

    async signInGoogle(profile) {
      const sub = String(profile && profile.sub || '');
      if (!/^[A-Za-z0-9_-]{1,255}$/.test(sub)) return { status: 401, body: { error: 'google' } };
      const existing = await db.prepare('SELECT id, name, name_key FROM players WHERE google_sub = ?')
        .bind(sub).first();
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
        const taken = await db.prepare('SELECT id FROM players WHERE name_key = ?').bind(named.key).first();
        if (taken) continue;
        try {
          await db.prepare(
            `INSERT INTO players (name, name_key, pass_hash, pass_salt, created_at, google_sub)
             VALUES (?, ?, '', '', ?, ?)`
          ).bind(named.name, named.key, Date.now(), sub).run();
        } catch (err) {
          const message = String(err && err.message || err).toLowerCase();
          if (!message.includes('unique')) throw err;
          const raced = await db.prepare('SELECT id, name, name_key FROM players WHERE google_sub = ?')
            .bind(sub).first();
          if (raced) {
            const token = await openSession(db, raced.id);
            const best = await bestFor(db, raced.id);
            return { status: 200, token, body: publicPlayer(raced, best) };
          }
          continue;
        }
        const player = await db.prepare('SELECT id, name, name_key FROM players WHERE google_sub = ?')
          .bind(sub).first();
        const token = await openSession(db, player.id);
        return { status: 200, token, body: publicPlayer(player, null) };
      }
      return { status: 409, body: { error: 'taken' } };
    },

    async logout(token) {
      if (token) {
        const tokenHash = await sha256Hex(token);
        await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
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
      if (!player) return { status: 401, body: { error: 'credentials' } };
      const netWorth = Math.round(Number(payload && payload.netWorth));
      const weeks = Math.round(Number(payload && payload.weeks));
      if (!Number.isFinite(netWorth) || netWorth < -NET_LIMIT || netWorth > NET_LIMIT) {
        return { status: 400, body: { error: 'score' } };
      }
      const storedWeeks = Number.isFinite(weeks) ? Math.min(WEEK_LIMIT, Math.max(0, weeks)) : 0;
      const current = await bestFor(db, player.id);
      if (current && current.net_worth >= netWorth) {
        return { status: 200, body: { best: current.net_worth, weeks: current.weeks, improved: false } };
      }
      const now = Date.now();
      if (current) {
        await db.prepare('UPDATE bests SET net_worth = ?, weeks = ?, updated_at = ? WHERE player_id = ?')
          .bind(netWorth, storedWeeks, now, player.id).run();
      } else {
        await db.prepare('INSERT INTO bests (player_id, net_worth, weeks, updated_at) VALUES (?, ?, ?, ?)')
          .bind(player.id, netWorth, storedWeeks, now).run();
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
              OR (net_worth = ? AND updated_at = ? AND player_id < ?)`)
            .bind(
              best.net_worth,
              best.net_worth, best.updated_at || 0,
              best.net_worth, best.updated_at || 0, player.id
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

    // Post today's daily deal and read the board. Without moves it only reads.
    // The first score posted for a day stands.
    async daily(token, input) {
      const now = Date.now();
      const day = playerDay(input.day, now);
      if (!day || Date.parse(day) < now - 2 * DAY_MS) return { status: 400, body: { error: 'day' } };
      if (!/^[a-f0-9]{32}$/.test(String(input.visitor || ''))) return { status: 400, body: { error: 'bad' } };
      const player = await playerFromToken(db, token);
      const visitor = `v${input.visitor}`;
      const who = player ? `p${player.id}` : visitor;
      // Signing in after playing does not add a second row for the same browser.
      const mine = () => db.prepare('SELECT who, name, points FROM daily_scores WHERE day = ? AND who IN (?, ?) ORDER BY created_at LIMIT 1')
        .bind(day, who, visitor).first();
      let posted = await mine();
      const isGuest = (row) => /^Guest \d{4}$/.test(row.name);
      let nameError = '';
      if (!posted && input.moves != null) {
        const rules = usesOldPlay(day) ? OldSheepshead : Sheepshead;
        const deal = dailyDeal(rules, day);
        const result = replayDeal(rules, deal, input.moves);
        if (!result) return { status: 400, body: { error: 'moves' } };
        // Every finish goes on the board, under a guest name until there is a better one.
        for (let n = 0; n < 5 && !posted; n += 1) {
          const guest = `Guest ${1000 + parseInt((await sha256Hex(`${visitor}:${n}`)).slice(0, 8), 16) % 9000}`;
          if (await db.prepare('SELECT id FROM players WHERE name_key = ?').bind(guest.toLowerCase()).first()) continue;
          await db.prepare(`INSERT OR IGNORE INTO daily_scores
            (day, who, name, name_key, points, margin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
            .bind(day, who, guest, guest.toLowerCase(), result.points, result.points - deal.score, now).run();
          posted = await mine();
        }
        if (!posted) return { status: 409, body: { error: 'taken' } };
      }
      // A guest row takes the account's name, or else the name typed in.
      const wanted = [player && player.name, input.name].filter(Boolean);
      for (const raw of posted && isGuest(posted) ? wanted : []) {
        const named = normalizeName(raw);
        nameError = named.ok ? '' : 'name';
        if (nameError) continue;
        const owner = await db.prepare('SELECT id FROM players WHERE name_key = ?').bind(named.key).first();
        if (!owner || (player && owner.id === player.id)) {
          // Earlier guest days on this browser get the name too, unless someone used it that day.
          await db.prepare(`UPDATE OR IGNORE daily_scores SET name = ?, name_key = ?
            WHERE who = ? AND name_key GLOB 'guest [0-9][0-9][0-9][0-9]'`).bind(named.name, named.key, posted.who).run();
          posted = await mine();
        }
        if (posted.name === named.name) break;
        nameError = 'taken';
      }
      const isMe = (row) => row.who === who || row.who === visitor;
      // Equal scores share a rank.
      const ranked = (rows, field) => rows.map((row) => ({
        rank: rows.findIndex((other) => other[field] === row[field]) + 1, name: row.name, you: isMe(row)
      }));
      const today = (await db.prepare(`SELECT who, name, points FROM daily_scores
        WHERE day = ? ORDER BY points DESC, created_at ASC LIMIT 20`).bind(day).all()).results || [];
      const best = (await db.prepare(`SELECT who, name, day, MAX(margin) AS margin FROM daily_scores
        GROUP BY who ORDER BY margin DESC, created_at ASC LIMIT 20`).all()).results || [];
      let you = null;
      if (posted) {
        const ahead = await db.prepare('SELECT COUNT(*) AS n FROM daily_scores WHERE day = ? AND points > ?')
          .bind(day, posted.points).first();
        you = { rank: Number(ahead && ahead.n || 0) + 1, name: posted.name, points: posted.points };
      }
      const count = await db.prepare('SELECT COUNT(*) AS n FROM daily_scores WHERE day = ?').bind(day).first();
      return {
        status: 200,
        body: {
          needName: Boolean(posted && isGuest(posted)),
          nameError,
          you,
          players: Number(count && count.n || 0),
          today: ranked(today, 'points').map((row, i) => ({ ...row, points: today[i].points })),
          best: ranked(best, 'margin').map((row, i) => ({ ...row, margin: best[i].margin, number: dealNumber(best[i].day) }))
        }
      };
    },

    async insight(kinds, onDay) {
      const list = Array.isArray(kinds) ? kinds : [kinds];
      if (!list.length || list.length > 12) return { status: 400, body: { error: 'bad' } };
      const day = playerDay(onDay);
      for (const kind of list) {
        if (typeof kind !== 'string') return { status: 400, body: { error: 'bad' } };
        const dated = PLAYER_INSIGHTS.has(kind) || COUNTED.test(kind) || TAGGED.test(kind);
        if (!dated && !CLIENT_INSIGHTS.has(kind)) return { status: 400, body: { error: 'bad' } };
        if (dated && !day) return { status: 400, body: { error: 'day' } };
      }
      for (const kind of list) {
        if (CLIENT_INSIGHTS.has(kind)) await noteInsight(db, kind);
        else if (!TAGGED.test(kind) || await this.roomForTag(kind, day)) await noteInsight(db, kind, day);
      }
      return { status: 200, body: { ok: true } };
    },

    async roomForTag(kind, day) {
      const row = await db.prepare(`SELECT COUNT(*) AS n, SUM(kind = ?) AS known FROM insights
        WHERE day = ? AND (kind LIKE 'from\\_tag-%' ESCAPE '\\' OR kind LIKE 'newfrom\\_tag-%' ESCAPE '\\' OR kind LIKE 'readfrom\\_tag-%' ESCAPE '\\')`).bind(kind, day).first();
      return Number(row && row.known || 0) > 0 || Number(row && row.n || 0) < TAGS_PER_DAY;
    },

    // For the open stats page. Nothing here is about any one person.
    async stats() {
      const listed = await db.prepare('SELECT kind, SUM(n) AS n FROM insights GROUP BY kind').all();
      const counts = {};
      for (const row of listed.results || []) counts[row.kind] = Number(row.n) || 0;
      const since = new Date(Date.now() - 63 * DAY_MS).toISOString().slice(0, 10);
      const daily = await db.prepare(`SELECT day, kind, n FROM insights
        WHERE day >= ? AND kind IN (${Object.keys(DAY_FIELDS).map((name) => `'${name}'`).join(', ')}) ORDER BY day`).bind(since).all();
      const byDay = new Map();
      for (const row of daily.results || []) {
        if (!byDay.has(row.day)) byDay.set(row.day, { day: row.day, players: 0, fresh: 0, back: 0, daily: 0, beat: 0, shared: 0 });
        byDay.get(row.day)[DAY_FIELDS[row.kind]] = Number(row.n) || 0;
      }
      const kinds = {};
      const detail = await db.prepare('SELECT day, kind, n FROM insights WHERE day >= ? ORDER BY day').bind(since).all();
      for (const row of detail.results || []) {
        if (!COUNTED.test(row.kind) && !TAGGED.test(row.kind)) continue;
        (kinds[row.day] ||= {})[row.kind] = Number(row.n) || 0;
      }
      return { status: 200, body: { counts, days: [...byDay.values()], kinds } };
    },

    async here(token, visitorId) {
      if (!/^[a-f0-9]{32}$/.test(String(visitorId || ''))) {
        return { status: 400, body: { error: 'bad' } };
      }
      const now = Date.now();
      const player = await playerFromToken(db, token);
      const playerId = player ? player.id : null;
      await db.prepare(`INSERT INTO presence (visitor_id, player_id, seen_at) VALUES (?, ?, ?)
        ON CONFLICT(visitor_id) DO UPDATE SET
          player_id = excluded.player_id,
          seen_at = excluded.seen_at`)
        .bind(visitorId, playerId, now).run();
      await db.prepare('DELETE FROM presence WHERE seen_at < ?').bind(now - 10 * 60 * 1000).run();
      await db.prepare('DELETE FROM notes WHERE expires_at < ?').bind(now).run();
      const counted = await db.prepare('SELECT COUNT(*) AS n FROM presence WHERE seen_at > ?')
        .bind(now - 60 * 1000).first();
      const note = await db.prepare(`SELECT id, body FROM notes
        WHERE expires_at > ?
          AND ((? IS NOT NULL AND player_id = ?) OR visitor_id = ?)
        ORDER BY id DESC LIMIT 1`)
        .bind(now, playerId, playerId, visitorId).first();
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
      const text = String(source.text ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!Array.from(text).length || Array.from(text).length > 240) {
        return { status: 400, body: { error: 'text' } };
      }
      const hasName = source.name != null && String(source.name).trim() !== '';
      const hasVisitor = source.visitor != null && String(source.visitor).trim() !== '';
      if (hasName === hasVisitor) return { status: 400, body: { error: 'who' } };
      let playerId = null;
      let visitorId = null;
      if (hasName) {
        const named = normalizeName(source.name);
        if (!named.ok) return { status: 400, body: { error: 'name' } };
        const player = await db.prepare('SELECT id FROM players WHERE name_key = ?').bind(named.key).first();
        if (!player) return { status: 404, body: { error: 'who' } };
        playerId = player.id;
      } else {
        visitorId = String(source.visitor).trim();
        if (!/^[a-f0-9]{32}$/.test(visitorId)) return { status: 400, body: { error: 'visitor' } };
      }
      let span = Number(source.minutes);
      if (!Number.isFinite(span)) span = 1440;
      span = Math.max(5, Math.min(10080, Math.round(span)));
      const now = Date.now();
      const until = now + span * 60 * 1000;
      await db.prepare(
        'INSERT INTO notes (player_id, visitor_id, body, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(playerId, visitorId, text, now, until).run();
      const row = await db.prepare('SELECT id FROM notes WHERE created_at = ? ORDER BY id DESC LIMIT 1')
        .bind(now).first();
      return { status: 200, body: { ok: true, id: row ? row.id : null, until } };
    }
  };
}
