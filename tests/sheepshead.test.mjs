import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeck,
  cardCode,
  cardFromCode,
  chooseBury,
  chooseCall,
  chooseLeasterPlay,
  choosePlay,
  deal,
  legalCall,
  handPoints,
  isTrump,
  legalPlays,
  leasterWinner,
  makerResult,
  payoffSentence,
  points,
  seatPayout,
  shouldPick,
  trickWinner
} from '../sheepshead.js';

const c = cardFromCode;

test('the deck holds 120 points and diamonds are trump', () => {
  const deck = buildDeck();
  assert.equal(deck.length, 32);
  assert.equal(handPoints(deck), 120);
  assert.equal(isTrump(c('AD')), true);
  assert.equal(isTrump(c('AC')), false);
  assert.equal(isTrump(c('JC')), true);
});

test('tens beat kings, and a jack beats a diamond ace', () => {
  const fail = trickWinner([
    { seat: 0, card: c('KC') },
    { seat: 1, card: c('10C') },
    { seat: 2, card: c('7C') }
  ]);
  assert.equal(fail.seat, 1);

  const trump = trickWinner([
    { seat: 0, card: c('AD') },
    { seat: 1, card: c('JD') },
    { seat: 2, card: c('7H') }
  ]);
  assert.equal(trump.seat, 1);

  const queen = trickWinner([
    { seat: 0, card: c('JC') },
    { seat: 1, card: c('QC') }
  ]);
  assert.equal(queen.seat, 1);
});

test('a fail lead must be followed with that fail suit', () => {
  const hand = [c('AC'), c('JC'), c('7H')];
  const legal = legalPlays(hand, c('9C')).map(cardCode);
  assert.deepEqual(legal, ['AC']);
});

test('sixty-one makes it and a missed schneider costs more', () => {
  assert.equal(makerResult(61, 3), 2);
  assert.equal(makerResult(90, 4), 3);
  assert.equal(makerResult(120, 6), 4);
  assert.equal(makerResult(60, 3), -2);
  assert.equal(makerResult(30, 2), -3);
  assert.equal(makerResult(20, 0), -4);
  assert.equal(points(c('AC')), 11);
});

test('a partner game pays each loser to each winner', () => {
  assert.equal(seatPayout(0, [0, 2], 2, 5), 30);
  assert.equal(seatPayout(1, [0, 2], 2, 5), -20);
  assert.equal(seatPayout(0, [0], 2, 5), 40);
});

test('an alone winner is named once, and a shared win still says each', () => {
  assert.equal(seatPayout(0, [0], 3, 5), 60);
  assert.equal(seatPayout(1, [0], 3, 5), -15);
  assert.equal(
    payoffSentence('Andrew', 1, '$60', 'Paul, Jane, Bea, and Dana', 4, '$15'),
    'Andrew wins $60. Paul, Jane, Bea, and Dana lose $15 each.'
  );
  assert.equal(
    payoffSentence('Jane and Paul', 2, '$30', 'Andrew, Bea, and Dana', 3, '$20'),
    'Jane and Paul win $30 each. Andrew, Bea, and Dana lose $20 each.'
  );
  assert.equal(
    payoffSentence('Paul, Jane, Bea, and Dana', 4, '$15', 'Andrew', 1, '$60'),
    'Paul, Jane, Bea, and Dana win $15 each. Andrew loses $60.'
  );
});

test('a rich late hand picks and a called ace is one you do not hold', () => {
  const rich = [c('QC'), c('QS'), c('AD'), c('10D'), c('7C'), c('8S')];
  assert.equal(shouldPick(rich, 4, 3), true);
  const called = chooseCall([c('AC'), c('7S'), c('8H'), c('9C'), c('KD'), c('7D')]);
  assert.equal(called.alone, false);
  assert.notEqual(called.ace, 'c');
});

