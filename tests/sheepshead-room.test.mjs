import assert from 'node:assert/strict';
import test from 'node:test';
import { cardCode, cardFromCode, legalPlays } from '../sheepshead.js';
import { roomIdFromLocation, validRoomId as validClientId } from '../sheepshead-net.js';
import { findTable, onRequest as openNight } from '../functions/sheepshead/night.js';
import {
  NIGHT_AWAY_MS,
  NIGHT_TURN_MS,
  SEAT_HOLD_MS,
  applyAction,
  claimSeat,
  createRoom,
  makeRoomId,
  markDisconnected,
  nextAiDelay,
  nightRoomIds,
  noteTurn,
  openSeats,
  startHand,
  stepAi,
  validRoomId,
  viewFor
} from '../sheepshead-room.mjs';

const HOST = 'a'.repeat(32);
const FRIEND = 'b'.repeat(32);

function roomWith(seats = 2) {
  const room = createRoom('TESTHAND1234');
  claimSeat(room, HOST, 'Host');
  if (seats > 1) claimSeat(room, FRIEND, 'Friend');
  return room;
}

function cardBlob(view) {
  return JSON.stringify({ hand: view.myHand, buried: view.myBuried, trick: view.trick });
}

test('room ids are 12 crockford characters and the path is canonical', () => {
  const id = makeRoomId();
  assert.equal(validRoomId(id), true);
  assert.equal(id.length, 12);
  assert.equal(validRoomId('short'), false);
  assert.equal(validRoomId('IIIIIIIIII'), false);
  const fromPath = roomIdFromLocation({ pathname: `/sheepshead/r/${id.toLowerCase()}`, href: 'https://cashforcopper.us/sheepshead/r/x' });
  assert.equal(fromPath, id);
  const fromQuery = roomIdFromLocation({ pathname: '/sheepshead', href: `https://cashforcopper.us/sheepshead?room=${id}` });
  assert.equal(fromQuery, id);
  assert.equal(validClientId(id), true);
  assert.equal(roomIdFromLocation({ pathname: '/sheepshead', href: 'https://cashforcopper.us/sheepshead' }), null);
});

test('a snapshot gives each player only their hand and hides the blind', () => {
  const room = roomWith(2);
  room.dealer = 4;
  startHand(room, () => 0.2);
  assert.equal(room.hands.every((hand) => hand.length === 6), true);
  assert.equal(room.blind.length, 2);
  const blind = room.blind.map(cardCode);
  const host = viewFor(room, 0);
  const friend = viewFor(room, 1);
  assert.equal(host.myHand.length, 6);
  assert.equal(friend.myHand.length, 6);
  assert.equal(host.myHand.some((card) => friend.myHand.some((other) => card.rank === other.rank && card.suit === other.suit)), false);
  assert.equal('hands' in host, false);
  assert.equal('blind' in host, false);
  assert.equal('buried' in host, false);
  assert.equal('seatClaims' in host, false);
  for (const code of blind) {
    const card = { rank: code.slice(0, -1), suit: code.slice(-1).toLowerCase() };
    assert.equal(cardBlob(host).includes(JSON.stringify(card)), false);
    assert.equal(cardBlob(friend).includes(JSON.stringify(card)), false);
  }
  const savedBlind = room.blind.map((card) => ({ ...card }));
  applyAction(room, 0, { type: 'bid', choice: 'pick' });
  assert.equal(room.phase, 'bury');
  assert.equal(room.hands[0].length, 8);
  const picker = viewFor(room, 0);
  const other = viewFor(room, 1);
  for (const card of savedBlind) {
    assert.equal(picker.myHand.some((item) => item.rank === card.rank && item.suit === card.suit), true);
    assert.equal(other.myHand.some((item) => item.rank === card.rank && item.suit === card.suit), false);
    assert.equal(other.myBuried.length, 0);
  }
});

test('a called ace stays a suit, and the partner stays hidden until that trick is scored', () => {
  const room = roomWith(2);
  room.phase = 'play';
  room.toAct = 1;
  room.picker = 0;
  room.calledAce = 'h';
  room.hands[0] = [cardFromCode('KS')];
  room.hands[1] = [cardFromCode('AH'), cardFromCode('7C')];
  assert.equal(viewFor(room, 0).partner, null);
  assert.equal(viewFor(room, 0).calledAce, 'h');
  assert.equal(viewFor(room, 1).partner, null);
  assert.equal(viewFor(room, 2).partner, null);
  assert.equal(JSON.stringify(viewFor(room, 2)).includes('"rank":"A","suit":"h"'), false);
  applyAction(room, 1, { type: 'play', code: 'AH' });
  assert.equal(room.trick.length > 0, true);
  assert.equal(room.aceSeen, false);
  assert.equal(room.partner, null);
  assert.equal(viewFor(room, 2).partner, null);
  assert.equal(viewFor(room, 2).aceSeen, false);
});

