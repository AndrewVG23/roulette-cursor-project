import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as S from '../sheepshead.js';
import * as Old from '../sheepshead-20261229.js';
import {
  DEAL_COUNT, FIRST_DAY, dailyDeal, dealNumber, finishSave, localDay, openSave, replayDeal, shareText, usesOldPlay, verdict
} from '../sheepshead-daily.js';
import { createBoard, ensureSchema } from '../functions/_board.mjs';
import { handleRequest } from '../functions/http.mjs';
import { openBoardDb } from '../scripts/sqlite-d1.mjs';
import { dailyPage } from '../functions/sheepshead/daily.js';

const dayAt = (n) => new Date(Date.parse(FIRST_DAY) + n * 86400000).toISOString().slice(0, 10);

const rulesFor = (day) => (usesOldPlay(day) ? Old : S);

// The Hard computer plays every seat, including yours.
function computerScore(deal) {
  const S = rulesFor(deal.day);
  const hands = deal.hands.map((hand) => hand.slice());
  hands[0] = hands[0].concat(deal.blind);
  const buried = S.chooseBury(hands[0], 'hard');
  hands[0] = hands[0].filter((card) => !buried.includes(card));
  const call = S.chooseCall(hands[0], buried, 'hard');
  const holder = hands.findIndex((hand) => hand.some((card) => card.rank === 'A' && card.suit === call.ace));
  let seat = (deal.dealer + 1) % 5;
  let partner = null;
  let points = S.handPoints(buried);
  for (let n = 0; n < 6; n += 1) {
    const trick = [];
    for (let i = 0; i < 5; i += 1) {
      const card = S.choosePlay(hands[seat], trick, { seat, picker: 0, partner, calledAce: call.ace, level: 'hard' });
      hands[seat] = hands[seat].filter((item) => item !== card);
      trick.push({ seat, card });
      seat = (seat + 1) % 5;
    }
    if (trick.some((play) => play.card.rank === 'A' && play.card.suit === call.ace)) partner = holder;
    seat = S.trickWinner(trick).seat;
    if (seat === 0 || seat === holder) points += S.handPoints(trick.map((play) => play.card));
  }
  return points;
}

test('every daily deal is a full deck and lists the score the Hard computer makes', () => {
  assert.equal(DEAL_COUNT, 730);
  for (let n = 0; n < DEAL_COUNT; n += 1) {
    const deal = dailyDeal(S, dayAt(n));
    assert.equal(deal.number, n + 1);
    assert.equal(new Set(deal.hands.flat().concat(deal.blind).map(S.cardCode)).size, 32);
    assert.equal(computerScore(deal), deal.score, `deal ${n + 1}`);
  }
});

