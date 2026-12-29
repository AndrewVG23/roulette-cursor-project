import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { ensureSchema } from '../functions/_board.mjs';
import { handleRequest } from '../functions/http.mjs';
import { openBoardDb } from '../scripts/sqlite-d1.mjs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const DAY = new Date().toISOString().slice(0, 10);

function open(path, { referrer = '', store = new Map(), webdriver = false } = {}) {
  const sent = [];
  const on = {};
  const url = new URL(path, 'https://cashforcopper.us');
  vm.runInNewContext(read('guide.js'), {
    location: url, navigator: { webdriver }, document: { referrer }, URL, URLSearchParams,
    localStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    fetch: async (_, options) => { sent.push(...JSON.parse(options.body).kinds); },
    addEventListener: (type, run) => { on[type] = run; }
  });
  const follow = (href) => on.click({ button: 0, target: { closest: () => new URL(href, url) } });
  return { sent, store, follow };
}

test('a reader counts once a day per page, with where they came from', () => {
  const first = open('/sheepshead-rules', { referrer: 'https://www.google.com/' });
  assert.deepEqual(first.sent, ['read_sheepshead', 'readfrom_google']);
  assert.deepEqual(open('/sheepshead-rules', { referrer: 'https://www.google.com/', store: first.store }).sent, []);
  assert.deepEqual(open('/games', { referrer: 'https://cashforcopper.us/sheepshead-rules', store: first.store }).sent, ['read_games']);
  assert.deepEqual(open('/craps-rules?via=Flyer 2').sent, ['read_craps', 'readfrom_tag-flyer-2']);
});

test('opening a game from a page counts, and other links do not', () => {
  const page = open('/roulette-odds');
  page.sent.length = 0;
  for (const href of ['/games', '/craps-rules', '/privacy', 'https://en.wikipedia.org/wiki/Roulette']) page.follow(href);
  assert.deepEqual(page.sent, []);
  page.follow('/roulette');
  page.follow('/');
  assert.deepEqual(page.sent, ['go_roulette']);
});

test('test browsers and switched-off devices are left out', () => {
  assert.deepEqual(open('/games', { webdriver: true }).sent, []);
  assert.deepEqual(open('/games', { store: new Map([['c4c-nocount', '1']]) }).sent, []);
});

test('guide.js and wallet.js name the same sites', () => {
  const list = (name) => /const REFERRERS = \[([\s\S]*?)\n {2}\];/.exec(read(name))[1];
  assert.equal(list('guide.js'), list('wallet.js'));
});

// fresh.js marks a new browser as up to date. Without it, what guide.js saves makes
// the first game look like an old copy, and that page reloads and loses its source.
test('every guide page loads fresh.js, then the counter', () => {
  for (const name of ['games', 'sheepshead-rules', 'craps-rules', 'roulette-odds']) {
    assert.match(read(`${name}.html`), /<script defer src="\/fresh\.js\?v=\d+"><\/script>\s*<script defer src="\/guide\.js\?v=\d+"><\/script>/);
  }
});

test('readers are stored apart from players, and crawlers are ignored', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const send = async (kinds, agent = 'Mozilla/5.0 (iPhone)') => (await handleRequest(new Request('https://cashforcopper.us/api/insight', {
    method: 'POST',
    headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json', 'user-agent': agent },
    body: JSON.stringify({ kinds, day: DAY })
  }), db)).status;
  assert.equal(await send(['read_sheepshead', 'readfrom_google']), 200);
  assert.equal(await send(['go_sheepshead']), 200);
  assert.equal(await send(['read_craps', 'readfrom_tag-flyer'], 'Mozilla/5.0 (Linux; Android 12; CUBOT NOTE 30)'), 200);
  assert.equal(await send(['read_sheepshead', 'readfrom_direct'], 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), 200);
  assert.equal(await send(['player_new', 'player_day'], 'Mozilla/5.0 (compatible; bingbot/2.0)'), 200);
  for (const bad of ['read_poker', 'readfrom_nowhere', 'go_privacy']) assert.equal(await send([bad]), 400);
  const { days, kinds } = await (await handleRequest(new Request('https://cashforcopper.us/api/stats'), db)).json();
  assert.deepEqual(days, []);
  assert.deepEqual(kinds[DAY], { go_sheepshead: 1, read_craps: 1, read_sheepshead: 1, readfrom_google: 1, 'readfrom_tag-flyer': 1 });
});