test('the room rejects an illegal call and still hides every other hand', () => {
  const room = roomWith(1);
  room.dealer = 4;
  room.picker = 0;
  room.phase = 'call';
  room.toAct = 0;
  room.hands[0] = ['AC', '7D', '8D', '9D', 'KD', 'QD'].map(cardFromCode);
  room.hands[1] = ['AH', '7H', '8H', '9H', 'KH', '10H'].map(cardFromCode);
  room.buried = ['AS', '7C'].map(cardFromCode);

  assert.throws(() => applyAction(room, 0, { type: 'call', alone: false, ace: 'd' }), /clubs, spades, or hearts/);
  assert.throws(() => applyAction(room, 0, { type: 'call', alone: false, ace: 'c' }), /do not hold/);
  assert.throws(() => applyAction(room, 0, { type: 'call', alone: false, ace: 's' }), /do not hold/);
  assert.throws(() => applyAction(room, 0, { type: 'call', alone: false, ace: 'h' }), /suit you still have/);
  assert.equal(room.phase, 'call');
  room.hands[0] = ['AC', '7H', '8D', '9D', 'KD', 'QD'].map(cardFromCode);
  assert.equal(room.calledAce, null);
  assert.equal(room.partner, null);
  assert.equal(room.alone, false);

  applyAction(room, 0, { type: 'call', alone: false, ace: 'h' });
  assert.equal(room.phase, 'play');
  assert.equal(room.calledAce, 'h');
  assert.equal(room.alone, false);
  assert.equal(room.partner, null);
  const host = viewFor(room, 0);
  const other = viewFor(room, 1);
  assert.equal(host.myHand.length, 6);
  assert.equal(other.myHand.length, 6);
  assert.equal(host.myHand.some((card) => card.rank === 'A' && card.suit === 'h'), false);
  assert.equal(host.myHand.some((card) => card.suit === 'h' && card.rank !== 'A'), true);
  assert.equal(other.myHand.some((card) => card.rank === 'A' && card.suit === 'c'), false);

  const forced = roomWith(1);
  forced.picker = 3;
  forced.phase = 'call';
  forced.toAct = 3;
  forced.dealer = 2;
  forced.hands[3] = ['AC', 'AS', '7D', '8D', '9D', 'KD'].map(cardFromCode);
  forced.buried = ['AH', '7C'].map(cardFromCode);
  assert.throws(() => applyAction(forced, 3, { type: 'call', alone: false, ace: 'h' }), /do not hold/);
  assert.throws(() => applyAction(forced, 3, { type: 'call', alone: false, ace: 'c' }), /do not hold/);
  assert.throws(() => applyAction(forced, 3, { type: 'call', alone: false, ace: 's' }), /do not hold/);
  assert.equal(forced.partner, null);
  applyAction(forced, 3, { type: 'call', alone: true });
  assert.equal(forced.alone, true);
  assert.equal(forced.calledAce, null);
  assert.equal(forced.partner, null);

  const early = roomWith(1);
  early.dealer = 4;
  startHand(early, () => 0.2);
  assert.throws(() => applyAction(early, early.toAct, { type: 'call', alone: false, ace: 'h' }), /Wait for your turn/);
  applyAction(early, early.toAct, { type: 'bid', choice: 'pick' });
  assert.equal(early.phase, 'bury');
  assert.throws(() => applyAction(early, early.toAct, { type: 'call', alone: true }), /Wait for your turn/);
  assert.equal(early.calledAce, null);
});

