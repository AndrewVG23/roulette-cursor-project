// Authoritative sheepshead table. One room, five seats.
// Clients receive a public snapshot plus their own cards. The deck is shuffled here.

import {
  cardCode,
  chooseBury,
  chooseCall,
  chooseLeasterPlay,
  choosePlay,
  deal,
  failAcesHeld,
  handPoints,
  leasterWinner,
  legalPlays,
  makerResult,
  seatPayout,
  shouldPick,
  trickWinner
} from './sheepshead.js';

export const AI_DELAY_MS = 400;
export const SEAT_HOLD_MS = 60_000;
export const ROOM_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const PEOPLE = ['Randy', 'John', 'Marla', 'Tom', 'Mike', 'Jane', 'Sandy', 'Dave', 'Henry', 'Paul', 'Emma', 'Matt', 'Andrew'];
const STAKES = [1, 5, 25, 100];
const FAIL_SUITS = ['c', 's', 'h'];

export class RoomError extends Error {}

export function normalizeRoomId(id) {
  return String(id || '').trim().toUpperCase();
}

export function validRoomId(id) {
  const roomId = normalizeRoomId(id);
  if (roomId.length < 10 || roomId.length > 14) return false;
  return [...roomId].every((ch) => ROOM_ALPHABET.includes(ch));
}

export function makeRoomId() {
  const bytes = new Uint8Array(12);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && cryptoObj.getRandomValues) cryptoObj.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  let id = '';
  for (const byte of bytes) id += ROOM_ALPHABET[byte % 32];
  return id;
}

function serverRng() {
  return () => {
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj || !cryptoObj.getRandomValues) return Math.random();
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return buf[0] / 4294967296;
  };
}

function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleNames(roomId) {
  const pool = PEOPLE.slice();
  const rng = mulberry32(hashSeed(roomId));
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = pool[i];
    pool[i] = pool[j];
    pool[j] = swap;
  }
  return pool.slice(0, 5);
}

function defaultName(seat) {
  if (seat === 0) return 'Host';
  if (seat === 1) return 'Friend';
  return `Guest ${seat + 1}`;
}

