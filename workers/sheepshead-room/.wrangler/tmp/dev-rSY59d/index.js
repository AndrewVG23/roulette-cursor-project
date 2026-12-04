var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// .wrangler/tmp/bundle-lQOr5v/checked-fetch.js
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

// index.js
import { DurableObject } from "cloudflare:workers";

// ../../sheepshead.js
var FAIL_SUITS = ["c", "s", "h"];
var SUITS = ["c", "s", "h", "d"];
var RANKS = ["7", "8", "9", "10", "K", "A", "J", "Q"];
var TRUMP_ORDER = ["QC", "QS", "QH", "QD", "JC", "JS", "JH", "JD", "AD", "10D", "KD", "9D", "8D", "7D"];
var FAIL_POWER = { A: 6, "10": 5, K: 4, "9": 3, "8": 2, "7": 1 };
var POINT_VALUE = { A: 11, "10": 10, K: 4, Q: 3, J: 2 };
function cardCode(card) {
  return `${card.rank}${card.suit.toUpperCase()}`;
}
__name(cardCode, "cardCode");
function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  return deck;
}
__name(buildDeck, "buildDeck");
function shuffle(deck, rng = Math.random) {
  const cards = deck.slice();
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = cards[i];
    cards[i] = cards[j];
    cards[j] = swap;
  }
  return cards;
}
__name(shuffle, "shuffle");
function isTrump(card) {
  return card.rank === "Q" || card.rank === "J" || card.suit === "d";
}
__name(isTrump, "isTrump");
function suitKey(card) {
  return isTrump(card) ? "trump" : card.suit;
}
__name(suitKey, "suitKey");
function points(card) {
  return POINT_VALUE[card.rank] || 0;
}
__name(points, "points");
function power(card) {
  if (isTrump(card)) return 100 + (TRUMP_ORDER.length - TRUMP_ORDER.indexOf(cardCode(card)));
  return FAIL_POWER[card.rank] || 0;
}
__name(power, "power");
function handPoints(cards) {
  return cards.reduce((sum, card) => sum + points(card), 0);
}
__name(handPoints, "handPoints");
function deal(dealer, rng = Math.random) {
  const deck = shuffle(buildDeck(), rng);
  const hands = [[], [], [], [], []];
  let index = 0;
  const start = (dealer + 1) % 5;
  const give = /* @__PURE__ */ __name((rounds) => {
    for (let n = 0; n < rounds; n += 1) {
      for (let s = 0; s < 5; s += 1) {
        hands[(start + s) % 5].push(deck[index]);
        index += 1;
      }
    }
  }, "give");
  give(3);
  const blind = [deck[index], deck[index + 1]];
  index += 2;
  give(3);
  return { hands, blind };
}
__name(deal, "deal");
function legalPlays(hand, led) {
  if (!led) return hand.slice();
  const key = suitKey(led);
  const matching = hand.filter((card) => suitKey(card) === key);
  return matching.length ? matching : hand.slice();
}
__name(legalPlays, "legalPlays");
function trickWinner(trick) {
  const led = suitKey(trick[0].card);
  let win = 0;
  for (let i = 1; i < trick.length; i += 1) {
    const card = trick[i].card;
    const winning = trick[win].card;
    if (isTrump(card)) {
      if (!isTrump(winning) || power(card) > power(winning)) win = i;
      continue;
    }
    if (isTrump(winning)) continue;
    const follows = suitKey(card) === led;
    const winnerFollows = suitKey(winning) === led;
    if (follows && (!winnerFollows || power(card) > power(winning))) win = i;
  }
  return trick[win];
}
__name(trickWinner, "trickWinner");
function shouldPick(hand, seat, dealer) {
  const trump = hand.filter(isTrump);
  const queens = trump.filter((card) => card.rank === "Q").length;
  const codes = trump.map(cardCode);
  let strength = trump.length * 2 + queens * 2;
  if (codes.includes("QC")) strength += 3;
  if (codes.includes("QS")) strength += 2;
  let spoken = 0;
  for (let step = 1; step <= 5; step += 1) {
    if ((dealer + step) % 5 === seat) break;
    spoken += 1;
  }
  return strength >= 12 - spoken;
}
__name(shouldPick, "shouldPick");
function chooseBury(hand) {
  const buryScore = /* @__PURE__ */ __name((card) => {
    if (isTrump(card)) return 100 + power(card);
    if (card.rank === "A") return 80;
    if (card.rank === "10") return 50;
    return power(card);
  }, "buryScore");
  return hand.slice().sort((a, b) => buryScore(a) - buryScore(b)).slice(0, 2);
}
__name(chooseBury, "chooseBury");
function failAcesHeld(hand) {
  return FAIL_SUITS.filter((suit) => hand.some((card) => card.rank === "A" && card.suit === suit));
}
__name(failAcesHeld, "failAcesHeld");
function chooseCall(hand) {
  const trump = hand.filter(isTrump);
  const blackQueens = hand.filter((card) => card.rank === "Q" && (card.suit === "c" || card.suit === "s")).length;
  const missing = FAIL_SUITS.filter((suit) => !failAcesHeld(hand).includes(suit));
  if (!missing.length || trump.length >= 6 && blackQueens === 2) return { alone: true, ace: null };
  missing.sort((a, b) => {
    const length = /* @__PURE__ */ __name((suit) => hand.filter((card) => suitKey(card) === suit).length, "length");
    return length(a) - length(b);
  });
  return { alone: false, ace: missing[0] };
}
__name(chooseCall, "chooseCall");
function lowest(cards, score) {
  return cards.slice().sort((a, b) => score(a) - score(b))[0];
}
__name(lowest, "lowest");
function wouldWin(card, trick) {
  const trial = trick.concat([{ seat: -1, card }]);
  return trickWinner(trial).seat === -1;
}
__name(wouldWin, "wouldWin");
function friendWinning(winSeat, seat, ctx) {
  if (winSeat === seat) return true;
  if (ctx.partner == null) return false;
  const makers = [ctx.picker, ctx.partner];
  return makers.includes(seat) && makers.includes(winSeat);
}
__name(friendWinning, "friendWinning");
function choosePlay(hand, trick, ctx) {
  const legal = legalPlays(hand, trick[0] && trick[0].card);
  if (!trick.length) {
    const trump = legal.filter(isTrump);
    const onMakers = ctx.seat === ctx.picker || ctx.partner != null && ctx.seat === ctx.partner;
    if (onMakers && trump.length >= 2) return lowest(trump, (card) => -power(card));
    const aces = legal.filter((card) => card.rank === "A" && !isTrump(card));
    if (!onMakers && aces.length) return aces[0];
    const fail = legal.filter((card) => !isTrump(card));
    if (fail.length) return lowest(fail, (card) => power(card) + points(card));
    return lowest(legal, power);
  }
  const win = trickWinner(trick);
  const friendly = friendWinning(win.seat, ctx.seat, ctx);
  const beaters = legal.filter((card) => wouldWin(card, trick));
  const trickPoints = trick.reduce((sum, play) => sum + points(play.card), 0);
  if (!friendly && beaters.length && (trickPoints >= 8 || isTrump(trick[0].card) || ctx.seat === ctx.picker)) {
    return lowest(beaters, power);
  }
  if (friendly) {
    const ducks = legal.filter((card) => !wouldWin(card, trick));
    const pool = ducks.length ? ducks : legal;
    return lowest(pool, (card) => -(points(card) * 10 + power(card)));
  }
  const led = suitKey(trick[0].card);
  const canFollow = hand.some((card) => suitKey(card) === led);
  if (!canFollow && trickPoints >= 10) {
    const trumps = legal.filter(isTrump);
    if (trumps.length) return lowest(trumps, power);
  }
  return lowest(legal, (card) => points(card) * 10 + power(card));
}
__name(choosePlay, "choosePlay");
function chooseLeasterPlay(hand, trick) {
  const legal = legalPlays(hand, trick[0] && trick[0].card);
  if (!trick.length) return lowest(legal, (card) => points(card) * 10 + power(card));
  const ducks = legal.filter((card) => !wouldWin(card, trick));
  return lowest(ducks.length ? ducks : legal, (card) => points(card) * 10 + power(card));
}
__name(chooseLeasterPlay, "chooseLeasterPlay");
function makerResult(makerPoints, makerTricks) {
  const makersWin = makerPoints >= 61;
  const loserPoints = makersWin ? 120 - makerPoints : makerPoints;
  const loserTricks = makersWin ? 6 - makerTricks : makerTricks;
  let value = 2;
  if (loserPoints < 31) value += 1;
  if (loserTricks === 0) value += 1;
  return makersWin ? value : -value;
}
__name(makerResult, "makerResult");
function seatPayout(seat, makers, result, unit) {
  const defenders = [0, 1, 2, 3, 4].filter((other) => !makers.includes(other));
  const makersWin = result > 0;
  const winners = makersWin ? makers : defenders;
  const losers = makersWin ? defenders : makers;
  const magnitude = Math.abs(result) * unit;
  if (winners.includes(seat)) return magnitude * losers.length;
  return -magnitude * winners.length;
}
__name(seatPayout, "seatPayout");
function leasterWinner(taken) {
  const contenders = taken.map((cards, seat) => ({ seat, points: handPoints(cards), tricks: cards.length / 5 })).filter((row) => row.tricks > 0);
  if (!contenders.length) return null;
  contenders.sort((a, b) => a.points - b.points || a.seat - b.seat);
  if (contenders.length > 1 && contenders[0].points === contenders[1].points) return null;
  return contenders[0].seat;
}
__name(leasterWinner, "leasterWinner");