test('only a fail ace outside the hand and the bury can be called', () => {
  const hand = [c('AC'), c('7S'), c('8H'), c('9C'), c('KD'), c('7D')];
  const buriedSpade = chooseCall(hand, [c('AS'), c('9S')]);
  assert.equal(buriedSpade.alone, false);
  assert.equal(buriedSpade.ace, 'h');

  const buriedHeart = chooseCall(
    [c('7C'), c('8C'), c('7S'), c('8S'), c('7D'), c('8D')],
    [c('AH'), c('9C')]
  );
  assert.equal(buriedHeart.alone, false);
  assert.notEqual(buriedHeart.ace, 'h');
  assert.equal(buriedHeart.ace, 'c');

  const diamond = chooseCall(
    [c('7C'), c('8S'), c('9H'), c('7D'), c('8D'), c('9D')],
    [c('AD'), c('10D')]
  );
  assert.equal(diamond.alone, false);
  assert.equal(diamond.ace === 'c' || diamond.ace === 's' || diamond.ace === 'h', true);
  assert.notEqual(diamond.ace, 'd');

  const forced = chooseCall(
    [c('AC'), c('AS'), c('7D'), c('8D'), c('9D'), c('KD')],
    [c('AH'), c('7C')]
  );
  assert.deepEqual(forced, { alone: true, ace: null });
  assert.deepEqual(chooseCall([c('AC'), c('AS'), c('AH'), c('7D'), c('8D'), c('9D')]), { alone: true, ace: null });
  assert.equal(legalCall(hand, [c('AS'), c('9S')], false, 'c'), null);
  assert.equal(legalCall(hand, [c('AS'), c('9S')], false, 's'), null);
  assert.equal(legalCall(hand, [c('AS'), c('9S')], false, 'd'), null);
  assert.deepEqual(legalCall(hand, [c('AS'), c('9S')], false, 'h'), { alone: false, ace: 'h' });
  assert.deepEqual(legalCall(hand, [c('AC'), c('AS'), c('AH')], true, 'h'), { alone: true, ace: null });
});

test('the picker calls a suit they still hold and keeps one card of it', () => {
  const hand = [c('9S'), c('KS'), c('AD'), c('10D'), c('KD'), c('7D')];
  assert.deepEqual(chooseCall(hand), { alone: false, ace: 's' });
  assert.equal(legalCall(hand, [], false, 'c'), null);
  assert.equal(legalCall(hand, [], false, 'h'), null);
  assert.deepEqual(chooseCall([c('7D'), c('8D'), c('9D'), c('KD'), c('10D'), c('AD')]), { alone: true, ace: null });

  const picker = [c('7C'), c('8S'), c('QC'), c('7D')];
  assert.equal(legalPlays(picker, null, 'c').map(cardCode).includes('7C'), true);
  assert.equal(legalPlays(picker, c('9H'), 'c').map(cardCode).includes('7C'), false);
  assert.deepEqual(legalPlays(picker, c('9C'), 'c').map(cardCode), ['7C']);
});

test('the partner must play the called ace the first time that suit is led', () => {
  const hand = [c('AS'), c('7S'), c('QC'), c('9H')];
  assert.deepEqual(legalPlays(hand, c('KS'), null, 's').map(cardCode), ['AS']);
  assert.deepEqual(legalPlays(hand, null, null, 's').map(cardCode).sort(), ['9H', 'AS', 'QC']);
  assert.deepEqual(legalPlays(hand, c('QS'), null, 's').map(cardCode), ['QC']);
  assert.deepEqual(legalPlays([c('8S'), c('7S')], c('KS'), null, 's').map(cardCode).sort(), ['7S', '8S']);
  for (const level of ['easy', 'medium', 'hard']) {
    const ctx = { seat: 1, picker: 0, partner: null, calledAce: 's', level };
    for (const trick of [
      [{ seat: 0, card: c('8S') }],
      [{ seat: 4, card: c('10S') }, { seat: 0, card: c('KS') }],
      [{ seat: 3, card: c('9S') }, { seat: 4, card: c('JD') }, { seat: 0, card: c('8S') }]
    ]) assert.equal(cardCode(choosePlay(hand, trick, ctx)), 'AS', level);
  }
});

test('the called ace is saved until its suit is led, unless it is the last card', () => {
  const hand = [c('AS'), c('7S'), c('9C')];
  assert.deepEqual(legalPlays(hand, c('KH'), null, 's').map(cardCode).sort(), ['7S', '9C']);
  assert.deepEqual(legalPlays(hand, c('QC'), null, 's').map(cardCode).sort(), ['7S', '9C']);
  assert.deepEqual(legalPlays([c('AS')], c('KH'), null, 's').map(cardCode), ['AS']);
  const trick = [{ seat: 0, card: c('QC') }];
  for (const level of ['easy', 'medium', 'hard']) {
    assert.notEqual(cardCode(choosePlay(hand, trick, { seat: 1, picker: 0, partner: null, calledAce: 's', level })), 'AS');
  }
});

test('the picker is free to throw the kept card once the called ace is out', () => {
  const hand = [c('7S'), c('10C')];
  const trick = [{ seat: 3, card: c('KH') }];
  for (const level of ['easy', 'medium', 'hard']) {
    const ctx = { seat: 0, picker: 0, calledAce: 's', level };
    assert.equal(cardCode(choosePlay(hand, trick, { ...ctx, partner: null })), '10C');
    assert.equal(cardCode(choosePlay(hand, trick, { ...ctx, partner: 1 })), '7S');
  }
});