test('the partner is the seat that played the called ace, after that trick is taken', () => {
  const room = roomWith(1);
  room.phase = 'play';
  room.picker = 0;
  room.calledAce = 'h';
  room.alone = false;
  room.dealer = 4;
  room.toAct = 0;
  room.buried = ['10C', 'KC'].map(cardFromCode);
  room.hands = [
    ['8H', '8C'],
    ['AH', '7H'],
    ['JD', '7S'],
    ['7D', '8D'],
    ['8S', '9S']
  ].map((codes) => codes.map(cardFromCode));

  assert.equal(viewFor(room, 1).partner, null);
  assert.equal(viewFor(room, 1).aceSeen, false);
  assert.equal(viewFor(room, 2).partner, null);
  assert.equal(viewFor(room, 0).calledAce, 'h');

  applyAction(room, 0, { type: 'play', code: '8H' });
  applyAction(room, 1, { type: 'play', code: 'AH' });
  assert.equal(room.trick.length, 2);
  assert.equal(room.aceSeen, false);
  assert.equal(room.partner, null);
  assert.equal(viewFor(room, 1).partner, null);
  assert.equal(viewFor(room, 2).partner, null);
  assert.equal(viewFor(room, 4).aceSeen, false);

  applyAction(room, 2, { type: 'play', code: 'JD' });
  applyAction(room, 3, { type: 'play', code: '7D' });
  applyAction(room, 4, { type: 'play', code: '8S' });
  assert.equal(room.phase, 'score');
  assert.equal(room.trick.length, 5);
  assert.equal(viewFor(room, 2).partner, null);
  applyAction(room, 0, { type: 'score' });
  assert.equal(room.trick.length, 0);
  assert.equal(room.aceSeen, true);
  assert.equal(room.partner, 1);
  assert.equal(viewFor(room, 2).partner, 1);
  assert.equal(viewFor(room, 0).partner, 1);
  assert.equal(room.taken[2].some((card) => card.rank === 'A' && card.suit === 'h'), true);

  assert.equal(room.toAct, 2);
  applyAction(room, 2, { type: 'play', code: '7S' });
  assert.equal(room.trick.length, 1);
  assert.equal(room.aceSeen, true);
  assert.equal(viewFor(room, 0).partner, null);
  assert.equal(viewFor(room, 1).partner, null);
  assert.equal(viewFor(room, 3).aceSeen, false);

  applyAction(room, 3, { type: 'play', code: '8D' });
  applyAction(room, 4, { type: 'play', code: '9S' });
  applyAction(room, 0, { type: 'play', code: '8C' });
  applyAction(room, 1, { type: 'play', code: '7H' });
  applyAction(room, 0, { type: 'score' });
  assert.equal(room.trick.length, 0);
  assert.equal(viewFor(room, 4).partner, 1);
  assert.deepEqual(room.handResult.makers, [0, 1]);
  assert.equal(room.handResult.makerPoints, 14);
});

test('buried cards score for the picker when the picker is alone', () => {
  const room = roomWith(1);
  room.phase = 'play';
  room.picker = 0;
  room.alone = true;
  room.calledAce = null;
  room.dealer = 4;
  room.toAct = 0;
  room.buried = ['10C', 'KC'].map(cardFromCode);
  room.hands = [
    ['9C'],
    ['7H'],
    ['JD'],
    ['7D'],
    ['8S']
  ].map((codes) => codes.map(cardFromCode));
  ['9C', '7H', 'JD', '7D', '8S'].forEach((code, seat) => {
    applyAction(room, seat, { type: 'play', code });
  });
  applyAction(room, 0, { type: 'score' });
  assert.equal(room.partner, null);
  assert.deepEqual(room.handResult.makers, [0]);
  assert.equal(room.handResult.makerPoints, 14);
});

test('a passed deal is leaster and names no ace', () => {
  const room = roomWith(1);
  room.dealer = 2;
  startHand(room, () => 0.3);
  for (let n = 0; n < 5; n += 1) {
    applyAction(room, room.toAct, { type: 'bid', choice: 'pass' });
  }
  assert.equal(room.leaster, true);
  assert.equal(room.picker, null);
  assert.equal(room.calledAce, null);
  assert.equal(room.partner, null);
  assert.equal(viewFor(room, 0).calledAce, null);
  assert.equal(viewFor(room, 1).partner, null);
});

test('a shared table will not let the partner hold back the called ace', () => {
  const room = roomWith(1);
  room.phase = 'play';
  room.picker = 0;
  room.calledAce = 's';
  room.alone = false;
  room.toAct = 0;
  room.hands = [['8S', '10S'], ['AS', '7S'], ['JD', '9S'], ['7H', '8D'], ['KS', '9H']].map((codes) => codes.map(cardFromCode));
  applyAction(room, 0, { type: 'play', code: '8S' });
  assert.throws(() => applyAction(room, 1, { type: 'play', code: '7S' }), /called ace/);
  applyAction(room, 1, { type: 'play', code: 'AS' });
  assert.equal(room.trick.length, 2);
});