// ../../sheepshead-room.mjs
var AI_DELAY_MS = 400;
var SEAT_HOLD_MS = 6e4;
var ROOM_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
var PEOPLE = ["Randy", "John", "Marla", "Tom", "Mike", "Jane", "Sandy", "Dave", "Henry", "Paul", "Emma", "Matt", "Andrew"];
var STAKES = [1, 5, 25, 100];
var FAIL_SUITS2 = ["c", "s", "h"];
var RoomError = class extends Error {
  static {
    __name(this, "RoomError");
  }
};
function normalizeRoomId(id) {
  return String(id || "").trim().toUpperCase();
}
__name(normalizeRoomId, "normalizeRoomId");
function validRoomId(id) {
  const roomId = normalizeRoomId(id);
  if (roomId.length < 10 || roomId.length > 14) return false;
  return [...roomId].every((ch) => ROOM_ALPHABET.includes(ch));
}
__name(validRoomId, "validRoomId");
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
function serverRng() {
  return () => {
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj || !cryptoObj.getRandomValues) return Math.random();
    const buf = new Uint32Array(1);
    cryptoObj.getRandomValues(buf);
    return buf[0] / 4294967296;
  };
}
__name(serverRng, "serverRng");
function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
__name(hashSeed, "hashSeed");
function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 1831565813 | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
__name(mulberry32, "mulberry32");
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
__name(shuffleNames, "shuffleNames");
function defaultName(seat) {
  if (seat === 0) return "Host";
  if (seat === 1) return "Friend";
  return `Guest ${seat + 1}`;
}
__name(defaultName, "defaultName");
function cleanName(name, seat) {
  const text = String(name || "").replace(/[^\w .'-]/g, "").trim().slice(0, 16);
  return text || defaultName(seat);
}
__name(cleanName, "cleanName");
function cleanTheme(theme) {
  if (!theme || typeof theme !== "object") return null;
  const orderName = typeof theme.orderName === "string" ? theme.orderName.trim().slice(0, 80) : "";
  if (!orderName || orderName === "\u2026") return null;
  const orderKey = theme.orderKey == null ? null : String(theme.orderKey).slice(0, 40);
  const color = typeof theme.color === "string" ? theme.color.slice(0, 40) : "";
  return { orderKey, orderName, color };
}
__name(cleanTheme, "cleanTheme");
function copyCard(card) {
  return { rank: card.rank, suit: card.suit };
}
__name(copyCard, "copyCard");
function validToken(token) {
  return typeof token === "string" && /^[0-9a-f]{32}$/.test(token);
}
__name(validToken, "validToken");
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
__name(emptyHandState, "emptyHandState");
function createRoom(roomId) {
  const id = normalizeRoomId(roomId);
  if (!validRoomId(id)) throw new RoomError("Bad table link.");
  return {
    roomId: id,
    dealer: 2,
    stake: 5,
    handStake: 5,
    phase: "lobby",
    seatClaims: [null, null, null, null, null],
    names: shuffleNames(id),
    scores: [0, 0, 0, 0, 0],
    theme: null,
    ...emptyHandState()
  };
}
__name(createRoom, "createRoom");
function claimSeat(room, token, name, now = Date.now()) {
  if (!validToken(token)) throw new RoomError("Bad player token.");
  const existing = room.seatClaims.findIndex((claim) => claim && claim.token === token);
  if (existing >= 0) {
    room.seatClaims[existing].connected = true;
    room.seatClaims[existing].disconnectedAt = null;
    return existing;
  }
  let seat = room.seatClaims.findIndex((claim) => claim == null);
  if (seat < 0) {
    seat = room.seatClaims.findIndex((claim) => claim && !claim.connected && claim.disconnectedAt != null && now - claim.disconnectedAt >= SEAT_HOLD_MS);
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
__name(claimSeat, "claimSeat");
function rememberTheme(room, theme) {
  if (room.theme) return;
  const clean = cleanTheme(theme);
  if (clean) room.theme = clean;
}
__name(rememberTheme, "rememberTheme");
function markDisconnected(room, seat, now = Date.now()) {
  const claim = room.seatClaims[seat];
  if (!claim) return;
  claim.connected = false;
  claim.disconnectedAt = now;
}
__name(markDisconnected, "markDisconnected");
function isLiveHuman(room, seat, now) {
  const claim = room.seatClaims[seat];
  if (!claim) return false;
  if (claim.connected) return true;
  if (claim.disconnectedAt == null) return true;
  return now - claim.disconnectedAt < SEAT_HOLD_MS;
}
__name(isLiveHuman, "isLiveHuman");
function nextAiDelay(room, now = Date.now()) {
  if (!room || room.toAct == null) return null;
  if (room.phase === "lobby" || room.phase === "done" || room.phase === "score") return null;
  const claim = room.seatClaims[room.toAct];
  if (!claim) return AI_DELAY_MS;
  if (claim.connected) return null;
  const gone = now - (claim.disconnectedAt || now);
  if (gone < SEAT_HOLD_MS) return SEAT_HOLD_MS - gone;
  return AI_DELAY_MS;
}
__name(nextAiDelay, "nextAiDelay");
function displayNames(room) {
  return room.names.map((aiName, seat) => {
    const claim = room.seatClaims[seat];
    return claim && claim.name ? claim.name : aiName;
  });
}
__name(displayNames, "displayNames");
function holdsAce(cards, suit) {
  return cards.some((card) => card.rank === "A" && card.suit === suit);
}
__name(holdsAce, "holdsAce");
function viewFor(room, seat) {
  let partner = null;
  if (room.aceSeen) partner = room.partner;
  else if (seat != null && room.calledAce && !room.alone && holdsAce(room.hands[seat], room.calledAce)) {
    partner = seat;
  }
  const mine = seat == null ? [] : room.hands[seat];
  const buried = seat != null && seat === room.picker ? room.buried : [];
  return {
    type: "state",
    roomId: room.roomId,
    mySeat: seat == null ? null : seat,
    myHand: mine.map(copyCard),
    myBuried: buried.map(copyCard),
    names: displayNames(room),
    dealer: room.dealer,
    stake: room.stake,
    phase: room.phase,
    toAct: room.toAct,
    blindDown: room.phase === "bid",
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
__name(viewFor, "viewFor");
function resetHand(room) {
  const fresh = emptyHandState();
  Object.assign(room, fresh);
}
__name(resetHand, "resetHand");
function startHand(room, rng = serverRng()) {
  if (room.phase !== "lobby" && room.phase !== "done") throw new RoomError("A hand is already going.");
  const dealer = room.dealer;
  resetHand(room);
  const dealt = deal(dealer, rng);
  room.dealer = dealer;
  room.hands = dealt.hands;
  room.blind = dealt.blind;
  room.handStake = room.stake;
  room.phase = "bid";
  room.toAct = (dealer + 1) % 5;
}
__name(startHand, "startHand");
function passBid(room, seat) {
  if (seat === room.dealer) {
    room.leaster = true;
    room.phase = "play";
    room.toAct = (room.dealer + 1) % 5;
    room.picker = null;
    return;
  }
  room.toAct = (seat + 1) % 5;
}
__name(passBid, "passBid");
function pickUp(room, seat) {
  room.hands[seat] = room.hands[seat].concat(room.blind);
  room.blind = [];
  room.picker = seat;
  room.phase = "bury";
  room.toAct = seat;
  room.leaster = false;
}
__name(pickUp, "pickUp");
function buryCards(room, seat, codes) {
  if (!Array.isArray(codes) || codes.length !== 2 || new Set(codes).size !== 2) {
    throw new RoomError("Set aside two cards.");
  }
  const handCodes = new Set(room.hands[seat].map(cardCode));
  if (!codes.every((code) => handCodes.has(code))) throw new RoomError("Set aside two cards from your hand.");
  room.buried = room.hands[seat].filter((card) => codes.includes(cardCode(card)));
  room.hands[seat] = room.hands[seat].filter((card) => !codes.includes(cardCode(card)));
  room.phase = "call";
  room.toAct = seat;
}
__name(buryCards, "buryCards");
function callAce(room, seat, alone, ace) {
  if (alone) {
    room.alone = true;
    room.calledAce = null;
    room.partner = null;
    room.aceSeen = false;
  } else {
    if (!FAIL_SUITS2.includes(ace)) throw new RoomError("Call an ace of clubs, spades, or hearts.");
    const held = room.hands[seat].concat(room.buried);
    if (holdsAce(held, ace)) throw new RoomError("Call an ace you do not hold.");
    room.alone = false;
    room.calledAce = ace;
    room.partner = null;
    room.aceSeen = false;
  }
  room.phase = "play";
  room.toAct = (room.dealer + 1) % 5;
}
__name(callAce, "callAce");
function playCard(room, seat, code) {
  const card = room.hands[seat].find((item) => cardCode(item) === code);
  if (!card) throw new RoomError("That card is not in your hand.");
  const led = room.trick[0] && room.trick[0].card;
  const legal = legalPlays(room.hands[seat], led);
  if (!legal.some((item) => cardCode(item) === code)) throw new RoomError("Follow the suit that was led.");
  room.hands[seat] = room.hands[seat].filter((item) => cardCode(item) !== code);
  room.trick.push({ seat, card });
  if (room.calledAce && card.rank === "A" && card.suit === room.calledAce) {
    room.partner = seat;
    room.aceSeen = true;
  }
  if (room.trick.length < 5) room.toAct = (seat + 1) % 5;
  else {
    room.toAct = null;
    room.phase = "score";
  }
}
__name(playCard, "playCard");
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
__name(resolveMakers, "resolveMakers");
function finishHand(room) {
  const stake = room.handStake || room.stake;
  let handResult;
  if (room.leaster) {
    const winner = leasterWinner(room.taken);
    const payouts = [0, 0, 0, 0, 0];
    if (winner == null) handResult = { kind: "tie", payouts };
    else {
      for (let seat = 0; seat < 5; seat += 1) payouts[seat] = seat === winner ? stake * 4 : -stake;
      handResult = {
        kind: "leaster",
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
    handResult = { kind: "makers", makers, makerPoints: handPoints(makerCards), payouts };
  }
  room.handResult = handResult;
  room.scores = room.scores.map((score, seat) => score + handResult.payouts[seat]);
  room.phase = "done";
  room.toAct = null;
  room.dealer = (room.dealer + 1) % 5;
}
__name(finishHand, "finishHand");
function scoreTrick(room) {
  const winner = trickWinner(room.trick);
  room.taken[winner.seat].push(...room.trick.map((play) => play.card));
  room.trick = [];
  if (room.hands.some((hand) => hand.length)) {
    room.phase = "play";
    room.toAct = winner.seat;
    return;
  }
  finishHand(room);
}
__name(scoreTrick, "scoreTrick");
function callForSeat(room, seat) {
  const call = chooseCall(room.hands[seat]);
  if (call.alone) return call;
  const buriedAce = room.buried.some((card) => card.rank === "A" && card.suit === call.ace);
  if (!buriedAce) return call;
  const held = new Set(failAcesHeld(room.hands[seat].concat(room.buried)));
  const open = FAIL_SUITS2.filter((suit) => !held.has(suit));
  return open.length ? { alone: false, ace: open[0] } : { alone: true, ace: null };
}
__name(callForSeat, "callForSeat");
function applyAction(room, seat, action) {
  if (!action || typeof action !== "object") throw new RoomError("Bad action.");
  if (action.type === "theme") {
    rememberTheme(room, action.theme);
    return;
  }
  if (action.type === "stake") {
    if (seat !== 0) throw new RoomError("The host sets the stake.");
    if (room.phase !== "lobby" && room.phase !== "done") return;
    const stake = Number(action.stake);
    if (!STAKES.includes(stake)) throw new RoomError("Pick a stake of 1, 5, 25, or 100.");
    room.stake = stake;
    return;
  }
  if (action.type === "deal") {
    if (seat !== 0) throw new RoomError("The host deals.");
    if (!room.seatClaims[0]) throw new RoomError("Sit down before you deal.");
    if (room.phase !== "lobby" && room.phase !== "done") return;
    startHand(room);
    return;
  }
  if (action.type === "bid") {
    if (room.phase !== "bid" || room.toAct !== seat) throw new RoomError("Wait for your turn.");
    if (action.choice === "pick") pickUp(room, seat);
    else if (action.choice === "pass") passBid(room, seat);
    else throw new RoomError("Pass or pick up.");
    return;
  }
  if (action.type === "bury") {
    if (room.phase !== "bury" || room.toAct !== seat || seat !== room.picker) throw new RoomError("Wait for your turn.");
    buryCards(room, seat, action.codes);
    return;
  }
  if (action.type === "call") {
    if (room.phase !== "call" || room.toAct !== seat) throw new RoomError("Wait for your turn.");
    callAce(room, seat, Boolean(action.alone), action.ace || null);
    return;
  }
  if (action.type === "play") {
    if (room.phase !== "play" || room.toAct !== seat) throw new RoomError("Wait for your turn.");
    playCard(room, seat, String(action.code || ""));
    return;
  }
  if (action.type === "score") {
    if (room.phase !== "score") return;
    if (seat == null || !room.seatClaims[seat]) throw new RoomError("Sit down to score the trick.");
    scoreTrick(room);
    return;
  }
  throw new RoomError("Unknown action.");
}
__name(applyAction, "applyAction");
function stepAi(room, now = Date.now()) {
  const seat = room.toAct;
  if (seat == null) return false;
  if (room.phase === "lobby" || room.phase === "done" || room.phase === "score") return false;
  if (isLiveHuman(room, seat, now)) return false;
  if (room.phase === "bid") {
    const choice = shouldPick(room.hands[seat], seat, room.dealer) ? "pick" : "pass";
    applyAction(room, seat, { type: "bid", choice });
    return true;
  }
  if (room.phase === "bury") {
    const codes = chooseBury(room.hands[seat]).map(cardCode);
    applyAction(room, seat, { type: "bury", codes });
    return true;
  }
  if (room.phase === "call") {
    const call = callForSeat(room, seat);
    applyAction(room, seat, { type: "call", alone: call.alone, ace: call.ace });
    return true;
  }
  if (room.phase === "play") {
    const card = room.leaster ? chooseLeasterPlay(room.hands[seat], room.trick) : choosePlay(room.hands[seat], room.trick, {
      seat,
      picker: room.picker,
      partner: room.aceSeen ? room.partner : null
    });
    applyAction(room, seat, { type: "play", code: cardCode(card) });
    return true;
  }
  return false;
}
__name(stepAi, "stepAi");

// index.js
function roomIdFromRequest(request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("roomId");
  if (query) return normalizeRoomId(query);
  const parts = url.pathname.split("/").filter(Boolean);
  return normalizeRoomId(parts[parts.length - 1] || "");
}
__name(roomIdFromRequest, "roomIdFromRequest");
function send(ws, message) {
  try {
    ws.send(JSON.stringify(message));
  } catch (_) {
  }
}
__name(send, "send");
var SheepsheadRoom = class extends DurableObject {
  static {
    __name(this, "SheepsheadRoom");
  }
  constructor(ctx, env) {
    super(ctx, env);
    this.room = null;
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get("room") || null;
    });
  }
  async persist() {
    if (this.room) await this.ctx.storage.put("room", this.room);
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
    if (!this.room) return new Response("Bad table", { status: 400 });
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ ok: true, roomId: this.room.roomId }, {
        headers: { "cache-control": "no-store" }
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
      send(ws, { type: "error", message: "Bad message." });
      return;
    }
    if (!message || typeof message !== "object") return;
    try {
      if (message.type === "join") {
        const seat = claimSeat(this.room, message.token, message.name, Date.now());
        rememberTheme(this.room, message.theme);
        ws.serializeAttachment({ token: message.token, seat });
        await this.persist();
        this.broadcast();
        if (seat == null) send(ws, { type: "error", message: "The table is full." });
        await this.schedule();
        return;
      }
      const attached = ws.deserializeAttachment() || {};
      if (attached.token == null) {
        send(ws, { type: "error", message: "Join the table first." });
        return;
      }
      applyAction(this.room, attached.seat == null ? null : attached.seat, message);
      await this.persist();
      this.broadcast();
      await this.schedule();
    } catch (err) {
      const text = err instanceof RoomError ? err.message : "That play was not allowed.";
      send(ws, { type: "error", message: text });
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
      if (!this.room) this.room = await this.ctx.storage.get("room") || null;
      if (!this.room) return;
      if (stepAi(this.room, Date.now())) {
        await this.persist();
        this.broadcast();
      }
    } finally {
      if (this.room) await this.schedule();
    }
  }
};
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const namespace = env.SHEEPSHEAD_ROOMS;
    if (!namespace) return Response.json({ error: "offline" }, { status: 503 });
    if (url.pathname === "/sheepshead/rooms" && request.method === "POST") {
      const roomId = makeRoomId();
      const stub = namespace.get(namespace.idFromName(roomId));
      const init = await stub.fetch(new Request(`https://sheepshead.internal/init?roomId=${roomId}`, { method: "POST" }));
      if (!init.ok) return Response.json({ error: "offline" }, { status: 503 });
      return Response.json({
        roomId,
        joinUrl: `${url.origin}/sheepshead/r/${roomId}`
      }, { headers: { "cache-control": "no-store" } });
    }
    const match = url.pathname.match(/^\/sheepshead\/ws\/([^/]+)$/);
    if (match && request.headers.get("Upgrade") === "websocket") {
      const roomId = normalizeRoomId(decodeURIComponent(match[1]));
      if (!validRoomId(roomId)) return new Response("Not found", { status: 404 });
      const stub = namespace.get(namespace.idFromName(roomId));
      return stub.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
};

// ../../node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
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

// ../../node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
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

// .wrangler/tmp/bundle-lQOr5v/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = index_default;

// ../../node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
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
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-lQOr5v/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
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
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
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
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  SheepsheadRoom,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