test('an ace nobody called follows the ordinary follow-suit rule', () => {
  const hand = [c('AH'), c('KH'), c('QC'), c('7D')];
  assert.deepEqual(legalPlays(hand, c('9H')).map(cardCode).sort(), ['AH', 'KH']);
  assert.deepEqual(legalPlays(hand, c('JD')).map(cardCode).sort(), ['7D', 'QC']);
  assert.equal(legalPlays(hand).some((card) => card.rank === 'A' && card.suit === 'h'), true);
  assert.equal(isTrump(c('AD')), true);
  assert.equal(isTrump(c('QC')), true);
  assert.equal(isTrump(c('JH')), true);
  assert.equal(isTrump(c('AH')), false);
});

test('a deal is six cards and two in the blind', () => {
  const dealt = deal(0, () => 0.25);
  assert.equal(dealt.blind.length, 2);
  assert.ok(dealt.hands.every((hand) => hand.length === 6));
  const codes = new Set(dealt.hands.flat().concat(dealt.blind).map((card) => `${card.rank}${card.suit}`));
  assert.equal(codes.size, 32);
});

test('the partner leads trump while the called ace is still hidden', () => {
  const hand = [c('AH'), c('8C'), c('JD'), c('7S'), c('9S'), c('KH')];
  const hidden = { seat: 1, picker: 0, partner: null, calledAce: 'h' };
  assert.equal(cardCode(choosePlay(hand, [], hidden)), 'JD');

  const shown = { seat: 1, picker: 0, partner: 1, calledAce: 'h' };
  assert.equal(cardCode(choosePlay([c('8C'), c('JD'), c('7S'), c('9S')], [], shown)), 'JD');
  assert.equal(cardCode(choosePlay([c('AH'), c('QC'), c('JD')], [], hidden)), 'QC');
});

test('a defender still leads a fail ace, and the picker leads a single trump', () => {
  const defender = { seat: 3, picker: 0, partner: null, calledAce: 'h' };
  assert.equal(cardCode(choosePlay([c('AC'), c('8C'), c('7S')], [], defender)), 'AC');
  const picker = { seat: 0, picker: 0, partner: null, calledAce: 'h' };
  assert.equal(cardCode(choosePlay([c('JD'), c('7C'), c('8S')], [], picker)), 'JD');
});

test('the partner leads the called ace after the trump is gone', () => {
  const partner = { seat: 1, picker: 0, partner: 1, calledAce: 'h' };
  assert.equal(cardCode(choosePlay([c('AH'), c('8C'), c('7S')], [], partner)), 'AH');
});

test('the picker does not trump the called ace once it is on the table', () => {
  const trick = [{ seat: 1, card: c('AH') }];
  const picker = { seat: 0, picker: 0, partner: null, calledAce: 'h' };
  assert.equal(isTrump(choosePlay([c('JD'), c('7C'), c('9S')], trick, picker)), false);
});

test('the ace is played ahead of its ten, and a loose ten stays in hand', () => {
  const picker = { seat: 0, picker: 0, partner: 1, calledAce: 'h' };
  const clubs = [{ seat: 2, card: c('7C') }];
  assert.equal(cardCode(choosePlay([c('AC'), c('10C'), c('7H')], clubs, picker)), 'AC');

  const hearts = [{ seat: 1, card: c('QC') }];
  const held = choosePlay([c('10S'), c('7C'), c('8H')], hearts, { seat: 3, picker: 0, partner: 1, calledAce: 'h' });
  assert.notEqual(cardCode(held), '10S');
});

test('easy leads the called ace, and medium waits for two trump', () => {
  const hand = [c('AH'), c('JD'), c('8C'), c('7S')];
  const hidden = { seat: 1, picker: 0, partner: null, calledAce: 'h' };
  assert.equal(cardCode(choosePlay(hand, [], { ...hidden, level: 'easy' })), 'AH');
  assert.equal(cardCode(choosePlay(hand, [], { ...hidden, level: 'medium' })), 'AH');
  const shown = { seat: 1, picker: 0, partner: 1, calledAce: 'h', level: 'medium' };
  assert.equal(cardCode(choosePlay(hand, [], shown)), '7S');
  assert.equal(cardCode(choosePlay([c('AH'), c('QC'), c('JD')], [], shown)), 'QC');
});

test('easy buries the cheapest cards and calls the first suit', () => {
  const hand = [c('7C'), c('KC'), c('9S'), c('8H'), c('AH'), c('JD'), c('QC'), c('AD')];
  assert.deepEqual(chooseBury(hand, 'easy').map(cardCode).sort(), ['7C', '8H']);
  assert.deepEqual(chooseBury(hand).map(cardCode).sort(), ['7C', '9S']);
  const call = [c('7C'), c('8C'), c('9C'), c('7S'), c('8H'), c('JD')];
  assert.equal(chooseCall(call, [], 'easy').ace, 'c');
  assert.equal(chooseCall(call, [], 'medium').ace, 's');
  assert.equal(chooseCall(call).ace, 's');
});

