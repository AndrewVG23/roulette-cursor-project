// Where the picking odds on /sheepshead-rules come from.
// Deals hands with the game's own rules, lets the Hard computer play every seat,
// and counts how often the picking side reaches 61. One change: the picker sets
// cards aside the way a person would, keeping a suit so an ace can be called. Run: node scripts/sheepshead-odds.mjs [hands]

import * as S from '../sheepshead.js';

export function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const worth = (card) => {
  if (S.isTrump(card)) return 100 + S.power(card);
  if (card.rank === 'A') return 80;
  return (card.rank === '10' ? 40 : S.points(card)) + S.power(card);
};

// Empty a suit if possible and spend the least, but stay able to call an ace.
export function buryAndCall(hand) {
  let best = null;
  for (let i = 0; i < hand.length; i += 1) {
    for (let j = i + 1; j < hand.length; j += 1) {
      const pair = [hand[i], hand[j]];
      const rest = hand.filter((card) => !pair.includes(card));
      if (!S.callableAces(rest, pair).length) continue;
      const emptied = S.FAIL_SUITS.filter((suit) => pair.some((card) => S.suitKey(card) === suit) && !rest.some((card) => S.suitKey(card) === suit)).length;
      const score = worth(pair[0]) + worth(pair[1]) - emptied * 30;
      if (!best || score < best.score) best = { score, pair };
    }
  }
  return best ? best.pair : S.chooseBury(hand, 'hard');
}

// Plays one hand with `picker` taking the two face-down cards.
export function playHand(dealt, blind, dealer, picker) {
  const hands = dealt.map((hand) => hand.slice());
  hands[picker] = hands[picker].concat(blind);
  const buried = buryAndCall(hands[picker]);
  hands[picker] = hands[picker].filter((card) => !buried.includes(card));
  const call = S.chooseCall(hands[picker], buried, 'hard');
  const isCalled = (card) => card.rank === 'A' && card.suit === call.ace;
  const holder = call.alone ? picker : hands.findIndex((hand) => hand.some(isCalled));
  let seat = (dealer + 1) % 5;
  let partner = null;
  let points = S.handPoints(buried);
  for (let n = 0; n < 6; n += 1) {
    const trick = [];
    for (let i = 0; i < 5; i += 1) {
      const card = S.choosePlay(hands[seat], trick, { seat, picker, partner, calledAce: call.ace, level: 'hard' });
      hands[seat] = hands[seat].filter((item) => item !== card);
      trick.push({ seat, card });
      if (isCalled(card)) partner = seat;
      seat = (seat + 1) % 5;
    }
    seat = S.trickWinner(trick).seat;
    if (seat === picker || seat === holder) points += S.handPoints(trick.map((play) => play.card));
  }
  return { points, alone: call.alone };
}

export function study(count, seed = 61) {
  const rng = seeded(seed);
  const byTrump = Array.from({ length: 7 }, () => ({ hands: 0, wins: 0 }));
  const table = { hands: 0, leasters: 0, picked: 0, wins: 0, alone: 0, aloneWins: 0, points: 0 };
  for (let n = 0; n < count; n += 1) {
    const dealer = n % 5;
    const { hands, blind } = S.deal(dealer, rng);
    // 1. Seat 0 picks no matter what, sorted by the trump it was dealt.
    const row = byTrump[hands[0].filter(S.isTrump).length];
    row.hands += 1;
    if (playHand(hands, blind, dealer, 0).points >= 61) row.wins += 1;
    // 2. A normal table: the first seat with a good enough hand picks.
    table.hands += 1;
    const picker = [1, 2, 3, 4, 5].map((step) => (dealer + step) % 5).find((seat) => S.shouldPick(hands[seat], seat, dealer, 'hard'));
    if (picker == null) { table.leasters += 1; continue; }
    const { points, alone } = playHand(hands, blind, dealer, picker);
    table.picked += 1;
    table.points += points;
    if (points >= 61) table.wins += 1;
    if (alone) { table.alone += 1; if (points >= 61) table.aloneWins += 1; }
  }
  return { byTrump, table };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const count = Number(process.argv[2]) || 500000;
  const { byTrump, table } = study(count);
  const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)}%` : '-');
  byTrump.forEach((row, n) => console.log(`${n} trump: dealt ${pct(row.hands, count)}, wins ${pct(row.wins, row.hands)} of ${row.hands}`));
  console.log('nobody picks', pct(table.leasters, table.hands), '| picker side wins', pct(table.wins, table.picked), '| average points', (table.points / table.picked).toFixed(1), '| alone', pct(table.alone, table.picked), 'wins', pct(table.aloneWins, table.alone));
}