function cleanName(name, seat) {
  const text = String(name || '').replace(/[^\w .'-]/g, '').trim().slice(0, 16);
  return text || defaultName(seat);
}

function cleanTheme(theme) {
  if (!theme || typeof theme !== 'object') return null;
  const orderName = typeof theme.orderName === 'string' ? theme.orderName.trim().slice(0, 80) : '';
  if (!orderName || orderName === '…') return null;
  const orderKey = theme.orderKey == null ? null : String(theme.orderKey).slice(0, 40);
  const color = typeof theme.color === 'string' ? theme.color.slice(0, 40) : '';
  return { orderKey, orderName, color };
}

function copyCard(card) {
  return { rank: card.rank, suit: card.suit };
}

function validToken(token) {
  return typeof token === 'string' && /^[0-9a-f]{32}$/.test(token);
}

function emptyHandState() {
  return {
    hands: [[], [], [], [], []],
    blind: [],
    buried: [],
    picker: null,
    partner: null,
    calledAce: null,
    alone: false,
    leaster: false,
    aceSeen: false,
    taken: [[], [], [], [], []],
    trick: [],
    toAct: null,
    handResult: null
  };
}

export function createRoom(roomId) {
  const id = normalizeRoomId(roomId);
  if (!validRoomId(id)) throw new RoomError('Bad table link.');
  return {
    roomId: id,
    dealer: 2,
    stake: 5,
    handStake: 5,
    phase: 'lobby',
    seatClaims: [null, null, null, null, null],
    names: shuffleNames(id),
    scores: [0, 0, 0, 0, 0],
    theme: null,
    ...emptyHandState()
  };
}

export function claimSeat(room, token, name, now = Date.now()) {
  if (!validToken(token)) throw new RoomError('Bad player token.');
  const existing = room.seatClaims.findIndex((claim) => claim && claim.token === token);
  if (existing >= 0) {
    room.seatClaims[existing].connected = true;
    room.seatClaims[existing].disconnectedAt = null;
    return existing;
  }
  let seat = room.seatClaims.findIndex((claim) => claim == null);
  if (seat < 0) {
    seat = room.seatClaims.findIndex((claim) => (
      claim && !claim.connected && claim.disconnectedAt != null && now - claim.disconnectedAt >= SEAT_HOLD_MS
    ));
  }
  if (seat < 0) return null;
  room.seatClaims[seat] = {
    token,
    name: cleanName(name, seat),
    connected: true,
    disconnectedAt: null
  };
  return seat;
}

export function rememberTheme(room, theme) {
  if (room.theme) return;
  const clean = cleanTheme(theme);
  if (clean) room.theme = clean;
}

export function markDisconnected(room, seat, now = Date.now()) {
  const claim = room.seatClaims[seat];
  if (!claim) return;
  claim.connected = false;
  claim.disconnectedAt = now;
}

function isLiveHuman(room, seat, now) {
  const claim = room.seatClaims[seat];
  if (!claim) return false;
  if (claim.connected) return true;
  if (claim.disconnectedAt == null) return true;
  return now - claim.disconnectedAt < SEAT_HOLD_MS;
}

export function nextAiDelay(room, now = Date.now()) {
  if (!room || room.toAct == null) return null;
  if (room.phase === 'lobby' || room.phase === 'done' || room.phase === 'score') return null;
  const claim = room.seatClaims[room.toAct];
  if (!claim) return AI_DELAY_MS;
  if (claim.connected) return null;
  const gone = now - (claim.disconnectedAt || now);
  if (gone < SEAT_HOLD_MS) return SEAT_HOLD_MS - gone;
  return AI_DELAY_MS;
}

function displayNames(room) {
  return room.names.map((aiName, seat) => {
    const claim = room.seatClaims[seat];
    return claim && claim.name ? claim.name : aiName;
  });
}

function holdsAce(cards, suit) {
  return cards.some((card) => card.rank === 'A' && card.suit === suit);
}

export function viewFor(room, seat) {
  let partner = null;
  if (room.aceSeen) partner = room.partner;
  else if (seat != null && room.calledAce && !room.alone && holdsAce(room.hands[seat], room.calledAce)) {
    partner = seat;
  }
  const mine = seat == null ? [] : room.hands[seat];
  const buried = seat != null && seat === room.picker ? room.buried : [];
  return {
    type: 'state',
    roomId: room.roomId,
    mySeat: seat == null ? null : seat,
    myHand: mine.map(copyCard),
    myBuried: buried.map(copyCard),
    names: displayNames(room),
    dealer: room.dealer,
    stake: room.stake,
    phase: room.phase,
    toAct: room.toAct,
    blindDown: room.phase === 'bid',
    picker: room.picker,
    partner,
    calledAce: room.calledAce,
    alone: room.alone,
    leaster: room.leaster,
    aceSeen: room.aceSeen,
    takenPoints: room.taken.map((pile) => handPoints(pile)),
    buriedPoints: handPoints(room.buried),
    trick: room.trick.map((play) => ({ seat: play.seat, card: copyCard(play.card) })),
    scores: room.scores.slice(),
    handResult: room.handResult,
    theme: room.theme
  };
}

function resetHand(room) {
  const fresh = emptyHandState();
  Object.assign(room, fresh);
}

export function startHand(room, rng = serverRng()) {
  if (room.phase !== 'lobby' && room.phase !== 'done') throw new RoomError('A hand is already going.');
  const dealer = room.dealer;
  resetHand(room);
  const dealt = deal(dealer, rng);
  room.dealer = dealer;
  room.hands = dealt.hands;
  room.blind = dealt.blind;
  room.handStake = room.stake;
  room.phase = 'bid';
  room.toAct = (dealer + 1) % 5;
}

function passBid(room, seat) {
  if (seat === room.dealer) {
    room.leaster = true;
    room.phase = 'play';
    room.toAct = (room.dealer + 1) % 5;
    room.picker = null;
    return;
  }
  room.toAct = (seat + 1) % 5;
}

function pickUp(room, seat) {
  room.hands[seat] = room.hands[seat].concat(room.blind);
  room.blind = [];
  room.picker = seat;
  room.phase = 'bury';
  room.toAct = seat;
  room.leaster = false;
}

function buryCards(room, seat, codes) {
  if (!Array.isArray(codes) || codes.length !== 2 || new Set(codes).size !== 2) {
    throw new RoomError('Set aside two cards.');
  }
  const handCodes = new Set(room.hands[seat].map(cardCode));
  if (!codes.every((code) => handCodes.has(code))) throw new RoomError('Set aside two cards from your hand.');
  room.buried = room.hands[seat].filter((card) => codes.includes(cardCode(card)));
  room.hands[seat] = room.hands[seat].filter((card) => !codes.includes(cardCode(card)));
  room.phase = 'call';
  room.toAct = seat;
}

function callAce(room, seat, alone, ace) {
  if (alone) {
    room.alone = true;
    room.calledAce = null;
    room.partner = null;
    room.aceSeen = false;
  } else {
    if (!FAIL_SUITS.includes(ace)) throw new RoomError('Call an ace of clubs, spades, or hearts.');
    const held = room.hands[seat].concat(room.buried);
    if (holdsAce(held, ace)) throw new RoomError('Call an ace you do not hold.');
    room.alone = false;
    room.calledAce = ace;
    room.partner = null;
    room.aceSeen = false;
  }
  room.phase = 'play';
  room.toAct = (room.dealer + 1) % 5;
}

function playCard(room, seat, code) {
  const card = room.hands[seat].find((item) => cardCode(item) === code);
  if (!card) throw new RoomError('That card is not in your hand.');
  const led = room.trick[0] && room.trick[0].card;
  const legal = legalPlays(room.hands[seat], led);
  if (!legal.some((item) => cardCode(item) === code)) throw new RoomError('Follow the suit that was led.');
  room.hands[seat] = room.hands[seat].filter((item) => cardCode(item) !== code);
  room.trick.push({ seat, card });
  if (room.calledAce && card.rank === 'A' && card.suit === room.calledAce) {
    room.partner = seat;
    room.aceSeen = true;
  }
  if (room.trick.length < 5) room.toAct = (seat + 1) % 5;
  else {
    room.toAct = null;
    room.phase = 'score';
  }
}

function resolveMakers(room) {
  let who = room.partner;
  if (who == null && room.calledAce) {
    for (let seat = 0; seat < 5; seat += 1) {
      const pile = room.taken[seat].concat(seat === room.picker ? room.buried : []);
      if (holdsAce(pile, room.calledAce)) who = seat;
    }
  }
  if (room.alone || who == null || who === room.picker) return [room.picker];
  room.partner = who;
  room.aceSeen = true;
  return [room.picker, who];
}

function finishHand(room) {
  const stake = room.handStake || room.stake;
  let handResult;
  if (room.leaster) {
    const winner = leasterWinner(room.taken);
    const payouts = [0, 0, 0, 0, 0];
    if (winner == null) handResult = { kind: 'tie', payouts };
    else {
      for (let seat = 0; seat < 5; seat += 1) payouts[seat] = seat === winner ? stake * 4 : -stake;
      handResult = {
        kind: 'leaster',
        leasterSeat: winner,
        leasterPoints: handPoints(room.taken[winner]),
        payouts
      };
    }
  } else {
    const makers = resolveMakers(room);
    const makerCards = room.taken[makers[0]].concat(room.buried);
    if (makers[1] != null) makerCards.push(...room.taken[makers[1]]);
    const makerTricks = makers.reduce((sum, seat) => sum + room.taken[seat].length, 0) / 5;
    const value = makerResult(handPoints(makerCards), makerTricks);
    const payouts = [0, 1, 2, 3, 4].map((seat) => seatPayout(seat, makers, value, stake));
    handResult = { kind: 'makers', makers, makerPoints: handPoints(makerCards), payouts };
  }
  room.handResult = handResult;
  room.scores = room.scores.map((score, seat) => score + handResult.payouts[seat]);
  room.phase = 'done';
  room.toAct = null;
  room.dealer = (room.dealer + 1) % 5;
}

function scoreTrick(room) {
  const winner = trickWinner(room.trick);
  room.taken[winner.seat].push(...room.trick.map((play) => play.card));
  room.trick = [];
  if (room.hands.some((hand) => hand.length)) {
    room.phase = 'play';
    room.toAct = winner.seat;
    return;
  }
  finishHand(room);
}

function callForSeat(room, seat) {
  const call = chooseCall(room.hands[seat]);
  if (call.alone) return call;
  const buriedAce = room.buried.some((card) => card.rank === 'A' && card.suit === call.ace);
  if (!buriedAce) return call;
  const held = new Set(failAcesHeld(room.hands[seat].concat(room.buried)));
  const open = FAIL_SUITS.filter((suit) => !held.has(suit));
  return open.length ? { alone: false, ace: open[0] } : { alone: true, ace: null };
}

export function applyAction(room, seat, action) {
  if (!action || typeof action !== 'object') throw new RoomError('Bad action.');
  if (action.type === 'theme') {
    rememberTheme(room, action.theme);
    return;
  }
  if (action.type === 'stake') {
    if (seat !== 0) throw new RoomError('The host sets the stake.');
    if (room.phase !== 'lobby' && room.phase !== 'done') return;
    const stake = Number(action.stake);
    if (!STAKES.includes(stake)) throw new RoomError('Pick a stake of 1, 5, 25, or 100.');
    room.stake = stake;
    return;
  }
  if (action.type === 'deal') {
    if (seat !== 0) throw new RoomError('The host deals.');
    if (!room.seatClaims[0]) throw new RoomError('Sit down before you deal.');
    if (room.phase !== 'lobby' && room.phase !== 'done') return;
    startHand(room);
    return;
  }
  if (action.type === 'bid') {
    if (room.phase !== 'bid' || room.toAct !== seat) throw new RoomError('Wait for your turn.');
    if (action.choice === 'pick') pickUp(room, seat);
    else if (action.choice === 'pass') passBid(room, seat);
    else throw new RoomError('Pass or pick up.');
    return;
  }
  if (action.type === 'bury') {
    if (room.phase !== 'bury' || room.toAct !== seat || seat !== room.picker) throw new RoomError('Wait for your turn.');
    buryCards(room, seat, action.codes);
    return;
  }
  if (action.type === 'call') {
    if (room.phase !== 'call' || room.toAct !== seat) throw new RoomError('Wait for your turn.');
    callAce(room, seat, Boolean(action.alone), action.ace || null);
    return;
  }
  if (action.type === 'play') {
    if (room.phase !== 'play' || room.toAct !== seat) throw new RoomError('Wait for your turn.');
    playCard(room, seat, String(action.code || ''));
    return;
  }
  if (action.type === 'score') {
    if (room.phase !== 'score') return;
    if (seat == null || !room.seatClaims[seat]) throw new RoomError('Sit down to score the trick.');
    scoreTrick(room);
    return;
  }
  throw new RoomError('Unknown action.');
}

export function stepAi(room, now = Date.now()) {
  const seat = room.toAct;
  if (seat == null) return false;
  if (room.phase === 'lobby' || room.phase === 'done' || room.phase === 'score') return false;
  if (isLiveHuman(room, seat, now)) return false;
  if (room.phase === 'bid') {
    const choice = shouldPick(room.hands[seat], seat, room.dealer) ? 'pick' : 'pass';
    applyAction(room, seat, { type: 'bid', choice });
    return true;
  }
  if (room.phase === 'bury') {
    const codes = chooseBury(room.hands[seat]).map(cardCode);
    applyAction(room, seat, { type: 'bury', codes });
    return true;
  }
  if (room.phase === 'call') {
    const call = callForSeat(room, seat);
    applyAction(room, seat, { type: 'call', alone: call.alone, ace: call.ace });
    return true;
  }
  if (room.phase === 'play') {
    const card = room.leaster
      ? chooseLeasterPlay(room.hands[seat], room.trick)
      : choosePlay(room.hands[seat], room.trick, {
        seat,
        picker: room.picker,
        partner: room.aceSeen ? room.partner : null
      });
    applyAction(room, seat, { type: 'play', code: cardCode(card) });
    return true;
  }
  return false;
}