test('easy picks a thinner hand and takes a cheap trick in leaster', () => {
  const thin = [c('JD'), c('9D'), c('8D'), c('7C'), c('8C'), c('9C')];
  assert.equal(shouldPick(thin, 0, 4, 'easy'), true);
  assert.equal(shouldPick(thin, 0, 4), false);
  assert.equal(cardCode(chooseLeasterPlay([c('AC'), c('7C')], [], 'easy')), 'AC');
  assert.equal(cardCode(chooseLeasterPlay([c('AC'), c('7C')], [])), '7C');
});

test('the bury clears a fail suit instead of the two lowest cards', () => {
  const doubled = chooseBury([
    c('7C'), c('8C'), c('9S'), c('KH'), c('7H'), c('JD'), c('QC'), c('AD')
  ]).map(cardCode).sort();
  assert.deepEqual(doubled, ['7C', '8C']);

  const singleton = chooseBury([
    c('9S'), c('7C'), c('KC'), c('10C'), c('8H'), c('AH'), c('JD'), c('QC')
  ]).map(cardCode).sort();
  assert.deepEqual(singleton, ['7C', '9S']);
});

test('leaster goes to the fewest points among players who took a trick', () => {
  const trick = (codes) => codes.map(c);
  const taken = [
    trick(['7C', '8C', '9C', '7S', '8S']),
    [],
    trick(['AS', '10S', 'KS', '9S', '8H']),
    [],
    []
  ];
  assert.equal(leasterWinner(taken), 0);
});

test('a defender schmears on another defender instead of trumping over them', () => {
  // Clubs are called and led. The ace falls, seat 3 trumps it, and seat 4 is last.
  const trick = [
    { seat: 0, card: c('7C') }, { seat: 1, card: c('AC') }, { seat: 2, card: c('8C') }, { seat: 3, card: c('JD') }
  ];
  const last = { seat: 4, picker: 0, partner: null, calledAce: 'c' };
  for (const level of ['medium', 'hard']) {
    assert.equal(cardCode(choosePlay([c('10S'), c('QC'), c('7D'), c('9H')], trick, { ...last, level })), '10S', level);
    // Still true on later tricks, once the partner is known.
    const later = [{ seat: 0, card: c('KH') }, { seat: 1, card: c('9H') }, { seat: 2, card: c('AH') }, { seat: 3, card: c('7H') }];
    assert.equal(cardCode(choosePlay([c('10S'), c('QC'), c('7D')], later, { ...last, partner: 1, level })), '10S', level);
  }
});

test('the picking side gives fail points before trump', () => {
  const trick = [{ seat: 1, card: c('QC') }, { seat: 2, card: c('7D') }, { seat: 3, card: c('8D') }, { seat: 4, card: c('9D') }];
  const heart = [{ seat: 1, card: c('AH') }, { seat: 2, card: c('7H') }, { seat: 3, card: c('8H') }, { seat: 4, card: c('9H') }];
  for (const level of ['medium', 'hard']) {
    const picker = { seat: 0, picker: 0, partner: 1, calledAce: 'h', level };
    assert.equal(cardCode(choosePlay([c('AS'), c('10C'), c('QD')], heart, picker)), 'AS', level);
    assert.equal(cardCode(choosePlay([c('10S'), c('QD'), c('7C')], heart, picker)), '10S', level);
    assert.equal(cardCode(choosePlay([c('AS'), c('QD')], trick, picker)), 'QD', level);
  }
});

test('a trump that cannot win is not wasted on the other side', () => {
  const trick = [
    { seat: 0, card: c('7C') }, { seat: 2, card: c('AC') }, { seat: 3, card: c('10C') }, { seat: 1, card: c('QC') }
  ];
  for (const level of ['medium', 'hard']) {
    const ctx = { seat: 4, picker: 0, partner: 1, calledAce: 's', level };
    assert.equal(cardCode(choosePlay([c('JD'), c('7H')], trick, ctx)), '7H', level);
  }
});

test('hard saves its points when the other side can still take the trick', () => {
  const ctx = { seat: 3, picker: 0, partner: 1, calledAce: 'c' };
  const jack = [{ seat: 1, card: c('KS') }, { seat: 2, card: c('JD') }];
  assert.equal(cardCode(choosePlay([c('AH'), c('7H')], jack, ctx)), '7H');
  const queen = [{ seat: 1, card: c('KS') }, { seat: 2, card: c('QS') }];
  assert.equal(cardCode(choosePlay([c('AH'), c('7H')], queen, ctx)), 'AH');
});