test('a shared table saves both called-suit cards until that suit is led', () => {
  const room = roomWith(1);
  room.phase = 'play';
  room.picker = 0;
  room.calledAce = 's';
  room.alone = false;
  room.toAct = 0;
  const deal = () => [['8S', '9C'], ['AS', '10C'], ['JD', '9S'], ['7H', '8D'], ['KH', '9H']].map((codes) => codes.map(cardFromCode));
  room.hands = deal();
  room.trick = [{ seat: 4, card: cardFromCode('KH') }];
  assert.equal(viewFor(room, 0).calledOpen, false);
  assert.throws(() => applyAction(room, 0, { type: 'play', code: '8S' }), /Keep your last card/);
  applyAction(room, 0, { type: 'play', code: '9C' });
  assert.throws(() => applyAction(room, 1, { type: 'play', code: 'AS' }), /Save the called ace/);
  room.hands = deal();
  room.trick = [{ seat: 4, card: cardFromCode('KH') }];
  room.toAct = 0;
  room.aceSeen = true;
  room.partner = 1;
  assert.equal(viewFor(room, 0).calledOpen, true);
  applyAction(room, 0, { type: 'play', code: '8S' });
  assert.equal(room.trick.length, 2);
});

test('plays are rejected unless it is that seat and the card is legal', () => {
  const room = roomWith(1);
  room.phase = 'play';
  room.toAct = 0;
  room.hands[0] = [cardFromCode('AC'), cardFromCode('7H')];
  room.trick = [{ seat: 1, card: cardFromCode('9C') }];
  assert.throws(() => applyAction(room, 0, { type: 'play', code: '7H' }), /Follow the suit/);
  assert.equal(room.hands[0].length, 2);
  assert.equal(room.trick.length, 1);
  room.toAct = 1;
  assert.throws(() => applyAction(room, 0, { type: 'play', code: 'AC' }), /Wait for your turn/);
  room.toAct = 0;
  applyAction(room, 0, { type: 'play', code: 'AC' });
  assert.equal(room.trick.length, 2);
  assert.equal(room.hands[0].map(cardCode).join(','), '7H');
});

test('the same token reclaims a seat and a disconnect holds it for a minute', () => {
  const room = roomWith(0);
  const first = claimSeat(room, HOST);
  const again = claimSeat(room, HOST);
  assert.equal(first, 0);
  assert.equal(again, 0);
  assert.equal(claimSeat(room, FRIEND), 1);
  room.phase = 'bid';
  room.toAct = 1;
  room.hands[1] = [cardFromCode('7C'), cardFromCode('8C'), cardFromCode('9C'), cardFromCode('KS'), cardFromCode('7S'), cardFromCode('8S')];
  const now = 1_000_000;
  markDisconnected(room, 1, now);
  assert.equal(stepAi(room, now + 1000), false);
  assert.equal(room.toAct, 1);
  assert.equal(stepAi(room, now + SEAT_HOLD_MS), true);
  assert.notEqual(room.toAct, 1);
});

test('two humans and the AI play one trick, and only a seated player can score it', () => {
  const room = roomWith(2);
  room.dealer = 4;
  startHand(room, () => 0.15);
  let guard = 0;
  while (room.phase !== 'score' && room.phase !== 'done' && guard < 80) {
    guard += 1;
    const seat = room.toAct;
    if (room.phase === 'bid' && room.seatClaims[seat]) {
      applyAction(room, seat, { type: 'bid', choice: 'pass' });
      continue;
    }
    if (room.phase === 'bury' && room.seatClaims[seat]) {
      applyAction(room, seat, { type: 'bury', codes: room.hands[seat].slice(0, 2).map(cardCode) });
      continue;
    }
    if (room.phase === 'call' && room.seatClaims[seat]) {
      applyAction(room, seat, { type: 'call', alone: true });
      continue;
    }
    if (room.phase === 'play' && room.seatClaims[seat]) {
      const legal = legalPlays(room.hands[seat], room.trick[0] && room.trick[0].card);
      const before = viewFor(room, seat === 0 ? 1 : 0);
      applyAction(room, seat, { type: 'play', code: cardCode(legal[0]) });
      const after = viewFor(room, seat === 0 ? 1 : 0);
      assert.equal(after.myHand.length, before.myHand.length);
      continue;
    }
    assert.equal(stepAi(room), true);
  }
  assert.equal(room.phase, 'score');
  assert.equal(room.trick.length, 5);
  assert.equal(viewFor(room, 0).toAct, null);
  const friendView = viewFor(room, 1);
  assert.equal(friendView.trick.length, 5);
  assert.equal(friendView.myHand.length < 6, true);
  assert.equal(friendView.partner == null || friendView.aceSeen, true);
  assert.throws(() => applyAction(room, null, { type: 'score' }), /Sit down/);
  assert.equal(room.phase, 'score');
  applyAction(room, 1, { type: 'score' });
  assert.equal(room.trick.length, 0);
  assert.notEqual(room.phase, 'score');
  const scored = room.taken.reduce((sum, pile) => sum + pile.length, 0);
  assert.equal(scored, 5);
  const points = viewFor(room, 0).takenPoints.reduce((sum, n) => sum + n, 0);
  assert.equal(points > 0 || room.taken.some((pile) => pile.length), true);
});