test('the deal is the same for everyone that day and changes the next', () => {
  assert.deepEqual(dailyDeal(S, dayAt(5)), dailyDeal(S, dayAt(5)));
  assert.notDeepEqual(dailyDeal(S, dayAt(5)).hands, dailyDeal(S, dayAt(6)).hands);
  assert.equal(dealNumber('2020-01-01'), 1);
  assert.equal(dailyDeal(S, dayAt(DEAL_COUNT)).score, dailyDeal(S, dayAt(0)).score);
  assert.equal(localDay(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});

test('the first finish counts, and a streak needs the day before', () => {
  let save = finishSave(openSave(null, dayAt(0)), 80, [true]);
  assert.equal(save.streak, 1);
  assert.equal(finishSave(save, 120, [true]).points, 80);
  assert.equal(openSave(save, dayAt(0)).points, 80);
  save = openSave(save, dayAt(1));
  assert.equal(save.points, null);
  save = finishSave(save, 70, [true]);
  assert.equal(save.streak, 2);
  assert.equal(finishSave(openSave(save, dayAt(3)), 70, [true]).streak, 1);
  assert.deepEqual(openSave('junk', dayAt(0)).moves, []);
});

test('the shared result shows the score and the link, not the cards', () => {
  const text = shareText(12, { points: 83, tricks: [true, false, true, true, true, true], streak: 3 }, 74);
  assert.equal(text, 'Daily Sheepshead #12\n83 points, beat the computer by 9\n🟩⬛🟩🟩🟩🟩\n3 days in a row\nhttps://cashforcopper.us/sheepshead/daily?via=daily-share');
  assert.equal(verdict(74, 74), 'You tied the computer at 74.');
  assert.equal(verdict(70, 74), 'The computer made 74 and beat you by 4.');
});

test('the daily link has its own title and preview text', async () => {
  const html = dailyPage(await readFile(new URL('../sheepshead.html', import.meta.url), 'utf8'));
  assert.match(html, /<title>Daily Sheepshead/);
  assert.match(html, /og:title" content="Daily Sheepshead/);
  assert.match(html, /og:url" content="https:\/\/cashforcopper\.us\/sheepshead\/daily"/);
  assert.match(html, /canonical" href="https:\/\/cashforcopper\.us\/sheepshead\/daily"/);
});

// Legal moves for a deal: rank chooses which legal card to take each time.
function someMoves(deal, last = false) {
  const S = rulesFor(deal.day);
  const eight = deal.hands[0].concat(deal.blind);
  const buried = S.chooseBury(eight, 'hard');
  const six = eight.filter((card) => !buried.includes(card));
  const call = S.chooseCall(six, buried, 'hard');
  const moves = [buried.map(S.cardCode), call];
  const left = six.map(S.cardCode);
  const search = (plays) => {
    if (plays.length === 6) return replayDeal(S, deal, moves.concat(plays)) ? plays : null;
    const options = left.filter((code) => !plays.includes(code));
    if (last) options.reverse();
    for (const code of options) {
      const found = search(plays.concat(code));
      if (found) return found;
    }
    return null;
  };
  return moves.concat(search([]));
}

test('days through December 29 keep the old play and score, and new play starts after', () => {
  assert.equal(usesOldPlay('2026-12-29'), true);
  assert.equal(usesOldPlay('2026-12-30'), false);
  assert.deepEqual([0, 1, 2].map((n) => dailyDeal(S, dayAt(n)).score), [62, 76, 62]);
});

test('a replay refuses moves that break the rules', () => {
  const deal = dailyDeal(S, dayAt(0));
  const moves = someMoves(deal);
  assert.ok(replayDeal(S, deal, moves).points >= 0);
  assert.equal(replayDeal(S, deal, moves.slice(0, 7)), null);
  assert.equal(replayDeal(S, deal, [['QC', 'QC'], ...moves.slice(1)]), null);
  assert.equal(replayDeal(S, deal, [moves[0], { alone: false, ace: 'd' }, ...moves.slice(2)]), null);
  assert.equal(replayDeal(S, deal, [...moves.slice(0, 7), moves[6]]), null);
  assert.equal(replayDeal(S, deal, 'junk'), null);
});

test('the daily board works out the score itself and keeps the first one', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const call = async (path, body, cookie) => {
    const response = await handleRequest(new Request(`https://cashforcopper.us/api/${path}`, {
      method: 'POST',
      headers: { origin: 'https://cashforcopper.us', 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body)
    }), db);
    return { status: response.status, cookie: (response.headers.get('set-cookie') || '').split(';')[0], body: await response.json() };
  };
  const day = new Date().toISOString().slice(0, 10);
  const deal = dailyDeal(S, day);
  const first = someMoves(deal);
  const other = someMoves(deal, true);
  const score = replayDeal(rulesFor(day), deal, first).points;
  const ann = 'a'.repeat(32);
  const bob = 'b'.repeat(32);

  assert.equal((await call('daily', { day, visitor: ann })).body.players, 0);
  assert.equal((await call('daily', { day, visitor: ann, moves: ['x'], name: 'Ann' })).body.error, 'moves');
  // Finishing is enough to be listed.
  const guest = (await call('daily', { day, visitor: ann, moves: first, points: 120 })).body;
  assert.match(guest.you.name, /^Guest \d{4}$/);
  assert.equal(guest.you.points, score);
  assert.equal(guest.needName, true);
  assert.equal(guest.nameError, '');
  const typo = (await call('daily', { day, visitor: ann, moves: first, name: '<b>' })).body;
  assert.equal(typo.nameError, 'name');
  assert.equal(typo.you.name, guest.you.name);
  const posted = await call('daily', { day, visitor: ann, moves: other, name: 'Ann' });
  assert.deepEqual(posted.body.you, { rank: 1, name: 'Ann', points: score });
  assert.equal(posted.body.needName, false);
  assert.deepEqual(posted.body.best, [{ rank: 1, name: 'Ann', you: true, margin: score - deal.score, number: deal.number }]);
  // A chosen name stays, and nobody else gets it that day.
  assert.equal((await call('daily', { day, visitor: ann, moves: other, name: 'Annie' })).body.you.name, 'Ann');
  const clash = (await call('daily', { day, visitor: bob, moves: other, name: 'ann' })).body;
  assert.equal(clash.nameError, 'taken');
  assert.match(clash.you.name, /^Guest \d{4}$/);
  assert.equal(clash.players, 2);

  const cy = await call('register', { name: 'Cy', password: 'copper' });
  assert.equal((await call('daily', { day, visitor: bob, moves: other, name: 'Cy' })).body.nameError, 'taken');
  const signed = await call('daily', { day, visitor: 'c'.repeat(32), moves: first }, cy.cookie);
  assert.equal(signed.body.you.name, 'Cy');
  // Bob counts as a guest, so a better score from him comes first.
  assert.equal(signed.body.you.rank, clash.you.points > score ? 2 : 1);
  assert.equal(signed.body.players, 3);
  assert.equal(JSON.stringify(signed.body).includes(ann), false);
  // Signing in on a browser that already posted names its row and does not add a second.
  const dee = await call('register', { name: 'Dee', password: 'copper' });
  const again = await call('daily', { day, visitor: bob, moves: first }, dee.cookie);
  assert.equal(again.body.players, 3);
  assert.equal(again.body.you.name, 'Dee');

  for (const bad of [dayAt(-400), '2026-02-31', undefined]) {
    assert.equal((await call('daily', { day: bad, visitor: ann })).status, 400);
  }
  assert.equal((await call('daily', { day, visitor: 'nope' })).status, 400);
});

test('choosing a name also names the guest days before it', async () => {
  const db = openBoardDb();
  await ensureSchema(db);
  const board = createBoard(db);
  const visitor = 'd'.repeat(32);
  const [before, today] = [1, 0].map((ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10));
  const finish = (day, name) => board.daily('', { day, visitor, name, moves: someMoves(dailyDeal(S, day)) });
  const guest = (await finish(before)).body.you.name;
  assert.equal((await finish(today)).body.you.name, guest);
  await finish(today, 'Flo');
  assert.equal((await board.daily('', { day: before, visitor })).body.you.name, 'Flo');
});
