import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoard, ensureSchema, googleBoardName, normalizeName } from '../functions/_board.mjs';
import { freshResponse, handleRequest, safeNext } from '../functions/http.mjs';
import { openBoardDb } from '../scripts/sqlite-d1.mjs';

async function board() {
  const db = openBoardDb();
  await ensureSchema(db);
  return createBoard(db);
}

test('names are short and readable', () => {
  assert.equal(normalizeName('  Ada   B ').name, 'Ada B');
  assert.equal(normalizeName('ada').key, 'ada');
  assert.equal(normalizeName('A').ok, false);
  assert.equal(normalizeName('nope<script>').ok, false);
  assert.equal(normalizeName('x'.repeat(17)).ok, false);
});

test('an account keeps its best net worth', async () => {
  const api = await board();
  const created = await api.register('Ada', 'copper');
  assert.equal(created.status, 200);
  assert.equal(created.body.name, 'Ada');

  const taken = await api.register('ada', 'other');
  assert.equal(taken.status, 409);

  const low = await api.postBest(created.token, { netWorth: -9900, weeks: 0 });
  assert.equal(low.body.best, -9900);
  const high = await api.postBest(created.token, { netWorth: 2400, weeks: 30 });
  assert.equal(high.body.improved, true);
  const drop = await api.postBest(created.token, { netWorth: 100, weeks: 40 });
  assert.equal(drop.body.best, 2400);
  assert.equal(drop.body.improved, false);

  const wrong = await api.login('Ada', 'nope');
  assert.equal(wrong.status, 401);
  const again = await api.login('Ada', 'copper');
  assert.equal(again.body.best, 2400);

  const listed = await api.board(again.token);
  assert.equal(listed.body.leaders[0].name, 'Ada');
  assert.equal(listed.body.leaders[0].netWorth, 2400);
  assert.equal(listed.body.leaders[0].you, true);
  assert.equal(listed.body.you.rank, 1);

  await api.logout(again.token);
  const me = await api.me(again.token);
  assert.equal(me.body.name, null);
});

test('google sign-in keeps one player and a readable name', async () => {
  assert.equal(googleBoardName({ name: 'Andrew Van Gilder', given_name: 'Andrew' }), 'Andrew');
  assert.equal(googleBoardName({ name: 'Ada Lovelace' }), 'Ada Lovelace');
  assert.equal(googleBoardName({ email: 'a.b@example.com' }), 'a b');
  assert.equal(googleBoardName({}), 'Player');

  const db = openBoardDb();
  await ensureSchema(db);
  await ensureSchema(db);
  const api = createBoard(db);
  await api.register('Andrew', 'copper');

  const created = await api.signInGoogle({ sub: '1001', name: 'Andrew Van Gilder', given_name: 'Andrew' });
  assert.equal(created.status, 200);
  assert.equal(created.body.name, 'Andrew 2');
  const posted = await api.postBest(created.token, { netWorth: 1200, weeks: 3 });
  assert.equal(posted.body.improved, true);

  const again = await api.signInGoogle({ sub: '1001', name: 'Andrew Van Gilder' });
  assert.equal(again.body.name, 'Andrew 2');
  assert.equal(again.body.best, 1200);

  const password = await api.login('Andrew 2', 'copper');
  assert.equal(password.status, 401);

  const clientId = '1000000000-cash.apps.googleusercontent.com';
  const missing = await handleRequest(
    new Request('https://cashforcopper.us/api/google-config'),
    db,
    {}
  );
  assert.deepEqual(await missing.json(), { clientId: null });

  const config = await handleRequest(
    new Request('https://cashforcopper.us/api/google-config'),
    db,
    { GOOGLE_CLIENT_ID: clientId }
  );
  assert.deepEqual(await config.json(), { clientId });

  const signed = await handleRequest(
    new Request('https://cashforcopper.us/api/google', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ credential: 'token' })
    }),
    db,
    { GOOGLE_CLIENT_ID: clientId },
    { verifyGoogleIdToken: async () => ({ sub: '2002', name: 'Bea' }) }
  );
  assert.equal(signed.status, 200);
  assert.equal((await signed.json()).name, 'Bea');
  assert.match(signed.headers.get('set-cookie'), /c4c_session=/);

  const rejected = await handleRequest(
    new Request('https://cashforcopper.us/api/google', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ credential: 'nope' })
    }),
    db,
    { GOOGLE_CLIENT_ID: clientId },
    { verifyGoogleIdToken: async () => null }
  );
  assert.equal(rejected.status, 401);
});

test('a password can differ from the name', async () => {
  const api = await board();
  const created = await api.register('Nora', 'river');
  assert.equal(created.status, 200);
  assert.equal((await api.login('Nora', 'Nora')).status, 401);
  assert.equal((await api.login('Nora', 'river')).status, 200);
});