test('the host sets how the computers play', () => {
  const room = roomWith(2);
  assert.equal(room.level, 'hard');
  assert.equal(viewFor(room, 1).level, 'hard');
  applyAction(room, 0, { type: 'level', level: 'easy' });
  assert.equal(room.level, 'easy');
  assert.equal(viewFor(room, 1).level, 'easy');
  assert.throws(() => applyAction(room, 1, { type: 'level', level: 'hard' }), /host/);
  assert.throws(() => applyAction(room, 0, { type: 'level', level: 'wild' }), /easy, medium, or hard/);
  assert.equal(room.level, 'easy');
});

const token = (n) => String(n % 10).repeat(31) + 'abcdef0123456789'[n % 16];

function nightRooms() {
  const rooms = new Map();
  return {
    rooms,
    idFromName: (name) => name,
    get: (name) => ({
      async fetch() {
        if (!rooms.has(name)) rooms.set(name, createRoom(name));
        return Response.json({ ok: true, open: openSeats(rooms.get(name)) });
      }
    })
  };
}

test('the game night link fills one table, then opens the next', async () => {
  const now = Date.parse('2027-01-08T01:30:00Z'); // Thursday, January 7, 7:30 PM in Chicago
  const tables = nightRooms();
  const seated = [];
  for (let n = 0; n < 12; n += 1) {
    const id = await findTable(tables, now);
    assert.notEqual(claimSeat(tables.rooms.get(id), token(n), '', now), null);
    seated.push(id);
  }
  assert.deepEqual([5, 5, 2], [...tables.rooms.values()].map((room) => 5 - openSeats(room, now)));
  assert.equal(seated[0], 'CARDN20270107A');
  assert.equal(seated[5], 'CARDN20270107B');
  assert.ok(nightRoomIds(now).every((id) => validRoomId(id) && validClientId(id)));
  assert.equal(nightRoomIds(Date.parse('2027-01-08T09:00:00Z'))[0], 'CARDN20270107A');
  assert.equal(nightRoomIds(Date.parse('2027-01-08T12:00:00Z'))[0], 'CARDN20270108A');
});

test('the game night link keeps its tracking tag, and still works when tables are down', async () => {
  const request = new Request('https://cashforcopper.us/sheepshead/night?via=fb-night');
  const open = await openNight({ request, env: { SHEEPSHEAD_ROOMS: nightRooms() } });
  assert.equal(open.status, 302);
  assert.match(open.headers.get('location'), /^\/sheepshead\/r\/CARDN\d{8}A\?via=fb-night$/);
  const down = await openNight({ request, env: {} });
  assert.equal(down.headers.get('location'), '/sheepshead?via=fb-night');
});

test('at game night anyone seated can deal, and an idle player does not stop the hand', () => {
  const room = createRoom('CARDN20270107A');
  let now = 1_000_000;
  claimSeat(room, HOST, '', now);
  claimSeat(room, FRIEND, '', now);
  assert.equal(viewFor(room, 1).names[1], 'Guest 2');
  assert.throws(() => applyAction(room, null, { type: 'deal' }), /Sit down/);
  applyAction(room, 1, { type: 'deal' });
  room.dealer = 4;
  room.toAct = 0;
  noteTurn(room, now);
  assert.equal(nextAiDelay(room, now), NIGHT_TURN_MS);
  assert.equal(stepAi(room, now + NIGHT_TURN_MS - 1), false);
  now += NIGHT_TURN_MS;
  assert.equal(stepAi(room, now), true);
  assert.equal(room.seatClaims[0].away, true);
  room.toAct = 0;
  room.turnAt = now;
  assert.equal(nextAiDelay(room, now), NIGHT_AWAY_MS);
  applyAction(room, 0, { type: 'level', level: 'easy' });
  assert.equal(nextAiDelay(room, now), NIGHT_TURN_MS);
});

test('a private table still waits for its players, and only its host deals', () => {
  const room = roomWith(2);
  assert.throws(() => applyAction(room, 1, { type: 'deal' }), /host deals/);
  startHand(room);
  room.toAct = 1;
  noteTurn(room, 0);
  assert.equal(nextAiDelay(room, 1e9), null);
  assert.equal(stepAi(room, 1e9), false);
});