test('the score funnel counts choices without requiring an account', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const seen = await handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'offer_shown' })
    }),
    db
  );
  assert.equal(seen.status, 200);
  const again = await handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'offer_dismiss' })
    }),
    db
  );
  assert.equal(again.status, 200);
  const blocked = await handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'register_ok' })
    }),
    db
  );
  assert.equal(blocked.status, 400);

  const created = await handleRequest(
    new Request('https://cashforcopper.us/api/register', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Ada', password: 'copper' })
    }),
    db
  );
  assert.equal(created.status, 200);
  const posted = await handleRequest(
    new Request('https://cashforcopper.us/api/best', {
      method: 'POST',
      headers: {
        origin: 'https://cashforcopper.us',
        'content-type': 'application/json',
        cookie: created.headers.get('set-cookie').split(';')[0]
      },
      body: JSON.stringify({ netWorth: 4200, weeks: 2 })
    }),
    db
  );
  assert.equal(posted.status, 200);

  const totals = await readStats(db);
  const counts = (await totals.json()).counts;
  assert.equal(counts.offer_shown, 1);
  assert.equal(counts.offer_dismiss, 1);
  assert.equal(counts.register_ok, 1);
  assert.equal(counts.score_posted, 1);
  assert.equal(counts.register_fail, undefined);
});

const readStats = (db, key = 'right-key') => handleRequest(
  new Request('https://cashforcopper.us/api/stats', { headers: key ? { 'x-c4c-stats-key': key } : {} }),
  db,
  { C4C_STATS_KEY: 'right-key' }
);

test('the totals are private', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  assert.equal((await readStats(db, '')).status, 401);
  assert.equal((await readStats(db, 'wrong-key')).status, 401);
  assert.equal((await handleRequest(new Request('https://cashforcopper.us/api/stats'), db)).status, 503);
  assert.equal((await handleRequest(new Request('https://cashforcopper.us/api/insight'), db)).status, 404);
  const posted = await handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'visit' })
    }),
    db
  );
  assert.deepEqual(await posted.json(), { ok: true });
});

test('games and sources are counted, and made-up ones are not', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const day = new Date().toISOString().slice(0, 10);
  const send = async (kinds, on = day) => (await handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify({ kinds, day: on })
    }),
    db
  )).status;
  assert.equal(await send(['open_craps', 'first_craps', 'from_reddit', 'newfrom_reddit']), 200);
  assert.equal(await send(['open_craps', 'play_craps', 'from_tag-flyer-2']), 200);
  for (const bad of [['open_poker'], ['from_nowhere'], ['from_tag-'], ['from_tag-<b>'], ['open_craps', 'register_ok'], [], [null], Array(13).fill('visit')]) {
    assert.equal(await send(bad), 400);
  }
  assert.equal(await send(['open_craps'], undefined), 200);
  assert.equal(await send(['open_craps'], 'today'), 400);
  for (let i = 0; i < 80; i += 1) await send([`from_tag-junk${i}`]);
  assert.equal(await send(['from_tag-flyer-2']), 200);
  const { kinds } = await (await readStats(db)).json();
  assert.equal(kinds[day].open_craps, 3);
  assert.equal(kinds[day].play_craps, 1);
  assert.equal(kinds[day].newfrom_reddit, 1);
  assert.equal(kinds[day]['from_tag-flyer-2'], 2);
  assert.equal(Object.keys(kinds[day]).filter((kind) => kind.includes('tag-')).length, 60);
});

test('the richer purse ranks first', async () => {
  const api = await board();
  const ada = await api.register('Ada', 'copper');
  const bea = await api.register('Bea', 'copper');
  await api.postBest(ada.token, { netWorth: 500, weeks: 4 });
  await api.postBest(bea.token, { netWorth: 8000, weeks: 12 });
  const listed = await api.board('');
  assert.deepEqual(listed.body.leaders.map((row) => row.name), ['Bea', 'Ada']);
  assert.equal(listed.body.you, null);
});

test('a stuck browser is sent back onto this site with an empty cache and session', async () => {
  assert.equal(safeNext('/sheepshead/r/G83H2T3D71KR'), '/sheepshead/r/G83H2T3D71KR');
  assert.equal(safeNext('https://evil.example/'), '/');
  assert.equal(safeNext('//evil.example'), '/');
  assert.equal(safeNext('/\\evil'), '/');
  const response = freshResponse(new Request('https://cashforcopper.us/api/fresh?next=/sheepshead'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('clear-site-data'), '"cache"');
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /c4c_session=;/);
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /HttpOnly/);
  const html = await response.text();
  assert.match(html, /location\.replace\("\/sheepshead"\)/);
});

test('return visits are filed under the day a player first came', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
  const send = (body) => handleRequest(
    new Request('https://cashforcopper.us/api/insight', {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }),
    db
  );
  assert.equal((await send({ kind: 'player_new', day: day(3) })).status, 200);
  assert.equal((await send({ kind: 'player_new', day: day(3) })).status, 200);
  assert.equal((await send({ kind: 'player_back', day: day(3) })).status, 200);
  assert.equal((await send({ kind: 'player_day', day: day(0) })).status, 200);
  for (const kind of ['daily_done', 'daily_done', 'daily_beat', 'daily_share']) {
    assert.equal((await send({ kind, day: day(0) })).status, 200);
  }
  for (const bad of [undefined, '', 'today', '2026-02-31', day(30), day(-5)]) {
    assert.equal((await send({ kind: 'player_new', day: bad })).status, 400);
  }
  const totals = await readStats(db);
  assert.deepEqual((await totals.json()).days, [
    { day: day(3), players: 0, fresh: 2, back: 1, daily: 0, beat: 0, shared: 0 },
    { day: day(0), players: 1, fresh: 0, back: 0, daily: 2, beat: 1, shared: 1 }
  ]);
});
